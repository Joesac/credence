import Database from 'better-sqlite3';
import { randomUUID } from 'crypto';
import { LOAN_BASE_COLUMNS } from '../constants';
import { createIpcError } from '../errors';
import { buildTransactionTimestamp } from './utils';
import { roundMoney } from './balances';
import { recordRevision } from './revisions';
import {
  ActiveLoanSummary,
  CreateLoanPayload,
  UpdateLoanPayload,
  DeleteLoanPayload,
  LoanQueryOptions,
  PaginatedResponse,
  DbLoanRow,
  SanitizedLoan,
  CreateLoanRepaymentPayload,
  UpdateLoanRepaymentPayload,
  DeleteLoanRepaymentPayload,
  DbLoanRepaymentRow,
  SanitizedLoanRepayment,
  PaginationRequest,
} from '../types';

type LoanRowWithAggregates = DbLoanRow & { total_repaid?: number };

function sanitizeLoan(row: LoanRowWithAggregates): SanitizedLoan {
  const totalRepaid = row.total_repaid ?? 0;
  const computedInterestAmount = row.amount * (row.interest_rate / 100);
  const outstandingBalance = row.amount + computedInterestAmount - totalRepaid;
  return {
    ...row,
    computedInterestAmount,
    outstandingBalance,
    totalRepaid,
  };
}

/**
 * Aggregates every uncancelled loan for a member to detect open balances.
 */
function resolveOutstandingLoans(db: Database.Database, memberId: string) {
  const activeLoanStmt = db.prepare(`
    SELECT loans.id,
       loans.amount,
       loans.interest_rate,
       IFNULL(sumRepayments.total_repaid, 0) AS total_repaid
    FROM loans
    LEFT JOIN (
        SELECT loan_id, SUM(amount) AS total_repaid
        FROM loan_repayments
        WHERE is_cancelled = 0
        GROUP BY loan_id
    ) AS sumRepayments ON sumRepayments.loan_id = loans.id
    WHERE loans.member_id = @member_id
    AND loans.is_cancelled = 0;
  `);

  const openLoans = activeLoanStmt.all({ member_id: memberId }) as LoanRowWithAggregates[];
  const outstandingAmounts = openLoans.map((loan) => {
    const computedInterestAmount = loan.amount * (loan.interest_rate / 100);
    return loan.amount + computedInterestAmount - (loan.total_repaid ?? 0);
  }).filter((balance) => balance > 0);

  const totalOutstanding = outstandingAmounts.reduce((sum, balance) => sum + balance, 0);
  return {
    hasOutstandingBalance: outstandingAmounts.length > 0,
    totalOutstanding,
  };
}

type LoanRepaymentRowWithRelations = DbLoanRepaymentRow & Partial<{
  receiver_fullname: string | null;
  receiver_username: string | null;
  loan_amount: number;
  loan_member_id: string;
  loan_member_name: string | null;
  loan_issuer_id: string;
  loan_issuer_name: string | null;
}>;

function sanitizeLoanRepayment(row: LoanRepaymentRowWithRelations): SanitizedLoanRepayment {
  const receiver = row.receiver_fullname
    ? { id: row.receiver_id, fullname: row.receiver_fullname, username: row.receiver_username ?? null }
    : null;

  const loan = row.loan_amount !== undefined && row.loan_amount !== null
    ? {
        id: row.loan_id,
        amount: row.loan_amount,
        member_id: row.loan_member_id ?? '',
        member_name: row.loan_member_name ?? null,
        issuer_id: row.loan_issuer_id ?? '',
        issuer_name: row.loan_issuer_name ?? null,
      }
    : null;

  return {
    id: row.id,
    loan_id: row.loan_id,
    receiver_id: row.receiver_id,
    amount: row.amount,
    notes: row.notes,
    is_cancelled: row.is_cancelled,
    date_created: row.date_created,
    is_synced: row.is_synced,
    receiver,
    loan,
  };
}

