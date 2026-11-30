import {
  afterNextRender, Component, DestroyRef, ElementRef, inject, input, output, signal,
} from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import { AuthStore } from '../../iam/application/auth.store';
import { LanguageService } from '../../../shared/application/language.service';
import { NiubizOrder, PaymentApi } from '../infrastructure/payment-api';

interface HostedField {
  promise: Promise<unknown>;
}

interface Payform {
  setConfiguration(config: Record<string, unknown>): void;
  createElement(type: string, options: Record<string, unknown>, slot: string): Promise<HostedField>;
  createToken(fields: HostedField[], cardholder: Record<string, unknown>): Promise<{ transactionToken: string }>;
}

const sdkUrl = 'https://pocpaymentserve.s3.amazonaws.com/payform.min.js';
let sdk: Promise<Payform> | undefined;

function loadSdk(): Promise<Payform> {
  const provider = () => (window as Window & { payform?: Payform }).payform;
  const loaded = provider();
  if (loaded) return Promise.resolve(loaded);
  sdk ??= new Promise<Payform>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => {
      script.remove();
      reject(new Error('Niubiz Sandbox could not load'));
    };
    const timeout = window.setTimeout(fail, 15000);
    script.src = sdkUrl;
    script.async = true;
    script.onload = () => {
      window.clearTimeout(timeout);
      const payform = provider();
      if (payform) resolve(payform);
      else fail();
    };
    script.onerror = () => {
      window.clearTimeout(timeout);
      fail();
    };
    document.head.append(script);
  }).catch((error) => {
    sdk = undefined;
    throw error;
  });
  return sdk;
}

