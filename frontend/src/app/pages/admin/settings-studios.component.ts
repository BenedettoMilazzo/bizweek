import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { COMMON } from '../../shared/shared';
import { ToastService } from '../../core/toast.service';

type Field = { key: string; type: string; label: string; help?: string; options?: { value: string; label: string }[]; required?: boolean; value?: any; url?: string | null; is_set?: boolean | null };
type SidebarItem = { key: string; label: string; icon: string };

/**
 * UI specializzata (studio) per SEO, Google, pagamenti, branding, generale e social:
 * anteprime, card raggruppate, swatch colori e anteprime logo.
 */
@Component({
  selector: 'ins-settings-studios',
  standalone: true,
  imports: [...COMMON, FormsModule, DragDropModule],
  styles: [`
    .studio-grid { display: grid; gap: 1.15rem; }
    .preview-shell {
      border-radius: 1rem; overflow: hidden; border: 1px solid #E2E8F0; background: #fff;
      box-shadow: 0 1px 2px rgba(15,23,42,.04);
    }
    .preview-google { padding: 1.05rem 1.15rem; }
    .preview-google .url { color: #188038; font-size: .78rem; }
    .preview-google .title { color: #1a0dab; font-size: 1.12rem; line-height: 1.3; margin: .15rem 0; }
    .preview-google .desc { color: #4d5156; font-size: .86rem; }
    .preview-og .cover { height: 150px; background: var(--ins-night, #0F172A) center/cover no-repeat; }
    .preview-og .body { padding: .9rem 1.05rem; }
    .preview-og .domain { font-size: .72rem; text-transform: uppercase; letter-spacing: .06em; color: #64748B; }
    .preview-og .t { font-weight: 700; font-size: .95rem; }
    .preview-tw .cover { height: 130px; background: var(--ins-night, #0F172A) center/cover no-repeat; }
    .preview-tw .body { padding: .8rem 1.05rem; }
    .gateway-card {
      border-radius: 1.05rem; border: 1px solid #E2E8F0; padding: 1.15rem; height: 100%;
      background: #fff; box-shadow: 0 1px 2px rgba(15,23,42,.03);
    }
    .gateway-card.on { border-color: rgba(79,70,229,.32); background: #FBFBFF; }
    .gateway-card .head { display: flex; align-items: center; gap: .65rem; margin-bottom: .9rem; }
    .gateway-card .badge-mode {
      font-size: .68rem; font-weight: 750; letter-spacing: .05em; text-transform: uppercase;
      padding: .2rem .5rem; border-radius: 999px; background: #EEF2FF; color: #4338CA;
    }
    .api-block {
      border-top: 1px solid #F1F5F9; padding: 1.25rem 0 0; margin: 1.25rem 0 0; background: transparent;
      border-radius: 0; box-shadow: none; border-left: 0; border-right: 0; border-bottom: 0;
    }
    .api-block:first-child { border-top: 0; margin-top: 0; padding-top: 0; }
    .api-block h4 {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif; font-size: .92rem; font-weight: 700;
      margin: 0 0 .3rem; display: flex; gap: .45rem; align-items: center; letter-spacing: -.015em;
    }
    .api-block .sec-help { font-size: .8rem; color: #64748B; margin-bottom: .9rem; }
    .char-meter { font-size: .72rem; color: #94A3B8; }
    .char-meter.bad { color: #DC2626; }
    .schema-box {
      background: var(--ins-night, #0F172A); color: #E2E8F0; border-radius: .85rem; padding: .85rem 1rem;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .72rem; white-space: pre-wrap; max-height: 220px; overflow: auto;
    }
    .field-card {
      background: transparent; border: 0; border-radius: 0; padding: .1rem 0 .3rem; height: 100%;
    }
    .field-card:focus-within { background: transparent; box-shadow: none; }
    .field-card .form-label { font-weight: 650; font-size: .84rem; color: #334155; margin-bottom: .35rem; }
    .field-card .form-control, .field-card .form-select { border-radius: .75rem; border-color: #E2E8F0; padding: .6rem .8rem; }
    .logo-tile {
      border-radius: 1rem; border: 1px solid #E2E8F0; background: #fff; padding: 1rem;
      height: 100%; display: flex; flex-direction: column; gap: .65rem;
      box-shadow: 0 1px 2px rgba(15,23,42,.03);
    }
    .logo-tile .stage {
      min-height: 88px; border-radius: .8rem; display: grid; place-items: center;
      background: repeating-conic-gradient(#eee 0 25%, #fff 0 50%) 50% / 14px 14px;
      border: 1px dashed #CBD5E1; padding: .5rem;
    }
    .logo-tile .stage.dark { background: #0E1A33; border-color: #334155; }
    .logo-tile img { max-height: 64px; max-width: 100%; object-fit: contain; }
    .swatch-row { display: flex; flex-wrap: wrap; gap: .85rem; margin-bottom: 1rem; }
    .swatch {
      flex: 1 1 140px; border-radius: .95rem; border: 1px solid #E2E8F0; padding: .9rem;
      background: #fff; box-shadow: 0 1px 2px rgba(15,23,42,.03);
    }
    .swatch .chip {
      width: 100%; height: 48px; border-radius: .7rem; border: 1px solid rgba(15,23,42,.08);
      margin-bottom: .55rem;
    }
    .brand-preview {
      border-radius: 1rem; overflow: hidden; border: 1px solid #E2E8F0;
      box-shadow: 0 1px 2px rgba(15,23,42,.04); margin-bottom: 1.15rem;
    }
    .brand-preview .bar {
      display: flex; align-items: center; gap: .75rem; padding: .8rem 1.05rem; color: #fff;
    }
    .brand-preview .bar .name { font-weight: 700; letter-spacing: -.01em; }
    .brand-preview .body { padding: 1.05rem; background: #fff; }
    .brand-preview .cta {
      display: inline-flex; align-items: center; gap: .35rem; border: 0; border-radius: 999px;
      padding: .45rem .9rem; color: #fff; font-weight: 650; font-size: .85rem;
    }
    .social-card {
      border-radius: 1rem; border: 1px solid #E2E8F0; padding: 1.05rem 1.1rem; height: 100%;
      background: #fff; box-shadow: 0 1px 2px rgba(15,23,42,.03);
    }
    .social-card .head { display: flex; align-items: center; gap: .55rem; margin-bottom: .7rem; }
    .sidebar-list { list-style: none; margin: 0; padding: 0; display: grid; gap: .5rem; }
    .sidebar-item {
      display: flex; align-items: center; gap: .65rem; padding: .7rem .85rem;
      border: 1px solid #E2E8F0; border-radius: .85rem; background: #fff;
      box-shadow: 0 1px 2px rgba(15,23,42,.03); cursor: grab;
    }
    .sidebar-item:active { cursor: grabbing; }
    .sidebar-item .idx {
      width: 1.5rem; height: 1.5rem; border-radius: .5rem; background: #EEF2FF; color: #4338CA;
      font-size: .72rem; font-weight: 800; display: grid; place-items: center; flex-shrink: 0;
    }
    .sidebar-item .label { flex: 1; font-weight: 650; font-size: .88rem; }
    .cdk-drag-preview {
      box-sizing: border-box; border-radius: .85rem; box-shadow: 0 12px 28px rgba(15,23,42,.16);
    }
    .cdk-drag-placeholder { opacity: .35; }
    .social-card .ic {
      width: 34px; height: 34px; border-radius: .7rem; display: grid; place-items: center;
      background: rgba(79,70,229,.08); color: #4F46E5;
    }
    .social-card.filled { border-color: rgba(79,70,229,.25); background: #FBFBFF; }
  `],
  template: `
  <!-- ===== SEO STUDIO ===== -->
  <ng-container *ngIf="kind === 'seo'">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
      <div class="form-check form-switch mb-0" *ngIf="fieldMap['seo.auto_generate_enabled']">
        <input class="form-check-input" type="checkbox" id="seo-auto" [(ngModel)]="model['seo.auto_generate_enabled']" (ngModelChange)="changed.emit()">
        <label class="form-check-label fw-semibold" for="seo-auto">Compilazione automatica SEO</label>
      </div>
      <div class="fs-8 text-muted" *ngIf="!fieldMap['seo.auto_generate_enabled']">Compila titolo, meta, Open Graph, Twitter e Schema dal nome piattaforma.</div>
      <button type="button" class="btn btn-accent btn-sm ms-auto" (click)="autoFillSeo()">
        <lucide-icon name="wand-sparkles" [size]="14"></lucide-icon> Compila automaticamente
      </button>
    </div>

    <div class="row g-3 mb-3">
      <div class="col-lg-6">
        <div class="fw-semibold mb-2">Anteprima Google</div>
        <div class="preview-shell preview-google">
          <div class="url">{{ googleUrl }}</div>
          <div class="title">{{ googleTitle }}</div>
          <div class="desc">{{ googleDesc }}</div>
        </div>
      </div>
      <div class="col-lg-6">
        <div class="fw-semibold mb-2">Open Graph / Facebook</div>
        <div class="preview-shell preview-og">
          <div class="cover" [style.background-image]="ogPreviewImage ? 'url(' + ogPreviewImage + ')' : null"></div>
          <div class="body">
            <div class="domain">{{ previewDomain }}</div>
            <div class="t">{{ ogTitle }}</div>
            <div class="fs-7 text-muted">{{ ogDesc }}</div>
          </div>
        </div>
      </div>
      <div class="col-lg-6">
        <div class="fw-semibold mb-2">Twitter / X Card</div>
        <div class="preview-shell preview-tw">
          <div class="cover" [style.background-image]="twPreviewImage ? 'url(' + twPreviewImage + ')' : null"></div>
          <div class="body">
            <div class="fw-semibold">{{ twTitle }}</div>
            <div class="fs-7 text-muted">{{ twDesc }}</div>
            <div class="fs-8 text-muted mt-1">{{ model['seo.twitter_card'] || 'summary_large_image' }} · {{ model['seo.twitter_site'] || '@bizweek' }}</div>
          </div>
        </div>
      </div>
      <div class="col-lg-6">
        <div class="fw-semibold mb-2">Schema.org (JSON-LD)</div>
        <div class="schema-box">{{ schemaPreview }}</div>
      </div>
    </div>

    <div class="row g-3">
      <ng-container *ngIf="hasAny(seoBaseKeys)">
        <div class="col-12"><div class="fw-bold text-uppercase fs-8 text-muted" style="letter-spacing:.08em">Base SEO</div></div>
        <div class="col-md-6" *ngFor="let k of seoBaseKeys">
          <ng-container *ngIf="fieldMap[k] as f"><ng-container *ngTemplateOutlet="fieldTpl; context: { $implicit: f }"></ng-container></ng-container>
        </div>
      </ng-container>
      <ng-container *ngIf="hasAny(seoOgKeys) || fieldMap['seo.og_image']">
        <div class="col-12 mt-2"><div class="fw-bold text-uppercase fs-8 text-muted" style="letter-spacing:.08em">Open Graph</div></div>
        <div class="col-md-6 col-xl-4" *ngIf="fieldMap['seo.og_image'] as f">
          <div class="logo-tile">
            <div class="fw-semibold fs-7">{{ f.label }}</div>
            <div class="stage">
              <img *ngIf="f.url" [src]="f.url" [alt]="f.label">
              <span *ngIf="!f.url" class="fs-8 text-muted">Nessuna immagine</span>
            </div>
            <div class="d-flex flex-wrap gap-2">
              <label class="btn btn-sm btn-outline-primary mb-0"><lucide-icon name="upload" [size]="14"></lucide-icon> Carica<input type="file" hidden accept=".png,.jpg,.jpeg,.webp" (change)="onUpload(f, $event)"></label>
              <button *ngIf="f.url" class="btn btn-sm btn-link text-danger" type="button" (click)="removeFile.emit(f)">Rimuovi</button>
            </div>
            <div class="form-text fs-8" *ngIf="f.help">{{ f.help }}</div>
          </div>
        </div>
        <div class="col-md-6" *ngFor="let k of seoOgKeys">
          <ng-container *ngIf="fieldMap[k] as f"><ng-container *ngTemplateOutlet="fieldTpl; context: { $implicit: f }"></ng-container></ng-container>
        </div>
      </ng-container>
      <ng-container *ngIf="hasAny(seoTwKeys) || fieldMap['seo.twitter_image']">
        <div class="col-12 mt-2"><div class="fw-bold text-uppercase fs-8 text-muted" style="letter-spacing:.08em">Twitter Card</div></div>
        <div class="col-md-6 col-xl-4" *ngIf="fieldMap['seo.twitter_image'] as f">
          <div class="logo-tile">
            <div class="fw-semibold fs-7">{{ f.label }}</div>
            <div class="stage">
              <img *ngIf="f.url" [src]="f.url" [alt]="f.label">
              <span *ngIf="!f.url" class="fs-8 text-muted">Nessuna immagine (usa Open Graph)</span>
            </div>
            <div class="d-flex flex-wrap gap-2">
              <label class="btn btn-sm btn-outline-primary mb-0"><lucide-icon name="upload" [size]="14"></lucide-icon> Carica<input type="file" hidden accept=".png,.jpg,.jpeg,.webp" (change)="onUpload(f, $event)"></label>
              <button *ngIf="f.url" class="btn btn-sm btn-link text-danger" type="button" (click)="removeFile.emit(f)">Rimuovi</button>
            </div>
            <div class="form-text fs-8" *ngIf="f.help">{{ f.help }}</div>
          </div>
        </div>
        <div class="col-md-6" *ngFor="let k of seoTwKeys">
          <ng-container *ngIf="fieldMap[k] as f"><ng-container *ngTemplateOutlet="fieldTpl; context: { $implicit: f }"></ng-container></ng-container>
        </div>
      </ng-container>
      <ng-container *ngIf="hasAny(seoSchemaKeys)">
        <div class="col-12 mt-2"><div class="fw-bold text-uppercase fs-8 text-muted" style="letter-spacing:.08em">Schema.org</div></div>
        <div class="col-md-6" *ngFor="let k of seoSchemaKeys">
          <ng-container *ngIf="fieldMap[k] as f"><ng-container *ngTemplateOutlet="fieldTpl; context: { $implicit: f }"></ng-container></ng-container>
        </div>
      </ng-container>
    </div>
  </ng-container>

  <!-- ===== GOOGLE API ===== -->
  <ng-container *ngIf="kind === 'google'">
    <div class="api-block" *ngIf="hasAny(googleMapsKeys)">
      <h4><lucide-icon name="map" [size]="16" class="text-primary"></lucide-icon> Maps &amp; Places</h4>
      <div class="sec-help">Chiavi browser (referrer) e server per mappe e Places sulle schede.</div>
      <div class="row g-2">
        <div class="col-md-6" *ngFor="let k of googleMapsKeys">
          <ng-container *ngIf="fieldMap[k] as f"><ng-container *ngTemplateOutlet="fieldTpl; context: { $implicit: f }"></ng-container></ng-container>
        </div>
      </div>
    </div>
    <div class="api-block" *ngIf="hasAny(googleCaptchaKeys)">
      <h4><lucide-icon name="shield" [size]="16" class="text-primary"></lucide-icon> reCAPTCHA v3</h4>
      <div class="sec-help">Protezione su registrazione, accesso, recensioni e segnalazioni.</div>
      <div class="row g-2">
        <div class="col-md-6" *ngFor="let k of googleCaptchaKeys">
          <ng-container *ngIf="fieldMap[k] as f"><ng-container *ngTemplateOutlet="fieldTpl; context: { $implicit: f }"></ng-container></ng-container>
        </div>
      </div>
    </div>
    <div class="api-block" *ngIf="hasAny(googleExtraKeys)">
      <h4><lucide-icon name="key-round" [size]="16" class="text-primary"></lucide-icon> Geocoding, Time Zone, YouTube, OAuth</h4>
      <div class="sec-help">Chiavi server aggiuntive e accesso con account Google.</div>
      <div class="row g-2">
        <div class="col-md-6" *ngFor="let k of googleExtraKeys">
          <ng-container *ngIf="fieldMap[k] as f"><ng-container *ngTemplateOutlet="fieldTpl; context: { $implicit: f }"></ng-container></ng-container>
        </div>
      </div>
    </div>
    <div class="api-block" *ngIf="hasAny(googleConsoleKeys)">
      <h4><lucide-icon name="search" [size]="16" class="text-primary"></lucide-icon> Search Console &amp; Tag Manager server</h4>
      <div class="sec-help">Proprieta Search Console e chiave server Tag Manager (opzionale).</div>
      <div class="row g-2">
        <div class="col-md-6" *ngFor="let k of googleConsoleKeys">
          <ng-container *ngIf="fieldMap[k] as f"><ng-container *ngTemplateOutlet="fieldTpl; context: { $implicit: f }"></ng-container></ng-container>
        </div>
      </div>
    </div>
  </ng-container>

  <!-- ===== MAIL / SMTP ===== -->
  <ng-container *ngIf="kind === 'mail'">
    <div class="alert alert-light border mb-3">
      <div class="fw-semibold mb-1">Email transazionali</div>
      <div class="fs-7 text-muted mb-0">SMTP e mittente per reset password, inviti, notifiche e messaggi di sistema. Se l'host e' vuoto resta in uso la configurazione del file <code>.env</code>. Porta 465 richiede cifratura SSL; porta 587 di solito TLS.</div>
    </div>
    <div class="row g-3">
      <div class="col-lg-7" *ngIf="hasAny(mailSmtpKeys)">
        <div class="gateway-card" [class.on]="!!model['mail.host'] || model['mail.mailer'] === 'smtp'">
          <div class="head">
            <lucide-icon name="server" [size]="20" class="text-primary"></lucide-icon>
            <div class="fw-bold">Server SMTP</div>
            <span class="badge-mode ms-auto">{{ model['mail.encryption'] || 'tls' }} · {{ model['mail.port'] || 587 }}</span>
          </div>
          <div class="row g-2">
            <div class="col-md-6" *ngFor="let k of mailSmtpKeys">
              <ng-container *ngIf="fieldMap[k] as f"><ng-container *ngTemplateOutlet="fieldTpl; context: { $implicit: f }"></ng-container></ng-container>
            </div>
          </div>
        </div>
      </div>
      <div class="col-lg-5" *ngIf="hasAny(mailFromKeys)">
        <div class="gateway-card" [class.on]="!!model['mail.from_address']">
          <div class="head">
            <lucide-icon name="mail" [size]="20" class="text-primary"></lucide-icon>
            <div class="fw-bold">Mittente</div>
          </div>
          <div class="row g-2">
            <div class="col-12" *ngFor="let k of mailFromKeys">
              <ng-container *ngIf="fieldMap[k] as f"><ng-container *ngTemplateOutlet="fieldTpl; context: { $implicit: f }"></ng-container></ng-container>
            </div>
          </div>
          <div class="form-text fs-8 mt-2" *ngIf="model['mail.from_address']">
            Anteprima: <strong>{{ model['mail.from_name'] || siteName }}</strong> &lt;{{ model['mail.from_address'] }}&gt;
          </div>
        </div>
      </div>
    </div>
  </ng-container>

  <!-- ===== PAYMENTS ===== -->
  <ng-container *ngIf="kind === 'payments'">
    <div class="alert alert-light border mb-3">
      <div class="fw-semibold mb-1">Gateway di pagamento piattaforma</div>
      <div class="fs-7 text-muted mb-0">Chiavi e account della piattaforma (abbonamenti BizWeek). I metodi accettati da ogni attivita' (IBAN, Stripe/PayPal sulla scheda) si configurano nella modale o nell'area attivita'.</div>
    </div>
    <div class="row g-3 mb-3" *ngIf="hasAny(paymentsGeneralKeys)">
      <div class="col-md-4" *ngFor="let k of paymentsGeneralKeys">
        <ng-container *ngIf="fieldMap[k] as f"><ng-container *ngTemplateOutlet="fieldTpl; context: { $implicit: f }"></ng-container></ng-container>
      </div>
    </div>
    <div class="row g-3">
      <div class="col-md-6 col-xl-4" *ngIf="hasAny(stripeKeys)">
        <div class="gateway-card" [class.on]="!!model['payments.stripe_enabled']">
          <div class="head">
            <lucide-icon name="credit-card" [size]="20" class="text-primary"></lucide-icon>
            <div class="fw-bold">Stripe</div>
            <span class="badge-mode ms-auto">{{ model['stripe.mode'] || 'test' }}</span>
          </div>
          <div class="row g-2">
            <div class="col-12" *ngFor="let k of stripeKeys">
              <ng-container *ngIf="fieldMap[k] as f"><ng-container *ngTemplateOutlet="fieldTpl; context: { $implicit: f }"></ng-container></ng-container>
            </div>
          </div>
        </div>
      </div>
      <div class="col-md-6 col-xl-4" *ngIf="hasAny(paypalKeys)">
        <div class="gateway-card" [class.on]="!!model['payments.paypal_enabled']">
          <div class="head">
            <lucide-icon name="wallet" [size]="20" class="text-primary"></lucide-icon>
            <div class="fw-bold">PayPal</div>
            <span class="badge-mode ms-auto">{{ model['paypal.mode'] || 'sandbox' }}</span>
          </div>
          <div class="row g-2">
            <div class="col-12" *ngFor="let k of paypalKeys">
              <ng-container *ngIf="fieldMap[k] as f"><ng-container *ngTemplateOutlet="fieldTpl; context: { $implicit: f }"></ng-container></ng-container>
            </div>
          </div>
        </div>
      </div>
      <div class="col-md-6 col-xl-4" *ngIf="hasAny(nexiKeys)">
        <div class="gateway-card" [class.on]="!!model['payments.nexi_enabled']">
          <div class="head">
            <lucide-icon name="building-2" [size]="20" class="text-primary"></lucide-icon>
            <div class="fw-bold">Nexi</div>
            <span class="badge-mode ms-auto">{{ model['nexi.mode'] || 'test' }}</span>
          </div>
          <div class="row g-2">
            <div class="col-12" *ngFor="let k of nexiKeys">
              <ng-container *ngIf="fieldMap[k] as f"><ng-container *ngTemplateOutlet="fieldTpl; context: { $implicit: f }"></ng-container></ng-container>
            </div>
          </div>
        </div>
      </div>
      <div class="col-md-6 col-xl-4" *ngIf="hasAny(bankKeys)">
        <div class="gateway-card" [class.on]="!!model['payments.bank_enabled']">
          <div class="head">
            <lucide-icon name="landmark" [size]="20" class="text-primary"></lucide-icon>
            <div class="fw-bold">Bonifico / manuale</div>
          </div>
          <div class="row g-2">
            <div class="col-12" *ngFor="let k of bankKeys">
              <ng-container *ngIf="fieldMap[k] as f"><ng-container *ngTemplateOutlet="fieldTpl; context: { $implicit: f }"></ng-container></ng-container>
            </div>
          </div>
        </div>
      </div>
      <div class="col-md-6 col-xl-4" *ngIf="hasAny(cashKeys)">
        <div class="gateway-card" [class.on]="!!model['payments.cash_enabled']">
          <div class="head">
            <lucide-icon name="euro" [size]="20" class="text-primary"></lucide-icon>
            <div class="fw-bold">Contante</div>
          </div>
          <div class="row g-2">
            <div class="col-12" *ngFor="let k of cashKeys">
              <ng-container *ngIf="fieldMap[k] as f"><ng-container *ngTemplateOutlet="fieldTpl; context: { $implicit: f }"></ng-container></ng-container>
            </div>
          </div>
        </div>
      </div>
    </div>
  </ng-container>

  <!-- ===== BRANDING ===== -->
  <ng-container *ngIf="kind === 'branding'">
    <div class="brand-preview">
      <div class="bar" [style.background]="model['brand.color_dark'] || '#0E1A33'">
        <img *ngIf="fieldMap['brand.logo_white']?.url" [src]="fieldMap['brand.logo_white'].url" alt="" style="max-height:28px;max-width:120px;object-fit:contain">
        <span class="name" *ngIf="!fieldMap['brand.logo_white']?.url">{{ siteName }}</span>
        <button type="button" class="cta ms-auto" [style.background]="model['brand.color_accent'] || '#FF6A3D'">CTA</button>
      </div>
      <div class="body">
        <div class="fs-7 text-muted mb-2">Anteprima rapida palette e logo chiaro</div>
        <div class="d-flex flex-wrap gap-2 align-items-center">
          <span class="badge rounded-pill" [style.background]="model['brand.color_primary'] || '#2D46E6'" style="color:#fff">Primario</span>
          <span class="badge rounded-pill" [style.background]="model['brand.color_accent'] || '#FF6A3D'" style="color:#fff">Accento</span>
          <span class="badge rounded-pill" [style.background]="model['brand.color_dark'] || '#0E1A33'" style="color:#fff">Scuro</span>
          <img *ngIf="fieldMap['brand.logo']?.url" [src]="fieldMap['brand.logo'].url" alt="Logo" style="max-height:32px;max-width:140px;object-fit:contain" class="ms-1">
        </div>
      </div>
    </div>

    <div class="api-block">
      <h4><lucide-icon name="image" [size]="16" class="text-primary"></lucide-icon> Loghi e favicon</h4>
      <div class="sec-help">Carica PNG/SVG/WebP. Anteprima su sfondo chiaro o scuro a seconda dell'uso.</div>
      <div class="row g-3">
        <div class="col-md-6 col-xl-4" *ngFor="let k of brandLogoKeys">
          <div class="logo-tile" *ngIf="fieldMap[k] as f">
            <div class="fw-semibold fs-7">{{ f.label }}</div>
            <div class="stage" [class.dark]="k === 'brand.logo_white'">
              <img *ngIf="f.url" [src]="f.url" [alt]="f.label">
              <span *ngIf="!f.url" class="fs-8" [class.text-white]="k === 'brand.logo_white'" [class.text-muted]="k !== 'brand.logo_white'">Nessuna immagine</span>
            </div>
            <div class="d-flex flex-wrap gap-2">
              <label class="btn btn-sm btn-outline-primary mb-0"><lucide-icon name="upload" [size]="14"></lucide-icon> Carica<input type="file" hidden accept=".png,.jpg,.jpeg,.webp,.svg,.ico" (change)="onUpload(f, $event)"></label>
              <button *ngIf="f.url" class="btn btn-sm btn-link text-danger" type="button" (click)="removeFile.emit(f)">Rimuovi</button>
            </div>
            <div class="form-text fs-8" *ngIf="f.help">{{ f.help }}</div>
          </div>
        </div>
      </div>
    </div>

    <div class="api-block">
      <h4><lucide-icon name="palette" [size]="16" class="text-primary"></lucide-icon> Colori marca</h4>
      <div class="sec-help">Usati su portale, CTA e aree riservate.</div>
      <div class="swatch-row">
        <div class="swatch" *ngFor="let k of brandColorKeys" >
          <ng-container *ngIf="fieldMap[k] as f">
            <div class="chip" [style.background]="model[k] || '#ccc'"></div>
            <div class="fw-semibold fs-7 mb-1">{{ f.label }}</div>
            <div class="d-flex gap-2">
              <input type="color" class="form-control form-control-color" [(ngModel)]="model[k]" (ngModelChange)="changed.emit()" [attr.aria-label]="f.label">
              <input class="form-control form-control-sm font-monospace" maxlength="7" [(ngModel)]="model[k]" (ngModelChange)="changed.emit()" placeholder="#2D46E6">
            </div>
          </ng-container>
        </div>
      </div>
    </div>

    <div class="api-block" *ngIf="fieldMap['brand.footer_text'] as f">
      <h4><lucide-icon name="align-left" [size]="16" class="text-primary"></lucide-icon> Piede di pagina</h4>
      <ng-container *ngTemplateOutlet="fieldTpl; context: { $implicit: f }"></ng-container>
    </div>
  </ng-container>

  <!-- ===== GENERAL ===== -->
  <ng-container *ngIf="kind === 'general'">
    <div class="api-block">
      <h4><lucide-icon name="info" [size]="16" class="text-primary"></lucide-icon> Identita' piattaforma</h4>
      <div class="sec-help">Nome, slogan e contatti di supporto mostrati sul portale.</div>
      <div class="row g-2">
        <div class="col-md-6" *ngFor="let k of generalIdentityKeys">
          <ng-container *ngTemplateOutlet="fieldTpl; context: { $implicit: fieldMap[k] }"></ng-container>
        </div>
      </div>
    </div>
    <div class="api-block">
      <h4><lucide-icon name="shield" [size]="16" class="text-primary"></lucide-icon> Accesso e manutenzione</h4>
      <div class="sec-help">Registrazioni, verifica email e modalita' manutenzione.</div>
      <div class="row g-2">
        <div class="col-md-6" *ngFor="let k of generalAccessKeys">
          <ng-container *ngTemplateOutlet="fieldTpl; context: { $implicit: fieldMap[k] }"></ng-container>
        </div>
      </div>
    </div>
    <div class="api-block">
      <h4><lucide-icon name="panel-top" [size]="16" class="text-primary"></lucide-icon> Topbar portale</h4>
      <div class="sec-help">Barra sottile sopra la navigazione: messaggio, CTA e contatti.</div>
      <div class="row g-2">
        <div class="col-md-6" *ngFor="let k of generalTopbarKeys">
          <ng-container *ngTemplateOutlet="fieldTpl; context: { $implicit: fieldMap[k] }"></ng-container>
        </div>
      </div>
    </div>
    <div class="api-block" *ngIf="fieldMap['admin.sidebar_order']">
      <h4><lucide-icon name="list-checks" [size]="16" class="text-primary"></lucide-icon> Ordine sidebar backoffice</h4>
      <div class="sec-help">Trascina le voci per definire l'ordine del menu laterale admin. Le voci non elencate restano in fondo.</div>
      <ul class="sidebar-list" cdkDropList (cdkDropListDropped)="dropSidebar($event)">
        <li class="sidebar-item" *ngFor="let it of sidebarItems; let i = index" cdkDrag>
          <lucide-icon name="grip-vertical" [size]="15" class="text-muted" cdkDragHandle></lucide-icon>
          <span class="idx">{{ i + 1 }}</span>
          <lucide-icon [name]="it.icon" [size]="15" class="text-primary"></lucide-icon>
          <span class="label">{{ it.label }}</span>
          <span class="fs-8 text-muted font-monospace">{{ it.key }}</span>
          <div class="btn-group btn-group-sm ms-auto">
            <button type="button" class="btn btn-outline-secondary" (click)="moveSidebar(i, -1)" [disabled]="i === 0" title="Su"><lucide-icon name="arrow-up" [size]="13"></lucide-icon></button>
            <button type="button" class="btn btn-outline-secondary" (click)="moveSidebar(i, 1)" [disabled]="i === sidebarItems.length - 1" title="Giu'"><lucide-icon name="arrow-down" [size]="13"></lucide-icon></button>
          </div>
        </li>
      </ul>
      <button type="button" class="btn btn-sm btn-link px-0 mt-2" (click)="resetSidebarOrder()">Ripristina ordine predefinito</button>
    </div>
  </ng-container>

  <!-- ===== SOCIAL ===== -->
  <ng-container *ngIf="kind === 'social'">
    <div class="alert alert-light border mb-3">
      <div class="fw-semibold mb-1">Profili social della piattaforma</div>
      <div class="fs-7 text-muted mb-0">Link nel piede del portale e proprieta' <code>sameAs</code> nei dati strutturati SEO. Lascia vuoto un campo per nasconderlo.</div>
    </div>
    <div class="row g-3" *ngIf="hasAny(socialKeys); else socialEmpty">
      <div class="col-md-6" *ngFor="let k of socialKeys">
        <div class="social-card" *ngIf="fieldMap[k] as f" [attr.data-key]="k" [class.filled]="!!model[k]">
          <div class="head">
            <span class="ic"><lucide-icon [name]="socialIcon(k)" [size]="16"></lucide-icon></span>
            <div>
              <div class="fw-bold">{{ f.label }}</div>
              <div class="fs-8 text-muted font-monospace">{{ k }}</div>
            </div>
          </div>
          <label class="form-label fs-8 mb-1" [for]="'st-' + k">URL profilo</label>
          <input class="form-control form-control-sm" type="url" [id]="'st-' + k" [(ngModel)]="model[k]" (ngModelChange)="changed.emit()" [placeholder]="socialPlaceholder(k)">
          <div class="form-text fs-8" *ngIf="f.help">{{ f.help }}</div>
        </div>
      </div>
    </div>
    <ng-template #socialEmpty>
      <div class="alert alert-warning mb-0">Nessun campo social nel registro impostazioni.</div>
    </ng-template>
  </ng-container>

  <ng-template #fieldTpl let-f>
    <div *ngIf="f" class="field-card mb-1" [attr.data-key]="f.key">
      <ng-container [ngSwitch]="f.type">
        <div *ngSwitchCase="'bool'" class="form-check form-switch">
          <input class="form-check-input" type="checkbox" [id]="'st-' + f.key" [(ngModel)]="model[f.key]" (ngModelChange)="changed.emit()">
          <label class="form-check-label fw-semibold fs-7" [for]="'st-' + f.key">{{ f.label }}</label>
        </div>
        <ng-container *ngSwitchDefault>
          <label class="form-label mb-1 fs-7" [for]="'st-' + f.key">{{ f.label }}</label>
        </ng-container>
      </ng-container>
      <input *ngIf="f.type === 'string' || f.type === 'email' || f.type === 'url'" [id]="'st-' + f.key" class="form-control form-control-sm" [type]="f.type === 'string' ? 'text' : f.type" [(ngModel)]="model[f.key]" (ngModelChange)="changed.emit()">
      <input *ngIf="f.type === 'int' || f.type === 'number'" [id]="'st-' + f.key" class="form-control form-control-sm" type="number" [(ngModel)]="model[f.key]" (ngModelChange)="changed.emit()">
      <textarea *ngIf="f.type === 'text' || f.type === 'list'" [id]="'st-' + f.key" class="form-control form-control-sm" [class.font-monospace]="f.type==='list'" rows="3" [(ngModel)]="model[f.key]" (ngModelChange)="changed.emit()"></textarea>
      <select *ngIf="f.type === 'select'" [id]="'st-' + f.key" class="form-select form-select-sm" [(ngModel)]="model[f.key]" (ngModelChange)="changed.emit()">
        <option *ngFor="let o of f.options" [ngValue]="o.value">{{ o.label }}</option>
      </select>
      <div *ngIf="f.type === 'multiselect'" class="d-flex flex-wrap gap-2">
        <div class="form-check" *ngFor="let o of f.options">
          <input class="form-check-input" type="checkbox" [id]="'st-' + f.key + o.value" [checked]="model[f.key]?.includes(o.value)" (change)="toggleMulti(f.key, o.value)">
          <label class="form-check-label fs-7" [for]="'st-' + f.key + o.value">{{ o.label }}</label>
        </div>
      </div>
      <div *ngIf="f.type === 'color'" class="d-flex gap-2">
        <input type="color" class="form-control form-control-color" [(ngModel)]="model[f.key]" (ngModelChange)="changed.emit()" [attr.aria-label]="f.label">
        <input [id]="'st-' + f.key" class="form-control form-control-sm font-monospace" maxlength="7" [(ngModel)]="model[f.key]" (ngModelChange)="changed.emit()">
      </div>
      <div *ngIf="f.type === 'secret'">
        <div class="input-group input-group-sm">
          <input [id]="'st-' + f.key" class="form-control" [type]="reveal[f.key] ? 'text' : 'password'" [(ngModel)]="model[f.key]" (ngModelChange)="changed.emit()" [placeholder]="f.is_set ? 'Impostata — lascia vuoto per non cambiare' : 'Non impostata'">
          <button class="btn btn-outline-secondary" type="button" (click)="reveal[f.key]=!reveal[f.key]"><lucide-icon [name]="reveal[f.key] ? 'eye-off' : 'eye'" [size]="14"></lucide-icon></button>
        </div>
        <span class="badge mt-1" [ngClass]="f.is_set ? 'text-bg-success' : 'text-bg-light'">{{ f.is_set ? 'Impostata' : 'Vuota' }}</span>
      </div>
      <div class="form-text fs-8" *ngIf="f.help">{{ f.help }}</div>
      <div class="char-meter" *ngIf="f.key === 'seo.home_title' || f.key === 'seo.og_title' || f.key === 'seo.twitter_title'" [class.bad]="(model[f.key]||'').length > 60">{{ (model[f.key]||'').length }}/60</div>
      <div class="char-meter" *ngIf="f.key === 'seo.default_description' || f.key === 'seo.og_description' || f.key === 'seo.twitter_description'" [class.bad]="(model[f.key]||'').length > 160">{{ (model[f.key]||'').length }}/160</div>
    </div>
  </ng-template>
  `,
})
export class SettingsStudiosComponent implements OnChanges {
  @Input() kind: 'seo' | 'google' | 'payments' | 'branding' | 'general' | 'social' | 'mail' = 'seo';
  @Input() fields: Field[] = [];
  @Input() model: Record<string, any> = {};
  @Input() siteName = 'BizWeek';
  @Input() ogImageUrl: string | null = null;
  @Output() changed = new EventEmitter<void>();
  @Output() uploadFile = new EventEmitter<{ field: Field; event: Event }>();
  @Output() removeFile = new EventEmitter<Field>();

