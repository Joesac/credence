import Database from 'better-sqlite3';
import { randomUUID } from 'crypto';
import { DEPOSIT_BASE_COLUMNS } from '../constants';
import {
  CreateDepositPayload,
  DailySummary,
  DbDepositRow,
  DeleteDepositPayload,
  DepositQueryOptions,
  MemberFinancialSummary,
  MemberFinancialSummaryPayload,
  PaginatedResponse,
  SanitizedDeposit,
  CreateWithdrawalPayload,
  DbWithdrawalRow,
  DeleteWithdrawalPayload,
  UpdateDepositPayload,
  SanitizedWithdrawal,
  UpdateWithdrawalPayload,
  WithdrawalQueryOptions,
} from '../types';
import { WITHDRAWAL_BASE_COLUMNS } from '../constants';
import { createIpcError } from '../errors';
import { buildTransactionTimestamp } from './utils';
import { getMemberBalance } from './balances';
import { recordRevision } from './revisions';

function prefixColumns(columns: string, alias: string): string {
  return columns.trim().split(',').map(c => `${alias}.${c.trim()}`).join(', ');
}

const DEPOSIT_COLUMNS = prefixColumns(DEPOSIT_BASE_COLUMNS, 'd');
const WITHDRAWAL_COLUMNS = prefixColumns(WITHDRAWAL_BASE_COLUMNS, 'w');

type TransactionTable = 'deposits' | 'withdrawals';
type TransactionPrefix = 'DEP' | 'WDR';

function formatDateStamp(): string {
  const isoDate = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  return isoDate.replace(/-/g, '');
}

function generateTransactionId(
  db: Database.Database,
  table: TransactionTable,
  prefix: TransactionPrefix
): string {
  const dateStamp = formatDateStamp();
  const likePattern = `${prefix}-${dateStamp}-%`;
  const stmt = db.prepare<{ pattern: string }>(`
    SELECT transaction_id
    FROM ${table}
    WHERE transaction_id LIKE @pattern
    ORDER BY transaction_id DESC
    LIMIT 1
  `);
  const existing = stmt.get({ pattern: likePattern }) as { transaction_id?: string } | undefined;
  const lastCounter = existing?.transaction_id
    ? Number(existing.transaction_id.split('-').pop())
    : NaN;
  const nextCounter = Number.isFinite(lastCounter) ? (lastCounter as number) + 1 : 1;
  const suffix = String(nextCounter).padStart(4, '0');
  return `${prefix}-${dateStamp}-${suffix}`;
}

/**
 * Normalizes deposit rows to the sanitized variant consumed by IPC responders.
 */
function sanitizeDeposit(row: DbDepositRow): SanitizedDeposit {
  return { 
    ...row, 
    member_name: row.member_name ?? 'Unknown',
    received_by_name: row.received_by_name ?? 'Unknown'
  };
}

/**
 * Inserts a deposit record while letting SQLite manage timestamps and sync flags.
 */
export function createDeposit(db: Database.Database, payload: CreateDepositPayload) {
  const tx = db.transaction(() => {
    const id = randomUUID();
    const transactionId = generateTransactionId(db, 'deposits', 'DEP');
    const timestamp = buildTransactionTimestamp(payload.date);
    const stmt = db.prepare(`
      INSERT INTO deposits (id, transaction_id, member_id, received_by, payment_method, amount, refreshment_token, notes, date_created, date_updated)
      VALUES (@id, @transaction_id, @member_id, @received_by, @payment_method, @amount, @refreshment_token, @notes, @date_created, @date_updated)
    `);

    stmt.run({
      id,
      transaction_id: transactionId,
      member_id: payload.memberId,
      received_by: payload.receivedBy,
      payment_method: payload.paymentMethod,
      amount: payload.amount,
      refreshment_token: payload.refreshmentToken,
      notes: payload.notes ?? null,
      date_created: timestamp,
      date_updated: timestamp,
    });

    recordRevision(db, {
      entityType: 'deposit',
      entityId: id,
      action: 'create',
      actorId: payload.receivedBy,
      after: fetchDepositById(db, id),
    });

    return fetchDepositById(db, id);
  });

  return tx();
}

