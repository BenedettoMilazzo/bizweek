import { Component, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router } from '@angular/router';
import { Subscription, filter } from 'rxjs';
import { COMMON } from '../shared/shared';
import { AuthService } from '../core/auth.service';
import { SiteSettings } from '../core/site-settings.service';
import { ConsentService } from '../core/consent.service';
import { SocialIconComponent } from '../shared/social-icon.component';
import { NewsletterBandComponent } from '../shared/newsletter-band.component';
import { PartnersCarouselComponent } from '../shared/partners-carousel.component';

const SOCIAL: [string, string][] = [['facebook', 'Facebook'], ['instagram', 'Instagram'], ['linkedin', 'LinkedIn'], ['x', 'X'], ['youtube', 'YouTube'], ['tiktok', 'TikTok']];

type NavLink = { label: string; url: string; visible: boolean; external: boolean };
type FooterItem = { type: string; label: string; url: string; icon: string; external: boolean };
type FooterCol = { title: string; items: FooterItem[] };

const DEFAULT_NAV: NavLink[] = [
  { label: 'Attività', url: '/attivita', visible: true, external: false },
  { label: 'Categorie', url: '/categorie', visible: true, external: false },
  { label: 'Prezzi', url: '/prezzi', visible: true, external: false },
  { label: 'Contatti', url: '/contatti', visible: true, external: false },
];

