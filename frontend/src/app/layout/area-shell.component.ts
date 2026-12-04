import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { LUCIDE_ICONS, LucideIconProvider } from 'lucide-angular';
import { COMMON } from '../shared/shared';
import { ICONS } from '../shared/icons';
import { AuthService, Membership } from '../core/auth.service';
import { ApiService } from '../core/api.service';
import { SiteSettings } from '../core/site-settings.service';
import { Title } from '@angular/platform-browser';
import { ToastService } from '../core/toast.service';

@Component({
  selector: 'ins-area-shell', standalone: true, imports: [...COMMON, FormsModule],
  providers: [{ provide: LUCIDE_ICONS, multi: true, useValue: new LucideIconProvider(ICONS) }],
  styles: [`
    .side { width: 250px; min-height: 100vh; background: var(--ins-night); color: #C9CEDA; position: sticky; top: 0; flex-shrink: 0; }
    .side a.nav-link { color: #C9CEDA; border-radius: .5rem; padding: .5rem .75rem; display: flex; gap: .6rem; align-items: center; font-weight: 500; }
    .side a.nav-link:hover { background: rgba(255,255,255,.06); color: #fff; }
    .side a.nav-link.active { background: var(--ins-blue); color: #fff; }
    .side a.nav-link.locked { opacity: .55; }
    .side a.nav-link.locked:hover { background: rgba(255,255,255,.04); color: #E2E8F0; }
    .side a.nav-link .lock { margin-left: auto; opacity: .9; flex-shrink: 0; }
    .brand { font-family: 'Plus Jakarta Sans'; font-weight: 800; font-size: 1.3rem; color: #fff; text-decoration: none; display: flex; align-items: center; gap: .5rem; }
    .brand .dot { color: var(--ins-coral); }
    .brand img { max-height: 32px; width: auto; }
    .grp { font-size: .7rem; text-transform: uppercase; letter-spacing: .08em; opacity: .55; margin: 1rem .75rem .35rem; }
    .plan-row { display: flex; flex-wrap: wrap; align-items: center; gap: .35rem; margin-bottom: .65rem; }
    .content { min-width: 0; }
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
    @media (max-width: 991px) { .side { display: none; } .side.open { display: block; position: fixed; z-index: 1050; } }
  `],
  template: `
  <div class="d-flex">
    <aside class="side p-3" [class.open]="menu">
      <a routerLink="/" class="brand mb-3">
        <img *ngIf="logo" [src]="logo" [alt]="siteName">
        <ng-container *ngIf="!logo">{{ siteName }}<span class="dot">.</span></ng-container>
      </a>
      <div class="biz-switcher" *ngIf="!auth.isCustomer && businesses.length">
        <div class="biz-switcher-label">
          <lucide-icon name="store" [size]="13"></lucide-icon>
          Attivita'
        </div>
        <div class="biz-switcher-field">
          <select class="biz-switch" name="bizSwitch" [(ngModel)]="selectedBizId" (ngModelChange)="switch($event)" aria-label="Attivita'">
            <option *ngFor="let b of businesses" [value]="'' + b.id">{{ b.name }}</option>
          </select>
          <lucide-icon class="biz-switcher-chev" name="chevron-down" [size]="15"></lucide-icon>
        </div>
      </div>
      <div class="plan-row" *ngIf="!auth.isCustomer && plan">
        <span class="badge badge-plan" [ngClass]="plan">{{ plan }}</span>
        <a routerLink="/admin/abbonamento" class="fs-7 text-white-50">{{ subscriptionApproved ? 'Cambia piano' : 'Sottoscrivi piano' }}</a>
      </div>
      <nav class="nav flex-column" (click)="menu=false">
        <ng-container *ngIf="auth.isCustomer; else ownerNav">
          <a class="nav-link" routerLink="/admin/cliente" [routerLinkActiveOptions]="{exact:true}" routerLinkActive="active"><lucide-icon name="layout-dashboard" [size]="18"></lucide-icon>Dashboard</a>
          <div class="grp">Le mie attività</div>
          <a class="nav-link" routerLink="/admin/cliente/schede-seguite" routerLinkActive="active"><lucide-icon name="heart-handshake" [size]="18"></lucide-icon>Schede attività seguite</a>
          <a class="nav-link" routerLink="/admin/cliente/ordini" routerLinkActive="active"><lucide-icon name="package" [size]="18"></lucide-icon>Ordini</a>
          <a class="nav-link" routerLink="/admin/cliente/messaggi" routerLinkActive="active"><lucide-icon name="message-circle" [size]="18"></lucide-icon>Messaggi</a>
          <a class="nav-link" routerLink="/admin/cliente/coupon" routerLinkActive="active"><lucide-icon name="tag" [size]="18"></lucide-icon>Coupon</a>
          <div class="grp">Account</div>
          <a class="nav-link" routerLink="/admin/sicurezza" routerLinkActive="active"><lucide-icon name="key-round" [size]="18"></lucide-icon>Sicurezza</a>
        </ng-container>

        <ng-template #ownerNav>
          <a class="nav-link" routerLink="/admin" [routerLinkActiveOptions]="{exact:true}" routerLinkActive="active"><lucide-icon name="layout-dashboard" [size]="18"></lucide-icon>Dashboard</a>

          <ng-container *ngIf="!hasBusiness">
            <a class="nav-link" routerLink="/admin" routerLinkActive="active"><lucide-icon name="store" [size]="18"></lucide-icon>Scegli piano e attività</a>
            <a class="nav-link" routerLink="/prezzi"><lucide-icon name="credit-card" [size]="18"></lucide-icon>Vedi i piani</a>
          </ng-container>

          <ng-container *ngIf="hasBusiness">
            <div class="grp">Scheda</div>
            <a class="nav-link" *ngIf="subscriptionApproved; else lockScheda" routerLink="/admin/scheda" routerLinkActive="active"><lucide-icon name="store" [size]="18"></lucide-icon>Dati attività</a>
            <ng-template #lockScheda><a class="nav-link locked" href="/admin/abbonamento" (click)="lockedNav($event)"><lucide-icon name="store" [size]="18"></lucide-icon>Dati attività <lucide-icon class="lock" name="lock" [size]="14"></lucide-icon></a></ng-template>

            <a class="nav-link" *ngIf="subscriptionApproved; else lockContatti" routerLink="/admin/contatti-orari" routerLinkActive="active"><lucide-icon name="clock" [size]="18"></lucide-icon>Contatti e orari</a>
            <ng-template #lockContatti><a class="nav-link locked" href="/admin/abbonamento" (click)="lockedNav($event)"><lucide-icon name="clock" [size]="18"></lucide-icon>Contatti e orari <lucide-icon class="lock" name="lock" [size]="14"></lucide-icon></a></ng-template>

            <a class="nav-link" *ngIf="subscriptionApproved; else lockSedi" routerLink="/admin/sedi" routerLinkActive="active"><lucide-icon name="map-pin" [size]="18"></lucide-icon>Sedi</a>
            <ng-template #lockSedi><a class="nav-link locked" href="/admin/abbonamento" (click)="lockedNav($event)"><lucide-icon name="map-pin" [size]="18"></lucide-icon>Sedi <lucide-icon class="lock" name="lock" [size]="14"></lucide-icon></a></ng-template>

            <a class="nav-link" *ngIf="subscriptionApproved; else lockCatalogo" routerLink="/admin/catalogo" routerLinkActive="active"><lucide-icon name="package" [size]="18"></lucide-icon>Servizi e prodotti</a>
            <ng-template #lockCatalogo><a class="nav-link locked" href="/admin/abbonamento" (click)="lockedNav($event)"><lucide-icon name="package" [size]="18"></lucide-icon>Servizi e prodotti <lucide-icon class="lock" name="lock" [size]="14"></lucide-icon></a></ng-template>

            <a class="nav-link" *ngIf="subscriptionApproved; else lockMedia" routerLink="/admin/media" routerLinkActive="active"><lucide-icon name="images" [size]="18"></lucide-icon>Foto e video</a>
            <ng-template #lockMedia><a class="nav-link locked" href="/admin/abbonamento" (click)="lockedNav($event)"><lucide-icon name="images" [size]="18"></lucide-icon>Foto e video <lucide-icon class="lock" name="lock" [size]="14"></lucide-icon></a></ng-template>

            <a class="nav-link" *ngIf="subscriptionApproved; else lockRecensioni" routerLink="/admin/recensioni" routerLinkActive="active"><lucide-icon name="star" [size]="18"></lucide-icon>Recensioni</a>
            <ng-template #lockRecensioni><a class="nav-link locked" href="/admin/abbonamento" (click)="lockedNav($event)"><lucide-icon name="star" [size]="18"></lucide-icon>Recensioni <lucide-icon class="lock" name="lock" [size]="14"></lucide-icon></a></ng-template>

            <a class="nav-link" *ngIf="subscriptionApproved; else lockStats" routerLink="/admin/statistiche" routerLinkActive="active"><lucide-icon name="chart-line" [size]="18"></lucide-icon>Statistiche</a>
            <ng-template #lockStats><a class="nav-link locked" href="/admin/abbonamento" (click)="lockedNav($event)"><lucide-icon name="chart-line" [size]="18"></lucide-icon>Statistiche <lucide-icon class="lock" name="lock" [size]="14"></lucide-icon></a></ng-template>

            <div class="grp">Sito</div>
            <a class="nav-link" *ngIf="subscriptionApproved; else lockSito" routerLink="/admin/sito" routerLinkActive="active"><lucide-icon name="layout-template" [size]="18"></lucide-icon>Site Builder</a>
            <ng-template #lockSito><a class="nav-link locked" href="/admin/abbonamento" (click)="lockedNav($event)"><lucide-icon name="layout-template" [size]="18"></lucide-icon>Site Builder <lucide-icon class="lock" name="lock" [size]="14"></lucide-icon></a></ng-template>

            <div class="grp">Account</div>
            <a class="nav-link" *ngIf="subscriptionApproved; else lockTeam" routerLink="/admin/team" routerLinkActive="active"><lucide-icon name="users" [size]="18"></lucide-icon>Utenti</a>
            <ng-template #lockTeam><a class="nav-link locked" href="/admin/abbonamento" (click)="lockedNav($event)"><lucide-icon name="users" [size]="18"></lucide-icon>Utenti <lucide-icon class="lock" name="lock" [size]="14"></lucide-icon></a></ng-template>
            <a class="nav-link" routerLink="/admin/abbonamento" routerLinkActive="active"><lucide-icon name="credit-card" [size]="18"></lucide-icon>{{ subscriptionApproved ? 'Abbonamento' : 'Sottoscrivi un piano' }}</a>
            <a class="nav-link" routerLink="/admin/nuova-attivita" routerLinkActive="active"><lucide-icon name="plus" [size]="18"></lucide-icon>Nuova attivita'</a>
          </ng-container>

          <a class="nav-link" routerLink="/admin/sicurezza" routerLinkActive="active"><lucide-icon name="key-round" [size]="18"></lucide-icon>Sicurezza</a>
          <a class="nav-link" *ngIf="auth.isAdmin" routerLink="/admin"><lucide-icon name="shield" [size]="18"></lucide-icon>Backoffice</a>
        </ng-template>
        <a class="nav-link cursor-pointer" (click)="logout()"><lucide-icon name="log-out" [size]="18"></lucide-icon>Esci</a>
      </nav>
    </aside>
    <div class="content flex-grow-1">
      <div class="d-lg-none p-2 border-bottom bg-white"><button class="btn btn-sm btn-outline-secondary" (click)="menu=!menu"><lucide-icon name="menu" [size]="18"></lucide-icon> Menu</button></div>
      <div class="container-fluid px-3 px-lg-4 py-4" style="max-width:1280px"><router-outlet></router-outlet></div>
    </div>
  </div>`,
})
export class AreaShellComponent implements OnInit {
  menu = false; plan = ''; siteName = 'BizWeek'; logo = '';
  businesses: Membership[] = [];
  selectedBizId: string | null = null;
  get subscriptionApproved(): boolean { return this.auth.subscriptionApproved; }
  get hasBusiness(): boolean { return this.businesses.length > 0; }
  constructor(
    public auth: AuthService,
    private api: ApiService,
    private router: Router,
    private settings: SiteSettings,
    private title: Title,
    private toast: ToastService,
  ) {}
  ngOnInit() {
    this.siteName = this.settings.get('site.name', 'BizWeek') || 'BizWeek';
    this.logo = this.settings.get('brand.logo_admin', '') || this.settings.get('brand.logo', '') || '';
    this.businesses = this.auth.user?.businesses || [];
    this.selectedBizId = this.auth.businessId;
    this.settings.changes$.subscribe(() => {
      this.siteName = this.settings.get('site.name', 'BizWeek') || 'BizWeek';
      this.logo = this.settings.get('brand.logo_admin', '') || this.settings.get('brand.logo', '') || '';
    });
    this.syncDocumentTitle();
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => this.syncDocumentTitle());
    this.auth.user$.subscribe(u => {
      this.businesses = u?.businesses || [];
      if (this.selectedBizId && !this.businesses.some(b => String(b.id) === this.selectedBizId)) {
        this.selectedBizId = this.businesses[0] ? String(this.businesses[0].id) : null;
      }
    });
    this.auth.business$.subscribe(b => {
      this.selectedBizId = b ? String(b.id) : null;
      this.plan = '';
      this.auth.setSubscriptionApproved(false);
      if (b && this.auth.isBrowser) {
        this.api.get<any>('/subscription/current').subscribe({
          next: s => {
            this.plan = s.plan?.code || '';
            const ok = !!s.subscription && ['active', 'trialing', 'past_due'].includes(s.subscription.status) && s.plan?.code !== 'FREE';
            this.auth.setSubscriptionApproved(ok);
          },
          error: () => this.auth.setSubscriptionApproved(false),
        });
      }
    });
  }
  private syncDocumentTitle() {
    const route = this.router.url.split('?')[0];
    if (/\/errore\/(403|404|500)(?:\/|$)/.test(route)) { return; }
    const page = route === '/admin' ? 'Dashboard' : (route.split('/').pop() || 'Area').replace(/-/g, ' ');
    this.title.setTitle(page.charAt(0).toUpperCase() + page.slice(1) + ' | Bizweek');
  }
  lockedNav(ev: Event) {
    ev.preventDefault();
    this.toast.info('Sottoscrivi un piano a pagamento per attivare e modificare la scheda.');
    this.router.navigate(['/admin/abbonamento']);
  }
  switch(id: string) {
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
  logout() { this.auth.logout().subscribe(() => this.router.navigate(['/'])); }
}
