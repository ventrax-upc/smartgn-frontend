import { ConsumptionChart } from './consumption-chart';
import { ActivatedRoute } from '@angular/router';
import { SmartgnSelect } from '../../../shared/presentation/components/smartgn-select';
import { LoadingState } from '../../../shared/presentation/components/view-state';
import { MatSelectModule } from '@angular/material/select';
import { MatIcon } from '@angular/material/icon';
import { LanguageService } from '../../../shared/application/language.service';
import { TranslatePipe } from '@ngx-translate/core';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { pollWhileVisible } from '../../../shared/application/visible-polling';
import { MetersApi } from '../../installation/infrastructure/meters-api';
import { DevicesApi } from '../../installation/infrastructure/devices-api';
import { DeviceConnectivity } from '../../installation/infrastructure/device-response';
import { Meter } from '../../installation/domain/model/meter.entity';
import { AnalyticsApi, Consumption, Reading, Report } from '../infrastructure/analytics-api';

function localDay(date: Date): string {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');
}

function dates(from: string, to: string): [string, string] {
  const start = new Date(from + 'T00:00:00');
  const end = new Date(to + 'T00:00:00');
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start > end) {
    throw new Error('ui.selectAValidDateRange');
  }
  end.setDate(end.getDate() + 1);
  const now = new Date();
  if (start >= now) throw new Error('ui.theDateRangeMustStartBeforeThe');
  const effectiveEnd = end > now ? now : end;
  return [start.toISOString(), effectiveEnd.toISOString()];
}

@Component({
  imports: [ConsumptionChart, SmartgnSelect, LoadingState, MatSelectModule, MatIcon, TranslatePipe, FormsModule, CurrencyPipe, DatePipe, DecimalPipe],
  templateUrl: './monitoring.html',
  styleUrl: './analytics.css',
})
export class MonitoringPage implements OnInit {
  protected readonly lang = inject(LanguageService).lang;
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(AnalyticsApi);
  private readonly metersApi = inject(MetersApi);
  private readonly devicesApi = inject(DevicesApi);
  private readonly destroyRef = inject(DestroyRef);

  private livePending = false;
  private connectivityPending = false;

  constructor() {
    pollWhileVisible(1000, () => void this.updateLive());
    pollWhileVisible(5000, () => void this.updateConnectivity());
  }

