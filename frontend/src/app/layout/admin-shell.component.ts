import { Component, ElementRef, HostListener, OnDestroy, ViewChild } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { Subscription, filter, interval, startWith, switchMap, of, catchError } from 'rxjs';
import { LUCIDE_ICONS, LucideIconProvider } from 'lucide-angular';
import { COMMON } from '../shared/shared-light';
import { ICONS } from '../shared/icons';
import { AuthService } from '../core/auth.service';
import { ApiService } from '../core/api.service';
import { SiteSettings } from '../core/site-settings.service';
import { ThemeService } from '../core/theme.service';
import { Title } from '@angular/platform-browser';

type NavItem = {
  key: string;
  label: string;
  icon: string;
  link: string;
  perm?: string | string[];
  exact?: boolean;
  grp?: string;
  /** Extra visibility check (e.g. area requires businesses). */
  when?: 'hasBusiness';
};

@Component({
  selector: 'ins-admin-shell', standalone: true, imports: [...COMMON],
  providers: [{ provide: LUCIDE_ICONS, multi: true, useValue: new LucideIconProvider(ICONS) }],
  styles: [`
    .admin-badge {
      font-size: .62rem; font-weight: 800; letter-spacing: .06em; text-transform: uppercase;
      background: linear-gradient(135deg, #F97316, #EA580C); color: #fff;
      padding: .15rem .45rem; border-radius: .4rem; vertical-align: middle; margin-left: .35rem;
    }
    .user-menu, .notif-menu { position: relative; }
    .user-chip {
      display: inline-flex; align-items: center; gap: .45rem;
      background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 999px;
      padding: .25rem .7rem .25rem .3rem; font-size: .82rem; font-weight: 600;
      cursor: pointer; color: inherit; line-height: 1.2;
    }
    .user-chip:hover, .user-chip.open { background: #F1F5F9; border-color: #CBD5E1; }
    .user-chip .av {
      width: 28px; height: 28px; border-radius: 50%; background: linear-gradient(135deg, #6366F1, #4F46E5);
      color: #fff; display: grid; place-items: center; font-size: .7rem; font-weight: 800;
    }
    .user-chip .chev { opacity: .55; transition: transform .15s ease; }
    .user-chip.open .chev { transform: rotate(180deg); }
    .icon-btn {
      width: 36px; height: 36px; border-radius: 999px; border: 1px solid #E2E8F0;
      background: #F8FAFC; color: #334155; display: inline-grid; place-items: center;
      position: relative; padding: 0;
    }
    .icon-btn:hover, .icon-btn.open { background: #F1F5F9; border-color: #CBD5E1; color: #0F172A; }
    .icon-btn .badge-dot {
      position: absolute; top: 2px; right: 2px; min-width: 16px; height: 16px; padding: 0 4px;
      border-radius: 999px; background: #DC2626; color: #fff; font-size: .62rem; font-weight: 800;
      display: grid; place-items: center; line-height: 1; border: 2px solid #fff;
    }
    .user-dd, .notif-dd {
      position: absolute; right: 0; top: calc(100% + .4rem); z-index: 1050;
      min-width: 200px; padding: .4rem;
      background: #fff; border: 1px solid #E2E8F0; border-radius: .85rem;
      box-shadow: 0 12px 32px rgba(15, 23, 42, .12);
    }
    .notif-dd { width: min(360px, 92vw); padding: 0; overflow: hidden; }
    .notif-dd .hd {
      display: flex; justify-content: space-between; align-items: center; gap: .5rem;
      padding: .7rem .9rem; border-bottom: 1px solid #E2E8F0; font-weight: 700; font-size: .88rem;
    }
    .notif-dd .hd button { border: 0; background: transparent; color: #4F46E5; font-size: .78rem; font-weight: 650; padding: 0; }
    .notif-dd .item {
      display: block; width: 100%; text-align: left; border: 0; background: transparent;
      padding: .75rem .9rem; border-bottom: 1px solid #F1F5F9; cursor: pointer;
    }
    .notif-dd .item:hover { background: #F8FAFC; }
    .notif-dd .item.unread { background: #F8FAFF; }
    .notif-dd .item .t { font-size: .84rem; font-weight: 650; color: #0F172A; }
    .notif-dd .item .s { font-size: .72rem; color: #64748B; margin-top: .15rem; }
    .notif-dd .empty { padding: 1.2rem .9rem; text-align: center; color: #94A3B8; font-size: .84rem; }
    .user-dd a, .user-dd button {
      display: flex; align-items: center; gap: .55rem; width: 100%;
      padding: .55rem .7rem; border: 0; background: transparent; border-radius: .55rem;
      font-size: .86rem; font-weight: 600; color: #0F172A; text-decoration: none; text-align: left;
    }
    .user-dd a:hover, .user-dd button:hover { background: #F8FAFC; }
    .user-dd .danger { color: #DC2626; }
    .user-dd .danger:hover { background: #FEF2F2; }
    .user-dd hr { margin: .35rem .4rem; border-color: #E2E8F0; opacity: 1; }

    :host-context(html[data-panel-theme='dark']) .user-chip,
    :host-context(html[data-panel-theme='dark']) .icon-btn {
      background: #1E293B; border-color: #334155; color: #E2E8F0;
    }
    :host-context(html[data-panel-theme='dark']) .user-chip:hover,
    :host-context(html[data-panel-theme='dark']) .user-chip.open,
    :host-context(html[data-panel-theme='dark']) .icon-btn:hover,
    :host-context(html[data-panel-theme='dark']) .icon-btn.open {
      background: #334155; border-color: #475569; color: #fff;
    }
    :host-context(html[data-panel-theme='dark']) .user-dd,
    :host-context(html[data-panel-theme='dark']) .notif-dd {
      background: #111827; border-color: #1F2937; color: #E2E8F0;
    }
    :host-context(html[data-panel-theme='dark']) .user-dd a,
    :host-context(html[data-panel-theme='dark']) .user-dd button,
    :host-context(html[data-panel-theme='dark']) .notif-dd .item .t { color: #E2E8F0; }
    :host-context(html[data-panel-theme='dark']) .user-dd a:hover,
    :host-context(html[data-panel-theme='dark']) .user-dd button:hover,
    :host-context(html[data-panel-theme='dark']) .notif-dd .item:hover { background: #1E293B; }
    :host-context(html[data-panel-theme='dark']) .notif-dd .hd { border-bottom-color: #1F2937; }
    :host-context(html[data-panel-theme='dark']) .notif-dd .item { border-bottom-color: #1F2937; }
    :host-context(html[data-panel-theme='dark']) .notif-dd .item.unread { background: #172554; }
    :host-context(html[data-panel-theme='dark']) .icon-btn .badge-dot { border-color: #111827; }
  `],
  template: `
  <div class="panel-app" [class.collapsed]="sidebarCollapsed">
    <div class="panel-overlay d-lg-none" *ngIf="menu" (click)="menu=false"></div>
    <aside class="panel-side panel-side-dark p-3" [class.open]="menu">
      <a routerLink="/admin" class="panel-brand d-flex align-items-center mb-3" (click)="menu=false" [attr.title]="name">
        <img *ngIf="logo" class="panel-brand-logo" [src]="logo" [alt]="name" style="max-height:30px">
        <span class="panel-brand-text" *ngIf="!logo">{{ name }}<span class="dot">.</span></span>
        <span class="panel-brand-mark" *ngIf="!logo" aria-hidden="true">{{ name.charAt(0) }}</span>
        <span class="admin-badge">Admin</span>
      </a>
      <nav class="nav flex-column gap-1 flex-grow-1" (click)="menu=false">
        <ng-container *ngFor="let it of navItems; let i = index">
          <div class="panel-nav-grp" *ngIf="it.grp && (i === 0 || navItems[i - 1].grp !== it.grp)">{{ it.grp }}</div>
          <hr class="my-2" *ngIf="it.key === 'area' && (i === 0 || navItems[i - 1].key !== 'area')">
          <a class="panel-nav-link" [routerLink]="it.link" [routerLinkActiveOptions]="it.exact ? {exact:true} : {exact:false}" routerLinkActive="active" [attr.title]="it.label">
            <lucide-icon [name]="it.icon" [size]="17"></lucide-icon><span class="panel-nav-text">{{ it.label }}</span>
          </a>
        </ng-container>
      </nav>
    </aside>

    <div class="panel-main">
      <header class="panel-top px-3 px-lg-4 py-2 d-flex align-items-center gap-2">
        <button type="button" class="btn btn-sm btn-outline-secondary d-lg-none" (click)="menu=!menu" aria-label="Menu">
          <lucide-icon name="menu" [size]="18"></lucide-icon>
        </button>
        <button type="button" class="btn btn-sm btn-outline-secondary d-none d-lg-inline-flex"
          (click)="toggleSidebar()"
          [attr.aria-label]="sidebarCollapsed ? 'Espandi menu' : 'Comprimi menu'"
          [attr.title]="sidebarCollapsed ? 'Espandi menu' : 'Comprimi menu'">
          <lucide-icon [name]="sidebarCollapsed ? 'panel-right' : 'panel-left'" [size]="18"></lucide-icon>
        </button>
        <div class="min-w-0">
          <div class="fw-bold text-truncate" style="letter-spacing:-.02em">{{ pageTitle }}</div>
          <div class="fs-7 text-muted text-truncate d-none d-sm-block">Backoffice · {{ name }}</div>
        </div>
        <div class="ms-auto d-flex align-items-center gap-2">
          <a routerLink="/" class="btn btn-sm btn-outline-secondary d-none d-md-inline-flex"><lucide-icon name="external-link" [size]="14"></lucide-icon> Portale</a>

          <button type="button" class="icon-btn" (click)="theme.toggle()"
            [attr.title]="theme.isDark ? 'Tema chiaro' : 'Tema scuro'"
            [attr.aria-label]="theme.isDark ? 'Passa al tema chiaro' : 'Passa al tema scuro'">
            <lucide-icon [name]="theme.isDark ? 'sun' : 'moon'" [size]="16"></lucide-icon>
          </button>

          <div class="notif-menu" #notifMenu>
            <button type="button" class="icon-btn" [class.open]="notifOpen" (click)="toggleNotif($event)"
              aria-label="Notifiche" [attr.aria-expanded]="notifOpen">
              <lucide-icon name="bell" [size]="16"></lucide-icon>
              <span class="badge-dot" *ngIf="unreadCount > 0">{{ unreadCount > 9 ? '9+' : unreadCount }}</span>
            </button>
            <div class="notif-dd" *ngIf="notifOpen" role="menu">
              <div class="hd">
                <span>Notifiche</span>
                <button type="button" *ngIf="unreadCount > 0" (click)="markAllRead()">Segna tutte lette</button>
              </div>
              <div class="empty" *ngIf="!notifications.length">Nessuna notifica</div>
              <button type="button" class="item" *ngFor="let n of notifications" [class.unread]="!n.read_at" (click)="openNotif(n)">
                <div class="t">{{ n.data?.title || n.data?.type || 'Notifica' }}</div>
                <div class="s">{{ n.created_at | date:'dd/MM/yyyy HH:mm' }}</div>
              </button>
            </div>
          </div>

          <div class="user-menu" #userMenu *ngIf="auth.user$ | async as u">
            <button type="button" class="user-chip" [class.open]="userOpen" (click)="userOpen=!userOpen; notifOpen=false; $event.stopPropagation()" [attr.aria-expanded]="userOpen" aria-haspopup="true">
              <span class="av">{{ initials(u) }}</span>
              <span class="d-none d-sm-inline">{{ u.first_name }}</span>
              <lucide-icon name="chevron-down" class="chev" [size]="14"></lucide-icon>
            </button>
            <div class="user-dd" *ngIf="userOpen" role="menu">
              <a routerLink="/admin/impostazioni" role="menuitem" (click)="userOpen=false"><lucide-icon name="settings" [size]="16"></lucide-icon>Impostazioni</a>
              <a routerLink="/" role="menuitem" (click)="userOpen=false"><lucide-icon name="external-link" [size]="16"></lucide-icon>Vai al sito</a>
              <hr>
              <button type="button" class="danger" role="menuitem" (click)="logout()"><lucide-icon name="log-out" [size]="16"></lucide-icon>Logout</button>
            </div>
          </div>
        </div>
      </header>
      <div class="panel-body">
        <div class="panel-body-inner"><router-outlet></router-outlet></div>
      </div>
      <footer class="panel-footer">
        <span>© {{ year }} {{ name }} · Backoffice</span>
        <span class="d-flex flex-wrap gap-3">
          <a routerLink="/admin" class="text-decoration-none">Dashboard</a>
          <a routerLink="/admin/impostazioni" class="text-decoration-none" *ngIf="auth.can('admin.settings.manage')">Impostazioni</a>
          <a routerLink="/area" class="text-decoration-none" *ngIf="(auth.user$ | async)?.businesses?.length">Area attivita'</a>
          <a routerLink="/" class="text-decoration-none">Portale</a>
        </span>
      </footer>
    </div>
  </div>`,
})
export class AdminShellComponent implements OnDestroy {
  private static readonly SIDEBAR_KEY = 'ins.admin.sidebarCollapsed';
  year = new Date().getFullYear();
  resources = [
    { key: 'promotions', label: 'Promozioni', icon: 'tag', perm: 'admin.billing.manage' },
    { key: 'banners', label: 'Banner', icon: 'megaphone', perm: 'admin.content.manage' },
    { key: 'cms-pages', label: 'Pagine CMS', icon: 'file-text', perm: 'admin.content.manage' },
  ];
  @ViewChild('userMenu') userMenu?: ElementRef<HTMLElement>;
  @ViewChild('notifMenu') notifMenu?: ElementRef<HTMLElement>;
  menu = false; userOpen = false; notifOpen = false; sidebarCollapsed = false; name = 'BizWeek'; logo = ''; pageTitle = 'Dashboard';
  navItems: NavItem[] = [];
  notifications: any[] = [];
  unreadCount = 0;
  private notifSub?: Subscription;

