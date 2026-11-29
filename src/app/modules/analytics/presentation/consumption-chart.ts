import { DecimalPipe } from '@angular/common';
import { Component, computed, input, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

interface ChartPoint {
  label?: string;
  labelKey?: string;
  value: number;
  at?: number;
}

@Component({
  selector: 'app-consumption-chart',
  imports: [DecimalPipe, TranslatePipe],
  templateUrl: './consumption-chart.html',
  styleUrl: './consumption-chart.css',
})
export class ConsumptionChart {
  readonly rows = input.required<ChartPoint[]>();
  readonly unit = input('m³');
  readonly showWhenEmpty = input(false);
  protected readonly selectedPoint = signal<number | null>(null);
  readonly titleKey = input.required<string>();
  readonly lang = input.required<string>();

  protected readonly axisMax = computed(() => {
    const max = Math.max(0, ...this.rows().map((row) => row.value));
    return max === 0 ? 1 : Number(max.toPrecision(3)) < max ? max : Number(max.toPrecision(3));
  });

  protected readonly points = computed(() => {
    const rows = this.rows();
    const first = rows[0]?.at;
    const last = rows.at(-1)?.at;
    return rows.map((row, index) => ({
      ...row,
      x: 12 + 536 * (rows.length === 1 ? 0.5 : first != null && last != null && last > first && row.at != null
        ? (row.at - first) / (last - first) : index / (rows.length - 1)),
      y: 124 - 112 * row.value / this.axisMax(),
    }));
  });

  protected readonly line = computed(() => this.points().map(({ x, y }) => `${x},${y}`).join(' '));
}
