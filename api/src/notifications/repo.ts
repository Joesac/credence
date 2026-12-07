import { sql, type SQL } from 'drizzle-orm';
import { db } from '../../db';
import { CLAIM_STALE_MINUTES, NOTIFICATION_EVENT_STATUS } from './constants';
import type { NotificationEventStatus } from './constants';

/**
 * Durable outbox repository — the only place that touches notification_events
 * rows outside event creation (see events.ts).
 *
 * Concurrency: `claimEvents` runs in a transaction that selects candidates
 * with `FOR UPDATE SKIP LOCKED`, then flips exactly those rows to PROCESSING
 * before committing. Overlapping cron runs therefore never process the same
 * event twice. `SKIP LOCKED` requires MySQL 8.0+ / MariaDB 10.6+ (cPanel's
 * MariaDB 11.4 satisfies this).
 */

export interface ClaimedEventRow {
  id: string;
  type: string;
  member_id: string;
  entity_id: string;
  payload: unknown;
  attempt_count: number;
}

function normalizeRows(rows: unknown[]): ClaimedEventRow[] {
  return (rows as Array<Record<string, unknown>>).map((r) => ({
    id: String(r.id),
    type: String(r.type),
    member_id: String(r.member_id),
    entity_id: String(r.entity_id),
    payload: r.payload,
    attempt_count: Number(r.attempt_count ?? 0),
  }));
}

/**
 * Claims up to `batchSize` eligible events.
 * Eligible = PENDING and due, OR PROCESSING claims older than the stale
 * threshold (crashed processors). Returns the claimed rows.
 */
export async function claimEvents(batchSize: number): Promise<ClaimedEventRow[]> {
  return db.transaction(async (tx) => {
    const selected = (await tx.execute(sql`
      SELECT ${sql.identifier('id')}, ${sql.identifier('type')}, ${sql.identifier('member_id')},
             ${sql.identifier('entity_id')}, ${sql.identifier('payload')}, ${sql.identifier('attempt_count')}
      FROM ${sql.identifier('notification_events')}
      WHERE (
              ${sql.identifier('status')} = ${NOTIFICATION_EVENT_STATUS.PENDING}
              AND ${sql.identifier('available_at')} <= UTC_TIMESTAMP()
            )
         OR (
              ${sql.identifier('status')} = ${NOTIFICATION_EVENT_STATUS.PROCESSING}
              AND ${sql.identifier('claimed_at')} < DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${CLAIM_STALE_MINUTES} MINUTE)
            )
      ORDER BY ${sql.identifier('available_at')}
      LIMIT ${batchSize}
      FOR UPDATE SKIP LOCKED
    `)) as unknown as [Array<Record<string, unknown>>, unknown];

    const rows = selected[0];
    if (rows.length === 0) return [];

    const ids = rows.map((row) => String(row.id));
    const placeholders = sql.join(ids.map((id) => sql`${id}`), sql`, `);

    await tx.execute(sql`
      UPDATE ${sql.identifier('notification_events')}
      SET ${sql.identifier('status')} = ${NOTIFICATION_EVENT_STATUS.PROCESSING},
          ${sql.identifier('claimed_at')} = UTC_TIMESTAMP(),
          ${sql.identifier('updated_at')} = UTC_TIMESTAMP()
      WHERE ${sql.identifier('id')} IN (${placeholders})
    `);

    return normalizeRows(rows);
  });
}

function updateEvent(id: string, patch: SQL): Promise<unknown> {
  return db.execute(sql`
    UPDATE ${sql.identifier('notification_events')}
    SET ${patch}, ${sql.identifier('updated_at')} = UTC_TIMESTAMP()
    WHERE ${sql.identifier('id')} = ${id}
  `);
}

/** Marks an event terminal: SENT (accepted) or SKIPPED (suppressed). */
export function markProcessed(id: string, status: 'SENT' | 'SKIPPED'): Promise<unknown> {
  return updateEvent(
    id,
    sql`${sql.identifier('status')} = ${status},
        ${sql.identifier('processed_at')} = UTC_TIMESTAMP(),
        ${sql.identifier('last_error')} = NULL`,
  );
}

/**
 * Requeues a transiently failed event with exponential backoff.
 * `attemptCount` is the attempt that just failed (>= 1); the next run is
 * scheduled 2^attemptCount minutes out (capped at one day).
 */
export function requeue(id: string, attemptCount: number, error: string): Promise<unknown> {
  const minutes = Math.min(2 ** attemptCount, 24 * 60);
  return updateEvent(
    id,
    sql`${sql.identifier('status')} = ${NOTIFICATION_EVENT_STATUS.PENDING},
        ${sql.identifier('attempt_count')} = ${attemptCount},
        ${sql.identifier('available_at')} = DATE_ADD(UTC_TIMESTAMP(), INTERVAL ${minutes} MINUTE),
        ${sql.identifier('last_error')} = ${error},
        ${sql.identifier('processed_at')} = NULL`,
  );
}

/** Marks an event permanently failed. */
export function fail(id: string, error: string): Promise<unknown> {
  return updateEvent(
    id,
    sql`${sql.identifier('status')} = ${NOTIFICATION_EVENT_STATUS.FAILED},
        ${sql.identifier('processed_at')} = UTC_TIMESTAMP(),
        ${sql.identifier('last_error')} = ${error}`,
  );
}

export type NotificationEventRepo = typeof repo;

export const repo = {
  claim: claimEvents,
  markProcessed,
  requeue,
  fail,
};

export type { NotificationEventStatus };
