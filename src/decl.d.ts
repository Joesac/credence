// src/decl.d.ts
import { Member, MemberFinancialSummary } from '@interfaces/member.interface';
import { User } from '@interfaces/user.interface';
import { PaginatedResponse, PaginationRequest } from '@interfaces/pagination.interface';
import {
  Deposit,
  DepositPayload,
  DepositUpdatePayload,
  PaginatedDeposits,
} from '@interfaces/deposit.interface';
import {
  PaginatedWithdrawals,
  Withdrawal,
  WithdrawalPayload,
  WithdrawalUpdatePayload,
} from '@interfaces/withdrawal.interface';
import {
  Loan,
  LoanPayload,
  LoanUpdatePayload,
  PaginatedLoans,
  LoanRepayment,
  LoanRepaymentPayload,
  PaginatedLoanRepayments,
  ActiveLoanSummary,
} from '@interfaces/loan.interface';
import { DashboardData, DailySummary } from '@interfaces/dashboard.interface';
import { FundDistributionSummary, GlobalFundDistributionStats, CreateFundDistributionPayload, FundDistributionRecipientsResult } from '@interfaces/fund-distribution.interface';
import { AuditLog } from '@interfaces/audit-log.interface';

export interface ElectronAPI {
  getDashboardData: () => Promise<DashboardData>;
  getDailySummary: (payload: { date: string }) => Promise<DailySummary>;
  getUsers: () => Promise<User[]>;
  addUser: (payload: { fullname: string; username: string; password: string; role?: string; actorId?: string }) => Promise<User>;
  getUserById: (payload: { id: string }) => Promise<User | null>;
  loginUser: (payload: { username: string; password: string }) => Promise<User>;
  logoutUser: (payload: { userId: string }) => Promise<{ success: boolean }>;
  updateUser: (payload: { id: string; currentPassword?: string; fullname?: string; username?: string; password?: string; role?: string; actorId?: string }) => Promise<User>;
  verifyPassword: (payload: { userId: string; password: string }) => Promise<{ valid: boolean }>;
  toggleUserStatus: (payload: { userId: string; actorId: string }) => Promise<User>;
  adminResetUserPassword: (payload: { actorId: string; actorPassword: string; targetUserId: string; newPassword: string }) => Promise<User>;
  getAuditLogs: () => Promise<AuditLog[]>;
  getMembers: (payload: PaginationRequest) => Promise<PaginatedResponse<Member>>;
  getMemberById: (payload: { id: string }) => Promise<any>;
  addMember: (payload: { fullname: string; telephoneNumber: string; location: string; creatorId: string }) => Promise<any>;
  updateMember: (payload: { id: string; fullname?: string; telephoneNumber?: string; location?: string; password?: string; creatorId?: string; isDisabled?: number | boolean }) => Promise<any>;
  deleteMember: (payload: { id: string }) => Promise<{ success: boolean }>;
  getMemberFinancials: (payload: { memberId: string }) => Promise<MemberFinancialSummary>;
  getDeposits: (payload: PaginationRequest & { includeCancelled?: boolean; memberId?: string; date?: string }) => Promise<PaginatedDeposits>;
  addDeposit: (payload: DepositPayload) => Promise<Deposit>;
  updateDeposit: (payload: DepositUpdatePayload) => Promise<Deposit | null>;
  deleteDeposit: (payload: { id: string; actorId?: string }) => Promise<{ success: boolean }>;
  getWithdrawals: (payload: PaginationRequest & { includeCancelled?: boolean; memberId?: string; date?: string }) => Promise<PaginatedWithdrawals>;
  addWithdrawal: (payload: WithdrawalPayload) => Promise<Withdrawal>;
  updateWithdrawal: (payload: WithdrawalUpdatePayload) => Promise<Withdrawal | null>;
  deleteWithdrawal: (payload: { id: string; actorId?: string }) => Promise<{ success: boolean }>;
  getLoans: (payload: PaginationRequest & { includeCancelled?: boolean; memberId?: string; issuerId?: string }) => Promise<PaginatedLoans>;
  getActiveLoans: () => Promise<ActiveLoanSummary[]>;
  getMemberLoans: (payload: PaginationRequest & { memberId: string; includeCancelled?: boolean }) => Promise<PaginatedLoans>;
  addLoan: (payload: LoanPayload) => Promise<Loan>;
  updateLoan: (payload: LoanUpdatePayload) => Promise<Loan | null>;
  deleteLoan: (payload: { id: string }) => Promise<{ success: boolean }>;
  getLoanRepaymentsByLoanId: (payload: { loanId: string; page: number; pageSize: number }) => Promise<PaginatedLoanRepayments>;
  addLoanRepayment: (payload: LoanRepaymentPayload) => Promise<LoanRepayment | null>;
  updateLoanRepayment: (payload: { id: string; amount?: number; notes?: string | null; isCancelled?: boolean }) => Promise<LoanRepayment | null>;
  deleteLoanRepayment: (payload: { id: string }) => Promise<{ success: boolean }>;
  getFundDistributionStats: (payload: { memberId: string }) => Promise<FundDistributionSummary>;
  getGlobalFundDistributionStats: () => Promise<GlobalFundDistributionStats>;
  getFundDistributionRecipients: () => Promise<FundDistributionRecipientsResult>;
  createFundDistribution: (payload: CreateFundDistributionPayload) => Promise<{ success: boolean }>;
  voidFundDistribution: (payload: { id: string; actorId: string; reason?: string | null }) => Promise<{ success: boolean }>;
  getVersion: () => Promise<string>;
  getUnsyncedRows: (payload: { table: string }) => Promise<Record<string, unknown>[]>;
  markRowsSynced: (payload: { table: string; ids: string[] }) => Promise<{ success: boolean }>;
  getSyncStats: () => Promise<Record<string, number>>;
  getSetting: (payload: { key: string }) => Promise<string | null>;
  setSetting: (payload: { key: string; value: string }) => Promise<{ success: boolean }>;
  verifySyncAdminPassword: (payload: { password: string }) => Promise<{ valid: boolean }>;
  getSyncAdminPasswordStatus: () => Promise<{ isSet: boolean }>;
  setSyncAdminPassword: (payload: { actorId: string; currentPassword?: string; newPassword: string }) => Promise<{ success: boolean }>;
  saveSyncConfig: (payload: { actorId: string; apiUrl: string; apiKey: string }) => Promise<{ success: boolean }>;
  clearSyncConfig: (payload: { actorId: string }) => Promise<{ success: boolean }>;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}