/**
 * Retrieves paginated deposits with optional per-member filtering and cancelled toggles.
 */
export function fetchDeposits(
  db: Database.Database,
  options: DepositQueryOptions = { page: 1, pageSize: 10 }
): PaginatedResponse<SanitizedDeposit> {
  const page = Math.max(1, Math.floor(options.page ?? 1));
  const pageSize = Math.max(1, Math.floor(options.pageSize ?? 10));
  const offset = (page - 1) * pageSize;
  const includeCancelled = Boolean(options.includeCancelled);
  const filters: string[] = [];
  const params: Record<string, unknown> = {};

  if (!includeCancelled) {
    filters.push('d.is_cancelled = 0');
  }

  if (options.memberId) {
    filters.push('d.member_id = @member_id');
    params.member_id = options.memberId;
  }

  if (options.date) {
    filters.push('date(d.date_created) = @date');
    params.date = options.date;
  }

  const whereClause = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

  const countStmt = db.prepare(`
    SELECT COUNT(*) as total
    FROM deposits d
    ${whereClause}
  `);
  const totalRecords = (countStmt.get(params) as { total: number }).total;

  const listStmt = db.prepare(`
    SELECT ${DEPOSIT_COLUMNS}, m.fullname as member_name, u.fullname as received_by_name
    FROM deposits d
    LEFT JOIN members m ON d.member_id = m.id
    LEFT JOIN users u ON d.received_by = u.id
    ${whereClause}
    ORDER BY datetime(d.date_created) DESC
    LIMIT @limit OFFSET @offset
  `);

  const rows = (listStmt.all({ ...params, limit: pageSize, offset }) as DbDepositRow[]).map(
    sanitizeDeposit
  );
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));

  return {
    data: rows,
    pagination: {
      page,
      pageSize,
      totalRecords,
      totalPages,
    },
  };
}

/**
 * Fetches a single deposit so callers always receive fresh state after mutations.
 */
export function fetchDepositById(db: Database.Database, id: string) {
  const stmt = db.prepare(`
    SELECT ${DEPOSIT_COLUMNS}, m.fullname as member_name, u.fullname as received_by_name
    FROM deposits d
    LEFT JOIN members m ON d.member_id = m.id
    LEFT JOIN users u ON d.received_by = u.id
    WHERE d.id = @id
    LIMIT 1
  `);
  const record = stmt.get({ id }) as DbDepositRow | undefined;
  return record ? sanitizeDeposit(record) : null;
}

/**
 * Applies partial updates to deposit rows while refreshing the modification timestamp.
 *
 * Money-bearing fields (member, amount) are immutable: cancel the deposit and
 * record a new one instead, so the audit trail stays truthful.
 */
