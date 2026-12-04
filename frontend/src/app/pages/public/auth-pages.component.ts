import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { ActivatedRoute, Router } from '@angular/router';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError, fieldErrors } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { SeoService } from '../../core/seo.service';
import { SiteSettings } from '../../core/site-settings.service';
import { RecaptchaService } from '../../core/recaptcha.service';
import { ConsentService } from '../../core/consent.service';

/** Layout auth condiviso (split marketing + form). */
const AUTH_STYLES = `
  .auth-shell {
    display: grid; min-height: calc(100vh - 8rem);
    grid-template-columns: 1fr;
  }
  @media (min-width: 992px) {
    .auth-shell { grid-template-columns: minmax(0, 1.05fr) minmax(0, .95fr); }
  }
  .auth-aside {
    display: none; position: relative; overflow: hidden;
    background:
      linear-gradient(155deg, rgba(14,26,51,.98) 0%, rgba(30,27,75,.94) 50%, rgba(45,70,230,.88) 100%),
      var(--brand-night, #0E1A33);
    color: #fff; padding: 3.25rem 2.85rem;
  }
  @media (min-width: 992px) { .auth-aside { display: flex; flex-direction: column; justify-content: center; } }
  .auth-aside::before {
    content: ''; position: absolute; right: -90px; top: -90px;
    width: 340px; height: 340px; border-radius: 50%;
    background: radial-gradient(circle, rgba(255,106,61,.45), transparent 70%);
    pointer-events: none;
  }
  .auth-aside::after {
    content: ''; position: absolute; left: -70px; bottom: -110px;
    width: 300px; height: 300px; border-radius: 50%;
    background: radial-gradient(circle, rgba(45,70,230,.42), transparent 70%);
    pointer-events: none;
  }
  .auth-aside > * { position: relative; z-index: 1; }
  .auth-aside .eyebrow {
    display: inline-flex; align-items: center; gap: .35rem;
    font-size: .7rem; font-weight: 700;
    letter-spacing: .12em; text-transform: uppercase; color: #fbbf24;
    background: rgba(251,191,36,.12); border: 1px solid rgba(251,191,36,.28);
    border-radius: 999px; padding: .32rem .75rem; margin-bottom: 1rem;
  }
  .auth-aside h2 {
    font-family: 'Plus Jakarta Sans', Inter, sans-serif;
    font-weight: 800; letter-spacing: -.03em; font-size: clamp(1.65rem, 2.4vw, 2.25rem);
    line-height: 1.15; margin-bottom: .9rem;
  }
  .auth-aside .lead { color: rgba(255,255,255,.78); font-size: .95rem; max-width: 28rem; margin-bottom: 1.65rem; line-height: 1.55; }
  .auth-perk {
    display: flex; gap: .85rem; align-items: flex-start;
    padding: .85rem 0; border-top: 1px solid rgba(255,255,255,.1);
    transition: background .2s ease, padding-left .2s ease;
  }
  .auth-perk:hover { padding-left: .35rem; }
  .auth-perk:last-child { border-bottom: 1px solid rgba(255,255,255,.1); }
  .auth-perk .ic {
    width: 40px; height: 40px; border-radius: 12px; flex-shrink: 0;
    display: grid; place-items: center;
    background: rgba(255,255,255,.1); color: #fbbf24;
    border: 1px solid rgba(255,255,255,.12);
    transition: transform .2s ease, background .2s ease;
  }
  .auth-perk:hover .ic { transform: scale(1.06); background: rgba(255,255,255,.16); }
  .auth-perk strong { display: block; font-size: .9rem; margin-bottom: .15rem; font-weight: 700; }
  .auth-perk span { font-size: .82rem; color: rgba(255,255,255,.7); line-height: 1.45; }
  .auth-main {
    display: flex; align-items: center; justify-content: center;
    padding: 2rem 1.15rem 2.75rem;
    background:
      radial-gradient(ellipse 50% 40% at 100% 0%, rgba(45,70,230,.07), transparent 55%),
      radial-gradient(ellipse 40% 35% at 0% 100%, rgba(255,106,61,.05), transparent 50%),
      #F8FAFC;
  }
  .auth-card {
    width: 100%; max-width: 420px;
    background: #fff; border: 1px solid #E2E8F0;
    border-radius: 1.25rem; padding: 1.65rem 1.5rem 1.4rem;
    box-shadow: 0 18px 48px rgba(15,23,42,.09);
    animation: authCardIn .45s cubic-bezier(.22,1,.36,1) both;
  }
  @keyframes authCardIn {
    from { opacity: 0; transform: translateY(14px) scale(.985); }
    to { opacity: 1; transform: none; }
  }
  .auth-card.wide { max-width: 520px; }
  .account-type-card {
    display: flex; flex-direction: column; gap: .2rem;
    border: 1.5px solid #E2E8F0; border-radius: .9rem; padding: .85rem .75rem;
    cursor: pointer; height: 100%; background: #fff;
    transition: border-color .15s ease, box-shadow .15s ease, background .15s ease;
  }
  .account-type-card input { position: absolute; opacity: 0; pointer-events: none; }
  .account-type-card strong { font-size: .85rem; color: #0F172A; }
  .account-type-card span { font-size: .75rem; color: #64748B; line-height: 1.35; }
  .account-type-card:hover { border-color: #94A3B8; }
  .account-type-card.active {
    border-color: var(--brand-primary, #2D46E6);
    background: rgba(45,70,230,.04);
    box-shadow: 0 0 0 3px rgba(45,70,230,.12);
  }
  .auth-card h1 {
    font-family: 'Plus Jakarta Sans', Inter, sans-serif;
    font-weight: 800; letter-spacing: -.03em; font-size: 1.45rem;
    color: var(--brand-night, #0E1A33); margin-bottom: .3rem;
  }
  .auth-card .sub { color: #64748B; font-size: .875rem; margin-bottom: 1.2rem; line-height: 1.45; }
  .auth-card .form-label { font-weight: 600; font-size: .8rem; color: #475569; margin-bottom: .3rem; }
  .auth-card .form-control, .auth-card .form-select {
    border-radius: .8rem; border-color: #E2E8F0; padding: .62rem .9rem;
    background: #F8FAFC; font-size: .9rem;
    transition: border-color .15s ease, box-shadow .15s ease, background .15s ease;
  }
  .auth-card .form-control:hover { border-color: #CBD5E1; }
  .auth-card .form-control:focus {
    background: #fff;
    border-color: color-mix(in srgb, var(--brand-primary, #2D46E6) 55%, #fff);
    box-shadow: 0 0 0 .18rem rgba(45,70,230,.12);
  }
  .field-icon {
    position: relative;
  }
  .field-icon > lucide-icon, .field-icon .fic {
    position: absolute; left: .85rem; top: 50%; transform: translateY(-50%);
    color: #94A3B8; pointer-events: none; display: grid; place-items: center;
  }
  .field-icon .form-control { padding-left: 2.45rem; }
  .pw-field { position: relative; }
  .pw-field .form-control { padding-right: 2.65rem; }
  .pw-toggle {
    position: absolute; right: .4rem; top: 50%; transform: translateY(-50%);
    width: 2rem; height: 2rem; border: 0; border-radius: .55rem;
    background: transparent; color: #64748B; cursor: pointer;
    display: grid; place-items: center;
    transition: color .15s ease, background .15s ease;
  }
  .pw-toggle:hover { color: var(--brand-primary, #2D46E6); background: rgba(45,70,230,.08); }
  .auth-card .btn {
    border-radius: .8rem; font-weight: 650; font-size: .9rem;
    padding: .62rem 1rem; margin-top: .15rem;
  }
  .auth-meta {
    display: flex; justify-content: space-between; align-items: center;
    gap: .75rem; flex-wrap: wrap; margin: .15rem 0 1rem;
    font-size: .82rem;
  }
  .auth-meta .form-check-label { color: #64748B; font-weight: 500; }
  .auth-links { display: flex; justify-content: space-between; gap: .75rem; flex-wrap: wrap; font-size: .84rem; margin-top: 1.05rem; }
  .auth-links a { font-weight: 650; }
  .auth-divider {
    display: flex; align-items: center; gap: .75rem;
    margin: 1.1rem 0 .35rem; color: #94A3B8; font-size: .78rem; font-weight: 600;
  }
  .auth-divider::before, .auth-divider::after {
    content: ''; flex: 1; height: 1px; background: #E2E8F0;
  }
  .auth-foot {
    text-align: center; font-size: .84rem; color: #64748B; margin-top: 1rem;
  }
  .auth-foot a { font-weight: 650; }
  .auth-mobile-hero { display: block; margin-bottom: .95rem; }
  @media (min-width: 992px) { .auth-mobile-hero { display: none; } }
  .auth-mobile-hero .eyebrow {
    display: inline-flex; font-size: .68rem; font-weight: 700;
    letter-spacing: .1em; text-transform: uppercase; color: #D97706;
    background: rgba(217,119,6,.1); border-radius: 999px; padding: .28rem .65rem; margin-bottom: .3rem;
  }
  .form-check-input { border-radius: .35rem; }
  .form-check-input:checked {
    background-color: var(--brand-primary, #2D46E6);
    border-color: var(--brand-primary, #2D46E6);
  }
`;