@Component({
  selector: 'ins-public-shell', standalone: true, imports: [...COMMON, FormsModule, SocialIconComponent, NewsletterBandComponent, PartnersCarouselComponent],
  styles: [`
    :host { display: flex; flex-direction: column; min-height: 100vh; }
    .utility-topbar {
      background: linear-gradient(100deg, var(--brand-night, #0E1A33) 0%, #152447 55%, #1a2a55 100%);
      color: rgba(255,255,255,.88);
      font-size: .84rem;
      font-weight: 600;
      border-bottom: 1px solid rgba(255,255,255,.06);
    }
    .utility-topbar .inner {
      min-height: 42px;
      padding-top: .55rem;
      padding-bottom: .55rem;
    }
    .utility-topbar a { color: rgba(255,255,255,.92); text-decoration: none; }
    .utility-topbar a:hover { color: #fff; }
    .utility-topbar .announce {
      display: inline-flex; align-items: center; gap: .55rem; min-width: 0;
    }
    .utility-topbar .cta-chip {
      display: inline-flex; align-items: center; gap: .35rem;
      background: var(--brand-accent, #FF6A3D); color: #fff !important;
      border-radius: 999px; padding: .28rem .75rem; font-weight: 700; font-size: .78rem;
      white-space: nowrap;
    }
    .utility-topbar .cta-chip:hover { filter: brightness(1.05); color: #fff !important; }
    .utility-topbar .tb-contacts {
      display: inline-flex; align-items: center; gap: .35rem; flex-shrink: 0;
    }
    .utility-topbar .contact-link {
      display: inline-flex; align-items: center; justify-content: center; gap: .35rem;
      opacity: .92; white-space: nowrap;
      width: 32px; height: 32px; border-radius: 9px;
      background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.1);
    }
    .utility-topbar .contact-link .lbl { display: none; }
    .utility-topbar .contact-link:hover { background: rgba(255,255,255,.16); color: #fff; }
    @media (min-width: 768px) {
      .utility-topbar .tb-contacts { gap: .85rem; }
      .utility-topbar .contact-link {
        width: auto; height: auto; border: 0; background: transparent;
        border-radius: 0; padding: 0; justify-content: flex-start;
      }
      .utility-topbar .contact-link .lbl { display: inline; }
      .utility-topbar .contact-link:hover { background: transparent; }
    }
    .utility-topbar .soc {
      display: flex; align-items: center; gap: .35rem; flex-shrink: 0;
    }
    .utility-topbar .soc a {
      width: 32px; height: 32px; border-radius: 9px;
      display: grid; place-items: center;
      background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.1);
    }
    @media (min-width: 768px) {
      .utility-topbar .soc { gap: .45rem; }
      .utility-topbar .soc a { width: 28px; height: 28px; border-radius: 8px; }
    }
    .utility-topbar .soc a:hover { background: rgba(255,255,255,.16); }
    .nav-topbar {
      position: sticky; top: 0; z-index: 1020;
      background: rgba(255,255,255,.94);
      backdrop-filter: saturate(1.2) blur(14px);
      -webkit-backdrop-filter: saturate(1.2) blur(14px);
      border-bottom: 1px solid rgba(226,232,240,.95);
      box-shadow: 0 8px 24px rgba(15,23,42,.05);
      min-height: 76px;
    }
    .nav-topbar .inner {
      min-height: 76px;
      padding-top: .85rem;
      padding-bottom: .85rem;
    }
    .brand {
      font-family: 'Plus Jakarta Sans', Inter, system-ui, sans-serif;
      font-weight: 800; font-size: 1.45rem; color: var(--ins-night);
      letter-spacing: -.03em; text-decoration: none;
      display: inline-flex; align-items: center; gap: .55rem;
    }
    .brand img { max-height: 44px; width: auto; }
    .brand .dot { color: var(--ins-coral); }
    .mini-search { max-width: 460px; }
    .mini-search .input-group {
      border: 1px solid #E2E8F0; border-radius: 999px; overflow: hidden;
      background: #F8FAFC; box-shadow: inset 0 1px 0 rgba(255,255,255,.8);
    }
    .mini-search .input-group-text, .mini-search .form-control {
      border: 0; background: transparent; box-shadow: none;
    }
    .mini-search .form-control { font-size: .92rem; padding-block: .65rem; }
    .mini-search .form-control:focus { box-shadow: none; }
    .nav-links a {
      color: #334155; font-weight: 700; font-size: .92rem; text-decoration: none;
      padding: .5rem .75rem; border-radius: .75rem;
    }
    .nav-links a:hover { color: var(--ins-blue); background: rgba(45,70,230,.07); }
    .nav-actions .btn { border-radius: .85rem; font-weight: 700; padding: .55rem 1rem; }
    .site-end { margin-top: auto; }
    .nl-shell {
      background: transparent;
      padding: 0;
      margin: 0;
    }
    .nl-shell ::ng-deep .nl.flat {
      border-radius: 0;
      box-shadow: none;
      margin: 0;
      border-bottom: 1px solid rgba(255,255,255,.08);
      padding: 1.55rem 0 1.4rem;
    }
    .site-footer {
      margin-top: 0;
      background:
        radial-gradient(ellipse 55% 70% at 95% 0%, rgba(255,106,61,.2), transparent 55%),
        radial-gradient(ellipse 45% 55% at 0% 100%, rgba(45,70,230,.22), transparent 50%),
        linear-gradient(165deg, #0B1220 0%, #0f172a 48%, #111827 100%);
      color: #94A3B8;
      position: relative;
      overflow: hidden;
      border-top: 0;
      padding-top: 2.25rem !important;
      padding-bottom: 1.4rem !important;
    }
    .site-footer::before {
      content: '';
      position: absolute; left: 0; right: 0; top: 0; height: 3px;
      background: linear-gradient(90deg, var(--brand-accent, #FF6A3D), var(--brand-primary, #2D46E6) 50%, var(--brand-accent, #FF6A3D));
    }
    .site-footer a { color: #CBD5E1; text-decoration: none; transition: color .15s ease; }
    .site-footer a:hover { color: #fff; }
    .site-footer .foot-brand-block { max-width: 22rem; }
    .site-footer .brand { color: #fff; margin-bottom: .85rem; }
    .site-footer .brand .dot { color: var(--brand-accent, #FF6A3D); }
    .site-footer .brand img { max-height: 40px; filter: brightness(0) invert(1); }
    .site-footer .tagline { color: #94A3B8; font-size: .9rem; line-height: 1.55; margin-bottom: 1.15rem; }
    .site-footer .soc-row { display: flex; flex-wrap: wrap; gap: .5rem; }
    .site-footer .soc-row a {
      width: 38px; height: 38px; border-radius: 11px;
      display: grid; place-items: center;
      background: rgba(255,255,255,.06);
      border: 1px solid rgba(255,255,255,.1);
      color: #E2E8F0;
    }
    .site-footer .soc-row a:hover {
      background: var(--brand-accent, #FF6A3D);
      border-color: transparent;
      color: #fff;
      transform: translateY(-1px);
    }
    .site-footer .col-title {
      color: #fff; font-weight: 800; font-size: .78rem;
      letter-spacing: .08em; text-transform: uppercase;
      margin-bottom: .9rem;
    }
    .site-footer .foot-links {
      display: flex; flex-direction: column; gap: .55rem;
      font-size: .9rem;
    }
    .site-footer .foot-links a {
      display: inline-flex; align-items: center; gap: .45rem;
      color: #94A3B8;
    }
    .site-footer .foot-links a:hover { color: #fff; }
    .site-footer .soc-icons {
      display: flex; flex-wrap: wrap; gap: .5rem;
    }
    .site-footer .soc-icons a {
      width: 38px; height: 38px; border-radius: 11px;
      display: grid; place-items: center;
      background: rgba(255,255,255,.06);
      border: 1px solid rgba(255,255,255,.1);
      color: #E2E8F0;
    }
    .site-footer .soc-icons a:hover {
      background: var(--brand-accent, #FF6A3D);
      border-color: transparent;
      color: #fff;
      transform: translateY(-1px);
    }
    .site-footer .foot-bottom {
      margin-top: 2.25rem;
      padding-top: 1.25rem;
      border-top: 1px solid rgba(148,163,184,.18);
      display: flex; flex-wrap: wrap; gap: .75rem 1.5rem;
      align-items: center; justify-content: space-between;
      font-size: .82rem; color: #64748B;
    }
    .site-footer .foot-legal { display: flex; flex-wrap: wrap; gap: .75rem 1.15rem; }
    .site-footer .foot-legal a { color: #94A3B8; font-weight: 600; }
    .site-footer .foot-legal a:hover { color: var(--brand-accent, #FF6A3D); }
    .cookie {
      position: fixed; left: 1rem; right: 1rem; bottom: 1rem; z-index: 2100;
      max-width: 760px; margin: 0 auto; background: #fff;
      border: 1px solid var(--ins-line); border-radius: 1rem;
      box-shadow: 0 12px 40px rgba(14, 26, 51, .18);
    }
    .wa {
      position: fixed; bottom: 1.25rem; z-index: 2050; width: 56px; height: 56px;
      border-radius: 50%; background: #25D366; color: #fff;
      display: flex; align-items: center; justify-content: center;
      box-shadow: 0 8px 24px rgba(0, 0, 0, .2);
    }
    .wa.right { right: 1.25rem; } .wa.left { left: 1.25rem; }
    .maint { min-height: 70vh; display: flex; align-items: center; justify-content: center; text-align: center; }
    @media (max-width: 767.98px) {
      .nav-topbar, .nav-topbar .inner { min-height: 64px; }
      .brand { font-size: 1.25rem; }
      .brand img { max-height: 36px; }
    }
  `],
  template: `
  <div *ngIf="maintenance && auth.isAdmin" class="bg-warning text-dark text-center fs-7 py-1 fw-semibold">Modalità manutenzione attiva: i visitatori vedono la pagina di manutenzione.</div>

  <div class="utility-topbar" *ngIf="topbarEnabled && !blocked">
    <div class="container inner d-flex align-items-center justify-content-between gap-2 gap-md-3">
      <div class="d-flex align-items-center gap-2 gap-md-3 min-w-0">
        <div class="tb-contacts" *ngIf="topbarShowContacts && (supportPhone || supportEmail)">
          <a *ngIf="supportPhone" class="contact-link" [href]="'tel:' + supportPhone" [attr.aria-label]="'Telefono ' + supportPhone" [attr.title]="supportPhone">
            <lucide-icon name="phone" [size]="15"></lucide-icon><span class="lbl">{{ supportPhone }}</span>
          </a>
          <a *ngIf="supportEmail" class="contact-link" [href]="'mailto:' + supportEmail" [attr.aria-label]="'Email ' + supportEmail" [attr.title]="supportEmail">
            <lucide-icon name="mail" [size]="15"></lucide-icon><span class="lbl">{{ supportEmail }}</span>
          </a>
        </div>
        <div class="announce min-w-0 d-none d-md-inline-flex" *ngIf="topbarText || (topbarCtaLabel && topbarCtaUrl)">
          <span class="text-truncate" *ngIf="topbarText">{{ topbarText }}</span>
          <a *ngIf="topbarCtaLabel && topbarCtaUrl && topbarCtaExternal" class="cta-chip" [href]="topbarCtaUrl" target="_blank" rel="noopener">{{ topbarCtaLabel }}</a>
          <a *ngIf="topbarCtaLabel && topbarCtaUrl && !topbarCtaExternal" class="cta-chip" [routerLink]="topbarCtaUrl">{{ topbarCtaLabel }}</a>
        </div>
      </div>
      <div class="soc" *ngIf="topbarShowSocial && socials.length">
        <a *ngFor="let s of socials" [href]="s.url" target="_blank" rel="noopener" [attr.aria-label]="s.label"><ins-social-icon [network]="s.key" [size]="14"></ins-social-icon></a>
      </div>
    </div>
  </div>

  <header class="nav-topbar">
    <div class="container inner d-flex align-items-center gap-3">
      <a routerLink="/" class="brand">
        <img *ngIf="logo; else wordmark" [src]="logo" [alt]="siteName">
        <ng-template #wordmark>{{ siteName }}<span class="dot">.</span></ng-template>
      </a>
      <form class="mini-search flex-grow-1 d-none d-md-flex mx-lg-3" (ngSubmit)="search()" *ngIf="!blocked">
        <div class="input-group">
          <span class="input-group-text"><lucide-icon name="search" [size]="16"></lucide-icon></span>
          <input class="form-control" name="q" [(ngModel)]="q" placeholder="Cerca attività, servizi, città..." aria-label="Cerca">
        </div>
      </form>
      <nav class="ms-auto nav-actions d-flex align-items-center gap-1 gap-lg-2">
        <div class="nav-links d-none d-lg-flex align-items-center gap-1" *ngIf="!blocked">
          <ng-container *ngFor="let l of navLinks">
            <a *ngIf="l.visible && l.external" [href]="l.url" target="_blank" rel="noopener">{{ l.label }}</a>
            <a *ngIf="l.visible && !l.external" [routerLink]="l.url" routerLinkActive="active">{{ l.label }}</a>
          </ng-container>
        </div>
        <ng-container *ngIf="auth.user$ | async as u; else guest">
          <a *ngIf="auth.isAdmin" routerLink="/admin" class="btn btn-outline-secondary btn-sm">Backoffice</a>
          <a *ngIf="!auth.isAdmin" [routerLink]="auth.isCustomer ? '/admin/cliente' : '/admin'" class="btn btn-primary btn-sm"><lucide-icon name="layout-dashboard" [size]="16"></lucide-icon> Pannello</a>
        </ng-container>
        <ng-template #guest>
          <a routerLink="/accedi" class="btn btn-outline-secondary btn-sm d-none d-sm-inline-flex" *ngIf="showLogin">{{ loginLabel }}</a>
          <a routerLink="/registrati" class="btn btn-accent btn-sm" *ngIf="showAddBusiness && registrationOpen && !blocked"><lucide-icon name="plus" [size]="14"></lucide-icon> {{ addBusinessLabel }}</a>
        </ng-template>
      </nav>
    </div>
  </header>

  <main>
    <section class="maint container" *ngIf="blocked; else content">
      <div>
        <lucide-icon name="wrench" [size]="48" class="text-primary mb-3"></lucide-icon>
        <h1 class="h3">Manutenzione in corso</h1>
        <p class="text-muted">{{ maintenanceMessage }}</p>
      </div>
    </section>
    <ng-template #content><router-outlet></router-outlet></ng-template>
  </main>

  <div class="site-end" *ngIf="!blocked">
    <div class="nl-shell">
      <ins-partners-carousel></ins-partners-carousel>
      <ins-newsletter-band [flat]="true"></ins-newsletter-band>
    </div>
    <footer class="site-footer">
      <div class="container">
        <div class="row g-4 g-xl-5 align-items-start">
          <div class="col-lg-4">
            <div class="foot-brand-block">
              <div class="brand">
                <img *ngIf="logoWhite; else wm2" [src]="logoWhite" [alt]="siteName">
                <ng-template #wm2>{{ siteName }}<span class="dot">.</span></ng-template>
              </div>
              <p class="tagline">{{ tagline || defaultTagline }}</p>
            </div>
          </div>
          <div class="col-6 col-md-3 col-lg-2" *ngFor="let col of footerColumns">
            <div class="col-title" *ngIf="col.title">{{ col.title }}</div>
            <div class="soc-icons" *ngIf="isSocialColumn(col)">
              <a *ngFor="let it of col.items" [href]="it.url" target="_blank" rel="noopener" [attr.aria-label]="it.label">
                <ins-social-icon [network]="it.icon || 'link'" [size]="16"></ins-social-icon>
              </a>
            </div>
            <div class="foot-links" *ngIf="!isSocialColumn(col)">
              <ng-container *ngFor="let it of col.items">
                <a *ngIf="it.external" [href]="it.url" target="_blank" rel="noopener">
                  <lucide-icon *ngIf="it.type === 'icon_link' && it.icon" [name]="it.icon" [size]="14"></lucide-icon>
                  <span>{{ it.label }}</span>
                </a>
                <a *ngIf="!it.external" [routerLink]="it.url">
                  <lucide-icon *ngIf="it.type === 'icon_link' && it.icon" [name]="it.icon" [size]="14"></lucide-icon>
                  <span>{{ it.label }}</span>
                </a>
              </ng-container>
            </div>
          </div>
        </div>
        <div class="foot-bottom">
          <div>
            <div>&copy; {{ year }} {{ companyLine || siteName }}</div>
            <div *ngIf="footerText" class="mt-1">{{ footerText }}</div>
          </div>
          <div class="foot-legal" *ngIf="legal.length || cookieBanner">
            <a *ngFor="let l of legal" [routerLink]="l.url">{{ l.label }}</a>
            <a class="cursor-pointer" *ngIf="cookieBanner" (click)="consent.reset()">Preferenze cookie</a>
          </div>
        </div>
      </div>
    </footer>
  </div>

  <a *ngIf="waUrl && !blocked" class="wa" [class.left]="waLeft" [class.right]="!waLeft" [href]="waUrl" target="_blank" rel="noopener" aria-label="Scrivici su WhatsApp"><lucide-icon name="message-circle" [size]="28"></lucide-icon></a>

  <div class="cookie p-3 p-md-4" *ngIf="consent.needsBanner" role="dialog" aria-label="Preferenze cookie">
    <div class="fw-bold mb-1">Cookie</div>
    <p class="fs-7 mb-2">{{ cookieText }} <a *ngIf="cookieUrl" [routerLink]="cookieUrl">Cookie policy</a></p>
    <div *ngIf="custom" class="d-flex flex-wrap gap-3 fs-7 mb-2">
      <div class="form-check"><input class="form-check-input" type="checkbox" checked disabled id="ck-t"><label class="form-check-label" for="ck-t">Tecnici (necessari)</label></div>
      <div class="form-check"><input class="form-check-input" type="checkbox" id="ck-a" [(ngModel)]="analytics"><label class="form-check-label" for="ck-a">Statistici</label></div>
      <div class="form-check"><input class="form-check-input" type="checkbox" id="ck-m" [(ngModel)]="marketing"><label class="form-check-label" for="ck-m">Marketing</label></div>
    </div>
    <div class="d-flex flex-wrap gap-2">
      <button class="btn btn-primary btn-sm" (click)="consent.save(true, true)">Accetta tutti</button>
      <button class="btn btn-outline-secondary btn-sm" (click)="consent.save(false, false)">Rifiuta</button>
      <button class="btn btn-link btn-sm" *ngIf="!custom" (click)="custom = true">Personalizza</button>
      <button class="btn btn-outline-primary btn-sm" *ngIf="custom" (click)="consent.save(analytics, marketing)">Salva scelte</button>
    </div>
  </div>`,
})
export class PublicShellComponent implements OnDestroy {
  q = ''; year = new Date().getFullYear(); custom = false; analytics = false; marketing = false;
  siteName = 'BizWeek'; tagline = ''; defaultTagline = "L'elenco multimediale delle attivita' locali italiane.";
  logo = ''; logoWhite = ''; footerText = ''; companyLine = '';
  supportEmail = ''; supportPhone = ''; registrationOpen = true; maintenance = false; maintenanceMessage = ''; blocked = false;
  cookieBanner = false; cookieText = ''; cookieUrl: string | null = null; waUrl = ''; waLeft = false;
  topbarEnabled = true; topbarText = ''; topbarShowContacts = true; topbarShowSocial = true;
  topbarCtaLabel = ''; topbarCtaUrl = ''; topbarCtaExternal = false;
  showAddBusiness = true; addBusinessLabel = "Aggiungi attivita'";
  showLogin = true; loginLabel = 'Accedi';
  socials: { key: string; label: string; url: string }[] = [];
  legal: { label: string; url: string }[] = [];
  navLinks: NavLink[] = DEFAULT_NAV.map(l => ({ ...l }));
  footerColumns: FooterCol[] = [];
  private subs: Subscription[] = [];

