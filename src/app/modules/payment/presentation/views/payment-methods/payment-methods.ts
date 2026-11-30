import { RouterLink } from '@angular/router';
import { FormDialog } from '../../../../../shared/presentation/components/form-dialog';
import { SmartgnSelect } from '../../../../../shared/presentation/components/smartgn-select';
import { EmptyState, LoadingState } from '../../../../../shared/presentation/components/view-state';
import { MatSelectModule } from '@angular/material/select';
import { pollWhileVisible } from '../../../../../shared/application/visible-polling';
import { TranslatePipe } from '@ngx-translate/core';
import { environment } from '../../../../../../environments/environment';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIcon } from '@angular/material/icon';
import { MatDialog } from '@angular/material/dialog';
import { PaymentApi } from '../../../infrastructure/payment-api';
import { SimulatedCard } from '../../simulated-card';
import { NiubizCard } from '../../niubiz-card';
import { PaymentMethodsStore } from '../../../application/payment-methods.store';
import { PaymentMethod } from '../../../domain/model/payment-method.entity';
import { ConfirmDialog } from '../../../../../shared/presentation/components/confirm-dialog/confirm-dialog';

@Component({
  selector: 'app-payment-methods',
  imports: [SimulatedCard, NiubizCard, RouterLink, FormDialog, SmartgnSelect, EmptyState, LoadingState, MatSelectModule, TranslatePipe, ReactiveFormsModule, MatIcon],
  templateUrl: './payment-methods.html',
  styleUrl: './payment-methods.css',
})
export class PaymentMethodsPage implements OnInit {
  private readonly store = inject(PaymentMethodsStore);
  private readonly api = inject(PaymentApi);
  private readonly dialog = inject(MatDialog);

  protected readonly items = computed(() =>
    [...this.store.items()].sort((left, right) => Number(right.isDefault) - Number(left.isDefault)),
  );
  protected readonly loading = this.store.loading;
  protected readonly saving = this.store.saving;
  protected readonly error = this.store.error;
  protected readonly showForm = signal(false);
  protected readonly success = signal<string | null>(null);
  protected readonly brands = ['VISA', 'MASTERCARD', 'AMEX', 'DINERS'];

  protected readonly sandbox = signal(false);
  protected readonly enrollment = signal<boolean | null>(null);
  protected readonly localFixture = environment.showDemoAccounts;

  protected readonly form = new FormGroup({
    brand: new FormControl('VISA', [Validators.required]),
    lastFour: new FormControl('', [
      Validators.required,
      Validators.pattern(/^\d{4}$/),
    ]),

  });

  constructor() {
    pollWhileVisible(null, () => this.reload());
  }

  ngOnInit(): void {
    this.store.load();
    if (!this.localFixture) {
      this.api.sandboxFeatures().subscribe({
        next: ({ enabled, cardEnrollmentEnabled }) => {
          this.sandbox.set(enabled);
          this.enrollment.set(cardEnrollmentEnabled);
        },
        error: () => this.enrollment.set(false),
      });
    }
  }

  private reload(): void {
    if (this.loading() || this.showForm() || this.saving()) return;
    this.store.load();
  }

  protected startCreate(): void {
    this.form.reset({ brand: 'VISA', lastFour: '' });
    this.showForm.set(true);
    this.success.set(null);
  }

  protected cancelForm(): void {
    this.showForm.set(false);
  }

  protected sandboxCardSaved(): void {
    this.cancelForm();
    this.store.load();
    this.success.set('ui.paymentMethodAddedToYourAccount');
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    this.store.create(
      {
        brand: value.brand ?? 'VISA',
        lastFour: value.lastFour ?? '',
      },
      {
        onSuccess: () => {
          this.showForm.set(false);
          this.success.set('ui.paymentMethodAddedToYourAccount');
        },
      },
    );
  }

  protected setDefault(method: PaymentMethod): void {
    if (method.isDefault) return;
    this.store.setDefault(method, {
      onSuccess: () => this.success.set('ui.defaultPaymentMethodUpdated'),
    });
  }

  protected remove(method: PaymentMethod): void {
    const ref = this.dialog.open(ConfirmDialog, {
      data: {
        titleKey: 'Remove payment method',
        messageKey: `Remove ${method.label}? Pending charges cannot use this card afterwards.`,
        confirmKey: 'Remove card',
        iconName: 'credit_card_off',
      },
    });
    ref.afterClosed().subscribe((confirmed) => {
      if (confirmed) {
        this.store.remove(method, {
          onSuccess: () => this.success.set('ui.paymentMethodRemoved'),
        });
      }
    });
  }
}
