import { Hono } from 'hono';
import { z } from 'zod';
import { eq, and, desc, gte, sql } from 'drizzle-orm';
import { db } from '../../db';
import {
  members,
  users,
  deposits,
  withdrawals,
  loans,
  loan_repayments,
  fund_distributions,
  notifications,
  member_notification_prefs,
} from '../../db/schema';
import { requireMember, getMemberId, type MemberVariables } from '../middleware/member-auth';
import { verifyPassword, hashPassword } from '../utils/password';
import { toApiPrefs, toDbPrefs } from '../utils/notification-prefs';

const router = new Hono<{ Variables: MemberVariables }>();

// All member routes require JWT auth
router.use(requireMember);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function toNumber(value: unknown): number {
  return typeof value === 'string' ? parseFloat(value) : (value as number) ?? 0;
}

// ---------------------------------------------------------------------------
// GET /api/members/me — Profile
// ---------------------------------------------------------------------------

router.get('/members/me', async (c) => {
  const memberId = getMemberId(c);

  const [member] = await db
    .select({
      id: members.id,
      fullname: members.fullname,
      account_number: members.account_number,
      telephoneNumber: members.telephoneNumber,
      location: members.location,
      date_created: members.date_created,
      date_updated: members.date_updated,
      is_disabled: members.is_disabled,
      must_change_password: members.must_change_password,
    })
    .from(members)
    .where(and(eq(members.id, memberId), eq(members.is_deleted, false)));

  if (!member) {
    return c.json({ code: 'NOT_FOUND', message: 'Member not found.' }, 404);
  }

  return c.json(member);
});

// ---------------------------------------------------------------------------
// GET /api/members/me/dashboard — Summary + recent activities
// ---------------------------------------------------------------------------

router.get('/members/me/dashboard', async (c) => {
  const memberId = getMemberId(c);

  // Financial summary via aggregate queries
  const [depositAgg] = await db
    .select({
      total: sql<string>`COALESCE(SUM(${deposits.amount}), 0)`,
      tokens: sql<string>`COALESCE(SUM(${deposits.refreshment_token}), 0)`,
    })
    .from(deposits)
    .where(and(eq(deposits.member_id, memberId), eq(deposits.is_cancelled, false)));

  const [withdrawalAgg] = await db
    .select({ total: sql<string>`COALESCE(SUM(${withdrawals.amount}), 0)` })
    .from(withdrawals)
    .where(and(eq(withdrawals.member_id, memberId), eq(withdrawals.is_cancelled, false)));

  // Payouts (fund distributions) are money already handed to the member, so
  // they reduce the available balance exactly like a withdrawal. This mirrors
  // the desktop's getMemberBalance() rule: deposits - withdrawals - payouts.
  const [payoutAgg] = await db
    .select({ total: sql<string>`COALESCE(SUM(${fund_distributions.amount}), 0)` })
    .from(fund_distributions)
    .where(
      and(
        eq(fund_distributions.member_id, memberId),
        eq(fund_distributions.is_cancelled, false),
      ),
    );

  const loanRows = await db
    .select({
      total_due: sql<string>`${loans.amount} + (${loans.amount} * ${loans.interest_rate} / 100)`,
      total_repaid: sql<string>`COALESCE(SUM(${loan_repayments.amount}), 0)`,
    })
    .from(loans)
    .leftJoin(
      loan_repayments,
      and(eq(loan_repayments.loan_id, loans.id), eq(loan_repayments.is_cancelled, false)),
    )
    .where(and(eq(loans.member_id, memberId), eq(loans.is_cancelled, false)))
    .groupBy(loans.id);

  // A loan stops being active once repayments cover principal + interest.
  const activeLoans = loanRows
    .map((row) => toNumber(row.total_due) - toNumber(row.total_repaid))
    .filter((outstanding) => outstanding > 0.005);
  const totalOutstanding = activeLoans.reduce((sum, value) => sum + value, 0);

  const totalDeposits = toNumber(depositAgg?.total);
  const totalWithdrawals = toNumber(withdrawalAgg?.total);
  const totalDistributed = toNumber(payoutAgg?.total);

  // Recent activities — union of deposits, withdrawals, loans, repayments
  const recentDeposits = await db
    .select({
      id: deposits.id,
      type: sql<'deposit'>`'deposit'`,
      amount: deposits.amount,
      date: deposits.date_created,
      status: sql<string>`'completed'`,
    })
    .from(deposits)
    .where(and(eq(deposits.member_id, memberId), eq(deposits.is_cancelled, false)))
    .orderBy(desc(deposits.date_created))
    .limit(5);

  const recentWithdrawals = await db
    .select({
      id: withdrawals.id,
      type: sql<'withdrawal'>`'withdrawal'`,
      amount: withdrawals.amount,
      date: withdrawals.date_created,
      status: sql<string>`'completed'`,
    })
    .from(withdrawals)
    .where(and(eq(withdrawals.member_id, memberId), eq(withdrawals.is_cancelled, false)))
    .orderBy(desc(withdrawals.date_created))
    .limit(5);

  const recentLoans = await db
    .select({
      id: loans.id,
      type: sql<'loan'>`'loan'`,
      amount: loans.amount,
      date: loans.date_created,
      status: sql<string>`CASE WHEN ${loans.is_cancelled} THEN 'cancelled' ELSE 'active' END`,
    })
    .from(loans)
    .where(eq(loans.member_id, memberId))
    .orderBy(desc(loans.date_created))
    .limit(5);

  const recentRepayments = await db
    .select({
      id: loan_repayments.id,
      type: sql<'repayment'>`'repayment'`,
      amount: loan_repayments.amount,
      date: loan_repayments.date_created,
      status: sql<string>`'completed'`,
    })
    .from(loan_repayments)
    .innerJoin(loans, eq(loans.id, loan_repayments.loan_id))
    .where(and(eq(loans.member_id, memberId), eq(loan_repayments.is_cancelled, false)))
    .orderBy(desc(loan_repayments.date_created))
    .limit(5);

  const allActivities = [...recentDeposits, ...recentWithdrawals, ...recentLoans, ...recentRepayments]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 10)
    .map((a) => ({
      ...a,
      member_name: '',
      amount: toNumber(a.amount),
    }));

  return c.json({
    summary: {
      totalDeposits,
      totalWithdrawals,
      totalDistributed,
      availableBalance: totalDeposits - totalWithdrawals - totalDistributed,
      activeLoansCount: activeLoans.length,
      totalOutstanding: Math.max(0, totalOutstanding),
      totalRefreshmentTokens: toNumber(depositAgg?.tokens),
    },
    recentActivities: allActivities,
  });
});

