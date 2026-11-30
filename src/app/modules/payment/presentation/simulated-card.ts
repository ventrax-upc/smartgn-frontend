import { Component, inject, output, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { PaymentApi } from '../infrastructure/payment-api';

@Component({
  selector: 'app-simulated-card',
  imports: [TranslatePipe],
  template: `
    <p class="card-subtitle">{{ 'niubiz.simulatedCardHint' | translate }}</p>
    @if (failure(); as key) {
      <p class="alert alert-error" role="alert">{{ key | translate }}</p>
    }
    <form autocomplete="off" (submit)="$event.preventDefault(); save(number.value, expiry.value, cvc.value)">
      <div class="field">
        <label for="demo-number">{{ 'niubiz.number' | translate }}</label>
        <input #number id="demo-number" required inputmode="numeric" maxlength="23" />
      </div>
      <div class="field">
        <label for="demo-expiry">{{ 'niubiz.expiry' | translate }}</label>
        <input #expiry id="demo-expiry" required inputmode="numeric" maxlength="7" placeholder="MM/YY" />
      </div>
      <div class="field">
        <label for="demo-cvc">{{ 'niubiz.cvc' | translate }}</label>
        <input #cvc id="demo-cvc" required type="password" inputmode="numeric" maxlength="4" />
      </div>
      <div class="form-actions">
        <button class="btn btn-secondary" type="button" [disabled]="saving()" (click)="cancelled.emit()">
          {{ 'ui.cancel' | translate }}
        </button>
        <button class="btn btn-primary" type="submit" [disabled]="saving()">{{ 'payments.addCard' | translate }}</button>
      </div>
    </form>
  `,
})
export class SimulatedCard {
  private readonly api = inject(PaymentApi);
  readonly completed = output<string>();
  readonly cancelled = output<void>();
  protected readonly saving = signal(false);
  protected readonly failure = signal<string | null>(null);

  protected save(number: string, expiry: string, cvc: string): void {
    if (this.saving()) return;
    const card = number.replace(/[ -]/g, '');
    const date = expiry.replace(/[ /]/g, '');
    const match = /^(0[1-9]|1[0-2])([0-9]{2})$/.exec(date);
    const now = new Date();
    if (!/^[0-9]{13,19}$/.test(card) || !match || !/^[0-9]{3,4}$/.test(cvc) ||
        new Date(2000 + Number(match[2]), Number(match[1]), 1) <= now) {
      this.failure.set('niubiz.cardError');
      return;
    }
    const approvedFixture = card === '4551708161768059' && date === '1230' && cvc === '123';
    this.saving.set(true);
    this.failure.set(null);
    this.api.saveSimulatedCard(card.slice(-4), approvedFixture).subscribe({
      next: ({ id }) => { this.saving.set(false); this.completed.emit(id); },
      error: () => { this.saving.set(false); this.failure.set('niubiz.unavailable'); },
    });
  }
}
