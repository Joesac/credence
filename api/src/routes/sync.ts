import { Hono } from 'hono';
import { z } from 'zod';
import { requireApiKey } from '../middleware/auth';
import { sql, type SQL } from 'drizzle-orm';
import { db } from '../../db';
import { TABLE_REGISTRY, type SyncableTableName } from '../../db/schema';
import {
  buildOutboxInsert,
  buildUpsert,
  isCancelledValue,
  isNotifiableTable,
  logEventCreation,
  type OutboxEventSeed,
} from '../notifications/events';

const router = new Hono();

const SYNCABLE_TABLES = Object.keys(TABLE_REGISTRY) as SyncableTableName[];

const syncBodySchema = z.object({
  rows: z.array(z.record(z.string(), z.unknown())).max(100, { message: 'Maximum 100 rows per batch.' }),
});

/**
 * Allowed column names per syncable table, derived from the Drizzle schema.
 * The sync route only accepts columns that exist in the cloud DB schema,
 * preventing SQL injection through user-supplied column identifiers.
 */
const ALLOWED_COLUMNS: Record<SyncableTableName, Set<string>> = Object.fromEntries(
  (Object.entries(TABLE_REGISTRY) as [SyncableTableName, (typeof TABLE_REGISTRY)[SyncableTableName]][]).map(
    ([name, table]) => [name, new Set(Object.keys(table))] as const,
  ),
) as Record<SyncableTableName, Set<string>>;

/** Minimal shape shared by `db` and a transaction (`tx`). */
interface SqlExecutor {
  execute(query: SQL): Promise<unknown>;
}

/**
 * Returns the ids that already exist in the target table, locking those rows
 * (and the gaps for ids that do not exist) until the surrounding transaction
 * commits. This is what lets us tell "freshly inserted" apart from "updated"
 * without Postgres' `xmax`/`RETURNING` trick.
 */
async function selectExistingIds(
  executor: SqlExecutor,
  tableName: string,
  ids: string[],
): Promise<Set<string>> {
  if (ids.length === 0) return new Set();

  const placeholders = sql.join(ids.map((id) => sql`${id}`), sql`, `);
  const result = (await executor.execute(sql`
    SELECT ${sql.identifier('id')}
    FROM ${sql.identifier(tableName)}
    WHERE ${sql.identifier('id')} IN (${placeholders})
    FOR UPDATE
  `)) as unknown as [Array<{ id: string }>, unknown];

  return new Set(result[0].map((row) => String(row.id)));
}

/**
 * POST /api/sync/:table
 *
 * Upserts a batch of rows (max 100) into the specified table.
 * Uses ON DUPLICATE KEY UPDATE keyed on the primary key `id`, making retries
 * idempotent: re-pushing the same rows produces the same result.
 *
 * For `deposits` and `withdrawals`, the upsert and the notification outbox
 * insert run in one transaction:
 *   1. lock/select the ids that already exist,
 *   2. upsert the batch,
 *   3. enqueue one event per row that is NEW and not cancelled.
 * The UNIQUE (type, entity_id) constraint keeps event creation idempotent
 * across sync retries.
 *
 * Body: { rows: Record<string, unknown>[] }
 * Response: { success: true, syncedIds: string[] }
 */
router.post('/sync/:table', requireApiKey, async (c) => {
  const tableName = c.req.param('table') as SyncableTableName;
  if (!SYNCABLE_TABLES.includes(tableName)) {
    return c.json({ code: 'UNKNOWN_TABLE', message: `Table '${tableName}' is not syncable.` }, 404);
  }

  const body = await c.req.json().catch(() => ({}));
  const parsed = syncBodySchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ code: 'VALIDATION_ERROR', message: parsed.error.message }, 400);
  }

  const rows = parsed.data.rows;
  if (!rows.length) {
    return c.json({ success: true, syncedIds: [] });
  }

  if (rows.some((row) => typeof row.id !== 'string' || row.id.length === 0)) {
    return c.json(
      { code: 'VALIDATION_ERROR', message: 'Every row must include a non-empty string id.' },
      400,
    );
  }

  // Build column list from the first row (all rows should have the same shape)
  const columns = Object.keys(rows[0]);
  const allowed = ALLOWED_COLUMNS[tableName];
  const invalid = columns.filter((col) => !allowed.has(col));
  if (invalid.length) {
    return c.json(
      { code: 'VALIDATION_ERROR', message: `Unknown column(s) for '${tableName}': ${invalid.join(', ')}` },
      400,
    );
  }

  // Build the query using sql template tag for proper parameterization.
  // Each value is interpolated via sql`${value}` which Drizzle parameterizes safely.
  const valuesChunks: SQL[] = [];
  for (const row of rows) {
    const rowValues = columns.map((col) => sql`${row[col] ?? null}`);
    valuesChunks.push(sql`(${sql.join(rowValues, sql`, `)})`);
  }

  const upsert = buildUpsert({ tableName, columns, valuesChunks });
  const syncedIds = rows.map((r) => String(r.id));

  if (!isNotifiableTable(tableName)) {
    await db.execute(upsert);
    return c.json({ success: true, syncedIds });
  }

  const createdIds = await db.transaction(async (tx) => {
    const existingIds = await selectExistingIds(tx, tableName, syncedIds);

    await tx.execute(upsert);

    const events: OutboxEventSeed[] = [];
    const created: string[] = [];

    for (const row of rows) {
      const id = String(row.id);
      if (existingIds.has(id) || isCancelledValue(row.is_cancelled)) continue;
      created.push(id);
      events.push({
        member_id: String(row.member_id),
        entity_id: id,
        transaction_id: row.transaction_id == null ? null : String(row.transaction_id),
      });
    }

    const outbox = buildOutboxInsert({ tableName, events });
    if (outbox) await tx.execute(outbox);

    return created;
  });

  logEventCreation(tableName, createdIds);

  return c.json({ success: true, syncedIds });
});

export { router as syncRouter };
export { SYNCABLE_TABLES };