  constructor(public auth: AuthService, public consent: ConsentService, private settings: SiteSettings, private router: Router) {
    this.subs.push(settings.changes$.subscribe(() => this.refresh()));
    this.subs.push(auth.user$.subscribe(() => this.refreshBlock()));
    this.subs.push(router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => this.refreshBlock()));
  }

  private isExternal(url: string): boolean {
    return /^(https?:|mailto:|tel:)/i.test(url || '');
  }

  isSocialColumn(col: FooterCol): boolean {
    if (!col?.items?.length) { return false; }
    const byTitle = (col.title || '').trim().toLowerCase() === 'social';
    return byTitle || col.items.every(it => it.type === 'social');
  }

  private refresh(): void {
    const s = this.settings;
    this.siteName = s.get('site.name', 'BizWeek');
    this.tagline = s.get('site.tagline', '');
    this.logo = s.get('brand.logo', ''); this.logoWhite = s.get('brand.logo_white', '');
    this.footerText = s.get('brand.footer_text', '');
    const c = [s.get<string>('company.legal_name', this.siteName)];
    if (s.get('company.vat_number')) { c.push('P.IVA ' + s.get('company.vat_number')); }
    if (s.get('company.address')) {
      c.push([s.get('company.address'), [s.get('company.postal_code'), s.get('company.city')].filter(Boolean).join(' '), s.get('company.province') ? '(' + s.get('company.province') + ')' : ''].filter(Boolean).join(', '));
    }
    if (s.get('company.rea')) { c.push('REA ' + s.get('company.rea')); }
    if (s.get('company.share_capital')) { c.push('Capitale sociale ' + s.get('company.share_capital')); }
    if (s.get('company.pec')) { c.push('PEC ' + s.get('company.pec')); }
    this.companyLine = c.join(' - ');
    this.supportEmail = s.get('site.support_email', ''); this.supportPhone = s.get('site.support_phone', '');
    this.registrationOpen = s.flag('site.registration_open');
    this.maintenance = s.flag('site.maintenance_mode'); this.maintenanceMessage = s.get('site.maintenance_message', '');
    this.cookieBanner = s.flag('gdpr.cookie_banner_enabled'); this.cookieText = s.get('gdpr.cookie_banner_text', ''); this.cookieUrl = s.legalLink('cookie');
    this.socials = SOCIAL.filter(([k]) => s.get('social.' + k)).map(([k, label]) => ({ key: k, label, url: s.get('social.' + k) }));
    this.legal = ([['privacy', 'Privacy policy'], ['cookie', 'Cookie policy'], ['terms', 'Termini di servizio']] as const)
      .map(([k, label]) => ({ label, url: s.legalLink(k) as string })).filter(l => !!l.url);

    const te = s.get<boolean | undefined>('topbar.enabled', undefined);
    this.topbarEnabled = te === undefined ? true : !!te;
    this.topbarText = s.get('topbar.text', '') || '';
    const sc = s.get<boolean | undefined>('topbar.show_contacts', undefined);
    this.topbarShowContacts = sc === undefined ? true : !!sc;
    const ss = s.get<boolean | undefined>('topbar.show_social', undefined);
    this.topbarShowSocial = ss === undefined ? true : !!ss;
    this.topbarCtaLabel = s.get('topbar.cta_label', '') || '';
    this.topbarCtaUrl = s.get('topbar.cta_url', '') || '';
    this.topbarCtaExternal = this.isExternal(this.topbarCtaUrl);
    const sab = s.get<boolean | undefined>('navbar.show_add_business', undefined);
    this.showAddBusiness = sab === undefined ? true : !!sab;
    this.addBusinessLabel = s.get('navbar.add_business_label', "Aggiungi attivita'") || "Aggiungi attivita'";
    const sl = s.get<boolean | undefined>('navbar.show_login', undefined);
    this.showLogin = sl === undefined ? true : !!sl;
    this.loginLabel = s.get('navbar.login_label', 'Accedi') || 'Accedi';

    const rawNav = s.get<any>('navbar.links');
    if (Array.isArray(rawNav) && rawNav.length) {
      this.navLinks = rawNav.slice(0, 12).map((it: any) => {
        const url = String(it?.url || '/').trim() || '/';
        return { label: String(it?.label || '').trim(), url, visible: it?.visible !== false, external: this.isExternal(url) };
      });
    } else {
      this.navLinks = DEFAULT_NAV.map(l => ({ ...l }));
    }

    const rawCols = s.get<any>('footer.columns');
    if (Array.isArray(rawCols) && rawCols.length) {
      this.footerColumns = rawCols.filter((col: any) => col && (col.title || (col.items || []).length)).map((col: any) => ({
        title: String(col.title || ''),
        items: (Array.isArray(col.items) ? col.items : []).filter((it: any) => it?.label && it?.url).map((it: any) => {
          const url = String(it.url || '');
          return {
            type: String(it.type || 'link'),
            label: String(it.label || ''),
            url,
            icon: String(it.icon || ''),
            external: this.isExternal(url),
          };
        }),
      }));
    } else {
      this.footerColumns = [
        { title: 'Esplora', items: [
          { type: 'link', label: 'Cerca', url: '/cerca', icon: '', external: false },
          { type: 'link', label: 'Categorie', url: '/categorie', icon: '', external: false },
        ]},
        { title: "Per le attivita'", items: [
          { type: 'link', label: 'Iscriviti gratis', url: '/registrati', icon: '', external: false },
          { type: 'link', label: 'Piani e prezzi', url: '/prezzi', icon: '', external: false },
          { type: 'link', label: 'Pannello', url: '/admin', icon: '', external: false },
        ]},
        { title: 'Info', items: [
          { type: 'link', label: 'Chi siamo', url: '/chi-siamo', icon: '', external: false },
          { type: 'link', label: 'Contatti', url: '/contatti', icon: '', external: false },
          { type: 'link', label: 'FAQ', url: '/faq', icon: '', external: false },
        ]},
      ];
    }

    const num = (s.get<string>('whatsapp.widget_number', '') || '').replace(/\D/g, '');
    this.waUrl = s.flag('whatsapp.widget_enabled') && num ? `https://wa.me/${num}?text=${encodeURIComponent(s.get('whatsapp.widget_message', ''))}` : '';
    this.waLeft = s.get('whatsapp.widget_position') === 'left';
    this.refreshBlock();
  }

  private refreshBlock(): void {
    const url = this.router.url || '';
    this.blocked = this.maintenance && !this.auth.isAdmin && !/^\/(accedi|password-dimenticata|reset-password|reimposta-password)/.test(url);
  }

  search() { this.router.navigate(['/cerca'], { queryParams: { q: this.q || null } }); }
  ngOnDestroy() { this.subs.forEach(s => s.unsubscribe()); }
}
