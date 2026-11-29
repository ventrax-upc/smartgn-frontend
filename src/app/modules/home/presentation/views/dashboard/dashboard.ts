import { OpenTicketDialog } from '../../../../support/presentation/views/tickets/open-ticket-dialog';
import { EmptyState } from '../../../../../shared/presentation/components/view-state';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { LiveConsumption } from './live-consumption';
import { RouterLink } from '@angular/router';
import { MatIcon } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';
import { LanguageService } from '../../../../../shared/application/language.service';
import { AuthStore } from '../../../../iam/application/auth.store';
import { SubusersStore } from '../../../../iam/application/subusers.store';
import { PropertiesStore } from '../../../../installation/application/properties.store';
import { MetersStore } from '../../../../installation/application/meters.store';
import { DevicesStore } from '../../../../installation/application/devices.store';
import { InstallationsStore } from '../../../../installation/application/installations.store';
import { InstallersStore } from '../../../../installation/application/installers.store';
import { TicketsStore } from '../../../../support/application/tickets.store';
import { VisitsStore } from '../../../../support/application/visits.store';
import { TechniciansStore } from '../../../../support/application/technicians.store';
import { Ticket, TicketStatus } from '../../../../support/domain/model/ticket.entity';

import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, forkJoin, map, of, startWith, switchMap } from 'rxjs';
import { AnalyticsApi } from '../../../../analytics/infrastructure/analytics-api';

@Component({
  selector: 'app-dashboard',
  imports: [OpenTicketDialog, LiveConsumption, EmptyState, CurrencyPipe, DatePipe, DecimalPipe, RouterLink, MatIcon, TranslatePipe],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class DashboardPage implements OnInit {
  private readonly analyticsApi = inject(AnalyticsApi);
  private readonly authStore = inject(AuthStore);
  private readonly subusersStore = inject(SubusersStore);
  private readonly propertiesStore = inject(PropertiesStore);
  private readonly metersStore = inject(MetersStore);
  private readonly devicesStore = inject(DevicesStore);
  private readonly installationsStore = inject(InstallationsStore);
  private readonly installersStore = inject(InstallersStore);
  private readonly ticketsStore = inject(TicketsStore);
  private readonly visitsStore = inject(VisitsStore);
  private readonly techniciansStore = inject(TechniciansStore);
  protected readonly lang = inject(LanguageService).lang;

  protected readonly profile = this.authStore.profile;
  protected readonly isSuperAdmin = this.authStore.isSuperAdmin;
  protected readonly isPrincipal = this.authStore.isPrincipalUser;

  protected readonly properties = this.propertiesStore.count;
  protected readonly liveMeters = computed(() => this.metersStore.loading() || this.metersStore.error()
    ? [] : this.metersStore.items().filter((meter) => meter.active && meter.has('VIEW_CONSUMPTION')));
  protected readonly supplyPoints = this.metersStore.count;
  protected readonly ticketDialog = signal(false);
  protected readonly ticketOpened = signal(false);

  protected openTicketDialog(): void {
    this.ticketOpened.set(false);
    this.ticketDialog.set(true);
  }

  protected ticketCreated(): void {
    this.ticketDialog.set(false);
    this.ticketOpened.set(true);
  }

  protected readonly ticketMeter = computed(() => this.isSuperAdmin() || this.metersStore.loading() || this.metersStore.error() ? undefined : this.metersStore.items().find((meter) => meter.active && meter.has('USE_TICKETS')));
  protected readonly previewSubusers = computed(() => this.subusersStore.items().slice(0, 3).map((user) => ({
    id: user.id,
    name: user.fullName,
    initials: [user.firstName, user.lastName].map((name) => name.trim().charAt(0)).join('').toUpperCase() || user.email[0].toUpperCase(),
    status: user.status,
    active: user.isActive,
  })));
  protected readonly subusers = this.subusersStore.activeCount;
  protected readonly devices = this.devicesStore.count;
  protected readonly activeDevices = this.devicesStore.activeCount;
  protected readonly installationsOpen = this.installationsStore.openCount;
  protected readonly installersAvailable = this.installersStore.availableCount;
  protected readonly technicians = this.techniciansStore.availableCount;
  protected readonly ticketsOpen = this.ticketsStore.openCount;
  protected readonly visitsScheduled = this.visitsStore.scheduledCount;
  protected readonly recentTickets = computed(() => this.ticketsStore.items().slice(0, 5));

  protected readonly greetingKey = computed(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'home.greeting.morning';
    if (hour < 19) return 'home.greeting.afternoon';
    return 'home.greeting.evening';
  });

  protected readonly todayLabel = computed(() => {
    const label = new Date().toLocaleDateString(this.lang(), {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    return label.charAt(0).toUpperCase() + label.slice(1);
  });

  protected readonly installationsInProgress = this.installationsStore.inProgressCount;
  protected readonly installationsCompleted = this.installationsStore.completedCount;
  protected readonly installationsLoading = this.installationsStore.loading;
  protected readonly installationsError = this.installationsStore.error;

  protected readonly monthlyConsumption = toSignal(toObservable(this.liveMeters).pipe(
    switchMap((meters) => {
      if (!meters.length || this.isSuperAdmin()) return of({ state: 'empty' } as const);
      const now = new Date();
      const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      const requests = [];
      for (let offset = 0; offset < meters.length; offset += 100) {
        const ids = meters.slice(offset, offset + 100).map((meter) => meter.id);
        requests.push(this.analyticsApi.consumption(ids, start.toISOString(), now.toISOString()));
      }

      return forkJoin(requests).pipe(
        map((batches) => ({
          state: 'ready' as const,
          currency: batches[0].currency,
          volume: batches.reduce((sum, batch) => sum + batch.totalVolumeM3, 0),
          cost: batches.reduce((sum, batch) => sum + batch.totalEstimatedCost, 0),
          hasReadings: batches.some((batch) => batch.meters.some((meter) => meter.readingsCount >= 2)),
        })),
        startWith({ state: 'loading' } as const),
        catchError(() => of({ state: 'error' } as const)),
      );
    }),
  ), { initialValue: { state: 'loading' } as const });
  protected readonly metersLoading = this.metersStore.loading;
  protected readonly metersError = this.metersStore.error;

  protected ticketStatusKey(status: TicketStatus): string {
    return `home.status.${status}`;
  }

  protected meterLabel(ticket: Ticket): string {
    const meter = this.metersStore.items().find((item) => item.id === ticket.meterId);
    return meter?.displayName ?? ticket.meterId;
  }

  ngOnInit(): void {
    if (this.isSuperAdmin()) {
      this.installationsStore.load();
      this.devicesStore.load();
      this.installersStore.load();
      this.techniciansStore.load();
    } else if (this.isPrincipal()) {
      this.propertiesStore.load((properties) => this.devicesStore.load(undefined, properties));
      this.metersStore.load();
      this.subusersStore.load();
    } else {
      this.metersStore.load();
    }
    this.ticketsStore.load((tickets) => this.visitsStore.load(tickets, false, this.authStore.isDelegated()));
  }
}
