import { Component, Input, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { COMMON } from './shared';
import { ApiService, apiError } from '../core/api.service';
import { SiteSettings } from '../core/site-settings.service';
import { RecaptchaService } from '../core/recaptcha.service';

/** Form newsletter pubblico (Mailchimp / GetResponse via API). */
@Component({
  selector: 'ins-newsletter-band',
  standalone: true,
  imports: [...COMMON, FormsModule],
  styles: [`
    .nl {
      position: relative; overflow: hidden;
      background:
        radial-gradient(ellipse 55% 80% at 100% 0%, rgba(255,106,61,.22), transparent 55%),
        radial-gradient(ellipse 45% 70% at 0% 100%, rgba(45,70,230,.28), transparent 50%),
        linear-gradient(135deg, #0E1A33 0%, #1E1B4B 55%, #172554 100%);
      color: #fff;
      border-radius: 1.5rem;
      padding: 1.75rem 1.5rem;
      box-shadow: 0 20px 48px rgba(14,26,51,.22);
    }
    .nl.flat {
      border-radius: 0;
      box-shadow: none;
      padding: 2.15rem 0 1.9rem;
      background:
        radial-gradient(ellipse 55% 80% at 100% 0%, rgba(255,106,61,.2), transparent 55%),
        radial-gradient(ellipse 45% 70% at 0% 100%, rgba(45,70,230,.22), transparent 50%),
        linear-gradient(165deg, #0B1220 0%, #0f172a 55%, #111827 100%);
    }
    .nl .eyebrow {
      display: inline-flex; align-items: center; gap: .35rem;
      font-size: .72rem; font-weight: 800; letter-spacing: .12em; text-transform: uppercase;
      color: #FBBF24; margin-bottom: .65rem;
    }
    .nl h2 {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-weight: 800; letter-spacing: -.03em;
      font-size: clamp(1.35rem, 2.4vw, 1.85rem);
      margin: 0 0 .45rem; line-height: 1.15;
    }
    .nl .lead { color: rgba(255,255,255,.75); margin: 0; font-size: .95rem; max-width: 34rem; line-height: 1.5; }
    .nl-form {
      display: flex; flex-wrap: wrap; gap: .65rem; align-items: stretch;
      margin-top: 1.15rem;
    }
    .nl-form .field {
      flex: 1 1 220px; position: relative;
    }
    .nl-form .form-control {
      border: 0; border-radius: .95rem; padding: .85rem 1rem .85rem 2.55rem;
      font-weight: 600; box-shadow: 0 8px 24px rgba(0,0,0,.12);
    }
    .nl-form .ins-input-icon > .ico {
      position: absolute; left: .9rem; top: 50%; transform: translateY(-50%);
      color: #94A3B8; pointer-events: none; z-index: 2; display: grid; place-items: center;
    }
    .nl-form .ins-input-icon { position: relative; }
    .nl-form .form-control:focus {
      box-shadow: 0 0 0 .2rem rgba(255,106,61,.35), 0 8px 24px rgba(0,0,0,.12);
    }
    .nl-form .btn {
      border-radius: .8rem; font-weight: 650; font-size: .9rem; padding: .65rem 1.15rem;
      white-space: nowrap;
    }
    .nl .consent {
      margin-top: .85rem; font-size: .78rem; color: rgba(255,255,255,.65);
      display: flex; gap: .5rem; align-items: flex-start;
    }
    .nl .consent input { margin-top: .2rem; }
    .nl .consent a { color: #FDE68A; font-weight: 700; }
    .nl .msg {
      margin-top: .9rem; border-radius: .9rem; padding: .75rem 1rem;
      font-size: .88rem; font-weight: 600;
    }
    .nl .msg.ok { background: rgba(16,185,129,.18); color: #A7F3D0; }
    .nl .msg.err { background: rgba(239,68,68,.18); color: #FECACA; }
  `],
  template: `
  <section class="nl" [class.flat]="flat" *ngIf="available" [attr.aria-label]="'Newsletter'">
    <div [class.container]="flat">
      <div class="row g-3 align-items-center">
        <div class="col-lg-6">
          <div class="eyebrow"><lucide-icon name="mail" [size]="14"></lucide-icon> Newsletter</div>
          <h2>{{ title }}</h2>
          <p class="lead" *ngIf="subtitle">{{ subtitle }}</p>
        </div>
        <div class="col-lg-6">
          <form (ngSubmit)="submit()" *ngIf="!done">
            <div class="nl-form">
              <div class="field ins-input-icon">
                <span class="ico"><lucide-icon name="mail" [size]="16"></lucide-icon></span>
                <input class="form-control" type="email" name="nlEmail" [(ngModel)]="email" required
                  placeholder="La tua email" autocomplete="email" aria-label="Email newsletter">
              </div>
              <button class="btn btn-accent" type="submit" [disabled]="busy || !consent">{{ busy ? 'Invio...' : buttonLabel }}</button>
              <p class="fs-8 text-muted mt-2 mb-0" *ngIf="captcha.enabled">Protetto da reCAPTCHA</p>
            </div>
            <label class="consent">
              <input type="checkbox" [(ngModel)]="consent" name="nlConsent" required>
              <span>Acconsento a ricevere la newsletter. Puoi cancellarti in qualsiasi momento.
                <a *ngIf="privacyUrl" [routerLink]="privacyUrl">Privacy</a>
              </span>
            </label>
            <div class="msg err" *ngIf="error">{{ error }}</div>
          </form>
          <div class="msg ok" *ngIf="done">{{ done }}</div>
        </div>
      </div>
    </div>
  </section>
  `,
})
export class NewsletterBandComponent implements OnInit {
  @Input() flat = false;
  available = false;
  title = 'Resta aggiornato';
  subtitle = '';
  buttonLabel = 'Iscriviti';
  privacyUrl: string | null = null;
  email = '';
  consent = false;
  busy = false;
  error = '';
  done = '';

  constructor(private api: ApiService, private settings: SiteSettings, public captcha: RecaptchaService) {}

  ngOnInit() {
    this.refresh();
    this.settings.changes$.subscribe(() => this.refresh());
  }

  private refresh() {
    const s = this.settings;
    // Visibile se attivo sul sito; l'iscrizione richiede Mailchimp/GetResponse configurati (newsletter.available).
    const pe = s.get<boolean | undefined>('newsletter.public_enabled', undefined);
    this.available = pe === undefined ? true : !!pe;
    this.title = s.get('newsletter.title', 'Resta aggiornato') || 'Resta aggiornato';
    this.subtitle = s.get('newsletter.subtitle', '') || '';
    this.buttonLabel = s.get('newsletter.button_label', 'Iscriviti') || 'Iscriviti';
    this.privacyUrl = s.legalLink('privacy');
  }

  async submit() {
    if (!this.consent || !this.email) { return; }
    this.busy = true; this.error = '';
    let headers: Record<string, string> = {};
    try { headers = await this.captcha.headers('newsletter'); } catch (e: any) { this.error = e.message; this.busy = false; return; }
    this.api.post<{ message: string }>('/public/newsletter/subscribe', {
      email: this.email.trim(),
      consent: true,
    }, headers).subscribe({
      next: r => {
        this.done = r?.message || this.settings.get('newsletter.success_message', 'Grazie! Controlla la casella email.') || 'Grazie!';
        this.busy = false;
        this.email = '';
      },
      error: e => { this.error = apiError(e); this.busy = false; },
    });
  }
}
