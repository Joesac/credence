import Database from 'better-sqlite3';
import { randomUUID } from 'crypto';
import { createIpcError } from '../errors';
import { buildTransactionTimestamp } from './utils';
import { getMemberBalance, getPoolBalance, roundMoney } from './balances';
import { recordRevision } from './revisions';
import {
  CreateFundDistributionPayload,
  FundDistributionMemberStatsPayload,
  FundDistributionRecipient,
  FundDistributionRecipientsResult,
  FundDistributionStats,
  GlobalFundDistributionStats,
  VoidFundDistributionPayload,
} from '../types';

interface FundDistributionRow {
  id: string;
  member_id: string;
  giver_id: string;
  amount: number;
  date_received: string;
  notes: string | null;
  is_cancelled: number;
  date_created: string;
  date_updated: string;
  is_synced: number;
}

function fetchFundDistributionById(
  db: Database.Database,
  id: string
): FundDistributionRow | null {
  const row = db.prepare(`
    SELECT id, member_id, giver_id, amount, date_received, notes,
           is_cancelled, date_created, date_updated, is_synced
    FROM fund_distributions
    WHERE id = @id
    LIMIT 1
  `).get({ id }) as FundDistributionRow | undefined;

  return row ?? null;
}

/**
 * Records a payout. The insert and its revision are atomic, and the payout now
 * participates in the derived member balance and global pool.
 */
export function createFundDistribution(
  db: Database.Database,
  payload: CreateFundDistributionPayload
): { success: boolean } {
  const tx = db.transaction(() => {
    const { memberId, giverId, amount, notes } = payload;

    if (!memberId || !giverId || !Number.isFinite(amount) || amount <= 0) {
      throw createIpcError('INVALID_PAYLOAD', 'A valid member, giver, and amount are required.');
    }

    const balance = getMemberBalance(db, memberId);

    if (balance.hasReceived) {
      throw createIpcError('ALREADY_RECEIVED', 'This member has already received a fund distribution.');
    }

    // Tolerance absorbs float noise while still blocking over-payment.
    if (amount > balance.amountToReceive + 0.01) {
      throw createIpcError(
        'EXCESS_PAYOUT',
        'The payout amount exceeds what this member is owed.'
      );
    }

    const id = randomUUID();
    const dateReceived =
      payload.dateReceived ?? buildTransactionTimestamp(new Date().toLocaleDateString('en-CA'));

    db.prepare(`
      INSERT INTO fund_distributions (
        id,
        member_id,
        giver_id,
        amount,
        date_received,
        notes,
        is_cancelled,
        date_created,
        date_updated,
        is_synced
      )
      VALUES (
        @id,
        @member_id,
        @giver_id,
        @amount,
        @date_received,
        @notes,
        0,
        datetime('now'),
        datetime('now'),
        0
      )
    `).run({
      id,
      member_id: memberId,
      giver_id: giverId,
      amount,
      date_received: dateReceived,
      notes: notes ?? null,
    });

    recordRevision(db, {
      entityType: 'fund_distribution',
      entityId: id,
      action: 'create',
      actorId: giverId,
      after: fetchFundDistributionById(db, id),
    });

    return { success: true };
  });

  return tx();
}

/**
 * Void a payout. Soft-deletes the row so the member can be paid again and the
 * pool/member balances recompute automatically.
 */
export function voidFundDistribution(
  db: Database.Database,
  payload: VoidFundDistributionPayload
): { success: boolean } {
  if (!payload?.id || !payload?.actorId) {
    throw createIpcError('INVALID_PAYLOAD', 'A payout id and actor are required.');
  }

  const tx = db.transaction(() => {
    const before = fetchFundDistributionById(db, payload.id);

    if (!before) {
      throw createIpcError('NOT_FOUND', 'The fund distribution could not be found.');
    }

    if (before.is_cancelled !== 0) {
      throw createIpcError('ALREADY_VOIDED', 'This fund distribution has already been voided.');
    }

    db.prepare(`
      UPDATE fund_distributions
      SET is_cancelled = 1, is_synced = 0, date_updated = datetime('now')
      WHERE id = @id AND is_cancelled = 0
    `).run({ id: payload.id });

    recordRevision(db, {
      entityType: 'fund_distribution',
      entityId: payload.id,
      action: 'void',
      actorId: payload.actorId,
      before,
      after: fetchFundDistributionById(db, payload.id),
    });

    return { success: true };
  });

  return tx();
}

export function getFundDistributionStats(
  db: Database.Database,
  payload: FundDistributionMemberStatsPayload
): FundDistributionStats {
  const { memberId } = payload;

  if (!memberId) {
    throw createIpcError('INVALID_PAYLOAD', 'Member id is required.');
  }

  const balance = getMemberBalance(db, memberId);

  return {
    totalDeposits: balance.totalDeposits,
    totalWithdrawals: balance.totalWithdrawals,
    totalLoanBorrowed: balance.totalLoanBorrowed,
    totalRepayments: balance.totalRepayments,
    amountRemaining: balance.totalLoanOutstanding,
    amountToReceive: balance.amountToReceive,
    hasReceived: balance.hasReceived,
    distributionId: balance.distributionId,
  };
}

export function getGlobalFundDistributionStats(
  db: Database.Database
): GlobalFundDistributionStats {
  const pool = getPoolBalance(db);

  return {
    totalDeposits: pool.totalDeposits,
    totalWithdrawals: pool.totalWithdrawals,
    totalPayouts: pool.totalDistributed,
    netContributions: pool.netContributions,
  };
}

/**
 * Lists every member with an active (non-voided) payout. Voided payouts are
 * excluded because their money returned to the pool, which keeps this list and
 * the Total Payouts figure on the Fund Distribution page in agreement.
 */
export function fetchFundDistributionRecipients(
  db: Database.Database
): FundDistributionRecipientsResult {
  const rows = db.prepare(`
    SELECT
      fd.id,
      fd.member_id,
      m.fullname AS member_name,
      m.account_number,
      fd.amount,
      fd.date_received,
      fd.date_created,
      fd.notes,
      u.fullname AS giver_name
    FROM fund_distributions fd
    LEFT JOIN members m ON m.id = fd.member_id
    LEFT JOIN users u ON u.id = fd.giver_id
    WHERE fd.is_cancelled = 0
    ORDER BY datetime(fd.date_received) DESC, datetime(fd.date_created) DESC
  `).all() as {
    id: string;
    member_id: string;
    member_name: string | null;
    account_number: string | null;
    amount: number;
    date_received: string;
    date_created: string;
    notes: string | null;
    giver_name: string | null;
  }[];

  const recipients = rows.map((row) => ({
    id: row.id,
    memberId: row.member_id,
    memberName: row.member_name ?? 'Unknown member',
    accountNumber: row.account_number ?? null,
    amount: roundMoney(row.amount),
    dateReceived: row.date_received,
    dateCreated: row.date_created,
    giverName: row.giver_name ?? null,
    notes: row.notes ?? null,
  }));

  const pendingCount = (db.prepare(`
    SELECT COUNT(*) AS count
    FROM members m
    WHERE m.is_deleted = 0
      AND m.is_disabled = 0
      AND NOT EXISTS (
        SELECT 1
        FROM fund_distributions fd
        WHERE fd.member_id = m.id AND fd.is_cancelled = 0
      )
  `).get() as { count: number }).count;

  return { recipients, pendingCount };
}