@Component({
  selector: 'ins-login', standalone: true, imports: [...COMMON, ...SHARED, FormsModule], styles: [AUTH_STYLES],
  template: `
  <div class="auth-shell">
    <aside class="auth-aside">
      <div class="eyebrow">BizWeek</div>
      <h2>Bentornato.<br>La tua attivita' ti aspetta.</h2>
      <p class="lead">Accedi per gestire scheda, recensioni, messaggi e il tuo sito web.</p>
      <div class="auth-perk">
        <div class="ic"><lucide-icon name="layout-dashboard" [size]="18"></lucide-icon></div>
        <div><strong>Scheda e contatti</strong><span>Aggiorna orari, foto, servizi e dati in un clic.</span></div>
      </div>
      <div class="auth-perk">
        <div class="ic"><lucide-icon name="star" [size]="18"></lucide-icon></div>
        <div><strong>Recensioni e messaggi</strong><span>Rispondi ai clienti e tieni alta la reputazione.</span></div>
      </div>
      <div class="auth-perk">
        <div class="ic"><lucide-icon name="globe" [size]="18"></lucide-icon></div>
        <div><strong>Sito e piani</strong><span>Passa di piano quando vuoi, senza vincoli nascosti.</span></div>
      </div>
    </aside>

    <div class="auth-main">
      <div class="auth-card">
        <div class="auth-mobile-hero">
          <div class="eyebrow">Area riservata</div>
        </div>
        <h1>Accedi</h1>
        <p class="sub">Entra con email e password del tuo account BizWeek.</p>
        <div class="alert alert-danger fs-7" *ngIf="error">{{ error }}</div>
        <form (ngSubmit)="verify()" *ngIf="challenge">
          <p class="fs-7 text-muted">Inserisci il codice a 6 cifre dell'app di autenticazione{{ recovery ? ' oppure un codice di recupero' : '' }}.</p>
          <div class="mb-3">
            <label class="form-label" for="otp">{{ recovery ? 'Codice di recupero' : 'Codice di verifica' }}</label>
            <input id="otp" class="form-control" name="otp" [(ngModel)]="code" required [attr.inputmode]="recovery ? null : 'numeric'" autocomplete="one-time-code">
          </div>
          <button class="btn btn-primary w-100" [disabled]="busy || !code">{{ busy ? 'Verifica...' : 'Verifica e accedi' }}</button>
          <button type="button" class="btn btn-link btn-sm w-100 mt-2" (click)="recovery = !recovery; code = ''">{{ recovery ? 'Usa il codice dell\'app' : 'Usa un codice di recupero' }}</button>
        </form>
        <form (ngSubmit)="submit()" *ngIf="!challenge">
          <div class="mb-3">
            <label class="form-label" for="em">Email</label>
            <div class="field-icon">
              <span class="fic"><lucide-icon name="mail" [size]="16"></lucide-icon></span>
              <input id="em" class="form-control" type="email" name="email" [(ngModel)]="email" required autocomplete="email" placeholder="nome@email.it">
            </div>
          </div>
          <div class="mb-2">
            <label class="form-label" for="pw">Password</label>
            <div class="pw-field">
              <input id="pw" class="form-control" [type]="showPw ? 'text' : 'password'" name="password" [(ngModel)]="password" required autocomplete="current-password" placeholder="La tua password">
              <button type="button" class="pw-toggle" (click)="showPw = !showPw" [attr.aria-label]="showPw ? 'Nascondi password' : 'Mostra password'">
                <lucide-icon [name]="showPw ? 'eye-off' : 'eye'" [size]="17"></lucide-icon>
              </button>
            </div>
          </div>
          <div class="auth-meta">
            <div class="form-check mb-0">
              <input class="form-check-input" type="checkbox" id="remember" name="remember" [(ngModel)]="remember">
              <label class="form-check-label" for="remember">Ricordami</label>
            </div>
            <a routerLink="/password-dimenticata">Password dimenticata?</a>
          </div>
          <button class="btn btn-primary w-100" [disabled]="busy">{{ busy ? 'Accesso...' : 'Accedi' }}</button>
          <p class="fs-8 text-muted mt-2 mb-0 text-center" *ngIf="captcha.enabled">Protetto da reCAPTCHA</p>
        </form>
        <div class="auth-divider" *ngIf="settings.flag('site.registration_open')">oppure</div>
        <div class="auth-foot" *ngIf="settings.flag('site.registration_open')">
          Non hai un account? <a routerLink="/registrati">Registrati gratis</a>
        </div>
      </div>
    </div>
  </div>`,
})
export class LoginComponent {
  email = ''; password = ''; error = ''; busy = false; challenge = ''; code = ''; recovery = false; showPw = false; remember = true;
  constructor(private auth: AuthService, private router: Router, private route: ActivatedRoute, public captcha: RecaptchaService, public settings: SiteSettings, seo: SeoService) { seo.set({ title: 'Accedi', path: '/accedi', noindex: true }); }
  private go() {
    const r = this.route.snapshot.queryParamMap.get('r');
    // Tutti i ruoli autenticati usano /admin (clienti → /admin/cliente)
    const fallback = this.auth.isCustomer ? '/admin/cliente' : '/admin';
    this.router.navigateByUrl(r || fallback);
  }
  async submit() {
    this.busy = true; this.error = '';
    let headers: Record<string, string> = {};
    try { headers = await this.captcha.headers('login'); } catch (e: any) { this.error = e.message; this.busy = false; return; }
    this.auth.login(this.email, this.password, headers).subscribe({
      next: r => { if (r.challenge) { this.challenge = r.challenge; this.busy = false; } else { this.go(); } },
      error: e => { this.error = apiError(e); this.busy = false; },
    });
  }
  verify() {
    this.busy = true; this.error = '';
    this.auth.twoFactor(this.challenge, this.code.trim(), this.recovery).subscribe({
      next: () => this.go(),
      error: e => { this.error = apiError(e); this.busy = false; if (e?.status === 401) { this.challenge = ''; this.code = ''; } },
    });
  }
}

