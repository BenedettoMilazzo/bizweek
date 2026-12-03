import { Inject, Injectable, PLATFORM_ID, TransferState, makeStateKey } from '@angular/core';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { BehaviorSubject, catchError, firstValueFrom, of, timeout } from 'rxjs';
import { ApiService } from './api.service';

const KEY = makeStateKey<Record<string, any>>('ins-site-settings');

/**
 * Impostazioni pubbliche della piattaforma (GET /public/settings), caricate prima del primo render (APP_INITIALIZER)
 * e trasferite dal server SSR al browser. Applica branding (colori, favicon) e verifiche dei motori di ricerca.
 */
@Injectable({ providedIn: 'root' })
export class SiteSettings {
  private s: Record<string, any> = {};
  readonly changes$ = new BehaviorSubject<Record<string, any>>({});
  readonly isBrowser: boolean;

  constructor(private api: ApiService, private ts: TransferState, @Inject(DOCUMENT) private doc: Document, @Inject(PLATFORM_ID) pid: object) {
    this.isBrowser = isPlatformBrowser(pid);
  }

  async load(): Promise<void> {
    if (this.ts.hasKey(KEY)) {
      this.s = this.ts.get(KEY, {});
    } else {
      this.s = await firstValueFrom(this.api.get<Record<string, any>>('/public/settings').pipe(timeout(4000), catchError(() => of({}))));
      if (!this.isBrowser) { this.ts.set(KEY, this.s); }
    }
    this.apply();
  }

  /** Ricarica dopo un salvataggio dal pannello admin. */
  reload(): void {
    this.api.get<Record<string, any>>('/public/settings', { _refresh: Date.now() }).subscribe(v => { this.s = v; this.apply(); });
  }

  get<T = any>(key: string, fallback?: T): T { const v = this.s[key]; return (v === null || v === undefined || v === '' ? fallback : v) as T; }
  flag(key: string): boolean { return this.s[key] === true; }
  get all(): Record<string, any> { return this.s; }

  /** Pagine legali configurate (Impostazioni > Privacy e cookie). */
  legalLink(key: 'privacy' | 'cookie' | 'terms'): string | null {
    const slug = this.get<string>('gdpr.' + key + '_page');
    if (!slug) { return null; }
    if (key === 'privacy' && slug === 'privacy-policy') { return '/privacy'; }
    if (key === 'cookie' && slug === 'cookie-policy') { return '/cookie'; }
    if (key === 'terms' && slug === 'termini-e-condizioni') { return '/termini'; }
    return '/pagine/' + slug;
  }

  /** Dati azienda pubblici dal pannello (Impostazioni > Azienda). */
  companyCard(): { name: string; lines: string[] } | null {
    const str = (key: string, fallback = '') => {
      const v = this.get<any>(key, fallback);
      if (v === null || v === undefined || v === '') { return fallback; }
      if (typeof v === 'string') { return v; }
      if (typeof v === 'number' || typeof v === 'boolean') { return String(v); }
      return fallback;
    };
    const name = str('company.legal_name') || str('site.name') || 'BizWeek';
    const lines: string[] = [];
    const vat = str('company.vat_number');
    const rea = str('company.rea');
    const prov = str('company.province');
    const addr = [str('company.address'), str('company.postal_code'), str('company.city'), prov ? '(' + prov.toUpperCase() + ')' : '']
      .filter(Boolean).join(', ');
    const email = str('site.support_email');
    const phone = str('site.support_phone');
    const pec = str('company.pec');
    if (vat) { lines.push('P.IVA ' + vat); }
    if (rea) { lines.push('REA ' + rea); }
    if (addr) { lines.push(addr); }
    if (email) { lines.push(email); }
    if (phone) { lines.push(phone); }
    if (pec) { lines.push('PEC ' + pec); }
    return { name, lines };
  }

  private apply(): void {
    const primary = this.get('brand.color_primary', '#2D46E6'), accent = this.get('brand.color_accent', '#FF6A3D'), dark = this.get('brand.color_dark', '#0E1A33');
    const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(',');
    const css = `:root{--brand-primary:${primary};--brand-accent:${accent};--brand-night:${dark};--ins-blue:${primary};--ins-coral:${accent};--ins-night:${dark};--bs-primary:${primary};--bs-primary-rgb:${rgb(primary)};--bs-link-color:${primary};--bs-link-color-rgb:${rgb(primary)};--bs-link-hover-color:${primary}}`
      + `ins-admin-shell .btn-primary,ins-area-shell .btn-primary{--bs-btn-bg:${primary};--bs-btn-border-color:${primary};--bs-btn-hover-bg:${primary};--bs-btn-hover-border-color:${primary};--bs-btn-active-bg:${primary};--bs-btn-disabled-bg:${primary};--bs-btn-disabled-border-color:${primary};filter:none}`
      + `ins-admin-shell .btn-primary:hover,ins-area-shell .btn-primary:hover{filter:brightness(.92)}`
      + `ins-admin-shell .btn-outline-primary,ins-area-shell .btn-outline-primary{--bs-btn-color:${primary};--bs-btn-border-color:${primary};--bs-btn-hover-bg:${primary};--bs-btn-hover-border-color:${primary}}`
      + `ins-public-shell .btn-primary,ins-public-shell .btn-warning,ins-public-shell .btn-accent{--bs-btn-color:#fff;--bs-btn-bg:${accent};--bs-btn-border-color:${accent};--bs-btn-hover-color:#fff;--bs-btn-hover-bg:${accent};--bs-btn-hover-border-color:${accent};--bs-btn-active-bg:${accent};--bs-btn-active-border-color:${accent};--bs-btn-disabled-bg:${accent};--bs-btn-disabled-border-color:${accent}}`
      + `ins-public-shell .btn-outline-primary{--bs-btn-color:${accent};--bs-btn-border-color:${accent};--bs-btn-hover-bg:${accent};--bs-btn-hover-border-color:${accent};--bs-btn-hover-color:#fff}`
      + `.text-primary{color:${primary}!important}.bg-primary{background-color:${primary}!important}`;
    this.upsert('style', 'ins-brand', el => el.textContent = css);
    const fav = this.get<string>('brand.favicon');
    if (fav) { this.upsert('link', 'ins-favicon', el => { (el as HTMLLinkElement).rel = 'icon'; (el as HTMLLinkElement).href = fav; }); this.doc.head.querySelectorAll('link[rel=icon]:not(#ins-favicon)').forEach(l => l.remove()); }
    this.meta('google-site-verification', this.get('seo.google_site_verification'));
    this.meta('msvalidate.01', this.get('seo.bing_site_verification'));
    this.meta('theme-color', dark);
    this.changes$.next(this.s);
  }

  private upsert(tag: string, id: string, fn: (el: HTMLElement) => void): void {
    let el = this.doc.getElementById(id) as HTMLElement | null;
    if (!el) { el = this.doc.createElement(tag); el.id = id; this.doc.head.appendChild(el); }
    fn(el);
  }

  private meta(name: string, content?: string): void {
    let m = this.doc.head.querySelector(`meta[name="${name}"]`) as HTMLMetaElement | null;
    if (!content) { m?.remove(); return; }
    if (!m) { m = this.doc.createElement('meta'); m.setAttribute('name', name); this.doc.head.appendChild(m); }
    m.setAttribute('content', content);
  }
}
