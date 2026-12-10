// electron/preload.ts
import { contextBridge, ipcRenderer } from 'electron';
import {
  ELECTRON_API_BRIDGE_KEY,
  IPC_CHANNEL_ADD_DEPOSIT,
  IPC_CHANNEL_ADD_LOAN,
  IPC_CHANNEL_ADD_MEMBER,
  IPC_CHANNEL_ADD_USER,
  IPC_CHANNEL_ADD_WITHDRAWAL,
  IPC_CHANNEL_DELETE_DEPOSIT,
  IPC_CHANNEL_DELETE_LOAN,
  IPC_CHANNEL_DELETE_MEMBER,
  IPC_CHANNEL_DELETE_WITHDRAWAL,
  IPC_CHANNEL_GET_DEPOSITS,
  IPC_CHANNEL_GET_LOANS,
  IPC_CHANNEL_GET_ACTIVE_LOANS,
  IPC_CHANNEL_GET_MEMBER_BY_ID,
  IPC_CHANNEL_GET_MEMBER_FINANCIALS,
  IPC_CHANNEL_GET_MEMBER_LOANS,
  IPC_CHANNEL_GET_MEMBERS,
  IPC_CHANNEL_GET_USERS,
  IPC_CHANNEL_GET_USER_BY_ID,
  IPC_CHANNEL_GET_WITHDRAWALS,
  IPC_CHANNEL_LOGIN_USER,
  IPC_CHANNEL_LOGOUT_USER,
  IPC_CHANNEL_VERIFY_PASSWORD,
  IPC_CHANNEL_UPDATE_DEPOSIT,
  IPC_CHANNEL_UPDATE_LOAN,
  IPC_CHANNEL_UPDATE_MEMBER,
  IPC_CHANNEL_UPDATE_USER,
  IPC_CHANNEL_UPDATE_WITHDRAWAL,
  IPC_CHANNEL_GET_LOAN_REPAYMENTS_BY_LOAN_ID,
  IPC_CHANNEL_ADD_LOAN_REPAYMENT,
  IPC_CHANNEL_UPDATE_LOAN_REPAYMENT,
  IPC_CHANNEL_DELETE_LOAN_REPAYMENT,
  IPC_CHANNEL_GET_DASHBOARD_DATA,
  IPC_CHANNEL_GET_DAILY_SUMMARY,
  IPC_CHANNEL_TOGGLE_USER_STATUS,
  IPC_CHANNEL_CREATE_FUND_DISTRIBUTION,
  IPC_CHANNEL_GET_FUND_DISTRIBUTION_STATS,
  IPC_CHANNEL_GET_GLOBAL_FUND_DISTRIBUTION_STATS,
  IPC_CHANNEL_GET_FUND_DISTRIBUTION_RECIPIENTS,
  IPC_CHANNEL_VOID_FUND_DISTRIBUTION,
  IPC_CHANNEL_GET_VERSION,
  IPC_CHANNEL_GET_UNSYNCED_ROWS,
  IPC_CHANNEL_MARK_ROWS_SYNCED,
  IPC_CHANNEL_GET_SYNC_STATS,
  IPC_CHANNEL_GET_SETTING,
  IPC_CHANNEL_SET_SETTING,
  IPC_CHANNEL_ADMIN_RESET_USER_PASSWORD,
  IPC_CHANNEL_GET_AUDIT_LOGS,
  IPC_CHANNEL_SET_SYNC_ADMIN_PASSWORD,
  IPC_CHANNEL_VERIFY_SYNC_ADMIN_PASSWORD,
  IPC_CHANNEL_GET_SYNC_ADMIN_PASSWORD_STATUS,
  IPC_CHANNEL_SAVE_SYNC_CONFIG,
  IPC_CHANNEL_CLEAR_SYNC_CONFIG,
} from './constants';

