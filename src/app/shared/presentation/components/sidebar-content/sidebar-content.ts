import { Component, ElementRef, computed, inject, input, output, viewChild } from '@angular/core';
import { IsActiveMatchOptions, RouterLink, RouterLinkActive } from '@angular/router';
import { MatIcon } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';
import { AuthStore } from '../../../../modules/iam/application/auth.store';

interface SidebarOption {
  link: string;
  label: string;
  icon: string;
  includeChildren?: boolean;
}

/*
  Sidebar navigation follows the real session: the same USER role has two
  different menus depending on accountKind (principal owner vs delegated
  subuser), while SuperAdmin sees the operations console only.
*/
@Component({
  selector: 'app-sidebar-content',
  imports: [RouterLink, RouterLinkActive, MatIcon, TranslatePipe],
  templateUrl: './sidebar-content.html',
  styleUrl: './sidebar-content.css',
})
export class SidebarContent {
  private readonly authStore = inject(AuthStore);
  readonly menuOpen = input(false);
  readonly menuClosed = output<void>();
  readonly menuToggle = output<void>();
  private readonly more = viewChild<ElementRef<HTMLButtonElement>>('more');
  protected readonly quickLinks = ['/home', '/monitoring', '/support/tickets', '/alerts'];

  focusMore(): void {
    this.more()?.nativeElement.focus({ preventScroll: true });
  }

  protected closeMenu(): void {
    if (this.menuOpen()) this.menuClosed.emit();
  }

  private readonly principalOptions: SidebarOption[] = [
    { link: '/home', label: 'sidebar.home', icon: 'grid_view' },
    { link: '/installation/properties', label: 'sidebar.properties', icon: 'home_work' },
    { link: '/installation/meters', label: 'sidebar.meters', icon: 'speed' },
    { link: '/monitoring', label: 'sidebar.monitoring', icon: 'show_chart' },
    { link: '/installation/devices', label: 'sidebar.devices', icon: 'developer_board' },
    { link: '/account/subusers', label: 'sidebar.subusers', icon: 'group' },
    { link: '/payments/subscription', label: 'sidebar.subscription', icon: 'workspace_premium' },
    { link: '/payments/history', label: 'sidebar.payments', icon: 'receipt_long' },
    { link: '/alerts', label: 'sidebar.alerts', icon: 'notifications' },
    { link: '/support/tickets', label: 'sidebar.tickets', icon: 'support_agent', includeChildren: true },
    { link: '/support/visits', label: 'sidebar.visits', icon: 'event' },
    { link: '/support/guides', label: 'sidebar.guides', icon: 'menu_book' },
    { link: '/account/profile', label: 'sidebar.profile', icon: 'person' },
  ];

  private readonly delegatedOptions: SidebarOption[] = [
    { link: '/home', label: 'sidebar.home', icon: 'grid_view' },
    { link: '/installation/meters', label: 'sidebar.meters', icon: 'speed' },
    { link: '/monitoring', label: 'sidebar.monitoring', icon: 'show_chart' },
    { link: '/installation/devices', label: 'sidebar.devices', icon: 'developer_board' },
    { link: '/alerts', label: 'sidebar.alerts', icon: 'notifications' },
    { link: '/support/tickets', label: 'sidebar.tickets', icon: 'support_agent', includeChildren: true },
    { link: '/support/visits', label: 'sidebar.visits', icon: 'event' },
    { link: '/support/guides', label: 'sidebar.guides', icon: 'menu_book' },
    { link: '/account/profile', label: 'sidebar.profile', icon: 'person' },
  ];

  private readonly adminOptions: SidebarOption[] = [
    { link: '/home', label: 'sidebar.home', icon: 'grid_view' },
    { link: '/installation/installations', label: 'sidebar.installations', icon: 'home_repair_service' },
    { link: '/installation/devices', label: 'sidebar.devices', icon: 'developer_board' },
    { link: '/installation/installers', label: 'sidebar.installers', icon: 'engineering' },
    { link: '/alerts', label: 'sidebar.alerts', icon: 'notifications' },
    { link: '/support/tickets', label: 'sidebar.tickets', icon: 'support_agent', includeChildren: true },
    { link: '/support/visits', label: 'sidebar.visits', icon: 'event' },
    { link: '/support/technicians', label: 'sidebar.technicians', icon: 'badge' },
    { link: '/support/guides', label: 'sidebar.guides', icon: 'menu_book' },
    { link: '/account/profile', label: 'sidebar.profile', icon: 'person' },
  ];

  protected readonly pageMatch: IsActiveMatchOptions = {
    paths: 'exact',
    queryParams: 'ignored',
    matrixParams: 'ignored',
    fragment: 'ignored',
  };

  protected readonly sectionMatch: IsActiveMatchOptions = { ...this.pageMatch, paths: 'subset' };

  protected readonly options = computed<SidebarOption[]>(() => {
    if (this.authStore.isSuperAdmin()) return this.adminOptions;
    return this.authStore.isDelegated() ? this.delegatedOptions : this.principalOptions;
  });

  protected readonly shortcuts = computed(() => this.quickLinks.flatMap((link) =>
    this.options().filter((option) => option.link === link),
  ));

  protected readonly groups = computed(() => [
    { label: 'dashboardDesign.operations', items: this.options().filter(({link}) => link === '/home' || link.startsWith('/installation/') || link === '/monitoring') },
    { label: 'dashboardDesign.accessAndBilling', items: this.options().filter(({link}) => link === '/account/subusers' || link.startsWith('/payments/')) },
    { label: 'dashboardDesign.supportAndAccount', items: this.options().filter(({link}) => link === '/alerts' || link.startsWith('/support/') || link === '/account/profile') },
  ].filter((group) => group.items.length));
  private readonly footerLinks = ['/support/guides', '/account/profile'];
  protected readonly desktopGroups = computed(() => [
    ...this.groups().map((group) => ({
      label: group.label,
      items: group.items.filter((option) => !this.footerLinks.includes(option.link)),
    })).filter((group) => group.items.length),
    { label: '', items: this.options().filter((option) => this.footerLinks.includes(option.link)) },
  ]);

  protected readonly moreGroups = computed(() => this.groups().map((group) => ({
    ...group, items: group.items.filter((option) => !this.quickLinks.includes(option.link)),
  })).filter((group) => group.items.length));
}