@Component({
  selector: 'ins-register', standalone: true, imports: [...COMMON, ...SHARED, FormsModule], styles: [AUTH_STYLES],
  template: `
  <div class="auth-shell">
    <aside class="auth-aside">
      <div class="eyebrow">Inizia gratis</div>
      <h2>Metti in vetrina<br>la tua attivita'.</h2>
      <p class="lead">Crea l'account in un minuto: la scheda base e' gratuita, puoi passare a un piano superiore quando vuoi.</p>
      <div class="auth-perk">
        <div class="ic"><lucide-icon name="badge-check" [size]="18"></lucide-icon></div>
        <div><strong>Scheda completa</strong><span>Orari, contatti, foto e descrizione per farti trovare.</span></div>
      </div>
      <div class="auth-perk">
        <div class="ic"><lucide-icon name="message-circle" [size]="18"></lucide-icon></div>
        <div><strong>Messaggi e recensioni</strong><span>Dialoga con i clienti dalla tua area riservata.</span></div>
      </div>
      <div class="auth-perk">
        <div class="ic"><lucide-icon name="sparkles" [size]="18"></lucide-icon></div>
        <div><strong>Cresci quando vuoi</strong><span>Gallery, sito e SEO avanzata sui piani superiori.</span></div>
      </div>
    </aside>

    <div class="auth-main">
      <div class="auth-card wide">
        <div class="auth-mobile-hero">
          <div class="eyebrow">Registrazione</div>
        </div>
        <h1>Crea il tuo account</h1>
        <p class="sub">Scegli se registrarti come titolare di attivita' o come visitatore.</p>
        <div class="alert alert-warning fs-7" *ngIf="!settings.flag('site.registration_open')">Le registrazioni sono momentaneamente chiuse. Riprova piu' tardi.</div>
        <div class="alert alert-danger fs-7" *ngIf="error">{{ error }}</div>
        <form (ngSubmit)="submit()" *ngIf="settings.flag('site.registration_open')">
          <div class="mb-3">
            <label class="form-label">Tipo di account *</label>
            <div class="row g-2">
              <div class="col-6">
                <label class="account-type-card" [class.active]="f.account_type === 'user'">
                  <input type="radio" name="atype" [(ngModel)]="f.account_type" value="user" required>
                  <strong>Titolare (user)</strong>
                  <span>Gestisci la scheda della tua attivita'</span>
                </label>
              </div>
              <div class="col-6">
                <label class="account-type-card" [class.active]="f.account_type === 'customer'">
                  <input type="radio" name="atype" [(ngModel)]="f.account_type" value="customer" required>
                  <strong>Visitatore (customer)</strong>
                  <span>Segui attivita', prenota e lascia recensioni</span>
                </label>
              </div>
            </div>
            <div class="invalid-feedback d-block" *ngIf="fe['account_type']">{{ fe['account_type'] }}</div>
          </div>
          <div class="row g-2 mb-2">
            <div class="col-6">
              <label class="form-label">Nome</label>
              <input class="form-control" name="fn" [(ngModel)]="f.first_name" required [class.is-invalid]="fe['first_name']" autocomplete="given-name" placeholder="Mario">
              <div class="invalid-feedback">{{ fe['first_name'] }}</div>
            </div>
            <div class="col-6">
              <label class="form-label">Cognome</label>
              <input class="form-control" name="ln" [(ngModel)]="f.last_name" required [class.is-invalid]="fe['last_name']" autocomplete="family-name" placeholder="Rossi">
              <div class="invalid-feedback">{{ fe['last_name'] }}</div>
            </div>
          </div>
          <div class="mb-2">
            <label class="form-label">Email</label>
            <div class="field-icon">
              <span class="fic"><lucide-icon name="mail" [size]="16"></lucide-icon></span>
              <input class="form-control" type="email" name="em" [(ngModel)]="f.email" required [class.is-invalid]="fe['email']" autocomplete="email" placeholder="nome@email.it">
            </div>
            <div class="invalid-feedback d-block" *ngIf="fe['email']">{{ fe['email'] }}</div>
          </div>
          <div class="mb-2">
            <label class="form-label">Password</label>
            <div class="pw-field">
              <input class="form-control" [type]="showPw ? 'text' : 'password'" name="pw" [(ngModel)]="f.password" required [class.is-invalid]="fe['password']" autocomplete="new-password" placeholder="Crea una password sicura">
              <button type="button" class="pw-toggle" (click)="showPw = !showPw" [attr.aria-label]="showPw ? 'Nascondi password' : 'Mostra password'">
                <lucide-icon [name]="showPw ? 'eye-off' : 'eye'" [size]="17"></lucide-icon>
              </button>
            </div>
            <div class="form-text">Almeno {{ settings.get('security.password_min_length', 10) }} caratteri, maiuscole, minuscole e numeri.</div>
            <div class="invalid-feedback d-block" *ngIf="fe['password']">{{ fe['password'] }}</div>
          </div>
          <div class="mb-3">
            <label class="form-label">Conferma password</label>
            <div class="pw-field">
              <input class="form-control" [type]="showPw2 ? 'text' : 'password'" name="pw2" [(ngModel)]="f.password_confirmation" required autocomplete="new-password" placeholder="Ripeti la password">
              <button type="button" class="pw-toggle" (click)="showPw2 = !showPw2" [attr.aria-label]="showPw2 ? 'Nascondi password' : 'Mostra password'">
                <lucide-icon [name]="showPw2 ? 'eye-off' : 'eye'" [size]="17"></lucide-icon>
              </button>
            </div>
          </div>
          <div class="form-check mb-2">
            <input class="form-check-input" type="checkbox" id="t" name="t" [(ngModel)]="f.terms_accepted">
            <label class="form-check-label fs-7" for="t">Accetto i <a *ngIf="settings.legalLink('terms') as t; else tt" [routerLink]="t" target="_blank">termini di servizio</a><ng-template #tt>termini di servizio</ng-template> e l'<a *ngIf="settings.legalLink('privacy') as pp; else pt" [routerLink]="pp" target="_blank">informativa privacy</a><ng-template #pt>informativa privacy</ng-template> *</label>
          </div>
          <div class="form-check mb-3">
            <input class="form-check-input" type="checkbox" id="m" name="m" [(ngModel)]="f.marketing_consent">
            <label class="form-check-label fs-7" for="m">Voglio ricevere novita' e consigli (facoltativo)</label>
          </div>
          <button class="btn btn-accent w-100" [disabled]="busy || !f.terms_accepted">{{ busy ? 'Registrazione...' : 'Crea account' }}</button>
          <p class="fs-8 text-muted mt-2 mb-0 text-center" *ngIf="captcha.enabled">Protetto da reCAPTCHA</p>
        </form>
        <div class="auth-divider">oppure</div>
        <div class="auth-foot">Hai gia' un account? <a routerLink="/accedi">Accedi</a></div>
      </div>
    </div>
  </div>`,
})
export class RegisterComponent {
  f: any = {
    first_name: '', last_name: '', email: '', password: '', password_confirmation: '',
    terms_accepted: false, marketing_consent: false, account_type: 'user',
  };
  error = ''; fe: Record<string, string> = {}; busy = false; showPw = false; showPw2 = false;
  constructor(private auth: AuthService, private router: Router, public captcha: RecaptchaService, private consent: ConsentService, public settings: SiteSettings, seo: SeoService) { seo.set({ title: 'Registrati', path: '/registrati' }); }
  async submit() {
    this.busy = true; this.error = ''; this.fe = {};
    if (this.f.account_type !== 'user' && this.f.account_type !== 'customer') {
      this.error = 'Scegli il tipo di account'; this.busy = false; return;
    }
    let headers: Record<string, string> = {};
    try { headers = await this.captcha.headers('register'); } catch (e: any) { this.error = e.message; this.busy = false; return; }
    this.auth.register(this.f, headers).subscribe({
      next: () => {
        this.consent.signupConversion();
        if (this.f.account_type === 'customer') {
          this.router.navigate(['/']);
        } else {
          this.router.navigate(['/admin/nuova-attivita']);
        }
      },
      error: e => { this.error = apiError(e); this.fe = fieldErrors(e); this.busy = false; },
    });
  }
}