contextBridge.exposeInMainWorld(ELECTRON_API_BRIDGE_KEY, {
  /**
   * Dashboard bridge
   */
  getDashboardData: () => ipcRenderer.invoke(IPC_CHANNEL_GET_DASHBOARD_DATA),
  getDailySummary: (payload: { date: string }) => ipcRenderer.invoke(IPC_CHANNEL_GET_DAILY_SUMMARY, payload),

  /**
   * Users bridge
   */
  getUsers: () => ipcRenderer.invoke(IPC_CHANNEL_GET_USERS),
  addUser: (payload: { fullname: string; username: string; password: string; role?: string; actorId?: string }) => ipcRenderer.invoke(IPC_CHANNEL_ADD_USER, payload),
  loginUser: (payload: { username: string; password: string }) => ipcRenderer.invoke(IPC_CHANNEL_LOGIN_USER, payload),
  logoutUser: (payload: { userId: string }) => ipcRenderer.invoke(IPC_CHANNEL_LOGOUT_USER, payload),
  getUserById: (payload: { id: string }) => ipcRenderer.invoke(IPC_CHANNEL_GET_USER_BY_ID, payload),
  updateUser: (payload: { id: string; currentPassword?: string; fullname?: string; username?: string; password?: string; role?: string; actorId?: string }) => ipcRenderer.invoke(IPC_CHANNEL_UPDATE_USER, payload),
  verifyPassword: (payload: { userId: string; password: string }) => ipcRenderer.invoke(IPC_CHANNEL_VERIFY_PASSWORD, payload),
  toggleUserStatus: (payload: { userId: string; actorId: string }) => ipcRenderer.invoke(IPC_CHANNEL_TOGGLE_USER_STATUS, payload),
  adminResetUserPassword: (payload: { actorId: string; actorPassword: string; targetUserId: string; newPassword: string }) => ipcRenderer.invoke(IPC_CHANNEL_ADMIN_RESET_USER_PASSWORD, payload),
  getAuditLogs: () => ipcRenderer.invoke(IPC_CHANNEL_GET_AUDIT_LOGS),

  /**
   * Members bridge
   */
  getMembers: (payload: { page: number; pageSize: number; search?: string }) => ipcRenderer.invoke(IPC_CHANNEL_GET_MEMBERS, payload),
  getMemberById: (payload: { id: string }) => ipcRenderer.invoke(IPC_CHANNEL_GET_MEMBER_BY_ID, payload),
  getMemberFinancials: (payload: { memberId: string }) => ipcRenderer.invoke(IPC_CHANNEL_GET_MEMBER_FINANCIALS, payload),
  addMember: (payload: { fullname: string; telephoneNumber: string; location: string; creatorId: string }) => ipcRenderer.invoke(IPC_CHANNEL_ADD_MEMBER, payload),
  updateMember: (payload: { id: string; fullname?: string; telephoneNumber?: string; location?: string; password?: string; creatorId?: string; isDisabled?: number | boolean }) => ipcRenderer.invoke(IPC_CHANNEL_UPDATE_MEMBER, payload),
  deleteMember: (payload: { id: string }) => ipcRenderer.invoke(IPC_CHANNEL_DELETE_MEMBER, payload),

  /**
   * Deposits bridge
   */
  getDeposits: (options: { page: number; pageSize: number; includeCancelled?: boolean; memberId?: string; date?: string }) => ipcRenderer.invoke(IPC_CHANNEL_GET_DEPOSITS, options),
  addDeposit: (payload: { memberId: string; receivedBy: string; paymentMethod: 'cash' | 'momo'; amount: number; refreshmentToken: number; notes?: string | null }) => ipcRenderer.invoke(IPC_CHANNEL_ADD_DEPOSIT, payload),
  updateDeposit: (payload: { id: string; memberId?: string; receivedBy?: string; paymentMethod?: 'cash' | 'momo'; amount?: number; refreshmentToken?: number; notes?: string | null }) => ipcRenderer.invoke(IPC_CHANNEL_UPDATE_DEPOSIT, payload),
  deleteDeposit: (payload: { id: string }) => ipcRenderer.invoke(IPC_CHANNEL_DELETE_DEPOSIT, payload),

  /**
   * Withdrawals bridge
   */
  getWithdrawals: (options: { page: number; pageSize: number; includeCancelled?: boolean; memberId?: string; date?: string }) => ipcRenderer.invoke(IPC_CHANNEL_GET_WITHDRAWALS, options),
  addWithdrawal: (payload: { memberId: string; issuerId: string; amount: number; notes?: string | null }) => ipcRenderer.invoke(IPC_CHANNEL_ADD_WITHDRAWAL, payload),
  updateWithdrawal: (payload: { id: string; memberId?: string; issuerId?: string; amount?: number; notes?: string | null }) => ipcRenderer.invoke(IPC_CHANNEL_UPDATE_WITHDRAWAL, payload),
  deleteWithdrawal: (payload: { id: string }) => ipcRenderer.invoke(IPC_CHANNEL_DELETE_WITHDRAWAL, payload),

    /**
   * Loans bridge
   */
  getLoans: (options: { page: number; pageSize: number; includeCancelled?: boolean; memberId?: string; issuerId?: string }) =>
    ipcRenderer.invoke(IPC_CHANNEL_GET_LOANS, options),
  getActiveLoans: () => ipcRenderer.invoke(IPC_CHANNEL_GET_ACTIVE_LOANS),
  getMemberLoans: (options: { page: number; pageSize: number; memberId: string; includeCancelled?: boolean }) =>
    ipcRenderer.invoke(IPC_CHANNEL_GET_MEMBER_LOANS, options),
  addLoan: (payload: { memberId: string; issuerId: string; amount: number; interestRate: number; repaymentFrequency: string; dueDate: string; notes?: string | null }) =>
    ipcRenderer.invoke(IPC_CHANNEL_ADD_LOAN, payload),
  updateLoan: (payload: { id: string; memberId?: string; issuerId?: string; amount?: number; interestRate?: number; repaymentFrequency?: string; dueDate?: string; notes?: string | null }) =>
    ipcRenderer.invoke(IPC_CHANNEL_UPDATE_LOAN, payload),
  deleteLoan: (payload: { id: string }) =>
    ipcRenderer.invoke(IPC_CHANNEL_DELETE_LOAN, payload),
  getLoanRepaymentsByLoanId: (payload: { loanId: string; page: number; pageSize: number }) =>
    ipcRenderer.invoke(IPC_CHANNEL_GET_LOAN_REPAYMENTS_BY_LOAN_ID, payload),
  addLoanRepayment: (payload: { loanId: string; receiverId: string; amount: number; notes?: string | null }) =>
    ipcRenderer.invoke(IPC_CHANNEL_ADD_LOAN_REPAYMENT, payload),
  updateLoanRepayment: (payload: { id: string; amount?: number; notes?: string | null; isCancelled?: boolean }) =>
    ipcRenderer.invoke(IPC_CHANNEL_UPDATE_LOAN_REPAYMENT, payload),
  deleteLoanRepayment: (payload: { id: string }) =>
    ipcRenderer.invoke(IPC_CHANNEL_DELETE_LOAN_REPAYMENT, payload),
  
    /**
   * Fund Distribution bridge
   */
  createFundDistribution: (payload: { memberId: string; giverId: string; amount: number; notes?: string | null; dateReceived?: string }) =>
    ipcRenderer.invoke(IPC_CHANNEL_CREATE_FUND_DISTRIBUTION, payload),
  voidFundDistribution: (payload: { id: string; actorId: string; reason?: string | null }) =>
    ipcRenderer.invoke(IPC_CHANNEL_VOID_FUND_DISTRIBUTION, payload),
  getFundDistributionStats: (payload: { memberId: string }) =>
    ipcRenderer.invoke(IPC_CHANNEL_GET_FUND_DISTRIBUTION_STATS, payload),
  getGlobalFundDistributionStats: () =>
    ipcRenderer.invoke(IPC_CHANNEL_GET_GLOBAL_FUND_DISTRIBUTION_STATS),
  getFundDistributionRecipients: () =>
    ipcRenderer.invoke(IPC_CHANNEL_GET_FUND_DISTRIBUTION_RECIPIENTS),

  /**
   * App info bridge
   */
  getVersion: () => ipcRenderer.invoke(IPC_CHANNEL_GET_VERSION),

  /**
   * Cloud sync bridge
   */
  getUnsyncedRows: (payload: { table: string }) => ipcRenderer.invoke(IPC_CHANNEL_GET_UNSYNCED_ROWS, payload),
  markRowsSynced: (payload: { table: string; ids: string[] }) => ipcRenderer.invoke(IPC_CHANNEL_MARK_ROWS_SYNCED, payload),
  getSyncStats: () => ipcRenderer.invoke(IPC_CHANNEL_GET_SYNC_STATS),
  getSetting: (payload: { key: string }) => ipcRenderer.invoke(IPC_CHANNEL_GET_SETTING, payload),
  setSetting: (payload: { key: string; value: string }) => ipcRenderer.invoke(IPC_CHANNEL_SET_SETTING, payload),
  verifySyncAdminPassword: (payload: { password: string }) => ipcRenderer.invoke(IPC_CHANNEL_VERIFY_SYNC_ADMIN_PASSWORD, payload),
  getSyncAdminPasswordStatus: () => ipcRenderer.invoke(IPC_CHANNEL_GET_SYNC_ADMIN_PASSWORD_STATUS),
  setSyncAdminPassword: (payload: { actorId: string; currentPassword?: string; newPassword: string }) => ipcRenderer.invoke(IPC_CHANNEL_SET_SYNC_ADMIN_PASSWORD, payload),
  saveSyncConfig: (payload: { actorId: string; apiUrl: string; apiKey: string }) => ipcRenderer.invoke(IPC_CHANNEL_SAVE_SYNC_CONFIG, payload),
  clearSyncConfig: (payload: { actorId: string }) => ipcRenderer.invoke(IPC_CHANNEL_CLEAR_SYNC_CONFIG, payload),
});
