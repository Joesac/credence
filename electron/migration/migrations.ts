import Database from 'better-sqlite3';
import { addColumnIfMissing, createIndexIfMissing, createUniqueIndexIfMissing } from './utils';
import { Migration } from './types';

const migrateWithdrawalsColumns: Migration = {
  id: '20260719_add_withdrawal_columns',
  description: 'Ensure withdrawals table has is_cancelled and date_updated columns',
  run: (db: Database.Database) => {
    addColumnIfMissing(db, 'withdrawals', 'is_cancelled', "is_cancelled INTEGER NOT NULL DEFAULT 0");
    // SQLite rejects non-constant defaults on ADD COLUMN, so add with an empty
    // constant default and backfill from date_created afterwards.
    addColumnIfMissing(
      db,
      'withdrawals',
      'date_updated',
      "date_updated TEXT NOT NULL DEFAULT ''"
    );
    db.exec(
      "UPDATE withdrawals SET date_updated = date_created WHERE date_updated IS NULL OR date_updated = ''"
    );
  },
};

const addTransactionIdColumns: Migration = {
  id: '20260720_add_transaction_ids',
  description: 'Add transaction_id columns to deposits and withdrawals',
  run: (db: Database.Database) => {
    addColumnIfMissing(db, 'deposits', 'transaction_id', 'transaction_id TEXT');
    createUniqueIndexIfMissing(db, 'deposits', 'uniq_deposits_transaction_id', '(transaction_id)');

    addColumnIfMissing(db, 'withdrawals', 'transaction_id', 'transaction_id TEXT');
    createUniqueIndexIfMissing(db, 'withdrawals', 'uniq_withdrawals_transaction_id', '(transaction_id)');
  },
};

const addLoanCancellationColumn: Migration = {
  id: '20260721_add_loan_cancellation_column',
  description: 'Add is_cancelled column to loans table',
  run: (db: Database.Database) => {
    addColumnIfMissing(db, 'loans', 'is_cancelled', "is_cancelled INTEGER NOT NULL DEFAULT 0");
  },
};

const updateLoanRepaymentsSchema: Migration = {
  id: '20260721_update_loan_repayments_schema',
  description: 'Replace member_id with loan_id reference in loan repayments',
  run: (db: Database.Database) => {
    const columns = db.prepare("PRAGMA table_info('loan_repayments')").all() as { name: string }[];
    const hasLoanId = columns.some((column) => column.name === 'loan_id');
    if (hasLoanId) {
      return;
    }

    db.exec(`
      CREATE TABLE IF NOT EXISTS loan_repayments__new (
        id TEXT PRIMARY KEY,
        loan_id TEXT,
        receiver_id TEXT NOT NULL,
        amount REAL NOT NULL,
        notes TEXT,
        date_created TEXT NOT NULL DEFAULT (datetime('now')),
        is_synced INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (loan_id) REFERENCES loans(id) ON UPDATE CASCADE ON DELETE CASCADE,
        FOREIGN KEY (receiver_id) REFERENCES users(id) ON UPDATE CASCADE ON DELETE CASCADE
      );
    `);

    db.exec(`
      INSERT INTO loan_repayments__new (id, loan_id, receiver_id, amount, notes, date_created, is_synced)
      SELECT id, NULL, receiver_id, amount, notes, date_created, is_synced
      FROM loan_repayments;
    `);

    db.exec('DROP TABLE loan_repayments');
    db.exec('ALTER TABLE loan_repayments__new RENAME TO loan_repayments');
  },
};

const addLoanRepaymentCancellationColumn: Migration = {
  id: '20260722_add_loan_repayment_cancellation_column',
  description: 'Add is_cancelled column to loan_repayments table',
  run: (db: Database.Database) => {
    addColumnIfMissing(db, 'loan_repayments', 'is_cancelled', 'is_cancelled INTEGER NOT NULL DEFAULT 0');
  },
};