@Component({
  selector: 'ins-forgot', standalone: true, imports: [...COMMON, ...SHARED, FormsModule], styles: [AUTH_STYLES],
  template: `
  <div class="auth-shell">
    <aside class="auth-aside">
      <div class="eyebrow">Sicurezza</div>
      <h2>Recupera<br>l'accesso.</h2>
      <p class="lead">Ti inviamo le istruzioni via email. Controlla anche lo spam se non arriva subito.</p>
    </aside>
    <div class="auth-main">
      <div class="auth-card">
        <h1>Password dimenticata</h1>
        <p class="sub">Inserisci l'email del tuo account.</p>
        <div class="alert alert-success fs-7" *ngIf="done">{{ done }}</div>
        <div class="alert alert-danger fs-7" *ngIf="error">{{ error }}</div>
        <form (ngSubmit)="submit()" *ngIf="!done">
          <label class="form-label" for="fe">Email</label>
          <input id="fe" class="form-control mb-3" type="email" name="e" [(ngModel)]="email" required autocomplete="email">
          <button class="btn btn-primary w-100" [disabled]="busy">{{ busy ? 'Invio...' : 'Invia istruzioni' }}</button>
          <p class="fs-8 text-muted mt-2 mb-0 text-center" *ngIf="captcha.enabled">Protetto da reCAPTCHA</p>
        </form>
        <div class="auth-links"><a routerLink="/accedi">Torna all'accesso</a></div>
      </div>
    </div>
  </div>`,
})
export class ForgotComponent {
  email = ''; done = ''; error = ''; busy = false;
  constructor(private api: ApiService, public captcha: RecaptchaService, seo: SeoService) { seo.set({ title: 'Recupera password', noindex: true }); }
  async submit() {
    this.busy = true; this.error = '';
    let headers: Record<string, string> = {};
    try { headers = await this.captcha.headers('forgot'); } catch (e: any) { this.error = e.message; this.busy = false; return; }
    this.api.post<any>('/auth/forgot-password', { email: this.email }, headers).subscribe({
      next: r => this.done = r.message,
      error: e => { this.error = apiError(e); this.busy = false; },
    });
  }
}