  reveal: Record<string, boolean> = {};
  sidebarItems: SidebarItem[] = [];

  constructor(private toast: ToastService) {}

  private readonly sidebarCatalog: SidebarItem[] = [
    { key: 'dashboard', label: 'Dashboard', icon: 'layout-dashboard' },
    { key: 'categorie', label: 'Categorie', icon: 'folder-kanban' },
    { key: 'attivita', label: "Attivita'", icon: 'building-2' },
    { key: 'piani', label: 'Piani', icon: 'crown' },
    { key: 'abbonamenti', label: 'Abbonamenti', icon: 'receipt' },
    { key: 'cms-pages', label: 'Pagine CMS', icon: 'file-text' },
    { key: 'promotions', label: 'Promozioni', icon: 'tag' },
    { key: 'banners', label: 'Banner', icon: 'megaphone' },
    { key: 'recensioni', label: 'Recensioni', icon: 'message-square-quote' },
    { key: 'ticket', label: 'Ticket', icon: 'flag' },
    { key: 'utenti', label: 'Utenti', icon: 'users' },
    { key: 'edit-home', label: 'Edit home', icon: 'layout-template' },
    { key: 'impostazioni', label: 'Impostazioni', icon: 'settings' },
  ];

  seoBaseKeys = ['seo.home_title', 'seo.default_title_suffix', 'seo.admin_title_suffix', 'seo.default_description', 'seo.keywords', 'seo.indexing_enabled', 'seo.sitemap_enabled', 'seo.robots_extra', 'seo.canonical_base', 'seo.google_site_verification', 'seo.bing_site_verification'];
  seoOgKeys = ['seo.og_title', 'seo.og_description', 'seo.og_type', 'seo.og_locale'];
  seoTwKeys = ['seo.twitter_card', 'seo.twitter_site', 'seo.twitter_creator', 'seo.twitter_title', 'seo.twitter_description'];
  seoImageKeys = ['seo.og_image', 'seo.twitter_image'];
  seoSchemaKeys = ['seo.schema_org_type', 'seo.schema_org_extra'];

