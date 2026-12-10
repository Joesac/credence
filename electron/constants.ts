import { UserSeedPayload } from './types';

/**
 * Shared role constants for the desktop application.
 * Use these for any role checks or defaults to avoid hardcoding the strings.
 */
export const USER_ROLES = {
  Admin: 'Admin',
  Regular: 'Regular',
} as const;

export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];

/**
 * Bridge constants consumed by preload and renderer integration.
 * These values define how Electron APIs are exposed into the renderer context.
 */

/**
 * Bridge key used by preload to expose the Electron IPC API on the renderer window object.
 */
export const ELECTRON_API_BRIDGE_KEY = 'electronAPI';

/**
 * Database constants used for environment-aware SQLite file resolution.
 */

/**
 * Database filename used in packaged production builds under Electron userData path.
 */
export const PRODUCTION_DATABASE_FILENAME = 'credence.db';

/**
 * Relative database filename used during development builds for local testing.
 */
export const DEVELOPMENT_DATABASE_FILENAME = 'local.db';

/**
 * User query constants shared across user data access helpers.
 */
export const USER_BASE_COLUMNS = `
  id,
  fullname,
  username,
  is_disabled,
  role,
  last_login,
  date_created,
  date_updated,
  is_synced
`;

export const USER_BASE_COLUMNS_WITH_PASSWORD = `${USER_BASE_COLUMNS}, password`;

export const MEMBER_BASE_COLUMNS = `
  id,
  fullname,
  account_number,
  telephoneNumber,
  location,
  creator_id,
  date_created,
  date_updated,
  is_deleted,
  is_disabled,
  is_synced
`;

export const DEPOSIT_BASE_COLUMNS = `
  id,
  transaction_id,
  member_id,
  received_by,
  payment_method,
  amount,
  refreshment_token,
  notes,
  is_cancelled,
  date_created,
  date_updated,
  is_synced
`;

export const WITHDRAWAL_BASE_COLUMNS = `
  id,
  transaction_id,
  member_id,
  issuer_id,
  amount,
  notes,
  is_cancelled,
  date_created,
  date_updated,
  is_synced
`;

export const LOAN_BASE_COLUMNS = `
  loans.id,
  loans.member_id,
  loans.issuer_id,
  loans.amount,
  loans.interest_rate,
  loans.repayment_frequency,
  loans.due_date,
  loans.notes,
  loans.is_cancelled,
  loans.date_created,
  loans.is_synced
`;

/**
 * Default user seed constants for first-run system initialization.
 */
export const DEFAULT_ADMIN_USER_ID = '1bcbaa15-5c95-47d6-83b8-198bc806b2ba';
export const DEFAULT_ADMIN_USER: UserSeedPayload = {
  fullname: 'Super Admin',
  username: 'admin',
  password: 'Joesac123?',
  role: USER_ROLES.Admin,
};

/**
 * IPC channel constants shared by Electron main handlers and preload bridge invocations.
 */
