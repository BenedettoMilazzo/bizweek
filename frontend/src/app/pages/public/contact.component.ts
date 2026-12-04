import { Component, OnInit } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { FormsModule } from '@angular/forms';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError } from '../../core/api.service';
import { SiteSettings } from '../../core/site-settings.service';
import { SeoService } from '../../core/seo.service';
import { RecaptchaService } from '../../core/recaptcha.service';

/** Pagina Contatti del portale: form + telefono/email/mappa. */
@Component({
  selector: 'ins-contact-page',
  standalone: true,
  imports: [...COMMON, ...SHARED, FormsModule],
  styles: [`
    .contact-page { background: #F8FAFC; padding-bottom: 3rem; }
    .contact-hero {
      background:
        linear-gradient(145deg, rgba(14,26,51,.96) 0%, rgba(30,27,75,.92) 48%, rgba(45,70,230,.82) 100%),
        radial-gradient(ellipse 70% 80% at 90% 10%, rgba(255,106,61,.35), transparent 55%),
        var(--brand-night, #0E1A33);
      color: #fff; border-radius: 0 0 32px 32px;
      padding: 2.75rem 0 4.5rem; position: relative; overflow: hidden;
    }
    .contact-hero .eyebrow {
      display: inline-flex; align-items: center; gap: .35rem;
      font-size: .7rem; font-weight: 700; letter-spacing: .12em; text-transform: uppercase;
      color: #FBBF24; margin-bottom: .65rem;
    }
    .contact-hero h1 {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-weight: 800; letter-spacing: -.03em;
      font-size: clamp(1.75rem, 3vw, 2.35rem); margin: 0 0 .5rem;
    }
    .contact-hero .lead { opacity: .8; max-width: 34rem; margin: 0; font-size: .95rem; line-height: 1.55; }
    .contact-body { margin-top: -2.5rem; position: relative; z-index: 2; }
    .panel {
      background: #fff; border: 1px solid #E2E8F0; border-radius: 1.25rem;
      padding: 1.5rem 1.4rem; box-shadow: 0 16px 40px rgba(15,23,42,.07); height: 100%;
    }
    .panel h2 {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-size: 1.15rem; font-weight: 800; letter-spacing: -.02em;
      margin: 0 0 1rem; color: var(--brand-night, #0E1A33);
      display: flex; align-items: center; gap: .45rem;
    }
    .form-label { font-weight: 600; font-size: .8rem; color: #475569; }
    .form-control, .form-select {
      border-radius: .8rem; border-color: #E2E8F0; background: #F8FAFC;
      padding: .62rem .9rem; font-size: .9rem;
    }
    .form-control:focus {
      background: #fff;
      border-color: color-mix(in srgb, var(--brand-primary, #2D46E6) 55%, #fff);
      box-shadow: 0 0 0 .18rem rgba(45,70,230,.12);
    }
    .side-row {
      display: flex; gap: .75rem; align-items: flex-start;
      padding: .85rem 0; border-bottom: 1px solid #F1F5F9;
    }
    .side-row:last-child { border-bottom: 0; }
    .side-row .ic {
      width: 40px; height: 40px; border-radius: 12px; flex-shrink: 0;
      display: grid; place-items: center;
      background: rgba(45,70,230,.08); color: var(--brand-primary, #2D46E6);
    }
    .side-row strong { display: block; font-size: .82rem; color: #64748B; font-weight: 600; margin-bottom: .15rem; }
    .side-row a, .side-row span { color: var(--brand-night, #0E1A33); font-weight: 650; font-size: .92rem; word-break: break-word; }
    .map-wrap {
      border-radius: 1rem; overflow: hidden; border: 1px solid #E2E8F0;
      aspect-ratio: 16/11; background: #E2E8F0; margin-top: 1rem;
    }
    .map-wrap iframe { width: 100%; height: 100%; border: 0; display: block; }
    .hours {
      margin-top: 1rem; padding-top: 1rem; border-top: 1px solid #F1F5F9;
      font-size: .86rem; color: #64748B; line-height: 1.5;
    }
  `],
  template: `
  <div class="contact-page">
    <section class="contact-hero">
      <div class="container">
        <div class="eyebrow"><lucide-icon name="mail" [size]="14"></lucide-icon> Contatti</div>
        <h1>Parliamone</h1>
        <p class="lead">Scrivici per supporto, partnership o domande sulla piattaforma. Ti rispondiamo al piu' presto.</p>
      </div>
    </section>

    <div class="container contact-body">
      <div class="row g-3 g-lg-4">
        <div class="col-lg-7" insReveal>
          <div class="panel">
            <h2><lucide-icon name="send" [size]="18"></lucide-icon> Invia un messaggio</h2>
            <div class="alert alert-success fs-7" *ngIf="done">{{ done }}</div>
            <div class="alert alert-danger fs-7" *ngIf="error">{{ error }}</div>
            <form (ngSubmit)="submit()" *ngIf="!done">
              <div class="row g-2">
                <div class="col-md-6">
                  <label class="form-label" for="cname">Nome</label>
                  <div class="ins-input-icon">
                    <span class="ico"><lucide-icon name="user" [size]="16"></lucide-icon></span>
                    <input id="cname" class="form-control" name="name" [(ngModel)]="f.name" required autocomplete="name" placeholder="Il tuo nome">
                  </div>
                </div>
                <div class="col-md-6">
                  <label class="form-label" for="cemail">Email</label>
                  <div class="ins-input-icon">
                    <span class="ico"><lucide-icon name="mail" [size]="16"></lucide-icon></span>
                    <input id="cemail" class="form-control" type="email" name="email" [(ngModel)]="f.email" required autocomplete="email" placeholder="nome@email.it">
                  </div>
                </div>
                <div class="col-md-6">
                  <label class="form-label" for="cphone">Telefono <span class="text-muted fw-normal">(facoltativo)</span></label>
                  <div class="ins-input-icon">
                    <span class="ico"><lucide-icon name="phone" [size]="16"></lucide-icon></span>
                    <input id="cphone" class="form-control" name="phone" [(ngModel)]="f.phone" autocomplete="tel" placeholder="+39 ...">
                  </div>
                </div>
                <div class="col-md-6">
                  <label class="form-label" for="csubj">Oggetto</label>
                  <div class="ins-input-icon">
                    <span class="ico"><lucide-icon name="tag" [size]="16"></lucide-icon></span>
                    <input id="csubj" class="form-control" name="subject" [(ngModel)]="f.subject" placeholder="Di cosa si tratta?">
                  </div>
                </div>
                <div class="col-12">
                  <label class="form-label" for="cmsg">Messaggio</label>
                  <div class="ins-input-icon tall">
                    <span class="ico"><lucide-icon name="message-circle" [size]="16"></lucide-icon></span>
                    <textarea id="cmsg" class="form-control" name="message" rows="5" [(ngModel)]="f.message" required minlength="10" placeholder="Scrivi qui il tuo messaggio..."></textarea>
                  </div>
                </div>
                <div class="col-12 mt-2">
                  <button class="btn btn-accent" type="submit" [disabled]="busy">{{ busy ? 'Invio...' : 'Invia messaggio' }}</button>
                  <p class="fs-8 text-muted mt-2 mb-0" *ngIf="captcha.enabled">Protetto da reCAPTCHA · <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Privacy</a> · <a href="https://policies.google.com/terms" target="_blank" rel="noopener">Termini</a></p>
                </div>
              </div>
            </form>
          </div>
        </div>

        <div class="col-lg-5" insReveal="right" [revealDelay]="80">
          <div class="panel">
            <h2><lucide-icon name="map-pin" [size]="18"></lucide-icon> Dove trovarci</h2>
            <div class="side-row" *ngIf="phone">
              <div class="ic"><lucide-icon name="phone" [size]="18"></lucide-icon></div>
              <div><strong>Telefono</strong><a [href]="'tel:' + phone">{{ phone }}</a></div>
            </div>
            <div class="side-row" *ngIf="email">
              <div class="ic"><lucide-icon name="mail" [size]="18"></lucide-icon></div>
              <div><strong>Email</strong><a [href]="'mailto:' + email">{{ email }}</a></div>
            </div>
            <div class="side-row" *ngIf="addressLine">
              <div class="ic"><lucide-icon name="building-2" [size]="18"></lucide-icon></div>
              <div><strong>Sede</strong><span>{{ addressLine }}</span></div>
            </div>
            <div class="map-wrap" *ngIf="mapUrl">
              <iframe [src]="mapUrl" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="Mappa sede"></iframe>
            </div>
            <div class="hours" *ngIf="!phone && !email && !addressLine">
              Contatti in aggiornamento. Nel frattempo usa il form qui a fianco.
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
  `,
})
export class ContactPageComponent implements OnInit {
  f = { name: '', email: '', phone: '', subject: '', message: '' };
  busy = false; error = ''; done = '';
  phone = ''; email = ''; addressLine = '';
  mapUrl: SafeResourceUrl | null = null;

