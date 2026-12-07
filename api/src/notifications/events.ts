import { randomUUID } from 'node:crypto';
import { sql, type SQL } from 'drizzle-orm';
import { NOTIFICATION_EVENT_TYPES, type NotificationEventType } from './constants';
import { notifLogger } from './logger';

/**
 * Transactional outbox event creation (MySQL / MariaDB).
 *
 * MySQL has no CTE-based `INSERT ... RETURNING` (and MariaDB does not allow
 * `RETURNING` together with `ON DUPLICATE KEY UPDATE`), so atomicity is
 * provided by an explicit transaction in the sync route:
 *
 *   1. `SELECT id ... FOR UPDATE` — find which rows already exist.
 *   2. `INSERT ... ON DUPLICATE KEY UPDATE` — idempotent upsert.
 *   3. `INSERT ... ON DUPLICATE KEY UPDATE id = id` — one outbox event for
 *      each row that was NOT present in step 1 and is not cancelled. The
 *      UNIQUE (type, entity_id) constraint is the final idempotency backstop.
 *
 * Steps 1–3 commit or roll back together, so a persisted transaction always
 * has its event and a rolled-back one never does.
 */

export interface NotifiableTable {
  eventType: NotificationEventType;
  entityType: 'deposit' | 'withdrawal';
}

/** Tables whose newly persisted rows produce a notification event. */
export const NOTIFIABLE_TABLES: Record<string, NotifiableTable> = {
  deposits: { eventType: NOTIFICATION_EVENT_TYPES.DEPOSIT_CREATED, entityType: 'deposit' },
  withdrawals: { eventType: NOTIFICATION_EVENT_TYPES.WITHDRAWAL_CREATED, entityType: 'withdrawal' },
};

export function isNotifiableTable(table: string): table is keyof typeof NOTIFIABLE_TABLES {
  return table in NOTIFIABLE_TABLES;
}

/** Values that can represent a SQLite/MySQL "true" when sync rows arrive. */
export function isCancelledValue(value: unknown): boolean {
  return value === true || value === 1 || value === '1' || value === 'true';
}

const quote = (name: string): string => `\`${name.replace(/`/g, '``')}\``;

export interface BuildUpsertOptions {
  tableName: string;
  columns: string[];
  valuesChunks: SQL[];
}

/**
 * Builds an idempotent multi-row upsert keyed on the primary key `id`.
 * `columns` come from the sync route and are validated against the Drizzle
 * schema, so interpolating them as identifiers is safe.
 */
export function buildUpsert({ tableName, columns, valuesChunks }: BuildUpsertOptions): SQL {
  const columnList = columns.map(quote).join(', ');
  const updateColumns = columns.filter((c) => c !== 'id');
  const conflictSet = updateColumns.length
    ? updateColumns.map((c) => `${quote(c)} = VALUES(${quote(c)})`).join(', ')
    : '`id` = `id`';

  return sql`
    INSERT INTO ${sql.identifier(tableName)} (${sql.raw(columnList)})
    VALUES ${sql.join(valuesChunks, sql`, `)}
    ON DUPLICATE KEY UPDATE ${sql.raw(conflictSet)}
  `;
}

export interface OutboxEventSeed {
  member_id: string;
  entity_id: string;
  transaction_id: string | null;
}

export type IdFactory = () => string;

export interface BuildOutboxOptions {
  tableName: keyof typeof NOTIFIABLE_TABLES;
  events: OutboxEventSeed[];
  now?: Date;
  idFactory?: IdFactory;
}

const OUTBOX_COLUMNS = [
  'id',
  'type',
  'member_id',
  'entity_id',
  'payload',
  'status',
  'attempt_count',
  'available_at',
  'created_at',
  'updated_at',
];

/**
 * Builds the outbox insert for the given newly created rows.
 * Returns `null` when there is nothing to enqueue.
 *
 * The payload deliberately carries navigation metadata only (entity ids),
 * never the transaction amount.
 */
export function buildOutboxInsert({
  tableName,
  events,
  now = new Date(),
  idFactory = randomUUID,
}: BuildOutboxOptions): SQL | null {
  if (events.length === 0) return null;

  const { eventType, entityType } = NOTIFIABLE_TABLES[tableName];
  const valueRows = events.map((event) => {
    const payload = JSON.stringify({
      entityType,
      entityId: event.entity_id,
      transactionId: event.transaction_id,
    });
    return sql`(${idFactory()}, ${eventType}, ${event.member_id}, ${event.entity_id}, ${payload}, ${'PENDING'}, ${0}, ${now}, ${now}, ${now})`;
  });

  return sql`
    INSERT INTO ${sql.identifier('notification_events')}
      (${sql.raw(OUTBOX_COLUMNS.map(quote).join(', '))})
    VALUES ${sql.join(valueRows, sql`, `)}
    ON DUPLICATE KEY UPDATE ${sql.identifier('id')} = ${sql.identifier('id')}
  `;
}

/**
 * Logs the outcome of a notifiable sync batch. Used by the sync route after
 * the transaction succeeds so the full trace is observable.
 */
export function logEventCreation(tableName: string, createdIds: string[]): void {
  const { eventType } = NOTIFIABLE_TABLES[tableName];
  notifLogger.info('notification_events_created', {
    table: tableName,
    eventType,
    syncedCount: createdIds.length,
  });
}