@Component({
  selector: 'app-niubiz-card',
  imports: [MatIcon, TranslatePipe],
  template: `
    <p class="card-subtitle">{{ 'niubiz.sandbox' | translate }}</p>
    @if (message(); as key) {
      <p class="alert" [class.alert-error]="key !== 'niubiz.pending'" [class.alert-info]="key === 'niubiz.pending'"
        role="status">{{ key | translate }}</p>
    }
    <form (submit)="$event.preventDefault(); submit()">
      <div [hidden]="!ready() && !busy()" [class.awaiting-fields]="!ready()" class="card-fields">
        @for (field of fields; track field.type) {
          <div class="field">
            <span [id]="field.id + '-label'">{{ field.label | translate }}</span>
            <div class="provider-field" [id]="field.id" role="group" [attr.aria-labelledby]="field.id + '-label'"></div>
          </div>
        }
      </div>
      <div class="form-actions">
        <button class="btn btn-secondary" type="button" [disabled]="busy()" (click)="cancelled.emit()">
          <mat-icon>close</mat-icon>{{ 'ui.cancel' | translate }}
        </button>
        @if (order()?.status === 'UNKNOWN') {
          <button class="btn btn-primary" type="button" [disabled]="busy()" (click)="checkStatus()">
            {{ 'niubiz.check' | translate }}
          </button>
        } @else if (ready() || busy()) {
          <button class="btn btn-primary" type="submit" [disabled]="busy()">
            <mat-icon>credit_card</mat-icon>
            {{ (busy() ? 'niubiz.loading' : mode() === 'register' ? 'payments.addCard' : 'niubiz.pay') | translate }}
          </button>
        } @else {
          <button class="btn btn-primary" type="button" (click)="retry()">
            {{ 'niubiz.retry' | translate }}
          </button>
        }
      </div>
    </form>
  `,
  styles: `
    :host { display: grid; gap: 12px; }
    .card-fields:not([hidden]) { display: grid; gap: 12px; }
    .awaiting-fields { visibility: hidden; }
    .provider-field { min-height: 42px; padding: 10px 14px; border: 1px solid var(--smartgn-border);
      border-radius: var(--smartgn-control-radius); background: #16241d; }
    .form-actions { margin-top: 12px; }
  `,
})
export class NiubizCard {
  private readonly api = inject(PaymentApi);
  private readonly auth = inject(AuthStore);
  private readonly language = inject(LanguageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly slot = crypto.randomUUID();
  private registrationId?: string;
  private payform?: Payform;
  private elements: HostedField[] = [];

  readonly mode = input.required<'register' | 'pro'>();
  readonly completed = output<void>();
  readonly cancelled = output<void>();
  readonly checkoutRetry = output<void>();
  protected readonly busy = signal(false);
  protected readonly ready = signal(false);
  protected readonly message = signal<string | null>(null);
  protected readonly order = signal<NiubizOrder | null>(null);
  protected readonly fields = [
    { type: 'card-number', id: 'number-' + this.slot, label: 'niubiz.number', placeholder: '0000 0000 0000 0000' },
    { type: 'card-expiry', id: 'expiry-' + this.slot, label: 'niubiz.expiry', placeholder: 'MM / YY' },
    { type: 'card-cvc', id: 'cvc-' + this.slot, label: 'niubiz.cvc', placeholder: 'CVV' },
  ];

  constructor() {
    afterNextRender(() => void this.prepare());
  }

  protected retry(): void {
    // A new document resets Niubiz's hosted iframe registry after a checkout attempt.
    if (this.mode() === 'pro' && this.order()) this.checkoutRetry.emit();
    else void this.prepare();
  }

  protected async prepare(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.ready.set(false);
    this.message.set(null);
    this.elements = [];
    for (const field of this.fields) {
      this.host.nativeElement.querySelector('#' + field.id)?.replaceChildren();
    }
    let timeout: number | undefined;
    try {
      if (this.mode() === 'pro') {
        const order = await firstValueFrom(this.api.sandboxProOrder());
        if (this.applyStatus(order)) return;
      }
      const session = await firstValueFrom(this.api.sandboxSession(this.order()?.id));
      if (this.destroyRef.destroyed) return;
      this.registrationId = session.id;
      const order = this.order();
      if (order?.status === 'DECLINED') this.order.set({ ...order, status: 'PENDING' });
      this.payform = await loadSdk();
      if (this.destroyRef.destroyed) return;
      this.payform.setConfiguration({
        sessionkey: session.sessionKey,
        channel: session.channel ?? 'web',
        merchantid: session.merchantId,
        purchasenumber: session.purchaseNumber,
        amount: Number(session.amount).toFixed(2),
        callbackurl: '',
        font: 'https://fonts.googleapis.com/css?family=Montserrat:400&display=swap',
        language: this.language.lang().slice(0, 2).toLowerCase(),
      });
      const payform = this.payform;
      const initialized = Promise.all(this.fields.map(async (field) => {
        const element = await payform.createElement(field.type, {
          placeholder: field.placeholder,
          style: {
            base: {
              color: '#f8fafc', fontWeight: 400, fontFamily: "'Montserrat', sans-serif",
              fontSize: '16px', fontSmoothing: 'antialiased',
              placeholder: { color: '#a1afa8' }, autofill: { color: '#f8fafc' },
            },
            invalid: { color: '#b91c1c', '::placeholder': { color: '#b91c1c' } },
          },
        }, field.id);
        await element.promise;
        return element;
      }));
      this.elements = await Promise.race([
        initialized,
        new Promise<never>((_, reject) => {
          timeout = window.setTimeout(() => reject(new Error('Niubiz hosted fields unavailable')), 15000);
        }),
      ]);
      if (!this.destroyRef.destroyed) this.ready.set(true);
    } catch {
      if (!this.destroyRef.destroyed) this.message.set('niubiz.unavailable');
    } finally {
      window.clearTimeout(timeout);
      if (!this.destroyRef.destroyed) this.busy.set(false);
    }
  }

  protected async submit(): Promise<void> {
    const payform = this.payform;
    const email = this.auth.currentUser()?.email;
    if (!payform || !email || !this.ready() || this.busy()) return;
    this.busy.set(true);
    this.message.set(null);
    let submittingPayment = false;
    try {
      const { transactionToken } = await payform.createToken(this.elements, {
        name: 'SmartGN', lastName: 'Customer', email, alias: 'SmartGN Sandbox',
        currencyConversion: false, recurrence: false,
      });
      if (this.destroyRef.destroyed) return;
      if (!transactionToken) throw new Error('Missing Niubiz transaction token');
      if (this.mode() === 'register' && this.registrationId) {
        await firstValueFrom(this.api.sandboxRegister(this.registrationId, transactionToken));
        if (!this.destroyRef.destroyed) this.completed.emit();
      } else if (this.order()?.status === 'PENDING') {
        submittingPayment = true;
        const order = await firstValueFrom(this.api.sandboxAuthorize(this.order()!.id, transactionToken));
        if (!this.destroyRef.destroyed) this.applyStatus(order, true);
      }
    } catch {
      if (this.destroyRef.destroyed) return;
      if (submittingPayment) {
        const existing = this.order()!;
        this.applyStatus({ ...existing, status: 'UNKNOWN' });
      } else {
        this.message.set('niubiz.cardError');
      }
    } finally {
      if (!this.destroyRef.destroyed) this.busy.set(false);
    }
  }

  protected async checkStatus(): Promise<void> {
    const order = this.order();
    if (!order || this.busy()) return;
    this.busy.set(true);
    try {
      const current = await firstValueFrom(this.api.sandboxProStatus(order.id));
      if (!this.destroyRef.destroyed) {
        this.message.set(null);
        this.applyStatus(current, true);
      }
    } catch {
      if (!this.destroyRef.destroyed) this.message.set('niubiz.pending');
    } finally {
      if (!this.destroyRef.destroyed) this.busy.set(false);
    }
  }

  private applyStatus(order: NiubizOrder, showDecline = false): boolean {
    this.order.set(order);
    if (order.status === 'CONFIRMED') {
      this.completed.emit();
      return true;
    }
    if (order.status === 'UNKNOWN') {
      this.ready.set(false);
      this.message.set('niubiz.pending');
      return true;
    }
    if (order.status === 'DECLINED' && showDecline) {
      this.ready.set(false);
      this.message.set('niubiz.declined');
      return true;
    }
    return false;
  }
}
