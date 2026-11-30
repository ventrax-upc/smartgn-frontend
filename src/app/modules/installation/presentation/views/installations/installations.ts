import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DestroyRef } from '@angular/core';
import { InstallationsApi, InstallationTargetOption } from '../../../infrastructure/installations-api';
import { FormDialog } from '../../../../../shared/presentation/components/form-dialog';
import { SmartgnSelect } from '../../../../../shared/presentation/components/smartgn-select';
import { EmptyState, LoadingState } from '../../../../../shared/presentation/components/view-state';
import { MatSelectModule } from '@angular/material/select';
import { pollWhileVisible } from '../../../../../shared/application/visible-polling';
import { LanguageService } from '../../../../../shared/application/language.service';
import { TranslatePipe } from '@ngx-translate/core';
import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { MatIcon } from '@angular/material/icon';
import { MatDialog } from '@angular/material/dialog';
import { InstallationsStore } from '../../../application/installations.store';
import { InstallersStore } from '../../../application/installers.store';
import { Installation, InstallationStatus } from '../../../domain/model/installation.entity';
import { ConfirmDialog } from '../../../../../shared/presentation/components/confirm-dialog/confirm-dialog';

@Component({
  selector: 'app-installations',
  imports: [FormDialog, SmartgnSelect, EmptyState, LoadingState, MatSelectModule, TranslatePipe, DatePipe, MatIcon],
  templateUrl: './installations.html',
  styleUrl: './installations.css',
})
export class InstallationsPage implements OnInit {
  protected readonly lang = inject(LanguageService).lang;
  private readonly store = inject(InstallationsStore);
  private readonly api = inject(InstallationsApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly installersStore = inject(InstallersStore);
  private readonly dialog = inject(MatDialog);

  protected readonly items = this.store.visibleItems;
  protected readonly loading = this.store.loading;
  protected readonly saving = this.store.saving;
  protected readonly error = this.store.error;
  protected readonly openCount = this.store.openCount;
  protected readonly completedCount = this.store.completedCount;
  protected readonly inProgressCount = this.store.inProgressCount;
  protected readonly installersLoading = this.installersStore.loading;
  protected readonly installersError = this.installersStore.error;
  protected readonly installers = this.installersStore.items;
  protected readonly success = signal<string | null>(null);
  protected readonly selection = signal<Record<string, string>>({});

  protected readonly statuses: Array<InstallationStatus | 'ALL'> = [
    'ALL',
    'PROVISIONAL',
    'PENDING',
    'ASSIGNED',
    'IN_PROGRESS',
    'COMPLETED',
    'CANCELLED',
  ];

  constructor() {
    pollWhileVisible(30000, () => this.reload());
  }

  ngOnInit(): void {
    this.store.load();
    this.installersStore.load();
  }

  protected readonly statusFilter = this.store.statusFilter;

  protected filterStatus(status: InstallationStatus | 'ALL'): void {
    this.store.setStatusFilter(status);
  }

  private reload(): void {
    if (this.loading() || this.saving() || this.reviewing() || this.linking()) return;
    this.store.load();
    this.installersStore.load();
  }

  protected selectInstaller(installation: Installation, installerId: string): void {
    this.selection.update((current) => ({ ...current, [installation.id]: installerId }));
  }

  protected selectedInstaller(installation: Installation): string {
    return this.selection()[installation.id] ?? '';
  }

  protected assign(installation: Installation): void {
    const installerId = this.selectedInstaller(installation);
    if (!installation.canAssign || !installerId) return;
    this.store.assign(installation, installerId, {
      onSuccess: () => this.success.set('ui.installerAssigned'),
    });
  }

  protected readonly linking = signal<{ installation: Installation } | null>(null);
  protected readonly targetOptions = signal<InstallationTargetOption[]>([]);
  protected readonly targetLoading = signal(false);
  protected readonly targetError = signal<string | null>(null);
  protected readonly targetSelection = signal('');
  protected readonly targetSubmitted = signal(false);

  protected openTarget(installation: Installation): void {
    const request = { installation };
    this.linking.set(request);
    this.targetOptions.set([]);
    this.targetError.set(null);
    this.targetSelection.set('');
    this.targetSubmitted.set(false);
    this.targetLoading.set(true);
    this.api.getTargetOptions(installation.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (options) => {
        if (this.linking() !== request) return;
        this.targetOptions.set(options);
        this.targetLoading.set(false);
      },
      error: (err: Error) => {
        if (this.linking() !== request) return;
        this.targetError.set(err.message);
        this.targetLoading.set(false);
      },
    });
  }

  protected linkTarget(installation: Installation): void {
    const option = this.targetOptions().find(({ supplyPointId }) => supplyPointId === this.targetSelection());
    if (!option || this.saving()) return;
    this.targetSubmitted.set(true);
    this.store.linkTarget(installation, option, () => {
      this.linking.set(null);
      this.success.set('installationTarget.linked');
    });
  }

  protected readonly reviewing = signal<Installation | null>(null);
  protected readonly reviewInstallerId = signal('');
  protected readonly reviewSubmitted = signal(false);

  protected openCorrectiveReview(installation: Installation): void {
    this.reviewSubmitted.set(false);
    this.reviewInstallerId.set('');
    this.reviewing.set(installation);
    if (!this.installersLoading()) this.installersStore.load();
  }

  protected reviewInstallers(installation: Installation) {
    return this.availableInstallers().filter(candidate =>
      candidate.id !== installation.installerId && Boolean(candidate.accreditationCode?.trim()),
    );
  }

  protected correctiveReview(installation: Installation, installerId: string, reason: string): void {
    if (!this.reviewInstallers(installation).some(candidate => candidate.id === installerId) ||
        !reason.trim() || this.saving() || this.installersLoading() || this.installersError()) return;
    this.reviewSubmitted.set(true);
    this.store.correctiveReview(installation, installerId, reason.trim(), () => {
      this.reviewing.set(null);
      this.success.set('installationReview.created');
      this.installersStore.load();
    });
  }

  protected start(installation: Installation): void {
    this.store.changeStatus(installation, 'IN_PROGRESS', {
      onSuccess: () => this.success.set('ui.installationMovedToInProgress'),
    });
  }

  protected complete(installation: Installation): void {
    this.store.changeStatus(installation, 'COMPLETED', {
      onSuccess: () => this.success.set('ui.installationCompleted'),
    });
  }

  protected cancel(installation: Installation): void {
    const ref = this.dialog.open(ConfirmDialog, {
      data: {
        titleKey: 'Cancel installation',
        messageKey: `Cancel the installation for ${installation.pointName || installation.pointId}? The record is preserved for audit.`,
        confirmKey: 'Cancel installation',
        iconName: 'cancel',
      },
    });
    ref.afterClosed().subscribe((confirmed) => {
      if (confirmed) {
        this.store.cancel(installation, 'Cancelled from the SmartGN operations console', {
          onSuccess: () => this.success.set('ui.installationCancelled'),
        });
      }
    });
  }

  protected installerLabel(installation: Installation): string {
    return installation.installerName ||
      this.installers().find((installer) => installer.id === installation.installerId)?.fullName ||
      installation.installerId || '';
  }

  protected availableInstallers() {
    return this.installers().filter((installer) => installer.enabled && installer.available);
  }

  protected showChip(status: InstallationStatus, value: string): boolean {
    return status === value;
  }
}