function fetchLoanRepaymentById(db: Database.Database, id: string) {
  const stmt = db.prepare(`
    SELECT id,
      loan_id,
      receiver_id,
      amount,
      notes,
      is_cancelled,
      date_created,
      is_synced
    FROM loan_repayments
    WHERE id = @id
    LIMIT 1
  `);
  const record = stmt.get({ id }) as DbLoanRepaymentRow | undefined;
  return record ? sanitizeLoanRepayment(record) : null;
}

function assertLoanIsActive(db: Database.Database, loanId: string) {
  const stmt = db.prepare(`
    SELECT id, is_cancelled
    FROM loans
    WHERE id = @id
    LIMIT 1
  `);
  const loan = stmt.get({ id: loanId }) as { id: string; is_cancelled: number } | undefined;
  if (!loan) {
    throw createIpcError('LOAN_NOT_FOUND', 'The selected loan could not be found.');
  }
  if (loan.is_cancelled !== 0) {
    throw createIpcError('LOAN_CANCELLED', 'Repayments cannot be recorded for cancelled loans.');
  }
}

export function createLoan(db: Database.Database, payload: CreateLoanPayload) {
  const tx = db.transaction(() => {
    const { hasOutstandingBalance, totalOutstanding } = resolveOutstandingLoans(db, payload.memberId);
    if (hasOutstandingBalance) {
      throw createIpcError(
        'HAS_EXISTING_LOAN',
        `Member already has an active loan balance of ${totalOutstanding.toFixed(2)}.`
      );
    }

    const id = randomUUID();
    const timestamp = buildTransactionTimestamp(payload.date);
    const stmt = db.prepare(`
      INSERT INTO loans (id, member_id, issuer_id, amount, interest_rate, repayment_frequency, due_date, notes, date_created, date_updated)
      VALUES (@id, @member_id, @issuer_id, @amount, @interest_rate, @repayment_frequency, @due_date, @notes, @date_created, @date_updated)
    `);

    stmt.run({
      id,
      member_id: payload.memberId,
      issuer_id: payload.issuerId,
      amount: payload.amount,
      interest_rate: payload.interestRate,
      repayment_frequency: payload.repaymentFrequency,
      due_date: payload.dueDate,
      notes: payload.notes ?? null,
      date_created: timestamp,
      date_updated: timestamp,
    });

    const after = fetchLoanById(db, id);
    recordRevision(db, {
      entityType: 'loan',
      entityId: id,
      action: 'create',
      actorId: payload.issuerId,
      after,
    });

    return after;
  });

  return tx();
}

