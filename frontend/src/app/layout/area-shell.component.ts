import { Component, OnInit } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { LUCIDE_ICONS, LucideIconProvider } from 'lucide-angular';
import { COMMON } from '../shared/shared';
import { ICONS } from '../shared/icons';
import { AuthService, Membership } from '../core/auth.service';
import { ApiService } from '../core/api.service';
import { SiteSettings } from '../core/site-settings.service';
import { Title } from '@angular/platform-browser';

@Component({
  selector: 'ins-area-shell', standalone: true, imports: [...COMMON],
  providers: [{ provide: LUCIDE_ICONS, multi: true, useValue: new LucideIconProvider(ICONS) }],
  styles: [`
    .side { width: 250px; min-height: 100vh; background: var(--ins-night); color: #C9CEDA; position: sticky; top: 0; flex-shrink: 0; }
    .side a.nav-link { color: #C9CEDA; border-radius: .5rem; padding: .5rem .75rem; display: flex; gap: .6rem; align-items: center; font-weight: 500; }
    .side a.nav-link:hover { background: rgba(255,255,255,.06); color: #fff; }
    .side a.nav-link.active { background: var(--ins-blue); color: #fff; }
    .brand { font-family: 'Plus Jakarta Sans'; font-weight: 800; font-size: 1.3rem; color: #fff; }
    .brand span { color: var(--ins-coral); }
    .grp { font-size: .7rem; text-transform: uppercase; letter-spacing: .08em; opacity: .55; margin: 1rem .75rem .35rem; }
    .content { min-width: 0; }
    @media (max-width: 991px) { .side { display: none; } .side.open { display: block; position: fixed; z-index: 1050; } }
  `],
  template: `
  <div class="d-flex">
    <aside class="side p-3" [class.open]="menu">
      <a routerLink="/" class="brand text-decoration-none d-block mb-3">insegna<span>.</span></a>
      <select class="form-select form-select-sm mb-2" *ngIf="!auth.isCustomer && (auth.user$ | async)?.businesses?.length" [value]="auth.businessId" (change)="switch($any($event.target).value)" aria-label="Attivita'">
        <option *ngFor="let b of (auth.user$ | async)?.businesses" [value]="b.id">{{ b.name }}</option>
      </select>
      <div class="mb-2" *ngIf="!auth.isCustomer && plan"><span class="badge badge-plan" [ngClass]="plan">{{ plan }}</span> <a routerLink="/area/abbonamento" class="fs-7 text-white-50 ms-1">Cambia piano</a></div>
      <nav class="nav flex-column" (click)="menu=false">
        <ng-container *ngIf="auth.isCustomer; else nonCustomerNav">
          <a class="nav-link" routerLink="/area/cliente" [routerLinkActiveOptions]="{exact:true}" routerLinkActive="active"><lucide-icon name="layout-dashboard" [size]="18"></lucide-icon>Dashboard</a>
          <div class="grp">Le mie attività</div>
          <a class="nav-link" routerLink="/area/cliente/schede-seguite" routerLinkActive="active"><lucide-icon name="heart-handshake" [size]="18"></lucide-icon>Schede attività seguite</a>
          <a class="nav-link" routerLink="/area/cliente/ordini" routerLinkActive="active"><lucide-icon name="package" [size]="18"></lucide-icon>Ordini</a>
          <a class="nav-link" routerLink="/area/cliente/messaggi" routerLinkActive="active"><lucide-icon name="message-circle" [size]="18"></lucide-icon>Messaggi</a>
          <a class="nav-link" routerLink="/area/cliente/coupon" routerLinkActive="active"><lucide-icon name="tag" [size]="18"></lucide-icon>Coupon</a>
          <div class="grp">Account</div>
          <a class="nav-link" routerLink="/area/sicurezza" routerLinkActive="active"><lucide-icon name="key-round" [size]="18"></lucide-icon>Sicurezza</a>
        </ng-container>
        <ng-template #nonCustomerNav>
          <ng-container *ngIf="isOnboardingUser; else businessNav">
            <a class="nav-link" routerLink="/area" [routerLinkActiveOptions]="{exact:true}" routerLinkActive="active"><lucide-icon name="layout-dashboard" [size]="18"></lucide-icon>Dashboard</a>
            <a class="nav-link" routerLink="/area/statistiche-utente" routerLinkActive="active"><lucide-icon name="chart-line" [size]="18"></lucide-icon>Statistiche</a>
            <a class="nav-link" routerLink="/area/analytics-utente" routerLinkActive="active"><lucide-icon name="activity" [size]="18"></lucide-icon>Analytics</a>
            <a class="nav-link" routerLink="/area/nuova-attivita" routerLinkActive="active"><lucide-icon name="store" [size]="18"></lucide-icon>Scegli piano e attività</a>
            <div class="grp">Account</div>
            <a class="nav-link" routerLink="/area/sicurezza" routerLinkActive="active"><lucide-icon name="key-round" [size]="18"></lucide-icon>Sicurezza</a>
          </ng-container>
        </ng-template>
        <ng-template #businessNav>
        <a class="nav-link" routerLink="/area" [routerLinkActiveOptions]="{exact:true}" routerLinkActive="active"><lucide-icon name="layout-dashboard" [size]="18"></lucide-icon>Dashboard</a>
        <div class="grp">Scheda</div>
        <a class="nav-link" routerLink="/area/scheda" routerLinkActive="active"><lucide-icon name="store" [size]="18"></lucide-icon>Dati attività</a>
        <a class="nav-link" routerLink="/area/contatti-orari" routerLinkActive="active"><lucide-icon name="clock" [size]="18"></lucide-icon>Contatti e orari</a>
        <a class="nav-link" routerLink="/area/sedi" routerLinkActive="active"><lucide-icon name="map-pin" [size]="18"></lucide-icon>Sedi</a>
        <a class="nav-link" routerLink="/area/catalogo" routerLinkActive="active"><lucide-icon name="package" [size]="18"></lucide-icon>Servizi e prodotti</a>
        <a class="nav-link" routerLink="/area/media" routerLinkActive="active"><lucide-icon name="images" [size]="18"></lucide-icon>Foto e video</a>
        <a class="nav-link" routerLink="/area/recensioni" routerLinkActive="active"><lucide-icon name="star" [size]="18"></lucide-icon>Recensioni</a>
        <a class="nav-link" routerLink="/area/statistiche" routerLinkActive="active"><lucide-icon name="chart-line" [size]="18"></lucide-icon>Statistiche</a>
        <div class="grp">Sito web</div>
        <a class="nav-link" routerLink="/area/sito" routerLinkActive="active"><lucide-icon name="globe" [size]="18"></lucide-icon>Il mio sito</a>
        <div class="grp">Account</div>
        <a class="nav-link" routerLink="/area/team" routerLinkActive="active"><lucide-icon name="users" [size]="18"></lucide-icon>Utenti</a>
        <a class="nav-link" routerLink="/area/abbonamento" routerLinkActive="active"><lucide-icon name="credit-card" [size]="18"></lucide-icon>Abbonamento</a>
        <a class="nav-link" routerLink="/area/sicurezza" routerLinkActive="active"><lucide-icon name="key-round" [size]="18"></lucide-icon>Sicurezza</a>
        <a class="nav-link" routerLink="/area/nuova-attivita" routerLinkActive="active"><lucide-icon name="plus" [size]="18"></lucide-icon>Nuova attivita'</a>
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
  menu = false; plan = '';
  get isOnboardingUser(): boolean { return !this.auth.isCustomer && (!(this.auth.user?.businesses?.length) || !this.plan); }
  constructor(public auth: AuthService, private api: ApiService, private router: Router, private settings: SiteSettings, private title: Title) {}
  ngOnInit() { this.syncDocumentTitle(); this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => this.syncDocumentTitle()); this.auth.business$.subscribe(b => { if (b && this.auth.isBrowser) { this.api.get<any>('/subscription/current').subscribe({ next: s => this.plan = s.plan.code, error: () => this.plan = '' }); } }); }
  private syncDocumentTitle() {
    const route = this.router.url.split('?')[0];
    if (/\/errore\/(403|404|500)(?:\/|$)/.test(route)) { return; }
    const page = route === '/area' ? 'Dashboard' : (route.split('/').pop() || 'Area').replace(/-/g, ' ');
    this.title.setTitle(page.charAt(0).toUpperCase() + page.slice(1) + (this.settings.get<string>('seo.admin_title_suffix', ' | BizWeek Admin') || ''));
  }
  switch(id: string) {
    const b = this.auth.user?.businesses?.find((x: Membership) => String(x.id) === String(id)) || null;
    this.auth.selectBusiness(b);
    this.router.navigateByUrl('/area/statistiche', { skipLocationChange: true }).then(() => this.router.navigate(['/area']));
  }
  logout() { this.auth.logout().subscribe(() => this.router.navigate(['/'])); }
}
