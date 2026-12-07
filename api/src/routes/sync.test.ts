import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sql } from 'drizzle-orm';
import { MySqlDialect } from 'drizzle-orm/mysql-core';
import { syncRouter } from './sync';

const mocks = vi.hoisted(() => {
  const execute = vi.fn();
  const transaction = vi.fn();
  return { db: { execute, transaction }, execute, transaction };
});

vi.mock('../../db', () => ({ db: mocks.db }));

const dialect = new MySqlDialect();

const depositRow = {
  id: '11111111-1111-1111-1111-111111111111',
  transaction_id: 'DEP-2026-0001',
  member_id: '22222222-2222-2222-2222-222222222222',
  received_by: '33333333-3333-3333-3333-333333333333',
  payment_method: 'cash',
  amount: '500.00',
  refreshment_token: 1,
  notes: null,
  is_cancelled: false,
  date_created: '2026-08-31T10:00:00Z',
  date_updated: '2026-08-31T10:00:00Z',
  is_synced: false,
};

function syncRequest(path: string, body: unknown): Promise<Response> {
  return syncRouter.request(path, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${process.env.API_KEY}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });
}

function renderCall(index: number) {
  return dialect.sqlToQuery(mocks.execute.mock.calls[index][0] as ReturnType<typeof sql>);
}

describe('POST /sync/:table (notification outbox integration)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.execute.mockResolvedValue([[], []]);
    mocks.transaction.mockImplementation(
      async (cb: (tx: { execute: typeof mocks.execute }) => unknown) => cb({ execute: mocks.execute }),
    );
  });

  it('wraps deposit upserts in a transaction with an outbox insert', async () => {
    const res = await syncRequest('/sync/deposits', { rows: [depositRow] });

    expect(res.status).toBe(200);
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    // select existing ids + upsert + outbox insert
    expect(mocks.execute).toHaveBeenCalledTimes(3);

    const upsert = renderCall(1);
    expect(upsert.sql).toContain('INSERT INTO `deposits`');
    expect(upsert.sql).toContain('ON DUPLICATE KEY UPDATE');

    const outbox = renderCall(2);
    expect(outbox.sql).toContain('INSERT INTO `notification_events`');
    expect(outbox.sql).toContain('ON DUPLICATE KEY UPDATE `id` = `id`');
  });

  it('wraps withdrawal upserts in the atomic outbox statement', async () => {
    const withdrawalRow = {
      id: '44444444-4444-4444-4444-444444444444',
      transaction_id: 'WDR-2026-0001',
      member_id: '22222222-2222-2222-2222-222222222222',
      issuer_id: '33333333-3333-3333-3333-333333333333',
      amount: '200.00',
      notes: null,
      is_cancelled: false,
      date_created: '2026-08-31T10:00:00Z',
      date_updated: '2026-08-31T10:00:00Z',
      is_synced: false,
    };
    const res = await syncRequest('/sync/withdrawals', { rows: [withdrawalRow] });

    expect(res.status).toBe(200);
    const outbox = renderCall(2);
    expect(outbox.params).toContain('WITHDRAWAL_CREATED');
    expect(
      outbox.params.some((p) => typeof p === 'string' && p.includes('"entityType":"withdrawal"')),
    ).toBe(true);
  });

  it('keeps non-notifiable tables on the plain idempotent upsert path', async () => {
    const res = await syncRequest('/sync/users', {
      rows: [{ id: '55555555-5555-5555-5555-555555555555', fullname: 'A', username: 'a', password: 'x' }],
    });

    expect(res.status).toBe(200);
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.execute).toHaveBeenCalledTimes(1);

    const rendered = renderCall(0);
    expect(rendered.sql).not.toContain('notification_events');
    expect(rendered.sql).toContain('INSERT INTO `users`');
    expect(rendered.sql).toContain('ON DUPLICATE KEY UPDATE');
  });

  it('preserves idempotent retry semantics for deposits (ON DUPLICATE KEY by id)', async () => {
    const res = await syncRequest('/sync/deposits', { rows: [depositRow] });

    expect(res.status).toBe(200);
    const upsert = renderCall(1);
    expect(upsert.sql).toContain('ON DUPLICATE KEY UPDATE `transaction_id` = VALUES(`transaction_id`)');
    expect(upsert.sql).toContain('`amount` = VALUES(`amount`)');

    // Re-pushing the same row again produces the same statement; the
    // UNIQUE(type, entity_id) backstop prevents duplicate events.
    const outbox = renderCall(2);
    expect(outbox.sql).toContain('ON DUPLICATE KEY UPDATE `id` = `id`');
  });

  it('does not enqueue a second event when the transaction row already exists', async () => {
    mocks.execute.mockReset();
    // 1) SELECT ... FOR UPDATE finds the row already persisted.
    mocks.execute.mockResolvedValueOnce([[{ id: depositRow.id }], []]);
    // 2) upsert refreshes it.
    mocks.execute.mockResolvedValueOnce([{ affectedRows: 1 }, []]);

    const res = await syncRequest('/sync/deposits', { rows: [depositRow] });

    expect(res.status).toBe(200);
    // Only the SELECT and the upsert run — no outbox insert.
    expect(mocks.execute).toHaveBeenCalledTimes(2);
    for (const call of mocks.execute.mock.calls) {
      expect(dialect.sqlToQuery(call[0]).sql).not.toContain('notification_events');
    }
  });

  it('does not enqueue events for cancelled rows', async () => {
    const res = await syncRequest('/sync/deposits', {
      rows: [{ ...depositRow, is_cancelled: true }],
    });

    expect(res.status).toBe(200);
    expect(mocks.execute).toHaveBeenCalledTimes(2);
    for (const call of mocks.execute.mock.calls) {
      expect(dialect.sqlToQuery(call[0]).sql).not.toContain('notification_events');
    }
  });

  it('rejects unknown tables', async () => {
    const res = await syncRequest('/sync/unknown_table', { rows: [depositRow] });

    expect(res.status).toBe(404);
    expect(mocks.execute).not.toHaveBeenCalled();
  });

  it('rejects batches over 100 rows', async () => {
    const rows = Array.from({ length: 101 }, (_, i) => ({ ...depositRow, id: `id-${i}` }));
    const res = await syncRequest('/sync/deposits', { rows });

    expect(res.status).toBe(400);
    expect(mocks.execute).not.toHaveBeenCalled();
  });

  it('rejects requests without a valid API key', async () => {
    const res = await syncRouter.request('/sync/deposits', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ rows: [depositRow] }),
    });

    expect(res.status).toBe(401);
    expect(mocks.execute).not.toHaveBeenCalled();
  });

  it('rejects rows with unknown columns (SQL injection prevention)', async () => {
    const res = await syncRequest('/sync/deposits', {
      rows: [{ ...depositRow, 'malicious"; DROP TABLE--': 'x' }],
    });

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(mocks.execute).not.toHaveBeenCalled();
  });
});