const addDepositRefreshmentTokenColumn: Migration = {
  id: '20260725_add_deposit_refreshment_token_column',
  description: 'Add refreshment_token column to deposits table',
  run: (db: Database.Database) => {
    addColumnIfMissing(db, 'deposits', 'refreshment_token', 'refreshment_token INTEGER NOT NULL DEFAULT 0');
  },
};

const addMemberIsDisabledColumn: Migration = {
  id: '20260726_add_member_is_disabled_column',
  description: 'Add is_disabled column to members table',
  run: (db: Database.Database) => {
    addColumnIfMissing(db, 'members', 'is_disabled', 'is_disabled INTEGER NOT NULL DEFAULT 0');
  },
};

const addUsersUsernameColumn: Migration = {
  id: '20260726_add_users_username_column',
  description: 'Add username column to users table for legacy databases',
  run: (db: Database.Database) => {
    addColumnIfMissing(db, 'users', 'username', "username TEXT NOT NULL DEFAULT ''");
  },
};

const addUsersStatusAndLoginColumns: Migration = {
  id: '20260726_add_users_status_and_login_columns',
  description: 'Add is_disabled and last_login columns to users table',
  run: (db: Database.Database) => {
    addColumnIfMissing(db, 'users', 'is_disabled', 'is_disabled INTEGER NOT NULL DEFAULT 0');
    addColumnIfMissing(db, 'users', 'last_login', 'last_login TEXT');
  },
};

const makeUsersUsernameUnique: Migration = {
  id: '20260727_make_users_username_unique',
  description: 'Add unique index to username column in users table',
  run: (db: Database.Database) => {
    createUniqueIndexIfMissing(db, 'users', 'uniq_users_username', '(username)');
  },
};

const addLoanDateUpdatedColumn: Migration = {
  id: '20260801_add_loan_date_updated_column',
  description: 'Add date_updated column to loans table and backfill from date_created',
  run: (db: Database.Database) => {
    addColumnIfMissing(
      db,
      'loans',
      'date_updated',
      "date_updated TEXT NOT NULL DEFAULT ''"
    );
    // Backfill existing rows: set date_updated to date_created
    db.exec("UPDATE loans SET date_updated = date_created WHERE date_updated IS NULL OR date_updated = ''");
  },
};

const addMemberPasswordColumn: Migration = {
  id: '20260814_add_member_password_column',
  description: 'Add password column to members table for future mobile app member login',
  run: (db: Database.Database) => {
    addColumnIfMissing(db, 'members', 'password', 'password TEXT');
  },
};

const createAppSettingsTable: Migration = {
  id: '20260814_create_app_settings',
  description: 'Create app_settings table for cloud sync configuration storage',
  run: (db: Database.Database) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        date_updated TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);
  },
};

import { USER_ROLES } from '../constants';

const addUsersRoleColumn: Migration = {
  id: '20260830_add_users_role_column',
  description: `Add role column to users table with default '${USER_ROLES.Regular}'`,
  run: (db: Database.Database) => {
    addColumnIfMissing(db, 'users', 'role', `role TEXT NOT NULL DEFAULT '${USER_ROLES.Regular}'`);
  },
};

const createAuditLogsTable: Migration = {
  id: '20260830_create_audit_logs_table',
  description: 'Create audit_logs table for tracking admin actions',
  run: (db: Database.Database) => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        actor_id TEXT NOT NULL,
        target_id TEXT,
        action TEXT NOT NULL,
        details TEXT,
        is_synced INTEGER NOT NULL DEFAULT 0,
        date_created TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);
  },
};

const addAppSettingsIsSyncedColumn: Migration = {
  id: '20260830_add_app_settings_is_synced_column',
  description: 'Add is_synced column to app_settings table',
  run: (db: Database.Database) => {
    addColumnIfMissing(db, 'app_settings', 'is_synced', 'is_synced INTEGER NOT NULL DEFAULT 0');
  },
};

