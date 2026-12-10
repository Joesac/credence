import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { DataTable, ColumnDef } from '@shared/components/data-table/data-table';
import { DataTableCellDirective } from '@shared/components/data-table/directive/data-table-cell-directive';
import { CurrencyFormatterPipe } from '@shared/pipes/currency-formatter-pipe';
import { DateFormatterPipe } from '@shared/pipes/date-formatter-pipe';
import { TimeFormatterPipe } from '@shared/pipes/time-formatter-pipe';
import { ToastService } from '@core/components/toast/service/toast-service';
import { PORTAL_FUND_DISTRIBUTION_ROUTE } from '@constants/routes.const';
import { FundDistributionRecipient } from '@interfaces/fund-distribution.interface';
import { FundDistributionService } from '../fund-distribution-stats/service/fund-distribution-service';

/**
 * Read-only list of every member who has received an active payout. Voided
 * payouts are excluded, so the total here matches the Fund Distribution page.
 */
@Component({
  selector: 'app-payout-recipients',
  standalone: true,
  imports: [
    MatButtonModule,
    DataTable,
    DataTableCellDirective,
    CurrencyFormatterPipe,
    DateFormatterPipe,
    TimeFormatterPipe,
  ],
  templateUrl: './payout-recipients.html',
  host: { 'class': 'w-full flex justify-center' },
})
export class PayoutRecipients implements OnInit {
  private readonly fundDistributionService = inject(FundDistributionService);
  private readonly toastService = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly recipients = signal<FundDistributionRecipient[]>([]);
  protected readonly pendingCount = signal(0);
  protected readonly isLoading = signal(true);

  protected readonly totalPaidOut = computed(() =>
    roundMoney(this.recipients().reduce((sum, recipient) => sum + recipient.amount, 0))
  );

  protected readonly columns: ColumnDef<FundDistributionRecipient>[] = [
    { key: 'memberName', header: 'Member' },
    { key: 'amount', header: 'Amount Received' },
    { key: 'dateReceived', header: 'Date Received' },
    { key: 'giverName', header: 'Recorded By' },
  ];

  async ngOnInit(): Promise<void> {
    try {
      const result = await this.fundDistributionService.getRecipients();
      this.recipients.set(result.recipients);
      this.pendingCount.set(result.pendingCount);
    } catch {
      this.toastService.error({ message: 'Unable to load payout recipients.' });
    } finally {
      this.isLoading.set(false);
    }
  }

  protected goBack(): void {
    void this.router.navigate([PORTAL_FUND_DISTRIBUTION_ROUTE]);
  }
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