@Component({
  selector: 'ins-reset', standalone: true, imports: [...COMMON, ...SHARED, FormsModule], styles: [AUTH_STYLES],
  template: `
  <div class="auth-shell">
    <aside class="auth-aside">
      <div class="eyebrow">Sicurezza</div>
      <h2>Scegli una<br>nuova password.</h2>
      <p class="lead">Usa almeno 10 caratteri con maiuscole, minuscole e numeri.</p>
    </aside>
    <div class="auth-main">
      <div class="auth-card">
        <h1>Nuova password</h1>
        <div class="alert alert-success fs-7" *ngIf="done">Password aggiornata. <a routerLink="/accedi">Accedi</a></div>
        <div class="alert alert-danger fs-7" *ngIf="error">{{ error }}</div>
        <form (ngSubmit)="submit()" *ngIf="!done">
          <label class="form-label">Nuova password</label>
          <div class="pw-field mb-2">
            <input class="form-control" [type]="showPw ? 'text' : 'password'" name="p" [(ngModel)]="password" required autocomplete="new-password">
            <button type="button" class="pw-toggle" (click)="showPw = !showPw" [attr.aria-label]="showPw ? 'Nascondi password' : 'Mostra password'">
              <lucide-icon [name]="showPw ? 'eye-off' : 'eye'" [size]="18"></lucide-icon>
            </button>
          </div>
          <label class="form-label">Conferma</label>
          <div class="pw-field mb-3">
            <input class="form-control" [type]="showPw2 ? 'text' : 'password'" name="p2" [(ngModel)]="confirm" required autocomplete="new-password">
            <button type="button" class="pw-toggle" (click)="showPw2 = !showPw2" [attr.aria-label]="showPw2 ? 'Nascondi password' : 'Mostra password'">
              <lucide-icon [name]="showPw2 ? 'eye-off' : 'eye'" [size]="18"></lucide-icon>
            </button>
          </div>
          <button class="btn btn-primary w-100" [disabled]="busy">{{ busy ? 'Salvataggio...' : 'Salva' }}</button>
        </form>
      </div>
    </div>
  </div>`,
})
export class ResetComponent {
  password = ''; confirm = ''; done = false; error = ''; busy = false; showPw = false; showPw2 = false;
  constructor(private api: ApiService, private route: ActivatedRoute, seo: SeoService) { seo.set({ title: 'Nuova password', noindex: true }); }
  submit() {
    const q = this.route.snapshot.queryParamMap;
    this.busy = true;
    this.api.post('/auth/reset-password', { token: this.route.snapshot.paramMap.get('token') || q.get('token'), email: q.get('email'), password: this.password, password_confirmation: this.confirm })
      .subscribe({ next: () => this.done = true, error: e => { this.error = apiError(e); this.busy = false; } });
  }
}

