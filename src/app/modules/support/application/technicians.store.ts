import { Injectable, computed, inject, signal } from '@angular/core';
import { Technician } from '../domain/model/technician.entity';
import { SupportApi } from '../infrastructure/support-api';
import { TechnicianInputResource } from '../infrastructure/support-response';

@Injectable({ providedIn: 'root' })
export class TechniciansStore {
  private readonly api = inject(SupportApi);

  private readonly itemsSignal = signal<Technician[]>([]);
  readonly items = this.itemsSignal.asReadonly();

  private readonly loadingSignal = signal(false);
  readonly loading = this.loadingSignal.asReadonly();

  private readonly savingSignal = signal(false);
  readonly saving = this.savingSignal.asReadonly();

  private readonly errorSignal = signal<string | null>(null);
  readonly error = this.errorSignal.asReadonly();

  readonly count = computed(() => this.itemsSignal().length);
  readonly availableItems = computed(() =>
    this.items().filter((technician) => technician.available && technician.active),
  );
  readonly availableCount = computed(() => this.availableItems().length);

  load(): void {
    this.loadingSignal.set(true);
    this.errorSignal.set(null);
    this.api.getTechnicians().subscribe({
      next: (items) => {
        this.itemsSignal.set(items);
        this.loadingSignal.set(false);
      },
      error: (err) => {
        this.errorSignal.set(this.messageFrom(err));
        this.loadingSignal.set(false);
      },
    });
  }

  clearError(): void {
    this.errorSignal.set(null);
  }

  save(
    input: TechnicianInputResource & { available?: boolean },
    editing: Technician | null,
    onSuccess: () => void,
  ): void {
    if (this.saving()) return;
    this.clearError();
    this.savingSignal.set(true);
    const request = editing
      ? this.api.updateTechnician(editing.id, input)
      : this.api.createTechnician(input);
    request.subscribe({
      next: (technician) => {
        this.itemsSignal.update((items) =>
          editing ? items.map((item) => item.id === technician.id ? technician : item) : [...items, technician],
        );
        this.savingSignal.set(false);
        onSuccess();
      },
      error: (err) => {
        this.savingSignal.set(false);
        this.errorSignal.set(this.messageFrom(err));
      },
    });
  }

  private messageFrom(err: unknown): string {
    return err instanceof Error && err.message
      ? err.message
      : 'Could not complete the operation.';
  }
}