export function updateDeposit(db: Database.Database, payload: UpdateDepositPayload) {
  const tx = db.transaction(() => {
    const before = fetchDepositById(db, payload.id);
    if (!before) {
      return null;
    }

    if (payload.memberId !== undefined && payload.memberId !== before.member_id) {
      throw createIpcError(
        'IMMUTABLE_TRANSACTION',
        'Deposit member cannot be changed. Cancel this deposit and record a new one.'
      );
    }
    if (payload.amount !== undefined && payload.amount !== before.amount) {
      throw createIpcError(
        'IMMUTABLE_TRANSACTION',
        'Deposit amount cannot be changed. Cancel this deposit and record a new one.'
      );
    }

    const fields: string[] = [];
    const params: Record<string, unknown> = { id: payload.id };

    if (payload.receivedBy !== undefined) {
      fields.push('received_by = @received_by');
      params.received_by = payload.receivedBy;
    }
    if (payload.paymentMethod !== undefined) {
      fields.push('payment_method = @payment_method');
      params.payment_method = payload.paymentMethod;
    }
    if (payload.refreshmentToken !== undefined) {
      fields.push('refreshment_token = @refreshment_token');
      params.refreshment_token = payload.refreshmentToken;
    }
    if (payload.notes !== undefined) {
      fields.push('notes = @notes');
      params.notes = payload.notes ?? null;
    }

    if (!fields.length) {
      return before;
    }

    const stmt = db.prepare(`
      UPDATE deposits
      SET ${fields.join(', ')}, is_synced = 0, date_updated = datetime('now')
      WHERE id = @id AND is_cancelled = 0
    `);
    const result = stmt.run(params);
    if (result.changes === 0) {
      return null;
    }

    const after = fetchDepositById(db, payload.id);
    recordRevision(db, {
      entityType: 'deposit',
      entityId: payload.id,
      action: 'update',
      actorId: payload.actorId,
      before,
      after,
    });

    return after;
  });

  return tx();
}

/**
 * Soft-deletes deposits by setting the cancelled flag instead of removing historical data.
 */
export function deleteDeposit(db: Database.Database, payload: DeleteDepositPayload) {
  const tx = db.transaction(() => {
    const before = fetchDepositById(db, payload.id);
    if (!before) {
      return { success: false } as const;
    }

    const result = db.prepare(`
      UPDATE deposits
      SET is_cancelled = 1, is_synced = 0, date_updated = datetime('now')
      WHERE id = @id AND is_cancelled = 0
    `).run({ id: payload.id });

    if (result.changes === 0) {
      return { success: false } as const;
    }

    recordRevision(db, {
      entityType: 'deposit',
      entityId: payload.id,
      action: 'cancel',
      actorId: payload.actorId,
      before,
      after: fetchDepositById(db, payload.id),
    });

    return { success: true } as const;
  });

  return tx();
}

/**
 * Aggregates deposit, withdrawal and payout totals for a member.
 * Delegates to the shared balance module so every screen uses one formula.
 */
export function fetchMemberFinancialSummary(
  db: Database.Database,
  payload: MemberFinancialSummaryPayload
): MemberFinancialSummary {
  const balance = getMemberBalance(db, payload.memberId);

  return {
    totalDeposits: balance.totalDeposits,
    totalWithdrawals: balance.totalWithdrawals,
    availableBalance: balance.availableBalance,
  };
}

/**
 * Normalizes raw withdrawal rows into the sanitized shape consumed by IPC responders.
 */
function sanitizeWithdrawal(row: DbWithdrawalRow): SanitizedWithdrawal {
  return { 
    ...row, 
    member_name: row.member_name ?? 'Unknown',
    issuer_name: row.issuer_name ?? 'Unknown'
  };
}

/**
 * Records a withdrawal after verifying the member has enough derived balance
 * (deposits - withdrawals - payouts). Check and insert are atomic.
 */
export function createWithdrawal(db: Database.Database, payload: CreateWithdrawalPayload) {
  const tx = db.transaction(() => {
    if (!Number.isFinite(payload.amount) || payload.amount <= 0) {
      throw createIpcError('INVALID_PAYLOAD', 'A valid withdrawal amount is required.');
    }

    const { availableBalance } = getMemberBalance(db, payload.memberId);

    if (availableBalance < payload.amount) {
      throw createIpcError('HIGH_WITHDRAWAL_AMOUNT', 'Member balance is too low for this withdrawal.');
    }

    const id = randomUUID();
    const transactionId = generateTransactionId(db, 'withdrawals', 'WDR');
    const timestamp = buildTransactionTimestamp(payload.date);
    const stmt = db.prepare<{
      id: string;
      transaction_id: string;
      member_id: string;
      issuer_id: string;
      amount: number;
      notes: string | null;
      date_created: string;
      date_updated: string;
    }>(`
      INSERT INTO withdrawals (id, transaction_id, member_id, issuer_id, amount, notes, date_created, date_updated)
      VALUES (@id, @transaction_id, @member_id, @issuer_id, @amount, @notes, @date_created, @date_updated)
    `);

    stmt.run({
      id,
      transaction_id: transactionId,
      member_id: payload.memberId,
      issuer_id: payload.issuerId,
      amount: payload.amount,
      notes: payload.notes ?? null,
      date_created: timestamp,
      date_updated: timestamp,
    });

    recordRevision(db, {
      entityType: 'withdrawal',
      entityId: id,
      action: 'create',
      actorId: payload.issuerId,
      after: fetchWithdrawalById(db, id),
    });

    return fetchWithdrawalById(db, id);
  });

  return tx();
}

