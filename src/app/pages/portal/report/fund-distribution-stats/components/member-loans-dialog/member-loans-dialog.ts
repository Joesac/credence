import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { DataTable, ColumnDef } from '@shared/components/data-table/data-table';
import { DataTableCellDirective } from '@shared/components/data-table/directive/data-table-cell-directive';
import { CurrencyFormatterPipe } from '@shared/pipes/currency-formatter-pipe';
import { DateFormatterPipe } from '@shared/pipes/date-formatter-pipe';
import { ToastService } from '@core/components/toast/service/toast-service';
import { Loan } from '@interfaces/loan.interface';
import { LoanService } from '../../../../loan/service/loan-service';

export interface MemberLoansDialogData {
  memberId: string;
  memberName: string;
}

/**
 * Lists every non-cancelled loan a member has taken, with the date it was
 * given, the interest charged, the total due, and how much remains. Opens from
 * the "Total Loans" card on the Fund Distribution page.
 */
@Component({
  selector: 'app-member-loans-dialog',
  standalone: true,
  imports: [
    MatDialogModule,
    MatButtonModule,
    DataTable,
    DataTableCellDirective,
    CurrencyFormatterPipe,
    DateFormatterPipe,
  ],
  templateUrl: './member-loans-dialog.html',
})
export class MemberLoansDialog implements OnInit {
  private readonly loanService = inject(LoanService);
  private readonly toastService = inject(ToastService);
  private readonly dialogRef = inject(MatDialogRef<MemberLoansDialog>);

  protected readonly data = inject<MemberLoansDialogData>(MAT_DIALOG_DATA);

  protected readonly loans = signal<Loan[]>([]);
  protected readonly isLoading = signal(true);

  /** Mirrors the member "Total Loans" card: principal + interest of every loan. */
  protected readonly totalBorrowed = computed(() =>
    roundMoney(
      this.loans().reduce((sum, loan) => sum + loan.amount + loan.computedInterestAmount, 0)
    )
  );

  protected readonly totalRepaid = computed(() =>
    roundMoney(this.loans().reduce((sum, loan) => sum + loan.totalRepaid, 0))
  );

  protected readonly totalOutstanding = computed(() =>
    roundMoney(
      this.loans().reduce((sum, loan) => sum + Math.max(0, loan.outstandingBalance), 0)
    )
  );

  protected readonly columns: ColumnDef<Loan>[] = [
    { key: 'date_created', header: 'Date Given' },
    { key: 'amount', header: 'Principal' },
    { key: 'computedInterestAmount', header: 'Interest' },
    { key: 'totalDue', header: 'Total Due' },
    { key: 'totalRepaid', header: 'Repaid' },
    { key: 'outstandingBalance', header: 'Outstanding' },
  ];

  async ngOnInit(): Promise<void> {
    try {
      const result = await this.loanService.getMemberLoans({
        page: 1,
        pageSize: 1000,
        memberId: this.data.memberId,
      });
      this.loans.set(result.data);
    } catch {
      this.toastService.error({ message: 'Unable to load this member’s loans.' });
    } finally {
      this.isLoading.set(false);
    }
  }

  protected totalDue(loan: Loan): number {
    return roundMoney(loan.amount + loan.computedInterestAmount);
  }

  protected isSettled(loan: Loan): boolean {
    return loan.outstandingBalance <= 0.005;
  }

  protected close(): void {
    this.dialogRef.close();
  }
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