// ---------------------------------------------------------------------------
// Pagination helper
// ---------------------------------------------------------------------------

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  offset: z.coerce.number().int().min(0).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  startDate: z.string().datetime().optional(),
});

// ---------------------------------------------------------------------------
// GET /api/members/me/deposits — Paginated deposit history
// ---------------------------------------------------------------------------

router.get('/members/me/deposits', async (c) => {
  const memberId = getMemberId(c);
  const { page, offset: requestedOffset, limit, startDate } = paginationSchema.parse(c.req.query());
  const offset = requestedOffset ?? (page - 1) * limit;
  const filters = [
    eq(deposits.member_id, memberId),
    eq(deposits.is_cancelled, false),
    ...(startDate ? [gte(deposits.date_created, new Date(startDate))] : []),
  ];

  const [countResult] = await db
    .select({ total: sql<number>`CAST(COUNT(*) AS UNSIGNED)` })
    .from(deposits)
    .where(and(...filters));

  const rows = await db
    .select({
      id: deposits.id,
      transaction_id: deposits.transaction_id,
      member_id: deposits.member_id,
      member_name: members.fullname,
      received_by: deposits.received_by,
      received_by_name: users.fullname,
      payment_method: deposits.payment_method,
      amount: deposits.amount,
      refreshment_token: deposits.refreshment_token,
      notes: deposits.notes,
      is_cancelled: deposits.is_cancelled,
      date_created: deposits.date_created,
      date_updated: deposits.date_updated,
    })
    .from(deposits)
    .leftJoin(members, eq(members.id, deposits.member_id))
    .leftJoin(users, eq(users.id, deposits.received_by))
    .where(and(...filters))
    .orderBy(desc(deposits.date_created))
    .limit(limit)
    .offset(offset);

  const total = countResult?.total ?? 0;

  return c.json({
    data: rows.map((r) => ({
      ...r,
      amount: toNumber(r.amount),
    })),
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    hasMore: offset + rows.length < total,
    nextOffset: offset + rows.length,
  });
});

// ---------------------------------------------------------------------------
// GET /api/members/me/withdrawals — Paginated withdrawal history
// ---------------------------------------------------------------------------