  googleMapsKeys = ['google.maps_provider', 'google.maps_api_key', 'google.maps_libraries', 'google.maps_map_id', 'google.places_api_key'];
  googleCaptchaKeys = ['recaptcha.enabled', 'recaptcha.site_key', 'recaptcha.secret_key', 'recaptcha.min_score'];
  googleExtraKeys = ['google.oauth_enabled', 'google.oauth_client_id', 'google.oauth_client_secret', 'google.geocoding_api_key', 'google.timezone_api_key', 'google.youtube_api_key'];
  googleConsoleKeys = ['google.search_console_property', 'google.tag_manager_server_key'];

  mailSmtpKeys = ['mail.mailer', 'mail.host', 'mail.port', 'mail.encryption', 'mail.username', 'mail.password'];
  mailFromKeys = ['mail.from_address', 'mail.from_name'];

  paymentsGeneralKeys = ['payments.default_gateway', 'payments.currency', 'payments.statement_descriptor', 'payments.enabled', 'billing.vat_rate', 'billing.grace_days', 'billing.invoice_prefix'];
  stripeKeys = ['payments.stripe_enabled', 'stripe.mode', 'stripe.publishable_key', 'stripe.secret_key', 'stripe.webhook_secret', 'stripe.tax_rate_id'];
  paypalKeys = ['payments.paypal_enabled', 'paypal.mode', 'paypal.client_id', 'paypal.client_secret', 'paypal.webhook_id'];
  nexiKeys = ['payments.nexi_enabled', 'nexi.mode', 'nexi.merchant_code', 'nexi.terminal_id', 'nexi.api_key', 'nexi.mac_key'];
  bankKeys = ['payments.bank_enabled', 'payments.bank_holder', 'payments.bank_iban', 'payments.bank_bic', 'payments.bank_bank_name', 'payments.bank_instructions'];
  cashKeys = ['payments.cash_enabled', 'payments.cash_instructions'];

