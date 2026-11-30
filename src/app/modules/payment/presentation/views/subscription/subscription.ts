import { MatDialog } from '@angular/material/dialog';
import { ConfirmDialog } from '../../../../../shared/presentation/components/confirm-dialog/confirm-dialog';
import { FormDialog } from '../../../../../shared/presentation/components/form-dialog';
import { SmartgnSelect } from '../../../../../shared/presentation/components/smartgn-select';
import { EmptyState, LoadingState } from '../../../../../shared/presentation/components/view-state';
import { MatSelectModule } from '@angular/material/select';
import { pollWhileVisible } from '../../../../../shared/application/visible-polling';
import { LanguageService } from '../../../../../shared/application/language.service';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatIcon } from '@angular/material/icon';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { SubscriptionStore } from '../../../application/subscription.store';
import { SimulatedCard } from '../../simulated-card';
import { NiubizCard } from '../../niubiz-card';
import { PaymentApi } from '../../../infrastructure/payment-api';
import { PaymentMethodsStore } from '../../../application/payment-methods.store';

const resumeSandboxCheckout = 'smartgn:resumeSandboxCheckout';

@Component({
  selector: 'app-subscription',
  imports: [SimulatedCard, NiubizCard, FormDialog, SmartgnSelect, EmptyState, LoadingState, MatSelectModule, CurrencyPipe, DatePipe, RouterLink, MatIcon, TranslatePipe],
  templateUrl: './subscription.html',
  styleUrl: './subscription.css',
})
export class SubscriptionPage implements OnInit {
  protected readonly lang = inject(LanguageService).lang;
  private readonly dialog = inject(MatDialog);
  private readonly store = inject(SubscriptionStore);
  private readonly api = inject(PaymentApi);
  private readonly methodsStore = inject(PaymentMethodsStore);
  private readonly translate = inject(TranslateService);

  protected readonly subscription = this.store.subscription;
  protected readonly loading = this.store.loading;
  protected readonly saving = this.store.saving;
  protected readonly error = this.store.error;
  protected readonly sandbox = signal(false);
  protected readonly simulatedEntry = signal(false);
  protected readonly simulatedBusy = signal(false);
  protected readonly simulatedError = signal<string | null>(null);
  protected readonly cardEnrollment = signal(false);
  protected readonly checkingProvider = signal(true);
  protected readonly providerError = signal(false);
  protected readonly methodsLoading = this.methodsStore.loading;
  protected readonly methodsError = this.methodsStore.error;
  protected readonly methods = this.methodsStore.items;
  protected readonly simulatedCards = computed(() => this.methods().filter(method => method.simulated));
  protected readonly defaultMethod = this.methodsStore.defaultMethod;
  protected readonly showActivationForm = signal(false);
  protected readonly selectedMethod = signal('');
  protected readonly autoRenew = signal(true);
  protected readonly success = signal<string | null>(null);

  constructor() {
    pollWhileVisible(30000, () => this.reload());
  }

  ngOnInit(): void {
    this.store.load();
    this.methodsStore.load();
    const resume = sessionStorage.getItem(resumeSandboxCheckout) === 'true';
    sessionStorage.removeItem(resumeSandboxCheckout);
    this.api.sandboxFeatures().subscribe({
      next: ({ enabled, cardEnrollmentEnabled }) => {
        this.sandbox.set(enabled);
        this.cardEnrollment.set(cardEnrollmentEnabled);
        if (resume && enabled && cardEnrollmentEnabled) this.showActivationForm.set(true);
        this.checkingProvider.set(false);
      },
      error: () => { this.providerError.set(true); this.checkingProvider.set(false); },
    });
  }

  protected reopenSandbox(): void {
    sessionStorage.setItem(resumeSandboxCheckout, 'true');
    window.location.reload();
  }

  protected openActivation(): void {
    this.simulatedEntry.set(false);
    this.simulatedError.set(null);
    this.selectedMethod.set('');
    this.showActivationForm.set(true);
  }

  protected simulatedCardSaved(id: string): void {
    this.selectedMethod.set(id);
    this.simulatedEntry.set(false);
    this.methodsStore.load();
  }

  protected paySimulated(): void {
    const id = this.selectedMethod() || this.methods().find(method => method.simulated)?.id;
    if (!id || this.simulatedBusy()) return;
    this.simulatedBusy.set(true);
    this.simulatedError.set(null);
    this.api.paySimulatedPro(id).subscribe({
      next: (order) => {
        this.simulatedBusy.set(false);
        if (order.status === 'CONFIRMED') this.sandboxPaid();
        else this.simulatedError.set('niubiz.declined');
      },
      error: () => {
        this.simulatedBusy.set(false);
        this.simulatedError.set('niubiz.simulatedPaymentError');
      },
    });
  }

  protected sandboxCardSaved(): void {
    this.methodsStore.load();
  }

  protected sandboxPaid(): void {
    this.showActivationForm.set(false);
    this.store.load();
    this.success.set(this.translate.instant('subscription.messages.activatedSuccess'));
  }

  private reload(): void {
    if (this.loading() || this.saving() || this.showActivationForm() || this.methodsStore.loading()) return;
    this.store.load();
    this.methodsStore.load();
  }

  protected activate(): void {
    const methodId = this.selectedMethod() || this.defaultMethod()?.id || '';
    if (!methodId) {
      this.success.set(null);
      return;
    }
    this.store.subscribePro(methodId, this.autoRenew(), {
      onSuccess: () => {
        this.showActivationForm.set(false);
        const message = this.subscription()?.proActive
          ? 'subscription.messages.activatedSuccess'
          : 'niubiz.savedPaymentPending';
        this.success.set(this.translate.instant(message));
      },
    });
  }

  protected toggleAutoRenew(event: Event): void {
    this.autoRenew.set((event.target as HTMLInputElement).checked);
  }

  protected cancelRenewal(): void {
    this.dialog.open(ConfirmDialog, {
      data: {
        titleKey: 'subscription.cancelRenewal',
        messageKey: 'subscription.cancelRenewalConfirmation',
        confirmKey: 'subscription.cancelRenewal',
        iconName: 'event_busy',
      },
    }).afterClosed().subscribe((confirmed) => {
      if (confirmed) this.updateRenewal(false);
    });
  }

  protected updateRenewal(enabled: boolean): void {
    const current = this.subscription();
    if (!current?.proActive || current.autoRenew === enabled || this.saving()) return;
    this.success.set(null);
    this.store.setAutoRenew(enabled, {
      onSuccess: () =>
        this.success.set(
          this.translate.instant(
            enabled
              ? 'subscription.messages.autoRenewEnabled'
              : 'subscription.messages.autoRenewDisabled',
          ),
        ),
    });
  }
}