router.get('/members/me/withdrawals', async (c) => {
  const memberId = getMemberId(c);
  const { page, offset: requestedOffset, limit, startDate } = paginationSchema.parse(c.req.query());
  const offset = requestedOffset ?? (page - 1) * limit;
  const filters = [
    eq(withdrawals.member_id, memberId),
    eq(withdrawals.is_cancelled, false),
    ...(startDate ? [gte(withdrawals.date_created, new Date(startDate))] : []),
  ];

  const [countResult] = await db
    .select({ total: sql<number>`CAST(COUNT(*) AS UNSIGNED)` })
    .from(withdrawals)
    .where(and(...filters));

  const rows = await db
    .select({
      id: withdrawals.id,
      transaction_id: withdrawals.transaction_id,
      member_id: withdrawals.member_id,
      member_name: members.fullname,
      issuer_id: withdrawals.issuer_id,
      issuer_name: users.fullname,
      amount: withdrawals.amount,
      notes: withdrawals.notes,
      is_cancelled: withdrawals.is_cancelled,
      date_created: withdrawals.date_created,
      date_updated: withdrawals.date_updated,
    })
    .from(withdrawals)
    .leftJoin(members, eq(members.id, withdrawals.member_id))
    .leftJoin(users, eq(users.id, withdrawals.issuer_id))
    .where(and(...filters))
    .orderBy(desc(withdrawals.date_created))
    .limit(limit)
    .offset(offset);

  const total = countResult?.total ?? 0;

  return c.json({
    data: rows.map((r) => ({
      ...r,
      amount: toNumber(r.amount),
    })),
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    hasMore: offset + rows.length < total,
    nextOffset: offset + rows.length,
  });
});

// ---------------------------------------------------------------------------
// GET /api/members/me/deposits/:id — Deposit detail
// ---------------------------------------------------------------------------

router.get('/members/me/deposits/:id', async (c) => {
  const memberId = getMemberId(c);
  const depositId = c.req.param('id');

  const [row] = await db
    .select({
      id: deposits.id,
      transaction_id: deposits.transaction_id,
      member_id: deposits.member_id,
      member_name: members.fullname,
      received_by: deposits.received_by,
      received_by_name: users.fullname,
      payment_method: deposits.payment_method,
      amount: deposits.amount,
      refreshment_token: deposits.refreshment_token,
      notes: deposits.notes,
      is_cancelled: deposits.is_cancelled,
      date_created: deposits.date_created,
      date_updated: deposits.date_updated,
    })
    .from(deposits)
    .leftJoin(members, eq(members.id, deposits.member_id))
    .leftJoin(users, eq(users.id, deposits.received_by))
    .where(and(eq(deposits.id, depositId), eq(deposits.member_id, memberId)));

  if (!row) {
    return c.json({ code: 'NOT_FOUND', message: 'Deposit not found.' }, 404);
  }

  return c.json({ ...row, amount: toNumber(row.amount) });
});

// ---------------------------------------------------------------------------
// GET /api/members/me/withdrawals/:id — Withdrawal detail
// ---------------------------------------------------------------------------

router.get('/members/me/withdrawals/:id', async (c) => {
  const memberId = getMemberId(c);
  const withdrawalId = c.req.param('id');

  const [row] = await db
    .select({
      id: withdrawals.id,
      transaction_id: withdrawals.transaction_id,
      member_id: withdrawals.member_id,
      member_name: members.fullname,
      issuer_id: withdrawals.issuer_id,
      issuer_name: users.fullname,
      amount: withdrawals.amount,
      notes: withdrawals.notes,
      is_cancelled: withdrawals.is_cancelled,
      date_created: withdrawals.date_created,
      date_updated: withdrawals.date_updated,
    })
    .from(withdrawals)
    .leftJoin(members, eq(members.id, withdrawals.member_id))
    .leftJoin(users, eq(users.id, withdrawals.issuer_id))
    .where(and(eq(withdrawals.id, withdrawalId), eq(withdrawals.member_id, memberId)));

  if (!row) {
    return c.json({ code: 'NOT_FOUND', message: 'Withdrawal not found.' }, 404);
  }

  return c.json({ ...row, amount: toNumber(row.amount) });
});

// ---------------------------------------------------------------------------
// GET /api/members/me/loans — Loan list with computed fields
// ---------------------------------------------------------------------------

