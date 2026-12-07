import { beforeEach, describe, expect, it, vi } from 'vitest';
import { sql } from 'drizzle-orm';
import { MySqlDialect } from 'drizzle-orm/mysql-core';
import { claimEvents } from './repo';

const mocks = vi.hoisted(() => {
  const execute = vi.fn();
  const transaction = vi.fn();
  return { db: { execute, transaction }, execute, transaction };
});

vi.mock('../../db', () => ({ db: mocks.db }));

const dialect = new MySqlDialect();

describe('claimEvents (concurrency-safe claiming)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // mysql2 `execute` returns [rows, fields]; claimEvents only reads rows.
    mocks.execute.mockResolvedValue([[], []]);
    mocks.transaction.mockImplementation(
      async (cb: (tx: { execute: typeof mocks.execute }) => unknown) => cb({ execute: mocks.execute }),
    );
  });

  it('claims with FOR UPDATE SKIP LOCKED so overlapping workers never double-process', async () => {
    await claimEvents(20);

    const rendered = dialect.sqlToQuery(mocks.execute.mock.calls[0][0] as ReturnType<typeof sql>);
    expect(rendered.sql).toContain('FOR UPDATE SKIP LOCKED');
    expect(rendered.sql).toContain('`available_at` <= UTC_TIMESTAMP()');
    expect(rendered.sql).toContain('`status` = ?');
    expect(rendered.params).toContain('PENDING');
    expect(rendered.params).toContain('PROCESSING');
  });

  it('reclaims stale PROCESSING events (crashed processors)', async () => {
    await claimEvents(20);

    const rendered = dialect.sqlToQuery(mocks.execute.mock.calls[0][0] as ReturnType<typeof sql>);
    expect(rendered.sql).toContain('INTERVAL ? MINUTE');
    expect(rendered.sql).toContain('`claimed_at` < DATE_SUB(UTC_TIMESTAMP()');
    expect(rendered.params).toContain(5);
  });

  it('atomically flips claimed rows to PROCESSING and returns normalized rows', async () => {
    const row = {
      id: 'evt-1',
      type: 'DEPOSIT_CREATED',
      member_id: 'm1',
      entity_id: 'd1',
      payload: { entityId: 'd1' },
      attempt_count: 2,
    };
    mocks.execute
      .mockResolvedValueOnce([[row], []])
      .mockResolvedValueOnce([{ affectedRows: 1 }, []]);

    const events = await claimEvents(10);

    expect(events).toEqual([row]);

    const update = dialect.sqlToQuery(mocks.execute.mock.calls[1][0] as ReturnType<typeof sql>);
    expect(update.sql).toContain('SET `status` = ?');
    expect(update.params).toContain('PROCESSING');
    expect(update.sql).toContain('`id` IN (?)');
    expect(update.params).toContain('evt-1');
  });

  it('bounds the batch size', async () => {
    await claimEvents(5);

    const rendered = dialect.sqlToQuery(mocks.execute.mock.calls[0][0] as ReturnType<typeof sql>);
    expect(rendered.sql).toContain('LIMIT ?');
    expect(rendered.params).toContain(5);
  });
});
