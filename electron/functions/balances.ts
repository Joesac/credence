import Database from 'better-sqlite3';

/**
 * Single source of truth for every derived money figure in the app.
 *
 * Nothing in here is stored. Every value is recomputed from the transaction
 * tables on each read so the numbers can never drift out of sync with the
 * underlying rows. Only non-cancelled rows participate.
 *
 * Business rules (agreed):
 *  - member availableBalance = deposits - withdrawals - payouts   (loans excluded)
 *  - member amountToReceive  = deposits - withdrawals - outstanding loans - payouts
 *    (the amount still owed to the member, so it drops to 0 once they are paid)
 *  - loan totalBorrowed      = SUM(principal + interest) of all non-cancelled loans
 *  - loan outstanding        = SUM(principal + interest - repayments) of loans still owed
 *  - pool available          = deposits - withdrawals - payouts   (loans excluded)
 *  - hasReceived             = at least one non-cancelled payout exists
 */
export interface MemberBalance {
  totalDeposits: number;
  totalWithdrawals: number;
  totalRepayments: number;
  /** Gross value (principal + interest) of every non-cancelled loan. */
  totalLoanBorrowed: number;
  /** What is still owed across non-cancelled loans (never negative). */
  totalLoanOutstanding: number;
  totalDistributed: number;
  availableBalance: number;
  amountToReceive: number;
  hasReceived: boolean;
  distributionId: string | null;
}

export interface PoolBalance {
  totalDeposits: number;
  totalWithdrawals: number;
  totalDistributed: number;
  netContributions: number;
}

/**
 * Rounds to two decimal places so float summation artifacts (e.g. 0.1 + 0.2)
 * never leak into comparisons or the UI.
 */
export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

const MEMBER_BALANCE_SQL = `
  SELECT
    (
      SELECT IFNULL(SUM(amount), 0)
      FROM deposits
      WHERE member_id = @member_id AND is_cancelled = 0
    ) AS totalDeposits,
    (
      SELECT IFNULL(SUM(amount), 0)
      FROM withdrawals
      WHERE member_id = @member_id AND is_cancelled = 0
    ) AS totalWithdrawals,
    (
      SELECT IFNULL(SUM(lr.amount), 0)
      FROM loan_repayments lr
      JOIN loans l ON l.id = lr.loan_id
      WHERE l.member_id = @member_id
        AND lr.is_cancelled = 0
        AND l.is_cancelled = 0
    ) AS totalRepayments,
    (
      SELECT IFNULL(SUM(l.amount + (l.amount * (l.interest_rate / 100))), 0)
      FROM loans l
      WHERE l.member_id = @member_id AND l.is_cancelled = 0
    ) AS totalLoanBorrowed,
    (
      SELECT IFNULL(SUM(outstanding), 0)
      FROM (
        SELECT
          (l.amount + (l.amount * (l.interest_rate / 100)) - IFNULL(r.total_repaid, 0)) AS outstanding
        FROM loans l
        LEFT JOIN (
          SELECT loan_id, SUM(amount) AS total_repaid
          FROM loan_repayments
          WHERE is_cancelled = 0
          GROUP BY loan_id
        ) r ON r.loan_id = l.id
        WHERE l.member_id = @member_id AND l.is_cancelled = 0
      ) AS loan_outstanding
      WHERE outstanding > 0
    ) AS totalLoanOutstanding,
    (
      SELECT IFNULL(SUM(amount), 0)
      FROM fund_distributions
      WHERE member_id = @member_id AND is_cancelled = 0
    ) AS totalDistributed,
    (
      SELECT id
      FROM fund_distributions
      WHERE member_id = @member_id AND is_cancelled = 0
      ORDER BY datetime(date_created) DESC, rowid DESC
      LIMIT 1
    ) AS distributionId
`;

const POOL_BALANCE_SQL = `
  SELECT
    (SELECT IFNULL(SUM(amount), 0) FROM deposits WHERE is_cancelled = 0) AS totalDeposits,
    (SELECT IFNULL(SUM(amount), 0) FROM withdrawals WHERE is_cancelled = 0) AS totalWithdrawals,
    (SELECT IFNULL(SUM(amount), 0) FROM fund_distributions WHERE is_cancelled = 0) AS totalDistributed
`;

/**
 * Derives every financial figure for a single member.
 */
export function getMemberBalance(
  db: Database.Database,
  memberId: string
): MemberBalance {
  const row = db.prepare(MEMBER_BALANCE_SQL).get({ member_id: memberId }) as
    | {
        totalDeposits: number;
        totalWithdrawals: number;
        totalRepayments: number;
        totalLoanBorrowed: number;
        totalLoanOutstanding: number;
        totalDistributed: number;
        distributionId: string | null;
      }
    | undefined;

  const totalDeposits = roundMoney(row?.totalDeposits ?? 0);
  const totalWithdrawals = roundMoney(row?.totalWithdrawals ?? 0);
  const totalRepayments = roundMoney(row?.totalRepayments ?? 0);
  const totalLoanBorrowed = roundMoney(row?.totalLoanBorrowed ?? 0);
  const totalLoanOutstanding = roundMoney(row?.totalLoanOutstanding ?? 0);
  const totalDistributed = roundMoney(row?.totalDistributed ?? 0);

  return {
    totalDeposits,
    totalWithdrawals,
    totalRepayments,
    totalLoanBorrowed,
    totalLoanOutstanding,
    totalDistributed,
    availableBalance: roundMoney(totalDeposits - totalWithdrawals - totalDistributed),
    amountToReceive: roundMoney(
      totalDeposits - totalWithdrawals - totalLoanOutstanding - totalDistributed
    ),
    hasReceived: row?.distributionId != null,
    distributionId: row?.distributionId ?? null,
  };
}

/**
 * Derives the global pool figures shared by the dashboard and Fund Distribution page.
 */
export function getPoolBalance(db: Database.Database): PoolBalance {
  const row = db.prepare(POOL_BALANCE_SQL).get() as
    | { totalDeposits: number; totalWithdrawals: number; totalDistributed: number }
    | undefined;

  const totalDeposits = roundMoney(row?.totalDeposits ?? 0);
  const totalWithdrawals = roundMoney(row?.totalWithdrawals ?? 0);
  const totalDistributed = roundMoney(row?.totalDistributed ?? 0);

  return {
    totalDeposits,
    totalWithdrawals,
    totalDistributed,
    netContributions: roundMoney(totalDeposits - totalWithdrawals - totalDistributed),
  };
}