/**
 * Returns a paginated, optionally filtered list of withdrawals ordered by most recently updated
 * so the renderer can power tables without re-implementing pagination math.
 */
export function fetchWithdrawals(
  db: Database.Database,
  options: WithdrawalQueryOptions = { page: 1, pageSize: 10 }
): PaginatedResponse<SanitizedWithdrawal> {
  // Apply pagination defaults and normalize guard rails.
  const page = Math.max(1, Math.floor(options.page ?? 1));
  const pageSize = Math.max(1, Math.floor(options.pageSize ?? 10));
  const offset = (page - 1) * pageSize;
  const includeCancelled = Boolean(options.includeCancelled);
  const filters: string[] = [];
  const params: Record<string, unknown> = {};

  if (!includeCancelled) {
    filters.push('w.is_cancelled = 0');
  }

  if (options.memberId) {
    filters.push('w.member_id = @member_id');
    params.member_id = options.memberId;
  }

  if (options.date) {
    filters.push('date(w.date_created) = @date');
    params.date = options.date;
  }

  const whereClause = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

  const countStmt = db.prepare(`
    SELECT COUNT(*) AS total
    FROM withdrawals w
    ${whereClause}
  `);
  const totalRecords = (countStmt.get(params) as { total: number }).total;

  const listStmt = db.prepare(`
    SELECT ${WITHDRAWAL_COLUMNS}, m.fullname as member_name, u.fullname as issuer_name
    FROM withdrawals w
    LEFT JOIN members m ON w.member_id = m.id
    LEFT JOIN users u ON w.issuer_id = u.id
    ${whereClause}
    ORDER BY datetime(w.date_created) DESC
    LIMIT @limit OFFSET @offset
  `);
  const rows = (listStmt.all({ ...params, limit: pageSize, offset }) as DbWithdrawalRow[]).map(
    sanitizeWithdrawal
  );

  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));

  return {
    data: rows,
    pagination: {
      page,
      pageSize,
      totalRecords,
      totalPages,
    },
  };
}

/**
 * Looks up a single withdrawal record so CRUD helpers can respond with fresh state snapshots.
 */
export function fetchWithdrawalById(db: Database.Database, id: string) {
  // Fetch single withdrawal to reuse within CRUD helpers.
  const stmt = db.prepare(`
    SELECT ${WITHDRAWAL_COLUMNS}, m.fullname as member_name, u.fullname as issuer_name
    FROM withdrawals w
    LEFT JOIN members m ON w.member_id = m.id
    LEFT JOIN users u ON w.issuer_id = u.id
    WHERE w.id = @id
    LIMIT 1
  `);
  const record = stmt.get({ id }) as DbWithdrawalRow | undefined;
  return record ? sanitizeWithdrawal(record) : null;
}

/**
 * Applies partial updates to withdrawal rows. Money-bearing fields (member,
 * amount) are immutable so the audit trail cannot be rewritten.
 */