  protected readonly meters = signal<Meter[]>([]);
  protected readonly mode = signal<'live' | 'history' | 'pro'>('live');
  protected readonly eligible = computed(() =>
    this.meters().filter((meter) =>
      meter.has(
        { live: 'VIEW_CONSUMPTION', history: 'VIEW_HISTORY', pro: 'USE_REPORTS' }[this.mode()],
      ),
    ),
  );
  private readonly flowSamples = signal<{ at: string; flow: number }[]>([]);
  protected readonly flowChart = computed(() => {
    const format = new Intl.DateTimeFormat(this.lang(), { hour: 'numeric', minute: '2-digit', second: '2-digit' });
    return this.flowSamples().map((sample) => ({
      label: format.format(new Date(sample.at)),
      value: sample.flow,
      at: Date.parse(sample.at),
    }));
  });
  protected readonly reading = signal<Reading | null>(null);
  protected readonly connectivity = signal<DeviceConnectivity | null>(null);
  protected readonly readingStatus = computed(() => {
    const reading = this.reading();
    const connection = this.connectivity();
    if (connection?.connectionState === 'DISCONNECTED') return 'ui.deviceOffline';
    if (connection?.connectionState === 'UNAVAILABLE') return 'ui.connectionStatusUnavailable';
    if (!reading?.measuredAt) return 'ui.noData';
    const age = Date.now() - Date.parse(reading.measuredAt);
    return reading.freshness === 'current' && Number.isFinite(age) && age <= 30_000
      ? 'ui.recentReading' : 'ui.delayedReading';
  });
  protected readonly history = signal<Consumption | null>(null);
  protected readonly report = signal<Report | null>(null);
  protected readonly comparison = signal<Report | null>(null);
  protected readonly historyChart = computed(() => {
    const format = new Intl.DateTimeFormat(this.lang(), { day: 'numeric', month: 'short', timeZone: 'UTC' });
    return (this.history()?.dailyConsumption ?? []).map((row) => ({
      label: format.format(new Date(row.date)), value: row.volumeM3, at: Date.parse(row.date),
    }));
  });
  protected readonly reportChart = computed(() => {
    const report = this.report();
    const previous = this.comparison();
    return report && previous ? [
      { labelKey: 'ui.comparisonPeriod', value: previous.totalVolumeM3 },
      { labelKey: 'ui.selectedPeriod', value: report.totalVolumeM3 },
    ] : [];
  });
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected ids: string[] = [];
  protected from = localDay(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  protected to = localDay(new Date());
  protected compare = false;
  protected compareFrom = '';
  protected compareTo = '';

  async ngOnInit(): Promise<void> {
    this.busy.set(true);
    try {
      this.meters.set(await firstValueFrom(this.metersApi.getAll()));
      this.select(this.route.snapshot.queryParamMap.get('view') === 'history' ? 'history' : 'live');
    } catch {
      this.error.set('ui.couldNotLoadMeters');
    } finally {
      this.busy.set(false);
    }
    await Promise.all([this.updateLive(), this.updateConnectivity()]);
  }

  protected select(mode: 'live' | 'history' | 'pro'): void {
    this.mode.set(mode);
    this.ids = this.eligible()
      .slice(0, 1)
      .map((meter) => meter.id);
    this.clear();
    this.error.set('');
    if (mode === 'live' && !this.busy()) {
      void this.updateLive();
      void this.updateConnectivity();
    }
  }

  protected toggle(id: string, selected: boolean): void {
    this.ids = selected ? [...this.ids, id] : this.ids.filter((value) => value !== id);
    this.clear();
  }

  protected selectLiveMeter(id: string): void {
    this.ids = [id];
    this.flowSamples.set([]);
    this.reading.set(null);
    this.connectivity.set(null);
    this.error.set('');
    void this.updateLive();
    void this.updateConnectivity();
  }

  private async updateConnectivity(): Promise<void> {
    const meterId = this.ids[0];
    if (this.mode() !== 'live' || !meterId || this.connectivityPending) return;
    this.connectivityPending = true;
    try {
      const value = await firstValueFrom(
        this.devicesApi.connectivity(meterId).pipe(takeUntilDestroyed(this.destroyRef)),
        { defaultValue: null },
      );
      if (this.mode() === 'live' && this.ids[0] === meterId) this.connectivity.set(value);
    } catch {
      if (this.mode() === 'live' && this.ids[0] === meterId) {
        this.connectivity.set({ connectionState: 'UNAVAILABLE', lastContact: null });
      }
    } finally {
      this.connectivityPending = false;
      if (!this.destroyRef.destroyed && this.mode() === 'live' && this.ids[0] !== meterId) {
        void this.updateConnectivity();
      }
    }
  }

  private async updateLive(): Promise<void> {
    const meterId = this.ids[0];
    if (this.mode() !== 'live' || !meterId || this.busy() || this.livePending) return;

    this.livePending = true;
    try {
      const overview = this.reading() ? null : await firstValueFrom(
        this.api.liveOverview([meterId], true).pipe(takeUntilDestroyed(this.destroyRef)),
        { defaultValue: [] },
      );
      const reading = overview ? overview[0] : await firstValueFrom(
        this.api.live(meterId).pipe(takeUntilDestroyed(this.destroyRef)),
        { defaultValue: null },
      );
      if (reading && this.mode() === 'live' && this.ids[0] === meterId) {
        this.reading.set(reading);
        if (overview?.[0]?.recentFlow) {
          this.flowSamples.set(overview[0].recentFlow
            .filter((sample) => Number.isFinite(Date.parse(sample.measuredAt)))
            .map((sample) => ({ at: sample.measuredAt, flow: sample.flowM3PerHour })));
        }
        const { measuredAt: at, flowM3PerHour: flow } = reading;
        if (at && flow != null && reading.freshness === 'current' && Number.isFinite(Date.parse(at))) {
          this.flowSamples.update((samples) => samples.at(-1)?.at === at
            ? samples
            : [...samples.slice(-7), { at, flow }]);
        }
        this.error.set('');
      }
    } catch {
      if (this.mode() === 'live' && this.ids[0] === meterId) {
        this.error.set('ui.couldNotCompleteTheQueryTryAgain');
      }
    } finally {
      this.livePending = false;
      if (!this.destroyRef.destroyed && this.mode() === 'live' && this.ids[0] !== meterId) {
        void this.updateLive();
      }
    }
  }

  protected async query(): Promise<void> {
    if (this.mode() === 'live' || !this.ids.length || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      this.clear();
      const period = dates(this.from, this.to);
      if (this.mode() === 'history') {
        this.history.set(await firstValueFrom(this.api.consumption(this.ids, ...period)));
      } else {
        const previous = this.compare ? dates(this.compareFrom, this.compareTo) : null;
        const [report, comparison] = await Promise.all([
          firstValueFrom(this.api.report(this.ids, ...period)),
          previous ? firstValueFrom(this.api.report(this.ids, ...previous)) : null,
        ]);
        this.report.set(report);
        this.comparison.set(comparison);
      }
    } catch (error) {
      this.clear();
      const status = (error as { status?: number }).status;
      this.error.set(
        status === 403
          ? 'ui.thisQueryRequiresPermissionForEachMeter'
          : error instanceof Error
            ? error.message
            : 'ui.couldNotCompleteTheQueryTryAgain',
      );
    } finally {
      this.busy.set(false);
    }
  }

  protected comparedVolume(id: string): number | null {
    return this.comparison()?.meterRows.find((row) => row.meterId === id)?.volumeM3 ?? null;
  }

  protected label(id: string): string {
    return this.meters().find((meter) => meter.id === id)?.displayName ?? id;
  }

  protected clear(): void {
    this.flowSamples.set([]);
    this.reading.set(null);
    this.connectivity.set(null);
    this.history.set(null);
    this.report.set(null);
    this.comparison.set(null);
  }
}