  constructor(
    private api: ApiService,
    private settings: SiteSettings,
    private seo: SeoService,
    public captcha: RecaptchaService,
    private sanitizer: DomSanitizer,
  ) {}

  ngOnInit() {
    this.refresh();
    this.settings.changes$.subscribe(() => this.refresh());
    this.seo.set({
      title: 'Contatti',
      path: '/contatti',
      description: 'Contatta il team BizWeek: supporto, partnership e informazioni sulla piattaforma.',
    });
  }

  private refresh() {
    const s = this.settings;
    this.phone = s.get('site.support_phone', '') || '';
    this.email = s.get('site.support_email', '') || '';
    const parts = [
      s.get('company.address', ''),
      [s.get('company.postal_code', ''), s.get('company.city', '')].filter(Boolean).join(' '),
      s.get('company.province', '') ? `(${s.get('company.province', '')})` : '',
    ].filter(Boolean);
    this.addressLine = parts.join(', ');
    if (this.addressLine) {
      const q = encodeURIComponent(this.addressLine);
      this.mapUrl = this.sanitizer.bypassSecurityTrustResourceUrl(
        `https://maps.google.com/maps?q=${q}&z=15&output=embed`,
      );
    } else {
      this.mapUrl = null;
    }
  }

  async submit() {
    this.busy = true; this.error = '';
    let headers: Record<string, string> = {};
    try { headers = await this.captcha.headers('contact'); }
    catch (e: any) { this.error = e.message; this.busy = false; return; }
    this.api.post<{ message: string }>('/public/contact', {
      name: this.f.name.trim(),
      email: this.f.email.trim(),
      phone: this.f.phone.trim() || null,
      subject: this.f.subject.trim() || null,
      message: this.f.message.trim(),
    }, headers).subscribe({
      next: r => { this.done = r?.message || 'Messaggio inviato.'; this.busy = false; },
      error: e => { this.error = apiError(e); this.busy = false; },
    });
  }
}