  brandLogoKeys = ['brand.logo', 'brand.logo_white', 'brand.logo_admin', 'brand.favicon', 'brand.og_image'];
  brandColorKeys = ['brand.color_primary', 'brand.color_accent', 'brand.color_dark'];

  generalIdentityKeys = ['site.name', 'site.tagline', 'site.support_email', 'site.support_phone'];
  generalAccessKeys = ['site.registration_open', 'auth.email_verification_required', 'site.maintenance_mode', 'site.maintenance_message'];
  generalTopbarKeys = ['topbar.enabled', 'topbar.text', 'topbar.cta_label', 'topbar.cta_url', 'topbar.show_contacts', 'topbar.show_social'];

  socialKeys = ['social.facebook', 'social.instagram', 'social.linkedin', 'social.x', 'social.youtube', 'social.tiktok'];

  get fieldMap(): Record<string, Field> {
    const m: Record<string, Field> = {};
    (this.fields || []).forEach(f => m[f.key] = f);
    return m;
  }

  hasAny(keys: string[]): boolean {
    const map = this.fieldMap;
    return keys.some(k => !!map[k]);
  }

  get ogImage(): string | null {
    return this.ogPreviewImage;
  }

  get ogPreviewImage(): string | null {
    return this.fieldMap['seo.og_image']?.url || this.ogImageUrl || this.fieldMap['brand.og_image']?.url || null;
  }