  private titles: Record<string, string> = {
    '/admin': 'Dashboard',
    '/admin/categorie': 'Categorie',
    '/admin/attivita': "Attivita'",
    '/admin/piani': 'Piani',
    '/admin/abbonamenti': 'Abbonamenti',
    '/admin/statistiche': 'Statistiche',
    '/admin/analytics': 'Analytics',
    '/admin/moderazione/recensioni': 'Recensioni',
    '/admin/moderazione/ticket': 'Ticket',
    '/admin/utenti': 'Utenti',
    '/admin/impostazioni': 'Impostazioni',
    '/admin/edit-home': 'Edit home',
  };

  private readonly defaultNav: NavItem[] = [
    { key: 'dashboard', label: 'Dashboard', icon: 'layout-dashboard', link: '/admin', perm: 'admin.dashboard.view', exact: true },
    { key: 'categorie', label: 'Categorie', icon: 'folder-kanban', link: '/admin/categorie', perm: 'admin.catalog.manage', grp: 'Contenuti' },
    { key: 'attivita', label: "Attivita'", icon: 'building-2', link: '/admin/attivita', perm: 'admin.businesses.manage', grp: 'Contenuti' },
    { key: 'piani', label: 'Piani', icon: 'crown', link: '/admin/piani', perm: ['admin.plans.manage', 'admin.billing.manage'], grp: 'Contenuti' },
    { key: 'abbonamenti', label: 'Abbonamenti', icon: 'receipt', link: '/admin/abbonamenti', perm: 'admin.billing.manage', grp: 'Contenuti' },
    { key: 'statistiche', label: 'Statistiche', icon: 'chart-bar', link: '/admin/statistiche', perm: 'admin.dashboard.view', grp: 'Contenuti' },
    { key: 'analytics', label: 'Analytics', icon: 'activity', link: '/admin/analytics', perm: ['admin.dashboard.view', 'admin.audit.view'], grp: 'Contenuti' },
    { key: 'cms-pages', label: 'Pagine CMS', icon: 'file-text', link: '/admin/archivi/cms-pages', perm: 'admin.content.manage', grp: 'Contenuti' },
    { key: 'promotions', label: 'Promozioni', icon: 'tag', link: '/admin/archivi/promotions', perm: 'admin.billing.manage', grp: 'Contenuti' },
    { key: 'banners', label: 'Banner', icon: 'megaphone', link: '/admin/archivi/banners', perm: 'admin.content.manage', grp: 'Contenuti' },
    { key: 'recensioni', label: 'Recensioni', icon: 'message-square-quote', link: '/admin/moderazione/recensioni', perm: 'admin.moderation.manage', grp: 'Contenuti' },
    { key: 'ticket', label: 'Ticket', icon: 'flag', link: '/admin/moderazione/ticket', perm: 'admin.moderation.manage', grp: 'Contenuti' },
    { key: 'utenti', label: 'Utenti', icon: 'users', link: '/admin/utenti', perm: 'admin.users.manage', grp: 'Sistema' },
    { key: 'edit-home', label: 'Edit home', icon: 'layout-template', link: '/admin/edit-home', perm: 'admin.settings.manage', grp: 'Sistema' },
    { key: 'impostazioni', label: 'Impostazioni', icon: 'settings', link: '/admin/impostazioni', perm: ['admin.settings.manage', 'admin.roles.manage'], grp: 'Sistema' },
  ];

