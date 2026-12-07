import { sql } from 'drizzle-orm';
import {
  boolean,
  char,
  datetime,
  decimal,
  index,
  int,
  json,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core';

/**
 * Drizzle schema mirroring the local SQLite tables in Credence.
 * Each table uses the same UUID `id` as the local DB — this is the
 * conflict target for idempotent upserts during sync.
 *
 * The cloud DB is the destination of a one-way push sync. The local
 * desktop DB is the source of truth.
 *
 * Column names are part of the public sync contract: the desktop pushes
 * `SELECT *` rows and the API rejects columns that are not declared here.
 * Do not rename columns without updating the desktop app.
 */

/** A UUID column. The name is explicit so foreign-key columns keep their own names. */
const uuid = (name: string) => char(name, { length: 36 });

/**
 * `datetime` (not MySQL `timestamp`) avoids the 2038 range limit.
 * `DEFAULT CURRENT_TIMESTAMP` is valid for both DATETIME and TIMESTAMP.
 */
const timestamp = (name: string) => datetime(name, { mode: 'date' });

const currentTimestamp = sql`CURRENT_TIMESTAMP`;

export const users = mysqlTable('users', {
  id: uuid('id').primaryKey(),
  fullname: varchar('fullname', { length: 255 }).notNull(),
  username: varchar('username', { length: 100 }).notNull().unique(),
  password: varchar('password', { length: 255 }).notNull(),
  is_disabled: boolean('is_disabled').notNull().default(false),
  role: varchar('role', { length: 50 }).notNull().default('Regular'),
  last_login: timestamp('last_login'),
  date_created: timestamp('date_created').notNull().default(currentTimestamp),
  date_updated: timestamp('date_updated').notNull().default(currentTimestamp),
  is_synced: boolean('is_synced').notNull().default(true),
});

export const members = mysqlTable('members', {
  id: uuid('id').primaryKey(),
  fullname: varchar('fullname', { length: 255 }).notNull(),
  account_number: varchar('account_number', { length: 100 }).notNull(),
  telephoneNumber: varchar('telephoneNumber', { length: 50 }).notNull(),
  location: varchar('location', { length: 255 }).notNull(),
  password: varchar('password', { length: 255 }),
  creator_id: uuid('creator_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  date_created: timestamp('date_created').notNull().default(currentTimestamp),
  date_updated: timestamp('date_updated').notNull().default(currentTimestamp),
  is_deleted: boolean('is_deleted').notNull().default(false),
  is_disabled: boolean('is_disabled').notNull().default(false),
  // Cloud-only flag: forces a password change on the member's next mobile login.
  must_change_password: boolean('must_change_password').notNull().default(false),
  is_synced: boolean('is_synced').notNull().default(true),
});

export const deposits = mysqlTable('deposits', {
  id: uuid('id').primaryKey(),
  transaction_id: varchar('transaction_id', { length: 100 }).unique(),
  member_id: uuid('member_id').notNull().references(() => members.id, { onDelete: 'cascade' }),
  received_by: uuid('received_by').notNull().references(() => users.id, { onDelete: 'cascade' }),
  payment_method: varchar('payment_method', { length: 50 }).notNull(),
  amount: decimal('amount', { precision: 12, scale: 2 }).notNull(),
  refreshment_token: int('refreshment_token').notNull().default(0),
  notes: text('notes'),
  is_cancelled: boolean('is_cancelled').notNull().default(false),
  date_created: timestamp('date_created').notNull().default(currentTimestamp),
  date_updated: timestamp('date_updated').notNull().default(currentTimestamp),
  is_synced: boolean('is_synced').notNull().default(true),
});

export const withdrawals = mysqlTable('withdrawals', {
  id: uuid('id').primaryKey(),
  transaction_id: varchar('transaction_id', { length: 100 }).unique(),
  member_id: uuid('member_id').notNull().references(() => members.id, { onDelete: 'cascade' }),
  issuer_id: uuid('issuer_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  amount: decimal('amount', { precision: 12, scale: 2 }).notNull(),
  notes: text('notes'),
  is_cancelled: boolean('is_cancelled').notNull().default(false),
  date_created: timestamp('date_created').notNull().default(currentTimestamp),
  date_updated: timestamp('date_updated').notNull().default(currentTimestamp),
  is_synced: boolean('is_synced').notNull().default(true),
});

export const loans = mysqlTable('loans', {
  id: uuid('id').primaryKey(),
  member_id: uuid('member_id').notNull().references(() => members.id, { onDelete: 'cascade' }),
  issuer_id: uuid('issuer_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  amount: decimal('amount', { precision: 12, scale: 2 }).notNull(),
  interest_rate: decimal('interest_rate', { precision: 6, scale: 2 }).notNull(),
  repayment_frequency: varchar('repayment_frequency', { length: 50 }).notNull(),
  due_date: varchar('due_date', { length: 50 }).notNull(),
  notes: text('notes'),
  is_cancelled: boolean('is_cancelled').notNull().default(false),
  date_created: timestamp('date_created').notNull().default(currentTimestamp),
  date_updated: timestamp('date_updated').notNull().default(currentTimestamp),
  is_synced: boolean('is_synced').notNull().default(true),
});

export const loan_repayments = mysqlTable('loan_repayments', {
  id: uuid('id').primaryKey(),
  loan_id: uuid('loan_id').references(() => loans.id, { onDelete: 'cascade' }),
  receiver_id: uuid('receiver_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  amount: decimal('amount', { precision: 12, scale: 2 }).notNull(),
  notes: text('notes'),
  is_cancelled: boolean('is_cancelled').notNull().default(false),
  date_created: timestamp('date_created').notNull().default(currentTimestamp),
  is_synced: boolean('is_synced').notNull().default(true),
});

export const fund_distributions = mysqlTable('fund_distributions', {
  id: uuid('id').primaryKey(),
  member_id: uuid('member_id').notNull().references(() => members.id, { onDelete: 'cascade' }),
  giver_id: uuid('giver_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  amount: decimal('amount', { precision: 12, scale: 2 }).notNull(),
  date_received: varchar('date_received', { length: 50 }).notNull(),
  notes: text('notes'),
  is_cancelled: boolean('is_cancelled').notNull().default(false),
  date_created: timestamp('date_created').notNull().default(currentTimestamp),
  date_updated: timestamp('date_updated').notNull().default(currentTimestamp),
  is_synced: boolean('is_synced').notNull().default(true),
});

export const notifications = mysqlTable('notifications', {
  id: uuid('id').primaryKey(),
  member_id: uuid('member_id').notNull().references(() => members.id, { onDelete: 'cascade' }),
  title: varchar('title', { length: 255 }).notNull(),
  body: text('body').notNull(),
  type: varchar('type', { length: 50 }).notNull(),
  related_id: uuid('related_id'),
  is_read: boolean('is_read').notNull().default(false),
  date_created: timestamp('date_created').notNull().default(currentTimestamp),
});

/**
 * Per-member push notification preferences.
 * Managed from the mobile app; consulted by the push sender before dispatching.
 */
export const member_notification_prefs = mysqlTable('member_notification_prefs', {
  member_id: uuid('member_id').primaryKey().references(() => members.id, { onDelete: 'cascade' }),
  push_enabled: boolean('push_enabled').notNull().default(true),
  deposit_alerts: boolean('deposit_alerts').notNull().default(true),
  withdrawal_alerts: boolean('withdrawal_alerts').notNull().default(true),
  loan_alerts: boolean('loan_alerts').notNull().default(true),
  reminder_alerts: boolean('reminder_alerts').notNull().default(true),
  date_updated: timestamp('date_updated').notNull().default(currentTimestamp),
});

/**
 * Transactional outbox for push notifications.
 *
 * A row is created in the SAME database transaction that persists a
 * transaction (deposit/withdrawal upsert during sync), so the transaction
 * and its notification event commit atomically. A separate processor
 * (invoked by cPanel cron) claims and dispatches events to OneSignal.
 *
 * `UNIQUE (type, entity_id)` guarantees one logical notification event per
 * transaction row regardless of how many times offline sync is retried.
 */
export const notification_events = mysqlTable(
  'notification_events',
  {
    id: uuid('id').primaryKey(),
    type: varchar('type', { length: 50 }).notNull(),
    member_id: uuid('member_id').notNull().references(() => members.id, { onDelete: 'cascade' }),
    entity_id: uuid('entity_id').notNull(),
    payload: json('payload').notNull(),
    status: varchar('status', { length: 20 }).notNull().default('PENDING'),
    attempt_count: int('attempt_count').notNull().default(0),
    available_at: timestamp('available_at').notNull().default(currentTimestamp),
    claimed_at: timestamp('claimed_at'),
    processed_at: timestamp('processed_at'),
    last_error: text('last_error'),
    created_at: timestamp('created_at').notNull().default(currentTimestamp),
    updated_at: timestamp('updated_at').notNull().default(currentTimestamp),
  },
  (t) => [
    uniqueIndex('notification_events_type_entity_unique').on(t.type, t.entity_id),
    index('notification_events_status_available_idx').on(t.status, t.available_at),
  ],
);

/**
 * Authenticated device/subscription registry (OneSignal subscription ids).
 *
 * Written by the mobile app through JWT-protected endpoints only — the
 * member id always comes from the session, never from the client body.
 * OneSignal remains the source of truth for device ownership; this table
 * provides observability and supports the "no device" fast path.
 */
export const member_push_subscriptions = mysqlTable(
  'member_push_subscriptions',
  {
    id: uuid('id').primaryKey(),
    member_id: uuid('member_id').notNull().references(() => members.id, { onDelete: 'cascade' }),
    subscription_id: varchar('subscription_id', { length: 255 }).notNull(),
    push_token: varchar('push_token', { length: 500 }),
    platform: varchar('platform', { length: 20 }),
    status: varchar('status', { length: 20 }).notNull().default('active'),
    created_at: timestamp('created_at').notNull().default(currentTimestamp),
    updated_at: timestamp('updated_at').notNull().default(currentTimestamp),
  },
  (t) => [
    uniqueIndex('member_push_subscriptions_member_sub_unique').on(t.member_id, t.subscription_id),
  ],
);

/**
 * Maps table names to their Drizzle table objects.
 * Used by the sync route to resolve the target table dynamically.
 */
export const TABLE_REGISTRY = {
  users,
  members,
  deposits,
  withdrawals,
  loans,
  loan_repayments,
  fund_distributions,
  notifications,
} as const;

export type SyncableTableName = keyof typeof TABLE_REGISTRY;
