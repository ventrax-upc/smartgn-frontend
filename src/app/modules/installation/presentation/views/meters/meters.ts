import { EmptyState, LoadingState } from '../../../../../shared/presentation/components/view-state';
import { pollWhileVisible } from '../../../../../shared/application/visible-polling';
import { TranslatePipe } from '@ngx-translate/core';
import { Component, OnInit, inject, signal } from '@angular/core';
import { OpenTicketDialog } from '../../../../support/presentation/views/tickets/open-ticket-dialog';
import { MatIcon } from '@angular/material/icon';
import { MetersStore } from '../../../application/meters.store';

@Component({
  selector: 'app-meters',
  imports: [EmptyState, LoadingState, TranslatePipe, OpenTicketDialog, MatIcon],
  templateUrl: './meters.html',
  styleUrl: './meters.css',
})
export class MetersPage implements OnInit {
  private readonly store = inject(MetersStore);

  protected readonly items = this.store.items;
  protected readonly loading = this.store.loading;
  protected readonly error = this.store.error;
  protected readonly count = this.store.count;
  protected readonly propertyCount = this.store.propertyCount;
  protected readonly ticketMeterId = signal<string | null>(null);
  protected readonly ticketOpened = signal(false);

  protected openTicket(meterId: string): void {
    this.ticketOpened.set(false);
    this.ticketMeterId.set(meterId);
  }

  protected ticketCreated(): void {
    this.ticketMeterId.set(null);
    this.ticketOpened.set(true);
  }

  constructor() {
    pollWhileVisible(null, () => this.reload());
  }

  ngOnInit(): void {
    this.store.load();
  }

  private reload(): void {
    if (this.loading()) return;
    this.store.load();
  }
}
