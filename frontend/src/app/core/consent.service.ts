import { Inject, Injectable } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { BehaviorSubject } from 'rxjs';
import { SiteSettings } from './site-settings.service';

export interface Consent { analytics: boolean; marketing: boolean; at: string; }
const STORE = 'ins_cookie_consent';

/**
 * Consenso cookie (Impostazioni > Privacy e cookie) e caricamento degli script di tracciamento
 * (Impostazioni > Tracking e pubblicita'): solo nel browser e solo per le categorie accettate.
 */
@Injectable({ providedIn: 'root' })
export class ConsentService {
  readonly consent$ = new BehaviorSubject<Consent | null>(null);
  private loaded = new Set<string>();

  constructor(private settings: SiteSettings, @Inject(DOCUMENT) private doc: Document) {
    if (settings.isBrowser) {
      try { const c = JSON.parse(localStorage.getItem(STORE) || 'null'); if (c) { this.consent$.next(c); } } catch { /* consenso illeggibile: si richiede di nuovo */ }
      this.loadTrackers();
    }
  }

  /** Il banner va mostrato se attivo e se l'utente non ha ancora scelto. */
  get needsBanner(): boolean { return this.settings.isBrowser && this.settings.flag('gdpr.cookie_banner_enabled') && !this.consent$.value; }

  save(analytics: boolean, marketing: boolean): void {
    const c: Consent = { analytics, marketing, at: new Date().toISOString() };
    localStorage.setItem(STORE, JSON.stringify(c));
    this.consent$.next(c);
    this.loadTrackers();
  }

  reset(): void { localStorage.removeItem(STORE); this.consent$.next(null); }

  private allowed(cat: 'analytics' | 'marketing'): boolean {
    const c = this.consent$.value;
    return !!c && this.settings.flag('gdpr.cookie_banner_enabled') && c[cat];
  }

  private script(id: string, src: string | null, inline?: string): void {
    if (this.loaded.has(id)) { return; }
    this.loaded.add(id);
    const s = this.doc.createElement('script');
    s.id = id; s.async = true;
    if (src) { s.src = src; }
    if (inline) { s.text = inline; }
    this.doc.head.appendChild(s);
  }

  private gtagBase(firstId: string): void {
    this.script('ins-gtag', 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(firstId));
    this.script('ins-gtag-init', null, "window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('js',new Date());");
  }

  loadTrackers(): void {
    if (!this.settings.isBrowser) { return; }
    const g = (k: string) => this.settings.get<string>('tracking.' + k);
    const w: any = window;
    if (this.allowed('analytics')) {
      const ga = g('ga4_id'), gtm = g('gtm_id');
      if (ga) { this.gtagBase(ga); w.gtag?.('config', ga, { anonymize_ip: true }); }
      if (gtm) { this.script('ins-gtm', null, `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtm}');`); }
    }
    if (this.allowed('marketing')) {
      const ads = g('google_ads_id'), meta = g('meta_pixel_id'), tt = g('tiktok_pixel_id'), li = g('linkedin_partner_id');
      if (ads) { this.gtagBase(ads); w.gtag?.('config', ads); }
      if (meta) { this.script('ins-meta', null, `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${meta}');fbq('track','PageView');`); }
      if (tt) { this.script('ins-tiktok', null, `!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.load=function(e){var i="https://analytics.tiktok.com/i18n/pixel/events.js";var a=d.createElement("script");a.type="text/javascript";a.async=!0;a.src=i+"?sdkid="+e+"&lib="+t;var s=d.getElementsByTagName("script")[0];s.parentNode.insertBefore(a,s)};ttq.load('${tt}');ttq.page();}(window,document,'ttq');`); }
      if (li) { this.script('ins-linkedin', null, `_linkedin_partner_id="${li}";window._linkedin_data_partner_ids=window._linkedin_data_partner_ids||[];window._linkedin_data_partner_ids.push(_linkedin_partner_id);(function(l){var s=document.getElementsByTagName("script")[0];var b=document.createElement("script");b.type="text/javascript";b.async=true;b.src="https://snap.licdn.com/li.lms-analytics/insight.min.js";s.parentNode.insertBefore(b,s);})(window.lintrk);`); }
    }
  }

  /** Conversione "registrazione" (Google Ads, Meta, GA4) se consentita. */
  signupConversion(): void {
    if (!this.settings.isBrowser) { return; }
    const w: any = window;
    if (this.allowed('marketing')) {
      const ads = this.settings.get<string>('tracking.google_ads_id'), label = this.settings.get<string>('tracking.google_ads_signup_label');
      if (ads && label) { w.gtag?.('event', 'conversion', { send_to: ads + '/' + label }); }
      w.fbq?.('track', 'CompleteRegistration');
    }
    if (this.allowed('analytics')) { w.gtag?.('event', 'sign_up'); }
  }
}
