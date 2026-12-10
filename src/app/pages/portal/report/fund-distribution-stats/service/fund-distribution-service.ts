import { Service } from '@angular/core';
import { IpcBridgeService } from '@core/services/ipc-bridge-service';
import {
  CreateFundDistributionPayload,
  FundDistributionRecipientsResult,
  FundDistributionSummary,
  GlobalFundDistributionStats,
  VoidFundDistributionPayload,
} from '@interfaces/fund-distribution.interface';

@Service()
export class FundDistributionService extends IpcBridgeService {
  getGlobalStats(): Promise<GlobalFundDistributionStats> {
    return this.executeIPC(api => api.getGlobalFundDistributionStats());
  }

  /**
   * Lists every member with an active payout (voided payouts excluded).
   */
  getRecipients(): Promise<FundDistributionRecipientsResult> {
    return this.executeIPC(api => api.getFundDistributionRecipients());
  }

  getMemberStats(memberId: string): Promise<FundDistributionSummary> {
    return this.executeIPC(api => api.getFundDistributionStats({ memberId }));
  }

  createFundDistribution(payload: CreateFundDistributionPayload): Promise<{ success: boolean }> {
    return this.executeIPC(api => api.createFundDistribution(payload));
  }

  voidFundDistribution(payload: VoidFundDistributionPayload): Promise<{ success: boolean }> {
    return this.executeIPC(api => api.voidFundDistribution(payload));
  }
}