router.get('/members/me/loans', async (c) => {
  const memberId = getMemberId(c);
  const { page, offset: requestedOffset, limit } = paginationSchema.parse(c.req.query());
  const offset = requestedOffset ?? (page - 1) * limit;

  const [countResult] = await db
    .select({ total: sql<number>`CAST(COUNT(*) AS UNSIGNED)` })
    .from(loans)
    .where(eq(loans.member_id, memberId));

  const memberLoans = await db
    .select()
    .from(loans)
    .where(eq(loans.member_id, memberId))
    .orderBy(desc(loans.date_created))
    .limit(limit)
    .offset(offset);

  const data = await Promise.all(
    memberLoans.map(async (loan) => {
      const [repaidAgg] = await db
        .select({ total: sql<string>`COALESCE(SUM(${loan_repayments.amount}), 0)` })
        .from(loan_repayments)
        .where(
          and(
            eq(loan_repayments.loan_id, loan.id),
            eq(loan_repayments.is_cancelled, false),
          ),
        );

      const principal = toNumber(loan.amount);
      const interestAmount = (principal * toNumber(loan.interest_rate)) / 100;
      const totalRepaid = toNumber(repaidAgg?.total);
      const outstandingBalance = Math.max(0, principal + interestAmount - totalRepaid);

      return {
        ...loan,
        amount: principal,
        interest_rate: toNumber(loan.interest_rate),
        computedInterestAmount: interestAmount,
        outstandingBalance,
        totalRepaid,
      };
    }),
  );

  const total = countResult?.total ?? 0;
  return c.json({
    data,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    hasMore: offset + data.length < total,
    nextOffset: offset + data.length,
  });
});

// ---------------------------------------------------------------------------
// GET /api/members/me/loans/:id — Loan detail
// ---------------------------------------------------------------------------

router.get('/members/me/loans/:id', async (c) => {
  const memberId = getMemberId(c);
  const loanId = c.req.param('id');

  const [row] = await db
    .select({
      loan: loans,
      issuer: { id: users.id, fullname: users.fullname, accountNumber: sql<string>`NULL` },
    })
    .from(loans)
    .leftJoin(users, eq(users.id, loans.issuer_id))
    .where(and(eq(loans.id, loanId), eq(loans.member_id, memberId)));

  if (!row) {
    return c.json({ code: 'NOT_FOUND', message: 'Loan not found.' }, 404);
  }

  const loan = row.loan;
  const [repaidAgg] = await db
    .select({ total: sql<string>`COALESCE(SUM(${loan_repayments.amount}), 0)` })
    .from(loan_repayments)
    .where(
      and(eq(loan_repayments.loan_id, loan.id), eq(loan_repayments.is_cancelled, false)),
    );

  const principal = toNumber(loan.amount);
  const interestAmount = (principal * toNumber(loan.interest_rate)) / 100;
  const totalRepaid = toNumber(repaidAgg?.total);
  const outstandingBalance = Math.max(0, principal + interestAmount - totalRepaid);

  return c.json({
    ...loan,
    amount: principal,
    interest_rate: toNumber(loan.interest_rate),
    computedInterestAmount: interestAmount,
    outstandingBalance,
    totalRepaid,
    issuer: row.issuer,
  });
});

// ---------------------------------------------------------------------------
// GET /api/members/me/loans/:id/repayments — Repayment history for a loan
// ---------------------------------------------------------------------------

router.get('/members/me/loans/:id/repayments', async (c) => {
  const memberId = getMemberId(c);
  const loanId = c.req.param('id');

  // Verify the loan belongs to the member
  const [loan] = await db
    .select({ id: loans.id })
    .from(loans)
    .where(and(eq(loans.id, loanId), eq(loans.member_id, memberId)));

  if (!loan) {
    return c.json({ code: 'NOT_FOUND', message: 'Loan not found.' }, 404);
  }

  const repayments = await db
    .select({
      repayment: loan_repayments,
      receiver: { id: users.id, fullname: users.fullname },
    })
    .from(loan_repayments)
    .leftJoin(users, eq(users.id, loan_repayments.receiver_id))
    .where(eq(loan_repayments.loan_id, loanId))
    .orderBy(desc(loan_repayments.date_created));

  return c.json(
    repayments.map((r) => ({
      ...r.repayment,
      amount: toNumber(r.repayment.amount),
      receiver: r.receiver,
    })),
  );
});

// ---------------------------------------------------------------------------
// PATCH /api/members/me/password — Change password
// ---------------------------------------------------------------------------

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6).max(100),
});