  get twPreviewImage(): string | null {
    return this.fieldMap['seo.twitter_image']?.url || this.ogPreviewImage;
  }

  get previewDomain(): string {
    try {
      const base = this.model['seo.canonical_base'] || 'https://www.bizweek.it';
      return new URL(base).hostname.replace(/^www\./, '');
    } catch { return 'bizweek.it'; }
  }

  get googleTitle(): string {
    const t = this.model['seo.home_title'] || this.siteName;
    const suf = this.model['seo.default_title_suffix'] || '';
    return (t + (suf && !String(t).includes(this.siteName) ? suf : '')).slice(0, 70);
  }
  get googleDesc(): string { return String(this.model['seo.default_description'] || '').slice(0, 160); }
  get googleUrl(): string { return (this.model['seo.canonical_base'] || 'https://www.bizweek.it').replace(/\/$/, '') + '/'; }
  get ogTitle(): string { return this.model['seo.og_title'] || this.googleTitle; }
  get ogDesc(): string { return this.model['seo.og_description'] || this.googleDesc; }
  get twTitle(): string { return this.model['seo.twitter_title'] || this.ogTitle; }
  get twDesc(): string { return this.model['seo.twitter_description'] || this.ogDesc; }

  get schemaPreview(): string {
    const type = this.model['seo.schema_org_type'] || 'Organization';
    const obj: any = {
      '@context': 'https://schema.org',
      '@type': type,
      name: this.siteName,
      url: this.model['seo.canonical_base'] || 'https://www.bizweek.it',
      description: this.model['seo.default_description'] || undefined,
    };
    try {
      const extra = this.model['seo.schema_org_extra'];
      if (extra && String(extra).trim()) { Object.assign(obj, JSON.parse(String(extra))); }
    } catch { /* ignore invalid JSON in preview */ }
    return JSON.stringify(obj, null, 2);
  }

