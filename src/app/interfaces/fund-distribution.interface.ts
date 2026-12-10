export interface FundDistributionSummary {
  totalDeposits: number;
  totalWithdrawals: number;
  /** Gross value (principal + interest) of every non-cancelled loan. */
  totalLoanBorrowed: number;
  totalRepayments: number;
  /** Net loan balance still to be repaid. */
  amountRemaining: number;
  amountToReceive: number;
  hasReceived: boolean;
  distributionId: string | null;
}

export interface GlobalFundDistributionStats {
  totalDeposits: number;
  totalWithdrawals: number;
  totalPayouts: number;
  netContributions: number;
}

/** One member who has received an active (non-voided) payout. */
export interface FundDistributionRecipient {
  id: string;
  memberId: string;
  memberName: string;
  accountNumber: string | null;
  amount: number;
  dateReceived: string;
  dateCreated: string;
  giverName: string | null;
  notes: string | null;
}

/** Payout recipient list plus the active members still waiting to be paid. */
export interface FundDistributionRecipientsResult {
  recipients: FundDistributionRecipient[];
  /** Non-disabled, non-deleted members with no active payout. */
  pendingCount: number;
}

export interface CreateFundDistributionPayload {
  memberId: string;
  giverId: string;
  amount: number;
  notes?: string | null;
  dateReceived?: string;
}

export interface VoidFundDistributionPayload {
  id: string;
  actorId: string;
  reason?: string | null;
}