router.patch('/members/me/password', async (c) => {
  const memberId = getMemberId(c);
  const body = await c.req.json().catch(() => ({}));
  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ code: 'VALIDATION_ERROR', message: parsed.error.message }, 400);
  }

  const { currentPassword, newPassword } = parsed.data;

  const [member] = await db
    .select({ id: members.id, password: members.password })
    .from(members)
    .where(eq(members.id, memberId));

  if (!member || !member.password || !(await verifyPassword(currentPassword, member.password))) {
    return c.json({ code: 'UNAUTHORIZED', message: 'Current password is incorrect.' }, 401);
  }

  const hashed = await hashPassword(newPassword);
  await db
    .update(members)
    .set({ password: hashed, must_change_password: false, date_updated: new Date() })
    .where(eq(members.id, memberId));

  return c.json({ success: true });
});

// ---------------------------------------------------------------------------
// GET /api/members/me/notification-preferences — Read push preferences
// ---------------------------------------------------------------------------

router.get('/members/me/notification-preferences', async (c) => {
  const memberId = getMemberId(c);

  const [row] = await db
    .select()
    .from(member_notification_prefs)
    .where(eq(member_notification_prefs.member_id, memberId));

  return c.json(toApiPrefs(row));
});

// ---------------------------------------------------------------------------
// PATCH /api/members/me/notification-preferences — Update push preferences
// ---------------------------------------------------------------------------

const notificationPrefsSchema = z.object({
  pushEnabled: z.boolean().optional(),
  depositAlerts: z.boolean().optional(),
  withdrawalAlerts: z.boolean().optional(),
  loanAlerts: z.boolean().optional(),
  reminderAlerts: z.boolean().optional(),
});

router.patch('/members/me/notification-preferences', async (c) => {
  const memberId = getMemberId(c);
  const body = await c.req.json().catch(() => ({}));
  const parsed = notificationPrefsSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ code: 'VALIDATION_ERROR', message: parsed.error.message }, 400);
  }

  // The API speaks camelCase; the table columns are snake_case.
  const patch = toDbPrefs(parsed.data);

  // MySQL cannot emit an empty `ON DUPLICATE KEY UPDATE` clause, so skip the
  // write entirely when the client sent no fields. Reads still return the
  // row (or the default preferences if none exists yet).
  if (Object.keys(patch).length > 0) {
    await db
      .insert(member_notification_prefs)
      .values({ member_id: memberId, ...patch, date_updated: new Date() })
      .onDuplicateKeyUpdate({
        set: { ...patch, date_updated: new Date() },
      });
  }

  const [row] = await db
    .select()
    .from(member_notification_prefs)
    .where(eq(member_notification_prefs.member_id, memberId));

  return c.json(toApiPrefs(row));
});

// ---------------------------------------------------------------------------
// GET /api/members/me/notifications — Notification list
// ---------------------------------------------------------------------------

router.get('/members/me/notifications', async (c) => {
  const memberId = getMemberId(c);
  const { page, offset: requestedOffset, limit } = paginationSchema.parse(c.req.query());
  const offset = requestedOffset ?? (page - 1) * limit;

  const [countResult] = await db
    .select({ total: sql<number>`CAST(COUNT(*) AS UNSIGNED)` })
    .from(notifications)
    .where(eq(notifications.member_id, memberId));

  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.member_id, memberId))
    .orderBy(desc(notifications.date_created))
    .limit(limit)
    .offset(offset);

  const total = countResult?.total ?? 0;

  return c.json({
    data: rows,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    hasMore: offset + rows.length < total,
    nextOffset: offset + rows.length,
  });
});

// ---------------------------------------------------------------------------
// PATCH /api/members/me/notifications/:id/read — Mark notification as read
// ---------------------------------------------------------------------------

router.patch('/members/me/notifications/:id/read', async (c) => {
  const memberId = getMemberId(c);
  const notificationId = c.req.param('id');

  const where = and(eq(notifications.id, notificationId), eq(notifications.member_id, memberId));

  // MySQL has no UPDATE ... RETURNING. Read first so an already-read
  // notification still returns 200 with the expected row.
  const [existing] = await db.select().from(notifications).where(where);

  if (!existing) {
    return c.json({ code: 'NOT_FOUND', message: 'Notification not found.' }, 404);
  }

  if (!existing.is_read) {
    await db.update(notifications).set({ is_read: true }).where(where);
    existing.is_read = true;
  }

  return c.json(existing);
});

export { router as memberRouter };
