import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { form, FormField, required, validate } from '@angular/forms/signals';
import { Inputfield } from '@shared/components/inputfield/inputfield';
import { ToastService } from '@core/components/toast/service/toast-service';
import { Member } from '@interfaces/member.interface';
import { MemberService } from '../../service/member-service';

export interface EditMemberDialogData {
  member: Member;
}

interface EditMemberData {
  fullName: string;
  phoneNumber: string;
  location: string;
}

const PHONE_PATTERN = /^(0\d{9}|\+233\d{9}|233\d{9})$/;

/**
 * Edits the mutable contact details of a member. Account number and financial
 * history are intentionally not editable here.
 */
@Component({
  selector: 'app-edit-member-dialog',
  standalone: true,
  imports: [MatDialogModule, MatButtonModule, FormField, Inputfield],
  templateUrl: './edit-member-dialog.html',
})
export class EditMemberDialog {
  private readonly memberService = inject(MemberService);
  private readonly toastService = inject(ToastService);
  private readonly dialogRef = inject(MatDialogRef<EditMemberDialog>);

  protected readonly data = inject<EditMemberDialogData>(MAT_DIALOG_DATA);
  protected readonly isSubmitting = signal(false);

  protected readonly memberModel = signal<EditMemberData>({
    fullName: this.data.member.fullname ?? '',
    phoneNumber: this.data.member.telephoneNumber ?? '',
    location: this.data.member.location ?? '',
  });

  protected readonly editForm = form(this.memberModel, (path) => {
    required(path.fullName, { message: 'Fullname is required.' });

    validate(path.phoneNumber, (field) => {
      const value = String(field.value() ?? '').trim();
      if (!value || value.toUpperCase() === 'N/A') {
        return null;
      }
      return PHONE_PATTERN.test(value)
        ? null
        : {
            kind: 'error',
            message: 'Phone number must be 0XXXXXXXXX, +233XXXXXXXXX or 233XXXXXXXXX.',
          };
    });
  });

  protected async onSubmit(event: Event): Promise<void> {
    event.preventDefault();

    if (this.editForm().invalid() || this.isSubmitting()) {
      if (this.editForm().invalid()) {
        this.toastService.error({ message: 'Please check the highlighted fields.' });
      }
      return;
    }

    const value = this.editForm().value();
    this.isSubmitting.set(true);

    try {
      const updated = await this.memberService.updateMember(this.data.member.id, {
        fullname: value.fullName.trim(),
        telephoneNumber: value.phoneNumber.trim(),
        location: value.location.trim(),
      });

      if (!updated) {
        this.toastService.error({ message: 'This member could not be found.' });
        return;
      }

      this.toastService.success({ message: `${updated.fullname}'s details updated.` });
      this.dialogRef.close(true);
    } catch {
      this.toastService.error({ message: 'Unable to update member details.' });
    } finally {
      this.isSubmitting.set(false);
    }
  }

  protected cancel(): void {
    this.dialogRef.close(false);
  }
}
