import { TranslatePipe } from '@ngx-translate/core';
import { Component, OnInit, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIcon } from '@angular/material/icon';
import { MatDialog } from '@angular/material/dialog';
import { AuthStore } from '../../../application/auth.store';
import { ChangePasswordDialog } from '../change-password-dialog/change-password-dialog';
import { ThemeService } from '../../../../../shared/application/theme.service';
import { LanguageService } from '../../../../../shared/application/language.service';

@Component({
  selector: 'app-profile',
  imports: [TranslatePipe, ReactiveFormsModule, MatIcon, RouterLink],
  templateUrl: './profile.html',
  styleUrl: './profile.css',
})
export class ProfilePage implements OnInit {
  private readonly authStore = inject(AuthStore);
  private readonly dialog = inject(MatDialog);

  protected readonly theme = inject(ThemeService);
  protected readonly language = inject(LanguageService);

  protected readonly user = this.authStore.currentUser;
  protected readonly profile = this.authStore.profile;

  protected readonly saving = signal(false);
  protected readonly success = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly form = new FormGroup({
    firstName: new FormControl('', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]),
    lastName: new FormControl('', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]),
    phone: new FormControl('', [Validators.pattern(/^\+?[0-9 ()-]{7,20}$/)]),
    address: new FormControl('', [Validators.maxLength(255)]),
  });

  constructor() {
    effect(() => {
      if (this.profile() && !this.form.dirty) this.patchFromProfile();
    });
  }

  ngOnInit(): void {
    this.authStore.loadProfile();
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.success.set(null);
    this.error.set(null);
    const value = this.form.getRawValue();
    this.authStore.saveProfile(
      {
        firstName: value.firstName ?? '',
        lastName: value.lastName ?? '',
        phone: value.phone ?? '',
        address: value.address ?? '',
      },
      {
        onSuccess: () => {
          this.saving.set(false);
          this.success.set('ui.yourProfileWasSaved');
          this.patchFromProfile();
          this.form.markAsPristine();
        },
        onError: (message) => {
          this.saving.set(false);
          this.error.set(message);
        },
      },
    );
  }

  protected openChangePassword(): void {
    this.dialog.open(ChangePasswordDialog, { width: '440px', maxWidth: 'calc(100vw - 2rem)' });
  }

  private patchFromProfile(): void {
    const profile = this.profile();
    if (!profile) return;
    this.form.patchValue({
      firstName: profile.firstName,
      lastName: profile.lastName,
      phone: profile.phone,
      address: profile.address,
    });
  }
}
