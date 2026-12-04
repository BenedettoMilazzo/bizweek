import { Inject, Injectable } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { filter, take } from 'rxjs';
import { SiteSettings } from './site-settings.service';

/** reCAPTCHA v3 (Impostazioni > Google API): token da inviare nell'header X-Recaptcha-Token. */
@Injectable({ providedIn: 'root' })
export class RecaptchaService {
  private ready?: Promise<void>;
  private preloading = false;

  constructor(private settings: SiteSettings, @Inject(DOCUMENT) private doc: Document) {
    // Precarica lo script appena le impostazioni pubbliche sono disponibili,
    // cosi' il badge Google resta visibile sui form (requisito v3).
    if (this.settings.isBrowser) {
      this.settings.changes$.pipe(
        filter(s => !!s && Object.keys(s).length > 0),
        take(1),
      ).subscribe(() => { void this.ensureLoaded(); });
    }
  }

  get enabled(): boolean { return this.settings.isBrowser && this.settings.flag('recaptcha.enabled'); }

  get siteKey(): string | null {
    const key = this.settings.get<string>('recaptcha.site_key');
    return key || null;
  }

  /** Precarica api.js + grecaptcha.ready senza eseguire ancora un'action. */
  async ensureLoaded(): Promise<void> {
    if (!this.enabled) { return; }
    const key = this.siteKey;
    if (!key) { return; }
    if (this.preloading || this.ready) {
      await this.ready;
      return;
    }
    this.preloading = true;
    try {
      await this.load(key);
    } finally {
      this.preloading = false;
    }
  }

  private load(key: string): Promise<void> {
    return this.ready ??= new Promise<void>((resolve, reject) => {
      const existing = this.doc.getElementById('ins-recaptcha-v3') as HTMLScriptElement | null;
      if (existing && (window as any).grecaptcha) {
        (window as any).grecaptcha.ready(() => resolve());
        return;
      }
      const s = existing || this.doc.createElement('script');
      s.id = 'ins-recaptcha-v3';
      s.src = 'https://www.google.com/recaptcha/api.js?render=' + encodeURIComponent(key);
      s.async = true;
      s.onload = () => (window as any).grecaptcha.ready(() => resolve());
      s.onerror = () => reject(new Error('reCAPTCHA non raggiungibile'));
      if (!existing) { this.doc.head.appendChild(s); }
    });
  }

  /** Header da aggiungere alla richiesta (vuoto se reCAPTCHA non e' attivo). */
  async headers(action: string): Promise<Record<string, string>> {
    if (!this.enabled) { return {}; }
    const key = this.siteKey;
    if (!key) { throw new Error('reCAPTCHA non configurato'); }
    await this.load(key);
    const token: string = await (window as any).grecaptcha.execute(key, { action });
    if (!token) { throw new Error('Token reCAPTCHA non disponibile'); }
    return { 'X-Recaptcha-Token': token };
  }
}