export const IPC_CHANNEL_GET_USERS = 'get-users';
export const IPC_CHANNEL_ADD_USER = 'add-user';
export const IPC_CHANNEL_GET_USER_BY_ID = 'get-user-by-id';
export const IPC_CHANNEL_LOGIN_USER = 'login-user';
export const IPC_CHANNEL_LOGOUT_USER = 'logout-user';
export const IPC_CHANNEL_UPDATE_USER = 'update-user';
export const IPC_CHANNEL_VERIFY_PASSWORD = 'verify-password';
export const IPC_CHANNEL_GET_MEMBERS = 'get-members';
export const IPC_CHANNEL_GET_MEMBER_BY_ID = 'get-member-by-id';
export const IPC_CHANNEL_ADD_MEMBER = 'add-member';
export const IPC_CHANNEL_UPDATE_MEMBER = 'update-member';
export const IPC_CHANNEL_DELETE_MEMBER = 'delete-member';
export const IPC_CHANNEL_GET_DEPOSITS = 'get-deposits';
export const IPC_CHANNEL_ADD_DEPOSIT = 'add-deposit';
export const IPC_CHANNEL_UPDATE_DEPOSIT = 'update-deposit';
export const IPC_CHANNEL_DELETE_DEPOSIT = 'delete-deposit';
export const IPC_CHANNEL_GET_WITHDRAWALS = 'get-withdrawals';
export const IPC_CHANNEL_ADD_WITHDRAWAL = 'add-withdrawal';
export const IPC_CHANNEL_UPDATE_WITHDRAWAL = 'update-withdrawal';
export const IPC_CHANNEL_DELETE_WITHDRAWAL = 'delete-withdrawal';
export const IPC_CHANNEL_GET_MEMBER_FINANCIALS = 'get-member-financials';
export const IPC_CHANNEL_GET_LOANS = 'get-loans';
export const IPC_CHANNEL_GET_ACTIVE_LOANS = 'get-active-loans';
export const IPC_CHANNEL_GET_MEMBER_LOANS = 'get-member-loans';
export const IPC_CHANNEL_ADD_LOAN = 'add-loan';
export const IPC_CHANNEL_UPDATE_LOAN = 'update-loan';
export const IPC_CHANNEL_DELETE_LOAN = 'delete-loan';
export const IPC_CHANNEL_GET_LOAN_REPAYMENTS_BY_LOAN_ID = 'get-loan-repayments-by-loan-id';
export const IPC_CHANNEL_ADD_LOAN_REPAYMENT = 'add-loan-repayment';
export const IPC_CHANNEL_UPDATE_LOAN_REPAYMENT = 'update-loan-repayment';
export const IPC_CHANNEL_DELETE_LOAN_REPAYMENT = 'delete-loan-repayment';
export const IPC_CHANNEL_GET_DASHBOARD_DATA = 'get-dashboard-data';
export const IPC_CHANNEL_GET_DAILY_SUMMARY = 'get-daily-summary';
export const IPC_CHANNEL_TOGGLE_USER_STATUS = 'toggle-user-status';
export const IPC_CHANNEL_CREATE_FUND_DISTRIBUTION = 'create-fund-distribution';
export const IPC_CHANNEL_GET_FUND_DISTRIBUTION_STATS = 'get-fund-distribution-stats';
export const IPC_CHANNEL_GET_GLOBAL_FUND_DISTRIBUTION_STATS = 'get-global-fund-distribution-stats';
export const IPC_CHANNEL_GET_FUND_DISTRIBUTION_RECIPIENTS = 'get-fund-distribution-recipients';
export const IPC_CHANNEL_VOID_FUND_DISTRIBUTION = 'void-fund-distribution';
export const IPC_CHANNEL_GET_VERSION = 'get-version';
export const IPC_CHANNEL_ADMIN_RESET_USER_PASSWORD = 'admin-reset-user-password';
export const IPC_CHANNEL_GET_AUDIT_LOGS = 'get-audit-logs';
export const IPC_CHANNEL_SET_SYNC_ADMIN_PASSWORD = 'set-sync-admin-password';
export const IPC_CHANNEL_VERIFY_SYNC_ADMIN_PASSWORD = 'verify-sync-admin-password';
export const IPC_CHANNEL_GET_SYNC_ADMIN_PASSWORD_STATUS = 'get-sync-admin-password-status';
export const IPC_CHANNEL_SAVE_SYNC_CONFIG = 'save-sync-config';
export const IPC_CHANNEL_CLEAR_SYNC_CONFIG = 'clear-sync-config';

/**
 * Sync IPC channels for cloud sync functionality.
 */
export const IPC_CHANNEL_GET_UNSYNCED_ROWS = 'get-unsynced-rows';
export const IPC_CHANNEL_MARK_ROWS_SYNCED = 'mark-rows-synced';
export const IPC_CHANNEL_GET_SYNC_STATS = 'get-sync-stats';
export const IPC_CHANNEL_GET_SETTING = 'get-setting';
export const IPC_CHANNEL_SET_SETTING = 'set-setting';
