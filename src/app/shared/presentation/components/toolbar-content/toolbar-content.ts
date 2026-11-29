import { Component, computed, inject, input, output } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatToolbar, MatToolbarRow } from '@angular/material/toolbar';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { TranslatePipe } from '@ngx-translate/core';
import { AuthStore } from '../../../../modules/iam/application/auth.store';

@Component({
  selector: 'app-toolbar-content',
  imports: [
    RouterLink,
    MatToolbar,
    MatToolbarRow,
    MatIconButton,
    MatIcon,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    TranslatePipe,
  ],
  templateUrl: './toolbar-content.html',
  styleUrl: './toolbar-content.css',
})
export class ToolbarContent {
  readonly sidebarHidden = input(false);
  readonly sidebarToggled = output<void>();

  private readonly authStore = inject(AuthStore);
  private readonly router = inject(Router);


  protected readonly currentUser = this.authStore.currentUser;
  protected readonly profile = this.authStore.profile;
  protected readonly initials = this.authStore.initials;

  protected readonly roleKey = computed(() => {
    if (this.authStore.isSuperAdmin()) return 'toolbar.role.admin';
    return this.authStore.isDelegated() ? 'toolbar.role.delegated' : 'toolbar.role.owner';
  });

  protected logout(): void {
    this.authStore.logout();
    this.router.navigate(['/sign-in']);
  }
}