  socialIcon(key: string): string {
    return ({
      'social.facebook': 'users',
      'social.instagram': 'images',
      'social.linkedin': 'briefcase',
      'social.x': 'send',
      'social.youtube': 'clapperboard',
      'social.tiktok': 'sparkles',
    } as Record<string, string>)[key] || 'share-2';
  }

  socialPlaceholder(key: string): string {
    return ({
      'social.facebook': 'https://www.facebook.com/…',
      'social.instagram': 'https://www.instagram.com/…',
      'social.linkedin': 'https://www.linkedin.com/company/…',
      'social.x': 'https://x.com/…',
      'social.youtube': 'https://www.youtube.com/@…',
      'social.tiktok': 'https://www.tiktok.com/@…',
    } as Record<string, string>)[key] || 'https://…';
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['model'] || changes['kind'] || changes['fields']) {
      this.syncSidebarFromModel();
    }
  }

  dropSidebar(e: CdkDragDrop<SidebarItem[]>) {
    if (e.previousIndex === e.currentIndex) { return; }
    moveItemInArray(this.sidebarItems, e.previousIndex, e.currentIndex);
    this.commitSidebarOrder();
  }

  moveSidebar(index: number, delta: number) {
    const next = index + delta;
    if (next < 0 || next >= this.sidebarItems.length) { return; }
    moveItemInArray(this.sidebarItems, index, next);
    this.commitSidebarOrder();
  }

  resetSidebarOrder() {
    this.sidebarItems = this.sidebarCatalog.map(x => ({ ...x }));
    this.commitSidebarOrder();
  }

  private syncSidebarFromModel() {
    if (this.kind !== 'general' || !this.fieldMap['admin.sidebar_order']) { return; }
    const byKey = new Map(this.sidebarCatalog.map(x => [x.key, x]));
    const raw = this.model['admin.sidebar_order'];
    const order: string[] = Array.isArray(raw)
      ? raw.map((x: any) => String(x))
      : String(raw || '').split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
    const seen = new Set<string>();
    const sorted: SidebarItem[] = [];
    for (const key of order) {
      const it = byKey.get(key);
      if (!it || seen.has(key)) { continue; }
      seen.add(key);
      sorted.push({ ...it });
    }
    for (const it of this.sidebarCatalog) {
      if (seen.has(it.key)) { continue; }
      sorted.push({ ...it });
    }
    this.sidebarItems = sorted;
  }

  private commitSidebarOrder() {
    this.model['admin.sidebar_order'] = this.sidebarItems.map(x => x.key).join('\n');
    this.changed.emit();
  }

  onUpload(f: Field, ev: Event) { this.uploadFile.emit({ field: f, event: ev }); }

  toggleMulti(key: string, value: string) {
    const cur: string[] = this.model[key] || [];
    this.model[key] = cur.includes(value) ? cur.filter(x => x !== value) : [...cur, value];
    this.changed.emit();
  }

  autoFillSeo() {
    const name = (this.model['site.name'] || this.siteName || 'BizWeek').toString().trim() || 'BizWeek';
    const tagline = (this.model['site.tagline'] || 'Scopri le migliori attivita\' locali').toString().trim();
    const home = `${name} — ${tagline}`.slice(0, 60);
    const desc = `${tagline}. Orari, contatti, recensioni e siti web delle attivita\' su ${name}.`.slice(0, 155);
    const keywords = ['attivita locali', 'directory', name.toLowerCase(), 'recensioni', 'orari apertura'].join('\n');

    // Sovrascrive i campi generabili: il pulsante deve sempre produrre un risultato visibile.
    this.model['seo.home_title'] = home;
    this.model['seo.default_description'] = desc;
    this.model['seo.keywords'] = keywords;
    this.model['seo.og_title'] = home;
    this.model['seo.og_description'] = desc;
    this.model['seo.og_locale'] = 'it_IT';
    this.model['seo.og_type'] = 'website';
    this.model['seo.twitter_title'] = home;
    this.model['seo.twitter_description'] = desc;
    this.model['seo.twitter_card'] = 'summary_large_image';
    if (!this.model['seo.twitter_site']) {
      this.model['seo.twitter_site'] = '@' + name.replace(/\s+/g, '').toLowerCase().slice(0, 14);
    }
    this.model['seo.schema_org_type'] = this.model['seo.schema_org_type'] || 'Organization';
    const canonical = String(this.model['seo.canonical_base'] || 'https://www.bizweek.it').replace(/\/$/, '');
    const sameAs = ['facebook', 'instagram', 'linkedin', 'x', 'youtube', 'tiktok']
      .map(k => String(this.model['social.' + k] || '').trim())
      .filter(Boolean);
    const schemaExtra: any = { '@id': canonical + '/#organization' };
    if (sameAs.length) { schemaExtra.sameAs = sameAs; }
    const email = String(this.model['site.support_email'] || '').trim();
    const phone = String(this.model['site.support_phone'] || '').trim();
    if (email || phone) {
      schemaExtra.contactPoint = [{
        '@type': 'ContactPoint',
        ...(email ? { email } : {}),
        ...(phone ? { telephone: phone } : {}),
        contactType: 'customer support',
      }];
    }
    this.model['seo.schema_org_extra'] = JSON.stringify(schemaExtra, null, 2);
    this.model['seo.robots_extra'] = 'max-image-preview:large, max-snippet:-1';
    if (this.fieldMap['seo.canonical_base'] && !this.model['seo.canonical_base']) {
      this.model['seo.canonical_base'] = 'https://www.bizweek.it';
    }
    if (this.fieldMap['seo.auto_generate_enabled']) {
      this.model['seo.auto_generate_enabled'] = true;
    }
    this.changed.emit();
    this.toast.ok('Campi SEO compilati da nome e slogan della piattaforma');
  }
}
