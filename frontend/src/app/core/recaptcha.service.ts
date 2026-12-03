import { Inject, Injectable } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { SiteSettings } from './site-settings.service';

/** reCAPTCHA v3 (Impostazioni > Google API): token da inviare nell'header X-Recaptcha-Token. */
@Injectable({ providedIn: 'root' })
export class RecaptchaService {
  private ready?: Promise<void>;
  constructor(private settings: SiteSettings, @Inject(DOCUMENT) private doc: Document) {}

  get enabled(): boolean { return this.settings.isBrowser && this.settings.flag('recaptcha.enabled'); }

  private load(key: string): Promise<void> {
    return this.ready ??= new Promise<void>((resolve, reject) => {
      const s = this.doc.createElement('script');
      s.src = 'https://www.google.com/recaptcha/api.js?render=' + encodeURIComponent(key);
      s.onload = () => (window as any).grecaptcha.ready(() => resolve());
      s.onerror = () => reject(new Error('reCAPTCHA non raggiungibile'));
      this.doc.head.appendChild(s);
    });
  }

  /** Header da aggiungere alla richiesta (vuoto se reCAPTCHA non e' attivo). */
  async headers(action: string): Promise<Record<string, string>> {
    if (!this.enabled) { return {}; }
    const key = this.settings.get<string>('recaptcha.site_key');
    await this.load(key);
    const token: string = await (window as any).grecaptcha.execute(key, { action });
    return { 'X-Recaptcha-Token': token };
  }
}
