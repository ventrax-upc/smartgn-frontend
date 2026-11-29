import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIcon } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { FormDialog } from '../../../../../shared/presentation/components/form-dialog';
import { SmartgnSelect } from '../../../../../shared/presentation/components/smartgn-select';
import { MetersStore } from '../../../../installation/application/meters.store';
import { TicketsStore } from '../../../application/tickets.store';
import { Ticket } from '../../../domain/model/ticket.entity';

@Component({
  selector: 'app-open-ticket-dialog',
  imports: [FormDialog, MatIcon, MatSelectModule, ReactiveFormsModule, SmartgnSelect, TranslatePipe],
  templateUrl: './open-ticket-dialog.html',
  styles: [':host { display: contents; }'],
  styleUrl: '../../../../../shared/presentation/styles/page.css',
})
export class OpenTicketDialog implements OnInit {
  readonly initialMeterId = input('');
  readonly created = output<Ticket>();
  readonly cancelled = output<void>();
  private readonly store = inject(TicketsStore);
  private readonly meterStore = inject(MetersStore);

  protected readonly meters = computed(() =>
    this.meterStore.items().filter((meter) => meter.active && meter.has('USE_TICKETS')),
  );
  protected readonly saving = this.store.saving;
  protected readonly error = signal<string | null>(null);
  protected readonly form = new FormGroup({
    meterId: new FormControl('', [Validators.required]),
    subject: new FormControl('', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(180)]),
    safetyCritical: new FormControl(false, { nonNullable: true }),
    message: new FormControl('', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(4000)]),
  });

  ngOnInit(): void {
    this.form.controls.meterId.setValue(this.initialMeterId());
  }

  protected submit(): void {
    if (this.saving()) return;
    const value = this.form.getRawValue();
    if (!this.meters().some((meter) => meter.id === value.meterId)) {
      this.form.controls.meterId.setErrors({ unavailable: true });
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.error.set(null);
    this.store.create({
      meterId: value.meterId ?? '',
      subject: value.subject?.trim() ?? '',
      message: value.message?.trim() ?? '',
      safetyCritical: value.safetyCritical,
    }, {
      onSuccess: (ticket) => this.created.emit(ticket),
      onError: (message) => this.error.set(message),
    });
  }
}