  constructor(
    public auth: AuthService,
    public theme: ThemeService,
    private api: ApiService,
    private router: Router,
    private settings: SiteSettings,
    private title: Title,
  ) {
    this.name = settings.get('site.name', 'BizWeek');
    this.logo = settings.get('brand.logo_admin', '') || settings.get('brand.logo', '');
    if (this.auth.isBrowser) {
      this.sidebarCollapsed = localStorage.getItem(AdminShellComponent.SIDEBAR_KEY) === '1';
    }
    this.rebuildNav();
    settings.changes$.subscribe(() => {
      this.name = settings.get('site.name', 'BizWeek');
      this.logo = settings.get('brand.logo_admin', '') || settings.get('brand.logo', '');
      this.rebuildNav();
    });
    this.auth.user$.subscribe(() => {
      this.rebuildNav();
      this.bootNotifications();
    });
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => {
      this.userOpen = false;
      this.notifOpen = false;
      this.syncTitle();
    });
    this.syncTitle();
    this.bootNotifications();
  }

  ngOnDestroy() {
    this.notifSub?.unsubscribe();
  }

  @HostListener('document:click', ['$event'])
  onDocClick(e: MouseEvent) {
    const t = e.target as Node;
    if (this.userOpen) {
      const el = this.userMenu?.nativeElement;
      if (el && !el.contains(t)) this.userOpen = false;
    }
    if (this.notifOpen) {
      const el = this.notifMenu?.nativeElement;
      if (el && !el.contains(t)) this.notifOpen = false;
    }
  }

  toggleSidebar() {
    this.sidebarCollapsed = !this.sidebarCollapsed;
    if (this.auth.isBrowser) {
      localStorage.setItem(AdminShellComponent.SIDEBAR_KEY, this.sidebarCollapsed ? '1' : '0');
    }
  }

  toggleNotif(e: MouseEvent) {
    e.stopPropagation();
    this.notifOpen = !this.notifOpen;
    this.userOpen = false;
    if (this.notifOpen) {
      this.loadNotifications();
    }
  }

  initials(u: any): string {
    return ((u?.first_name?.[0] || '') + (u?.last_name?.[0] || '')).toUpperCase() || '?';
  }

  logout() {
    this.userOpen = false;
    this.auth.logout().subscribe(() => this.router.navigate(['/']));
  }

  openNotif(n: any) {
    if (!n.read_at) {
      this.api.post(`/notifications/${n.id}/read`, {}).subscribe({
        next: () => { n.read_at = new Date().toISOString(); this.recount(); },
        error: () => {},
      });
    }
    const path = n.data?.admin_path || n.data?.url || n.data?.path;
    this.notifOpen = false;
    if (typeof path === 'string' && path.startsWith('/')) {
      this.router.navigateByUrl(path);
    }
  }

  markAllRead() {
    this.api.post('/notifications/read-all', {}).subscribe({
      next: () => {
        this.notifications.forEach(n => n.read_at = n.read_at || new Date().toISOString());
        this.unreadCount = 0;
      },
      error: () => {},
    });
  }

  private bootNotifications() {
    this.notifSub?.unsubscribe();
    if (!this.auth.user) {
      this.notifications = [];
      this.unreadCount = 0;
      return;
    }
    this.notifSub = interval(60000).pipe(
      startWith(0),
      switchMap(() => this.api.page<any>('/notifications', { page: 1, per_page: 12 }).pipe(
        catchError(() => of({ items: [], meta: null })),
      )),
    ).subscribe(r => {
      this.notifications = r.items || [];
      this.recount();
    });
  }

  private loadNotifications() {
    this.api.page<any>('/notifications', { page: 1, per_page: 12 }).subscribe({
      next: r => { this.notifications = r.items || []; this.recount(); },
      error: () => {},
    });
  }

  private recount() {
    this.unreadCount = this.notifications.filter(n => !n.read_at).length;
  }

  private canItem(it: NavItem): boolean {
    if (it.when === 'hasBusiness' && !(this.auth.user?.businesses?.length)) { return false; }
    if (!it.perm) { return true; }
    const perms = Array.isArray(it.perm) ? it.perm : [it.perm];
    return perms.some(p => this.auth.can(p));
  }

  private rebuildNav() {
    const raw = this.settings.get<any>('admin.sidebar_order', null);
    const order: string[] = Array.isArray(raw)
      ? raw.map((x: any) => String(x))
      : (typeof raw === 'string' && raw.trim()
        ? raw.split(/[\n,]+/).map(s => s.trim()).filter(Boolean)
        : []);
    const byKey = new Map(this.defaultNav.map(it => [it.key, it]));
    const seen = new Set<string>();
    const sorted: NavItem[] = [];
    for (const key of order) {
      const it = byKey.get(key);
      if (!it || seen.has(key)) { continue; }
      seen.add(key);
      if (this.canItem(it)) { sorted.push(it); }
    }
    for (const it of this.defaultNav) {
      if (seen.has(it.key)) { continue; }
      if (this.canItem(it)) { sorted.push(it); }
    }
    this.navItems = sorted;
  }

  private syncTitle() {
    const url = this.router.url.split('?')[0];
    if (url.startsWith('/admin/archivi/')) {
      const key = url.split('/')[3];
      const r = this.resources.find(x => x.key === key);
      this.pageTitle = r?.label || 'Archivi';
      this.title.setTitle(this.pageTitle + (this.settings.get<string>('seo.admin_title_suffix', ' | BizWeek Admin') || ''));
      return;
    }
    this.pageTitle = this.titles[url] || 'Backoffice';
    this.title.setTitle(this.pageTitle + (this.settings.get<string>('seo.admin_title_suffix', ' | BizWeek Admin') || ''));
  }
}