export function updateWithdrawal(db: Database.Database, payload: UpdateWithdrawalPayload) {
  const tx = db.transaction(() => {
    const before = fetchWithdrawalById(db, payload.id);
    if (!before) {
      return null;
    }

    if (payload.memberId !== undefined && payload.memberId !== before.member_id) {
      throw createIpcError(
        'IMMUTABLE_TRANSACTION',
        'Withdrawal member cannot be changed. Cancel this withdrawal and record a new one.'
      );
    }
    if (payload.amount !== undefined && payload.amount !== before.amount) {
      throw createIpcError(
        'IMMUTABLE_TRANSACTION',
        'Withdrawal amount cannot be changed. Cancel this withdrawal and record a new one.'
      );
    }

    const fields: string[] = [];
    const params: Record<string, unknown> = { id: payload.id };

    if (payload.issuerId !== undefined) {
      fields.push('issuer_id = @issuer_id');
      params.issuer_id = payload.issuerId;
    }
    if (payload.notes !== undefined) {
      fields.push('notes = @notes');
      params.notes = payload.notes ?? null;
    }

    if (!fields.length) {
      return before;
    }

    const stmt = db.prepare(`
      UPDATE withdrawals
      SET ${fields.join(', ')}, is_synced = 0, date_updated = datetime('now')
      WHERE id = @id AND is_cancelled = 0
    `);
    const result = stmt.run(params);
    if (result.changes === 0) {
      return null;
    }

    const after = fetchWithdrawalById(db, payload.id);
    recordRevision(db, {
      entityType: 'withdrawal',
      entityId: payload.id,
      action: 'update',
      actorId: payload.actorId,
      before,
      after,
    });

    return after;
  });

  return tx();
}

/**
 * Performs a soft delete so historical withdrawals remain available for auditing.
 */
export function deleteWithdrawal(db: Database.Database, payload: DeleteWithdrawalPayload) {
  const tx = db.transaction(() => {
    const before = fetchWithdrawalById(db, payload.id);
    if (!before) {
      return { success: false } as const;
    }

    const result = db.prepare(`
      UPDATE withdrawals
      SET is_cancelled = 1, is_synced = 0, date_updated = datetime('now')
      WHERE id = @id AND is_cancelled = 0
    `).run({ id: payload.id });

    if (result.changes === 0) {
      return { success: false } as const;
    }

    recordRevision(db, {
      entityType: 'withdrawal',
      entityId: payload.id,
      action: 'cancel',
      actorId: payload.actorId,
      before,
      after: fetchWithdrawalById(db, payload.id),
    });

    return { success: true } as const;
  });

  return tx();
}

export function fetchDailySummary(db: Database.Database, date: string): DailySummary {
  const depositStats = db.prepare(`
    SELECT
      IFNULL(SUM(amount), 0) as total_amount,
      COUNT(*) as count,
      IFNULL(SUM(refreshment_token), 0) as refreshment_total,
      SUM(CASE WHEN refreshment_token > 0 THEN 1 ELSE 0 END) as refreshment_count
    FROM deposits
    WHERE date(date_created) = @date AND is_cancelled = 0
  `).get({ date }) as { total_amount: number; count: number; refreshment_total: number; refreshment_count: number };

  const withdrawalStats = db.prepare(`
    SELECT
      IFNULL(SUM(amount), 0) as total_amount,
      COUNT(*) as count
    FROM withdrawals
    WHERE date(date_created) = @date AND is_cancelled = 0
  `).get({ date }) as { total_amount: number; count: number };

  return {
    totalDepositsAmount: depositStats.total_amount,
    depositCount: depositStats.count,
    totalWithdrawalsAmount: withdrawalStats.total_amount,
    withdrawalCount: withdrawalStats.count,
    netCollection: depositStats.total_amount - withdrawalStats.total_amount,
    refreshmentTokenAmount: depositStats.refreshment_total,
    refreshmentTokenCount: depositStats.refreshment_count ?? 0,
  };
}