export function updateLoan(db: Database.Database, payload: UpdateLoanPayload) {
  const tx = db.transaction(() => {
    const before = fetchLoanById(db, payload.id);
    if (!before) {
      return null;
    }

    if (payload.memberId !== undefined && payload.memberId !== before.member_id) {
      throw createIpcError(
        'IMMUTABLE_TRANSACTION',
        'Loan member cannot be changed. Cancel this loan and record a new one.'
      );
    }
    if (payload.amount !== undefined && payload.amount !== before.amount) {
      throw createIpcError(
        'IMMUTABLE_TRANSACTION',
        'Loan amount cannot be changed. Cancel this loan and record a new one.'
      );
    }
    if (payload.interestRate !== undefined && payload.interestRate !== before.interest_rate) {
      throw createIpcError(
        'IMMUTABLE_TRANSACTION',
        'Loan interest rate cannot be changed. Cancel this loan and record a new one.'
      );
    }

    const fields: string[] = [];
    const params: Record<string, unknown> = { id: payload.id };

    if (payload.issuerId !== undefined) {
        fields.push('issuer_id = @issuer_id');
        params.issuer_id = payload.issuerId;
    }

    if (payload.repaymentFrequency !== undefined) {
        fields.push('repayment_frequency = @repayment_frequency');
        params.repayment_frequency = payload.repaymentFrequency;
    }

    if (payload.dueDate !== undefined) {
        fields.push('due_date = @due_date');
        params.due_date = payload.dueDate;
    }

    if (payload.notes !== undefined) {
        fields.push('notes = @notes');
        params.notes = payload.notes ?? null;
    }

    if (!fields.length) {
        return before;
    }

    const stmt = db.prepare(`
    UPDATE loans
    SET ${fields.join(', ')}, is_synced = 0, date_updated = datetime('now')
    WHERE id = @id AND is_cancelled = 0
  `);
    const result = stmt.run(params);
    if (result.changes === 0) {
        return null;
    }

    const after = fetchLoanById(db, payload.id);
    recordRevision(db, {
      entityType: 'loan',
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

export function deleteLoan(db: Database.Database, payload: DeleteLoanPayload) {
  const tx = db.transaction(() => {
    const before = fetchLoanById(db, payload.id);
    if (!before) {
      return { success: false } as const;
    }

    const result = db.prepare(`
    UPDATE loans
    SET is_cancelled = 1, is_synced = 0
    WHERE id = @id AND is_cancelled = 0
  `).run({ id: payload.id });

    if (result.changes === 0) {
      return { success: false } as const;
    }

    recordRevision(db, {
      entityType: 'loan',
      entityId: payload.id,
      action: 'cancel',
      actorId: payload.actorId,
      before,
      after: fetchLoanById(db, payload.id),
    });

    return { success: true } as const;
  });

  return tx();
}

export function fetchLoanById(db: Database.Database, id: string) {
    const stmt = db.prepare(`
    SELECT ${LOAN_BASE_COLUMNS},
      members.fullname AS member_name,
      members.account_number AS member_account_number,
      users.fullname AS issuer_name,
      users.username AS issuer_username
    FROM loans
    LEFT JOIN members ON members.id = loans.member_id
    LEFT JOIN users ON users.id = loans.issuer_id
    WHERE loans.id = @id
    LIMIT 1
  `);
    const record = stmt.get({ id }) as (LoanRowWithAggregates & {
        member_name: string | null;
        member_account_number: string | null;
        issuer_name: string | null;
        issuer_username: string | null;
    }) | undefined;
    if (!record) {
        return null;
    }

    const repaymentsStmt = db.prepare(`
    SELECT IFNULL(SUM(amount), 0) as total_repaid
    FROM loan_repayments
    WHERE loan_id = @loan_id AND is_cancelled = 0
  `);
    const repayments = repaymentsStmt.get({ loan_id: record.id }) as { total_repaid: number } | undefined;
    const sanitized = sanitizeLoan({ ...record, total_repaid: repayments?.total_repaid ?? 0 });
    return {
        ...sanitized,
        member: record.member_name
            ? {
                id: sanitized.member_id,
                fullname: record.member_name,
                accountNumber: record.member_account_number,
            }
            : null,
        issuer: record.issuer_name
            ? {
                id: sanitized.issuer_id,
                fullname: record.issuer_name,
                username: record.issuer_username,
            }
            : null,
    };
}

function buildLoanFilters(options: LoanQueryOptions) {
    const filters: string[] = [];
    const params: Record<string, unknown> = {};

    if (!options.includeCancelled) {
        filters.push('loans.is_cancelled = 0');
    }

    if (options.memberId) {
        filters.push('loans.member_id = @member_id');
        params.member_id = options.memberId;
    }

    if (options.issuerId) {
        filters.push('loans.issuer_id = @issuer_id');
        params.issuer_id = options.issuerId;
    }

    const whereClause = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    return { whereClause, params } as const;
}

/**
 * Every non-cancelled loan that still owes money (principal + interest minus
 * non-cancelled repayments). Shared by the dashboard counter and the Active
 * Loans modal so the two always agree.
 */
export function fetchActiveLoans(db: Database.Database): ActiveLoanSummary[] {
  const rows = db.prepare(`
    SELECT
      l.id,
      l.member_id,
      m.fullname AS member_name,
      m.account_number,
      l.amount,
      l.interest_rate,
      l.date_created,
      l.due_date,
      IFNULL(r.total_repaid, 0) AS total_repaid
    FROM loans l
    LEFT JOIN members m ON m.id = l.member_id
    LEFT JOIN (
      SELECT loan_id, SUM(amount) AS total_repaid
      FROM loan_repayments
      WHERE is_cancelled = 0
      GROUP BY loan_id
    ) r ON r.loan_id = l.id
    WHERE l.is_cancelled = 0
    ORDER BY m.fullname COLLATE NOCASE ASC, datetime(l.due_date) ASC
  `).all() as {
    id: string;
    member_id: string;
    member_name: string | null;
    account_number: string | null;
    amount: number;
    interest_rate: number;
    date_created: string;
    due_date: string;
    total_repaid: number;
  }[];

  return rows
    .map((row) => {
      const totalDue = row.amount + row.amount * (row.interest_rate / 100);
      return {
        loanId: row.id,
        memberId: row.member_id,
        memberName: row.member_name ?? 'Unknown member',
        accountNumber: row.account_number ?? null,
        principal: roundMoney(row.amount),
        interestRate: row.interest_rate,
        totalDue: roundMoney(totalDue),
        totalRepaid: roundMoney(row.total_repaid),
        outstanding: roundMoney(totalDue - row.total_repaid),
        dateCreated: row.date_created,
        dueDate: row.due_date,
      };
    })
    .filter((loan) => loan.outstanding > 0.005);
}

export function fetchLoans(
    db: Database.Database,
    options: LoanQueryOptions
): PaginatedResponse<SanitizedLoan> {
    const page = Math.max(1, Math.floor(options.page ?? 1));
    const pageSize = Math.max(1, Math.floor(options.pageSize ?? 10));
    const offset = (page - 1) * pageSize;
    const { whereClause, params } = buildLoanFilters(options);

    const countStmt = db.prepare(`
    SELECT COUNT(*) as total
    FROM loans
    ${whereClause}
  `);
    const totalRecords = (countStmt.get(params) as { total: number }).total;

    const listStmt = db.prepare(`
    SELECT ${LOAN_BASE_COLUMNS},
      IFNULL(sumRepayments.total_repaid, 0) as total_repaid
    FROM loans
    LEFT JOIN (
      SELECT loan_id, SUM(amount) as total_repaid
      FROM loan_repayments
      WHERE is_cancelled = 0
      GROUP BY loan_id
    ) AS sumRepayments ON sumRepayments.loan_id = loans.id
    ${whereClause}
    ORDER BY datetime(loans.date_created) DESC
    LIMIT @limit OFFSET @offset
  `);

    const rows = listStmt
        .all({ ...params, limit: pageSize, offset })
        .map((row) => sanitizeLoan(row as LoanRowWithAggregates));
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

export function fetchLoansByMember(
    db: Database.Database,
    memberId: string,
    options: Omit<LoanQueryOptions, 'memberId'>
) {
    return fetchLoans(db, { ...options, memberId });
}

export function fetchLoansByIssuer(
    db: Database.Database,
    issuerId: string,
    options: Omit<LoanQueryOptions, 'issuerId'>
) {
    return fetchLoans(db, { ...options, issuerId });
}

export function fetchLoanRepaymentsByLoanId(
  db: Database.Database,
  loanId: string,
  options: PaginationRequest
): PaginatedResponse<SanitizedLoanRepayment> {
  const page = Math.max(1, Math.floor(options.page ?? 1));
  const pageSize = Math.max(1, Math.floor(options.pageSize ?? 10));
  const offset = (page - 1) * pageSize;

  const countStmt = db.prepare(`
    SELECT COUNT(*) as total
    FROM loan_repayments
    WHERE loan_id = @loan_id
  `);
  const totalRecords = (countStmt.get({ loan_id: loanId }) as { total: number }).total;

  const listStmt = db.prepare(`
    SELECT
      loan_repayments.id,
      loan_repayments.loan_id,
      loan_repayments.receiver_id,
      loan_repayments.amount,
      loan_repayments.notes,
      loan_repayments.is_cancelled,
      loan_repayments.date_created,
      loan_repayments.is_synced,
      users.fullname AS receiver_fullname,
      users.username AS receiver_username,
      loans.amount AS loan_amount,
      loans.member_id AS loan_member_id,
      members.fullname AS loan_member_name,
      loans.issuer_id AS loan_issuer_id,
      loan_issuer.fullname AS loan_issuer_name
    FROM loan_repayments
    LEFT JOIN users ON users.id = loan_repayments.receiver_id
    LEFT JOIN loans ON loans.id = loan_repayments.loan_id
    LEFT JOIN members ON members.id = loans.member_id
    LEFT JOIN users AS loan_issuer ON loan_issuer.id = loans.issuer_id
    WHERE loan_repayments.loan_id = @loan_id
    ORDER BY datetime(loan_repayments.date_created) DESC
    LIMIT @limit OFFSET @offset
  `);

  const data = listStmt
    .all({ loan_id: loanId, limit: pageSize, offset })
    .map(row => sanitizeLoanRepayment(row as LoanRepaymentRowWithRelations));

  return {
    data,
    pagination: {
      page,
      pageSize,
      totalRecords,
      totalPages: Math.max(1, Math.ceil(totalRecords / pageSize)),
    },
  };
}

export function createLoanRepayment(db: Database.Database, payload: CreateLoanRepaymentPayload) {
  const tx = db.transaction(() => {
    if (payload.amount <= 0) {
      throw createIpcError('INVALID_REPAYMENT_AMOUNT', 'Repayment amount must be greater than zero.');
    }

    assertLoanIsActive(db, payload.loanId);

    const id = randomUUID();
    const timestamp = buildTransactionTimestamp(payload.date);
    const stmt = db.prepare(`
      INSERT INTO loan_repayments (id, loan_id, receiver_id, amount, notes, date_created)
      VALUES (@id, @loan_id, @receiver_id, @amount, @notes, @date_created)
    `);

    stmt.run({
      id,
      loan_id: payload.loanId,
      receiver_id: payload.receiverId,
      amount: payload.amount,
      notes: payload.notes ?? null,
      date_created: timestamp,
    });

    const after = fetchLoanRepaymentById(db, id);
    recordRevision(db, {
      entityType: 'loan_repayment',
      entityId: id,
      action: 'create',
      actorId: payload.receiverId,
      after,
    });

    return after;
  });

  return tx();
}

export function updateLoanRepayment(db: Database.Database, payload: UpdateLoanRepaymentPayload) {
  const tx = db.transaction(() => {
    const before = fetchLoanRepaymentById(db, payload.id);
    if (!before) {
      return null;
    }

    if (payload.amount !== undefined && payload.amount !== before.amount) {
      throw createIpcError(
        'IMMUTABLE_TRANSACTION',
        'Repayment amount cannot be changed. Cancel this repayment and record a new one.'
      );
    }

    const fields: string[] = [];
    const params: Record<string, unknown> = { id: payload.id };

    if (payload.notes !== undefined) {
      fields.push('notes = @notes');
      params.notes = payload.notes ?? null;
    }

    if (payload.isCancelled !== undefined) {
      fields.push('is_cancelled = @is_cancelled');
      params.is_cancelled = payload.isCancelled ? 1 : 0;
    }

    if (!fields.length) {
      return before;
    }

    const stmt = db.prepare(`
      UPDATE loan_repayments
      SET ${fields.join(', ')}, is_synced = 0
      WHERE id = @id
    `);
    const result = stmt.run(params);
    if (result.changes === 0) {
      return null;
    }

    const after = fetchLoanRepaymentById(db, payload.id);
    recordRevision(db, {
      entityType: 'loan_repayment',
      entityId: payload.id,
      action: payload.isCancelled ? 'cancel' : 'update',
      actorId: payload.actorId,
      before,
      after,
    });

    return after;
  });

  return tx();
}

export function deleteLoanRepayment(db: Database.Database, payload: DeleteLoanRepaymentPayload) {
  const tx = db.transaction(() => {
    const before = fetchLoanRepaymentById(db, payload.id);
    if (!before) {
      return { success: false } as const;
    }

    const result = db.prepare(`
    UPDATE loan_repayments
    SET is_cancelled = 1, is_synced = 0
    WHERE id = @id AND is_cancelled = 0
  `).run({ id: payload.id });

    if (result.changes === 0) {
      return { success: false } as const;
    }

    recordRevision(db, {
      entityType: 'loan_repayment',
      entityId: payload.id,
      action: 'cancel',
      actorId: payload.actorId,
      before,
      after: fetchLoanRepaymentById(db, payload.id),
    });

    return { success: true } as const;
  });

  return tx();
}
