import { describe, it, expect } from 'vitest';
import { sql } from 'drizzle-orm';
import { MySqlDialect } from 'drizzle-orm/mysql-core';
import {
  buildOutboxInsert,
  buildUpsert,
  isCancelledValue,
  isNotifiableTable,
  NOTIFIABLE_TABLES,
} from './events';

const dialect = new MySqlDialect();

function render(chunk: ReturnType<typeof sql>) {
  return dialect.sqlToQuery(chunk);
}

const sampleColumns = ['id', 'member_id', 'received_by', 'payment_method', 'amount', 'transaction_id', 'is_cancelled'];
const sampleValues = [
  sql`('a', 'm1', 'u1', 'cash', '500.00', 'DEP-2026-0001', false)`,
];

describe('notification outbox event creation (MySQL)', () => {
  it('maps notifiable tables to event types', () => {
    expect(isNotifiableTable('deposits')).toBe(true);
    expect(isNotifiableTable('withdrawals')).toBe(true);
    expect(isNotifiableTable('users')).toBe(false);
    expect(isNotifiableTable('members')).toBe(false);
    expect(NOTIFIABLE_TABLES.deposits.eventType).toBe('DEPOSIT_CREATED');
    expect(NOTIFIABLE_TABLES.withdrawals.eventType).toBe('WITHDRAWAL_CREATED');
  });

  it('builds an idempotent upsert keyed on the primary key id', () => {
    const { sql: rendered } = render(
      buildUpsert({ tableName: 'deposits', columns: sampleColumns, valuesChunks: sampleValues }),
    );

    expect(rendered).toContain('INSERT INTO `deposits`');
    expect(rendered).toContain('ON DUPLICATE KEY UPDATE');
    // Every non-key column refreshes from VALUES(...).
    expect(rendered).toContain('`amount` = VALUES(`amount`)');
    // The key itself is never overwritten.
    expect(rendered).not.toContain('`id` = VALUES(`id`)');
  });

  it('falls back to a no-op update when only the id column is present', () => {
    const { sql: rendered } = render(
      buildUpsert({ tableName: 'users', columns: ['id'], valuesChunks: [sql`('a')`] }),
    );

    expect(rendered).toContain('ON DUPLICATE KEY UPDATE `id` = `id`');
  });

  it('enqueues one outbox row per new transaction with the correct event type', () => {
    const deposit = render(
      buildOutboxInsert({
        tableName: 'deposits',
        events: [{ member_id: 'm1', entity_id: 'a', transaction_id: 'DEP-1' }],
        now: new Date('2026-08-31T10:00:00Z'),
        idFactory: () => 'evt-1',
      })!,
    );

    expect(deposit.sql).toContain('INSERT INTO `notification_events`');
    // UNIQUE(type, entity_id) is the final idempotency backstop.
    expect(deposit.sql).toContain('ON DUPLICATE KEY UPDATE `id` = `id`');
    expect(deposit.params).toContain('evt-1');
    expect(deposit.params).toContain('DEPOSIT_CREATED');
    expect(deposit.params).toContain('PENDING');

    const withdrawal = render(
      buildOutboxInsert({
        tableName: 'withdrawals',
        events: [{ member_id: 'm1', entity_id: 'w1', transaction_id: 'WDR-1' }],
        idFactory: () => 'evt-2',
      })!,
    );
    expect(withdrawal.params).toContain('WITHDRAWAL_CREATED');
  });

  it('keeps the payload free of sensitive financial data (navigation metadata only)', () => {
    const { params } = render(
      buildOutboxInsert({
        tableName: 'deposits',
        events: [{ member_id: 'm1', entity_id: 'a', transaction_id: 'DEP-1' }],
        idFactory: () => 'evt-1',
      })!,
    );

    const payload = JSON.parse(params.find((p) => typeof p === 'string' && p.startsWith('{')) as string);
    expect(payload).toEqual({ entityType: 'deposit', entityId: 'a', transactionId: 'DEP-1' });
    // The raw amount never enters the payload builder.
    expect(payload).not.toHaveProperty('amount');
  });

  it('returns null when there are no new events to enqueue', () => {
    expect(buildOutboxInsert({ tableName: 'deposits', events: [] })).toBeNull();
  });

  it('recognizes cancelled values arriving from sync payloads', () => {
    expect(isCancelledValue(true)).toBe(true);
    expect(isCancelledValue(1)).toBe(true);
    expect(isCancelledValue('1')).toBe(true);
    expect(isCancelledValue('true')).toBe(true);
    expect(isCancelledValue(false)).toBe(false);
    expect(isCancelledValue(0)).toBe(false);
    expect(isCancelledValue('0')).toBe(false);
    expect(isCancelledValue(null)).toBe(false);
    expect(isCancelledValue(undefined)).toBe(false);
  });
});
