import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../../environments/environment';

export interface Reading {
  measuredAt: string | null;
  totalVolumeM3: number | null;
  pressureKpa: number | null;
  flowM3PerHour?: number | null;
  deviceConnected?: boolean | null;
  gasDetected: boolean | null;
  valveOpen: boolean | null;
  freshness: string;
}

export interface MeterReading extends Reading {
  meterId: string;
  recentFlow?: { measuredAt: string; flowM3PerHour: number }[] | null;
}

export interface ConsumptionRow {
  meterId: string;
  volumeM3: number;
  estimatedCost: number;
}

export interface Consumption {
  dailyConsumption?: { date: string; volumeM3: number }[];
  currency: string;
  totalVolumeM3: number;
  totalEstimatedCost: number;
  meters: (ConsumptionRow & {
    monthlyEstimateM3: number | null;
    monthlyEstimateCost: number | null;
    readingsCount: number;
    stale: boolean;
  })[];
}

export interface Report {
  currency: string;
  totalVolumeM3: number;
  totalEstimatedCost: number;
  meterRows: ConsumptionRow[];
}

export interface Alert {
  id: number;
  propertyId?: string;
  supplyPointId: string;
  ruleName: string;
  metric: string;
  threshold: number;
  measuredValue: number;
  condition: string;
  severity: string;
  severityLabel: string;
  status: string;
  statusLabel: string;
  instructions: string;
  measuredAt?: string;
  leakDetected?: boolean | null;
  observedValveOpen?: boolean | null;
  autonomousActuationReported?: boolean | null;
  autonomousActuationResult?: 'SUCCEEDED' | 'FAILED' | 'UNKNOWN' | null;
  createdAt: string;
}

export interface Notice {
  id: number;
  subject: string;
  body: string;
  channel: string;
  status: string;
  statusLabel: string;
  createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class AnalyticsApi {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiUrl;

  live(meterId: string) {
    return this.http.get<Reading>(this.base + '/analytics/live', { params: { meterId } });
  }

  liveOverview(meterIds: string[], includeRecentFlow = false) {
    return this.http.get<MeterReading[]>(this.base + '/analytics/live/overview', { params: includeRecentFlow ? { meterIds, includeRecentFlow } : { meterIds } });
  }

  consumption(meterIds: string[], from: string, to: string) {
    return this.http.get<Consumption>(this.base + '/analytics/consumption', {
      params: this.period(meterIds, from, to),
    });
  }

  report(meterIds: string[], from: string, to: string) {
    return this.http.get<Report>(this.base + '/analytics/reports', {
      params: this.period(meterIds, from, to),
    });
  }

  alerts(page: number) {
    return this.http.get<Alert[]>(this.base + '/alerts', { params: { page, size: 20 } });
  }

  notices(page: number) {
    return this.http.get<Notice[]>(this.base + '/notifications', { params: { page, size: 20 } });
  }

  alertNotices(id: number) {
    return this.http.get<Notice[]>(this.base + '/alerts/' + id + '/notifications');
  }

  transition(id: number, action: 'acknowledge' | 'resolve') {
    return this.http.post<Alert>(this.base + '/alerts/' + id + '/' + action, {});
  }

  private period(meterIds: string[], from: string, to: string): HttpParams {
    return new HttpParams({ fromObject: { meterIds, from, to } });
  }
}
