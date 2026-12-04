import { AfterViewInit, Component, ElementRef, HostListener, OnDestroy, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router } from '@angular/router';
import { Subscription, filter, interval, startWith, switchMap, of, catchError } from 'rxjs';
import { Tooltip } from 'bootstrap';
import { LUCIDE_ICONS, LucideIconProvider } from 'lucide-angular';
import { COMMON } from '../shared/shared-light';
import { ICONS } from '../shared/icons';
import { AuthService, Membership } from '../core/auth.service';
import { ApiService } from '../core/api.service';
import { SiteSettings } from '../core/site-settings.service';
import { ThemeService } from '../core/theme.service';
import { ToastService } from '../core/toast.service';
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
  when?: 'hasBusiness' | 'noBusiness' | 'hasCatalog';
  /** Richiede piano a pagamento; se assente mostra lucchetto e manda ad abbonamento. */
  needsPlan?: boolean;
  locked?: boolean;
};

@Component({
  selector: 'ins-admin-shell', standalone: true, imports: [...COMMON, FormsModule],
  providers: [{ provide: LUCIDE_ICONS, multi: true, useValue: new LucideIconProvider(ICONS) }],
  styles: [`
    .admin-badge {
      font-size: .62rem; font-weight: 800; letter-spacing: .06em; text-transform: uppercase;
      background: linear-gradient(135deg, #F97316, #EA580C); color: #fff;
      padding: .15rem .45rem; border-radius: .4rem; vertical-align: middle; margin-left: .35rem;
    }
    .biz-switcher { margin-bottom: .85rem; }
    .biz-switcher-label {
      display: flex; align-items: center; gap: .35rem;
      font-size: .68rem; font-weight: 700; letter-spacing: .08em;
      text-transform: uppercase; color: #94A3B8; margin-bottom: .4rem;
    }
    .biz-switcher-field { position: relative; }
    .biz-switch {
      width: 100%; appearance: none; -webkit-appearance: none;
      background: rgba(255,255,255,.08);
      border: 1px solid rgba(255,255,255,.14);
      color: #F8FAFC;
      border-radius: .75rem;
      padding: .58rem 2.1rem .58rem .8rem;
      font-size: .82rem; font-weight: 650; line-height: 1.35;
      cursor: pointer;
      transition: border-color .15s ease, background .15s ease, box-shadow .15s ease;
      text-overflow: ellipsis;
    }
    .biz-switch:hover { background: rgba(255,255,255,.12); border-color: rgba(255,255,255,.24); }
    .biz-switch:focus {
      outline: 0;
      border-color: rgba(129,140,248,.75);
      box-shadow: 0 0 0 3px rgba(99,102,241,.28);
      background: rgba(255,255,255,.11);
    }
    .biz-switch option { color: #0F172A; background: #fff; font-weight: 600; }
    .biz-switcher-chev {
      position: absolute; right: .7rem; top: 50%; transform: translateY(-50%);
      pointer-events: none; color: #94A3B8;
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
    .panel-nav-link.locked { opacity: .55; }
    .panel-nav-link.locked:hover { background: rgba(255,255,255,.04); color: #E2E8F0; }
    .panel-nav-link .lock { margin-left: auto; opacity: .9; flex-shrink: 0; }
    .plan-row { display: flex; flex-wrap: wrap; align-items: center; gap: .35rem; margin-bottom: .65rem; }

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
    <aside class="panel-side panel-side-dark p-3" #sidePanel [class.open]="menu">
      <a routerLink="/admin" class="panel-brand d-flex align-items-center mb-3" (click)="menu=false"
        [attr.aria-label]="name"
        [attr.data-bs-toggle]="sidebarCollapsed ? 'tooltip' : null"
        [attr.data-bs-placement]="sidebarCollapsed ? 'right' : null"
        [attr.data-bs-title]="sidebarCollapsed ? name : null"
        [attr.title]="sidebarCollapsed ? name : null">
        <img *ngIf="logo" class="panel-brand-logo" [src]="logo" [alt]="name" style="max-height:30px">
        <span class="panel-brand-text" *ngIf="!logo">{{ name }}<span class="dot">.</span></span>
        <span class="panel-brand-mark" *ngIf="!logo" aria-hidden="true">{{ name.charAt(0) }}</span>
        <span class="admin-badge">{{ panelBadge }}</span>
      </a>
      <div class="panel-side-extra" *ngIf="isOwnerPanel">
        <div class="biz-switcher" *ngIf="businesses.length">
          <div class="biz-switcher-label">
            <lucide-icon name="store" [size]="13"></lucide-icon>
            Attivita'
          </div>
          <div class="biz-switcher-field">
            <select class="biz-switch" name="bizSwitch" [(ngModel)]="selectedBizId" (ngModelChange)="switchBiz($event)" aria-label="Attivita'">
              <option *ngFor="let b of businesses" [value]="'' + b.id">{{ b.name }}</option>
            </select>
            <lucide-icon class="biz-switcher-chev" name="chevron-down" [size]="15"></lucide-icon>
          </div>
        </div>
        <div class="plan-row" *ngIf="businesses.length && planCode">
          <span class="badge badge-plan" [ngClass]="planCode">{{ planCode }}</span>
          <a routerLink="/admin/abbonamento" class="fs-7 text-white-50">{{ subscriptionApproved ? 'Cambia piano' : 'Sottoscrivi piano' }}</a>
        </div>
      </div>
      <nav class="nav flex-column gap-1 flex-grow-1" (click)="menu=false">
        <ng-container *ngFor="let it of navItems; let i = index">
          <div class="panel-nav-grp" *ngIf="it.grp && (i === 0 || navItems[i - 1].grp !== it.grp)">{{ it.grp }}</div>
          <a class="panel-nav-link" [class.locked]="it.locked"
            [routerLink]="it.locked ? '/admin/abbonamento' : it.link"
            [routerLinkActiveOptions]="it.exact ? {exact:true} : {exact:false}" routerLinkActive="active"
            (click)="it.locked && lockedNav($event)"
            [attr.aria-label]="it.locked ? (it.label + ' (bloccato)') : it.label"
            [attr.data-bs-toggle]="sidebarCollapsed ? 'tooltip' : null"
            [attr.data-bs-placement]="sidebarCollapsed ? 'right' : null"
            [attr.data-bs-title]="sidebarCollapsed ? (it.locked ? it.label + ' — sottoscrivi un piano' : it.label) : null"
            [attr.title]="sidebarCollapsed ? (it.locked ? it.label + ' — sottoscrivi un piano' : it.label) : null">
            <lucide-icon [name]="it.icon" [size]="17"></lucide-icon>
            <span class="panel-nav-text">{{ it.label }}</span>
            <lucide-icon *ngIf="it.locked" class="lock" name="lock" [size]="14"></lucide-icon>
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
          <div class="fs-7 text-muted text-truncate d-none d-sm-block">{{ panelLabel }} · {{ name }}</div>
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
              <a routerLink="/admin/impostazioni" role="menuitem" *ngIf="auth.isAdmin" (click)="userOpen=false"><lucide-icon name="settings" [size]="16"></lucide-icon>Impostazioni</a>
              <a routerLink="/admin/sicurezza" role="menuitem" (click)="userOpen=false"><lucide-icon name="key-round" [size]="16"></lucide-icon>Sicurezza</a>
              <a routerLink="/admin/abbonamento" role="menuitem" *ngIf="isOwnerPanel && hasBusiness" (click)="userOpen=false"><lucide-icon name="credit-card" [size]="16"></lucide-icon>Abbonamento</a>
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
        <span>© {{ year }} {{ name }} · {{ panelLabel }}</span>
        <span class="d-flex flex-wrap gap-3">
          <a routerLink="/admin" class="text-decoration-none">Dashboard</a>
          <a routerLink="/admin/impostazioni" class="text-decoration-none" *ngIf="auth.can('admin.settings.manage')">Impostazioni</a>
          <a routerLink="/admin/scheda" class="text-decoration-none" *ngIf="isOwnerPanel && subscriptionApproved">Scheda attivita'</a>
          <a routerLink="/" class="text-decoration-none">Portale</a>
        </span>
      </footer>
    </div>
  </div>`,
})
export class AdminShellComponent implements AfterViewInit, OnDestroy {
  private static readonly SIDEBAR_KEY = 'ins.admin.sidebarCollapsed';
  year = new Date().getFullYear();
  resources = [
    { key: 'promotions', label: 'Promozioni', icon: 'tag', perm: 'admin.billing.manage' },
    { key: 'banners', label: 'Banner', icon: 'megaphone', perm: 'admin.content.manage' },
    { key: 'cms-pages', label: 'Pagine CMS', icon: 'file-text', perm: 'admin.content.manage' },
  ];
  @ViewChild('userMenu') userMenu?: ElementRef<HTMLElement>;
  @ViewChild('notifMenu') notifMenu?: ElementRef<HTMLElement>;
  @ViewChild('sidePanel') sidePanel?: ElementRef<HTMLElement>;
  menu = false; userOpen = false; notifOpen = false; sidebarCollapsed = false; name = 'BizWeek'; logo = ''; pageTitle = 'Dashboard';
  navItems: NavItem[] = [];
  notifications: any[] = [];
  unreadCount = 0;
  planCode = '';
  businesses: Membership[] = [];
  selectedBizId: string | null = null;
  private notifSub?: Subscription;
  private sideTooltips: Tooltip[] = [];
  private tipRefreshTimer: ReturnType<typeof setTimeout> | null = null;

  get isOwnerPanel(): boolean { return !this.auth.isAdmin && !this.auth.isCustomer; }
  get isCustomerPanel(): boolean { return this.auth.isCustomer; }
  get hasBusiness(): boolean { return this.businesses.length > 0; }
  get subscriptionApproved(): boolean { return this.auth.subscriptionApproved; }
  get panelBadge(): string { return this.auth.isAdmin ? 'Admin' : (this.auth.isCustomer ? 'Cliente' : 'Attivita'); }
  get panelLabel(): string { return this.auth.isAdmin ? 'Backoffice' : (this.auth.isCustomer ? 'Area cliente' : 'Pannello attivita'); }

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
    '/admin/scheda': "Scheda attivita'",
    '/admin/contatti-orari': 'Contatti e orari',
    '/admin/sedi': 'Sedi',
    '/admin/catalogo': 'Catalogo',
    '/admin/media': 'Gallery',
    '/admin/recensioni': 'Recensioni',
    '/admin/mie-statistiche': 'Statistiche',
    '/admin/mie-analytics': 'Analytics',
    '/admin/team': 'Team',
    '/admin/sito': "Sito attivita'",
    '/admin/ordini': 'Ordini',
    '/admin/prenotazioni': 'Prenotazioni',
    '/admin/messaggi': 'Messaggi',
    '/admin/abbonamento': 'Abbonamento',
    '/admin/sicurezza': 'Sicurezza',
    '/admin/follower': 'Follower',
    '/admin/schede-seguite': 'Follower',
    '/admin/nuova-attivita': "Nuova attivita'",
    '/admin/cliente': 'Dashboard',
    '/admin/cliente/ordini': 'Ordini',
    '/admin/cliente/messaggi': 'Messaggi',
    '/admin/cliente/schede-seguite': 'Schede seguite',
    '/admin/cliente/coupon': 'Coupon',
    '/admin/cliente/aggiornamenti': 'Aggiornamenti',
    '/admin/cliente/statistiche': 'Statistiche',
    '/admin/cliente/analytics': 'Analytics',
    '/admin/scheda?tab=google': 'Google',
    '/admin/scheda?tab=fis': 'Fiscale',
  };

  private readonly staffNav: NavItem[] = [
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

  private readonly ownerNav: NavItem[] = [
    { key: 'dashboard', label: 'Dashboard', icon: 'layout-dashboard', link: '/admin', exact: true },
    { key: 'scheda', label: "Scheda attivita'", icon: 'store', link: '/admin/scheda', needsPlan: true, when: 'hasBusiness', grp: 'Scheda' },
    { key: 'catalogo', label: 'Catalogo', icon: 'package', link: '/admin/catalogo', needsPlan: true, when: 'hasCatalog', grp: 'Vendita' },
    { key: 'ordini', label: 'Ordini', icon: 'package', link: '/admin/ordini', needsPlan: true, when: 'hasBusiness', grp: 'Operativita' },
    { key: 'prenotazioni', label: 'Prenotazioni', icon: 'calendar', link: '/admin/prenotazioni', needsPlan: true, when: 'hasBusiness', grp: 'Operativita' },
    { key: 'messaggi', label: 'Messaggi', icon: 'message-circle', link: '/admin/messaggi', needsPlan: true, when: 'hasBusiness', grp: 'Operativita' },
    { key: 'stats', label: 'Statistiche', icon: 'chart-bar', link: '/admin/mie-statistiche', needsPlan: true, when: 'hasBusiness', grp: 'Insights' },
    { key: 'analytics', label: 'Analytics', icon: 'chart-line', link: '/admin/mie-analytics', needsPlan: true, when: 'hasBusiness', grp: 'Insights' },
    { key: 'sito', label: 'Sito attivita\'', icon: 'layout-template', link: '/admin/sito', needsPlan: true, when: 'hasBusiness', grp: 'Sito' },
    { key: 'followers', label: 'Follower', icon: 'heart-handshake', link: '/admin/follower', needsPlan: true, when: 'hasBusiness', grp: 'Account' },
    { key: 'abbonamento', label: 'Abbonamento', icon: 'credit-card', link: '/admin/abbonamento', when: 'hasBusiness', grp: 'Account' },
  ];

  private readonly customerNav: NavItem[] = [
    { key: 'dashboard', label: 'Dashboard', icon: 'layout-dashboard', link: '/admin/cliente', exact: true },
    { key: 'followed', label: 'Schede seguite', icon: 'heart-handshake', link: '/admin/cliente/schede-seguite', grp: 'Le mie attivita' },
    { key: 'ordini', label: 'Ordini', icon: 'package', link: '/admin/cliente/ordini', grp: 'Le mie attivita' },
    { key: 'messaggi', label: 'Messaggi', icon: 'message-circle', link: '/admin/cliente/messaggi', grp: 'Le mie attivita' },
    { key: 'coupon', label: 'Coupon', icon: 'tag', link: '/admin/cliente/coupon', grp: 'Le mie attivita' },
    { key: 'updates', label: 'Aggiornamenti', icon: 'bell', link: '/admin/cliente/aggiornamenti', grp: 'Le mie attivita' },
    { key: 'stats', label: 'Statistiche', icon: 'bar-chart', link: '/admin/cliente/statistiche', grp: 'Analisi' },
    { key: 'analytics', label: 'Analytics', icon: 'line-chart', link: '/admin/cliente/analytics', grp: 'Analisi' },
  ];

  constructor(
    public auth: AuthService,
    public theme: ThemeService,
    private api: ApiService,
    private router: Router,
    private settings: SiteSettings,
    private title: Title,
    private toast: ToastService,
  ) {
    this.name = settings.get('site.name', 'BizWeek');
    this.logo = settings.get('brand.logo_admin', '') || settings.get('brand.logo', '');
    if (this.auth.isBrowser) {
      this.sidebarCollapsed = localStorage.getItem(AdminShellComponent.SIDEBAR_KEY) === '1';
    }
    this.businesses = this.auth.user?.businesses || [];
    this.selectedBizId = this.auth.businessId;
    this.rebuildNav();
    settings.changes$.subscribe(() => {
      this.name = settings.get('site.name', 'BizWeek');
      this.logo = settings.get('brand.logo_admin', '') || settings.get('brand.logo', '');
      this.rebuildNav();
    });
    this.auth.user$.subscribe(u => {
      this.businesses = u?.businesses || [];
      if (this.selectedBizId && !this.businesses.some(b => String(b.id) === this.selectedBizId)) {
        this.selectedBizId = this.businesses[0] ? String(this.businesses[0].id) : null;
      }
      this.rebuildNav();
      this.bootNotifications();
    });
    this.auth.subscriptionApproved$.subscribe(() => this.rebuildNav());
    this.auth.business$.subscribe(b => {
      this.selectedBizId = b ? String(b.id) : null;
      this.refreshSubscription(b);
    });
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => {
      this.userOpen = false;
      this.notifOpen = false;
      this.syncTitle();
      this.scheduleSideTooltips();
    });
    this.syncTitle();
    this.bootNotifications();
  }

  ngAfterViewInit() {
    this.scheduleSideTooltips();
  }

  ngOnDestroy() {
    this.notifSub?.unsubscribe();
    this.disposeSideTooltips();
    if (this.tipRefreshTimer) {
      clearTimeout(this.tipRefreshTimer);
      this.tipRefreshTimer = null;
    }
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
    this.scheduleSideTooltips();
  }

  private scheduleSideTooltips() {
    if (!this.auth.isBrowser) { return; }
    if (this.tipRefreshTimer) {
      clearTimeout(this.tipRefreshTimer);
    }
    // Attende il binding Angular di data-bs-* / title prima di istanziare Tooltip.
    this.tipRefreshTimer = setTimeout(() => this.refreshSideTooltips(), 0);
  }

  private disposeSideTooltips() {
    for (const tip of this.sideTooltips) {
      try { tip.dispose(); } catch { /* already disposed */ }
    }
    this.sideTooltips = [];
  }

  private refreshSideTooltips() {
    this.disposeSideTooltips();
    if (!this.sidebarCollapsed || !this.auth.isBrowser) { return; }
    const root = this.sidePanel?.nativeElement;
    if (!root) { return; }
    const nodes = root.querySelectorAll<HTMLElement>('[data-bs-toggle="tooltip"]');
    nodes.forEach((el) => {
      const existing = Tooltip.getInstance(el);
      if (existing) {
        existing.dispose();
      }
      this.sideTooltips.push(new Tooltip(el, {
        container: 'body',
        placement: 'right',
        trigger: 'hover focus',
        customClass: 'panel-side-bs-tooltip',
      }));
    });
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

  lockedNav(ev: Event) {
    ev.preventDefault();
    this.toast.info('Sottoscrivi un piano a pagamento per attivare questa sezione.');
    this.router.navigate(['/admin/abbonamento'], { queryParams: { need: 'plan' } });
  }

  switchBiz(id: string) {
    const next = String(id || '');
    if (!next || next === String(this.auth.businessId || '')) {
      this.selectedBizId = this.auth.businessId;
      return;
    }
    const b = this.businesses.find((x: Membership) => String(x.id) === next)
      || this.auth.user?.businesses?.find((x: Membership) => String(x.id) === next)
      || null;
    if (!b) {
      this.selectedBizId = this.auth.businessId;
      return;
    }
    this.selectedBizId = String(b.id);
    this.auth.selectBusiness(b);
    this.router.navigateByUrl('/', { skipLocationChange: true }).then(() => this.router.navigate(['/admin']));
  }

  private refreshSubscription(b: Membership | null) {
    this.planCode = '';
    this.auth.setSubscriptionApproved(false);
    if (!b || !this.auth.isBrowser || this.auth.isAdmin || this.auth.isCustomer) {
      this.rebuildNav();
      return;
    }
    this.api.get<any>('/subscription/current').subscribe({
      next: s => {
        this.planCode = s.plan?.code || '';
        const ok = !!s.subscription && ['active', 'trialing', 'past_due'].includes(s.subscription.status) && s.plan?.code !== 'FREE';
        this.auth.setSubscriptionApproved(ok);
        this.rebuildNav();
      },
      error: () => {
        this.auth.setSubscriptionApproved(false);
        this.rebuildNav();
      },
    });
  }

  private canItem(it: NavItem): boolean {
    if (it.when === 'hasBusiness' && !this.hasBusiness) { return false; }
    if (it.when === 'noBusiness' && this.hasBusiness) { return false; }
    if (it.when === 'hasCatalog' && !this.hasCatalog) { return false; }
    if (!it.perm) { return true; }
    const perms = Array.isArray(it.perm) ? it.perm : [it.perm];
    return perms.some(p => this.auth.can(p));
  }

  /** Catalogo in sidebar quando vendita/catalogo online e' abilitato (Prodotti o Servizi). */
  private get hasCatalog(): boolean {
    return !!this.auth.business$.value?.online_sales;
  }

  private catalogLabel(): string {
    const kind = this.auth.business$.value?.catalog_kind;
    if (kind === 'products') { return 'Prodotti'; }
    if (kind === 'services') { return 'Servizi'; }
    return 'Catalogo';
  }

  private catalogIcon(): string {
    return this.auth.business$.value?.catalog_kind === 'products' ? 'package' : 'briefcase';
  }

  private rebuildNav() {
    if (this.auth.isCustomer) {
      this.navItems = this.customerNav.map(it => ({ ...it }));
      this.scheduleSideTooltips();
      return;
    }
    if (this.isOwnerPanel) {
      const paid = this.subscriptionApproved;
      this.navItems = this.ownerNav
        .filter(it => this.canItem(it))
        .map(it => ({
          ...it,
          label: it.key === 'catalogo' ? this.catalogLabel() : it.label,
          icon: it.key === 'catalogo' ? this.catalogIcon() : it.icon,
          locked: !!(it.needsPlan && !paid),
          link: it.needsPlan && !paid ? '/admin/abbonamento' : it.link,
        }));
      this.scheduleSideTooltips();
      return;
    }

    const raw = this.settings.get<any>('admin.sidebar_order', null);
    const order: string[] = Array.isArray(raw)
      ? raw.map((x: any) => String(x))
      : (typeof raw === 'string' && raw.trim()
        ? raw.split(/[\n,]+/).map(s => s.trim()).filter(Boolean)
        : []);
    const byKey = new Map(this.staffNav.map(it => [it.key, it]));
    const seen = new Set<string>();
    const sorted: NavItem[] = [];
    for (const key of order) {
      const it = byKey.get(key);
      if (!it || seen.has(key)) { continue; }
      seen.add(key);
      if (this.canItem(it)) { sorted.push(it); }
    }
    for (const it of this.staffNav) {
      if (seen.has(it.key)) { continue; }
      if (this.canItem(it)) { sorted.push(it); }
    }
    this.navItems = sorted;
    this.scheduleSideTooltips();
  }

  private syncTitle() {
    const url = this.router.url.split('?')[0];
    if (url.startsWith('/admin/archivi/')) {
      const key = url.split('/')[3];
      const r = this.resources.find(x => x.key === key);
      this.pageTitle = r?.label || 'Archivi';
      this.title.setTitle(this.pageTitle + ' | Bizweek');
      return;
    }
    this.pageTitle = this.titles[url] || this.panelLabel;
    this.title.setTitle(this.pageTitle + ' | Bizweek');
  }
}
