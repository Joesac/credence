import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { DataTable, ColumnDef } from '@shared/components/data-table/data-table';
import { DataTableCellDirective } from '@shared/components/data-table/directive/data-table-cell-directive';
import { CurrencyFormatterPipe } from '@shared/pipes/currency-formatter-pipe';
import { DateFormatterPipe } from '@shared/pipes/date-formatter-pipe';
import { ToastService } from '@core/components/toast/service/toast-service';
import { ActiveLoanSummary } from '@interfaces/loan.interface';
import { LoanService } from '../../../loan/service/loan-service';

/**
 * Lists every member whose loan is not fully repaid, with the amount borrowed,
 * repaid and still owed. Opens from the dashboard "Active Loans" card.
 */
@Component({
  selector: 'app-active-loans-dialog',
  standalone: true,
  imports: [
    MatDialogModule,
    MatButtonModule,
    DataTable,
    DataTableCellDirective,
    CurrencyFormatterPipe,
    DateFormatterPipe,
  ],
  templateUrl: './active-loans-dialog.html',
})
export class ActiveLoansDialog implements OnInit {
  private readonly loanService = inject(LoanService);
  private readonly toastService = inject(ToastService);
  private readonly dialogRef = inject(MatDialogRef<ActiveLoansDialog>);

  protected readonly loans = signal<ActiveLoanSummary[]>([]);
  protected readonly isLoading = signal(true);
  protected readonly totalOutstanding = computed(() =>
    Math.round(this.loans().reduce((sum, loan) => sum + loan.outstanding, 0) * 100) / 100
  );

  protected readonly columns: ColumnDef<ActiveLoanSummary>[] = [
    { key: 'memberName', header: 'Member' },
    { key: 'dateCreated', header: 'Date Given' },
    { key: 'principal', header: 'Amount Borrowed' },
    { key: 'totalDue', header: 'Total Due' },
    { key: 'totalRepaid', header: 'Amount Repaid' },
    { key: 'outstanding', header: 'Amount Owed' },
  ];

  async ngOnInit(): Promise<void> {
    try {
      this.loans.set(await this.loanService.getActiveLoans());
    } catch {
      this.toastService.error({ message: 'Unable to load active loans.' });
    } finally {
      this.isLoading.set(false);
    }
  }

  protected close(): void {
    this.dialogRef.close();
  }
}
