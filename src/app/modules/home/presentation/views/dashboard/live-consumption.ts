import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom, forkJoin } from 'rxjs';
import { ConsumptionChart } from '../../../../analytics/presentation/consumption-chart';
import { AnalyticsApi, MeterReading } from '../../../../analytics/infrastructure/analytics-api';
import { Meter } from '../../../../installation/domain/model/meter.entity';
import { LanguageService } from '../../../../../shared/application/language.service';
import { pollWhileVisible } from '../../../../../shared/application/visible-polling';

@Component({
  selector: 'app-live-consumption',
  imports: [ConsumptionChart, DatePipe, DecimalPipe, MatIcon, RouterLink, TranslatePipe],
  templateUrl: './live-consumption.html',
  styleUrl: './live-consumption.css',
})
export class LiveConsumption {
  readonly meters = input.required<Meter[]>();
  protected readonly lang = inject(LanguageService).lang;
  protected readonly readings = signal<Record<string, MeterReading>>({});
  private readonly samples = signal<Record<string, { at: number; value: number }[]>>({});
  protected readonly chartByMeter = computed<Partial<Record<string, { at: number; value: number; label: string }[]>>>(() => {
    const format = new Intl.DateTimeFormat(this.lang(), { hour: 'numeric', minute: '2-digit', second: '2-digit' });
    return Object.fromEntries(Object.entries(this.samples()).map(([meterId, points]) => [
      meterId, points.map((point) => ({ ...point, label: format.format(point.at) })),
    ]));
  });
  protected readonly unavailable = signal(false);
  private readonly api = inject(AnalyticsApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly meterIds = computed(() => this.meters().map((meter) => meter.id));
  private pending = false;
  private loadedIds?: string[];

  constructor() {
    effect(() => { void this.refresh(this.meterIds()); });
    pollWhileVisible(3000, () => void this.refresh(this.meterIds()));
  }

  private async refresh(ids: string[]): Promise<void> {
    if (this.pending || !ids.length || this.destroyRef.destroyed) return;
    this.pending = true;
    try {
      const requests = [];
      for (let start = 0; start < ids.length; start += 100) {
        requests.push(this.api.liveOverview(ids.slice(start, start + 100), this.loadedIds !== ids));
      }
      const batches = await firstValueFrom(forkJoin(requests).pipe(takeUntilDestroyed(this.destroyRef)), {
        defaultValue: [],
      });
      if (ids === this.meterIds() && !this.destroyRef.destroyed) {
        this.loadedIds = ids;
        const readings = batches.flat();
        this.readings.set(Object.fromEntries(readings.map((reading) => [reading.meterId, reading])));
        this.samples.update((previous) => Object.fromEntries(readings.map((reading) => {
          const samples = reading.recentFlow?.map((sample) => ({
            at: Date.parse(sample.measuredAt), value: sample.flowM3PerHour,
          })).filter((sample) => Number.isFinite(sample.at)) ?? previous[reading.meterId] ?? [];
          const at = Date.parse(reading.measuredAt ?? '');
          const value = reading.flowM3PerHour;
          return [reading.meterId, reading.deviceConnected !== false && reading.freshness === 'current' &&
            Number.isFinite(at) && value != null && (samples.at(-1)?.at ?? 0) < at
            ? [...samples.slice(-7), { at, value }]
            : samples];
        })));
        this.unavailable.set(false);
      }
    } catch {
      if (ids === this.meterIds() && !this.destroyRef.destroyed) {
        this.readings.set({});
        this.unavailable.set(true);
      }
    } finally {
      this.pending = false;
      if (!this.destroyRef.destroyed && ids !== this.meterIds()) void this.refresh(this.meterIds());
    }
  }
}