const addFundDistributionCancellationColumns: Migration = {
  id: '20260901_add_fund_distribution_cancellation',
  description: 'Add is_cancelled and date_updated to fund_distributions so payouts can be voided',
  run: (db: Database.Database) => {
    addColumnIfMissing(db, 'fund_distributions', 'is_cancelled', 'is_cancelled INTEGER NOT NULL DEFAULT 0');
    // Constant default required by SQLite on ADD COLUMN; backfill from date_created.
    addColumnIfMissing(
      db,
      'fund_distributions',
      'date_updated',
      "date_updated TEXT NOT NULL DEFAULT ''"
    );
    db.exec(
      "UPDATE fund_distributions SET date_updated = date_created WHERE date_updated IS NULL OR date_updated = ''"
    );
  },
};

/**
 * Indexes matching the access patterns of the balance queries, the member
 * history feeds and the unsynced-row sync loop. Purely additive.
 */
const addFinancialIndexes: Migration = {
  id: '20260902_add_financial_indexes',
  description: 'Index money tables by member/date and add partial indexes for unsynced rows',
  run: (db: Database.Database) => {
    createIndexIfMissing(db, 'deposits', 'idx_deposits_member', '(member_id, is_cancelled, date_created)');
    createIndexIfMissing(db, 'withdrawals', 'idx_withdrawals_member', '(member_id, is_cancelled, date_created)');
    createIndexIfMissing(db, 'loans', 'idx_loans_member', '(member_id, is_cancelled)');
    createIndexIfMissing(db, 'loan_repayments', 'idx_repayments_loan', '(loan_id, is_cancelled)');
    createIndexIfMissing(db, 'fund_distributions', 'idx_distributions_member', '(member_id, is_cancelled, date_created)');
    createIndexIfMissing(db, 'members', 'idx_members_active', '(is_deleted, is_disabled)');
    createIndexIfMissing(db, 'audit_logs', 'idx_audit_logs_created', '(date_created)');
    createIndexIfMissing(db, 'transaction_revisions', 'idx_revisions_entity', '(entity_type, entity_id, date_created)');

    // Partial indexes keep the sync scan proportional to pending rows only.
    createIndexIfMissing(db, 'users', 'idx_users_unsynced', '(id) WHERE is_synced = 0');
    createIndexIfMissing(db, 'members', 'idx_members_unsynced', '(id) WHERE is_synced = 0');
    createIndexIfMissing(db, 'deposits', 'idx_deposits_unsynced', '(id) WHERE is_synced = 0');
    createIndexIfMissing(db, 'withdrawals', 'idx_withdrawals_unsynced', '(id) WHERE is_synced = 0');
    createIndexIfMissing(db, 'loans', 'idx_loans_unsynced', '(id) WHERE is_synced = 0');
    createIndexIfMissing(db, 'loan_repayments', 'idx_repayments_unsynced', '(id) WHERE is_synced = 0');
    createIndexIfMissing(db, 'fund_distributions', 'idx_distributions_unsynced', '(id) WHERE is_synced = 0');
  },
};

export const MIGRATIONS: Migration[] = [
  migrateWithdrawalsColumns,
  addTransactionIdColumns,
  addLoanCancellationColumn,
  updateLoanRepaymentsSchema,
  addLoanRepaymentCancellationColumn,
  addDepositRefreshmentTokenColumn,
  addMemberIsDisabledColumn,
  addUsersUsernameColumn,
  addUsersStatusAndLoginColumns,
  makeUsersUsernameUnique,
  addLoanDateUpdatedColumn,
  addMemberPasswordColumn,
  createAppSettingsTable,
  addUsersRoleColumn,
  createAuditLogsTable,
  addAppSettingsIsSyncedColumn,
  addFundDistributionCancellationColumns,
  addFinancialIndexes,
];