/** Conferma email: il link ricevuto punta qui con l'URL firmato dell'API (?url=...). */
@Component({
  selector: 'ins-verify-email', standalone: true, imports: [...COMMON, ...SHARED], styles: [AUTH_STYLES],
  template: `
  <div class="auth-main" style="min-height:calc(100vh - 8rem)">
    <div class="auth-card text-center">
      <ins-spinner *ngIf="!msg"></ins-spinner>
      <div *ngIf="msg" class="alert mb-3" [ngClass]="ok ? 'alert-success' : 'alert-danger'">{{ msg }}</div>
      <a routerLink="/admin" class="btn btn-primary" *ngIf="msg">Continua</a>
    </div>
  </div>`,
})
export class VerifyEmailComponent implements OnInit {
  msg = ''; ok = false;
  constructor(private http: HttpClient, private route: ActivatedRoute, private auth: AuthService) {}
  ngOnInit() {
    if (!this.auth.isBrowser) { return; }
    const url = this.route.snapshot.queryParamMap.get('url') || '';
    if (!url.startsWith(environment.apiUrl)) { this.msg = 'Link di verifica non valido'; return; }
    this.http.get(url).subscribe({ next: () => { this.ok = true; this.msg = 'Email confermata, grazie!'; this.auth.refresh().subscribe(); }, error: e => this.msg = apiError(e) });
  }
}
