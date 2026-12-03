import { Component, Input, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CommonModule, Location } from '@angular/common';
import { LucideAngularModule } from 'lucide-angular';
import { SeoService } from '../../core/seo.service';
import { AuthService } from '../../core/auth.service';

export type ErrorCode = 403 | 404 | 500;
export type ErrorVariant = 'public' | 'panel' | 'area';

type ErrorCopy = {
  code: ErrorCode;
  title: string;
  lead: string;
  hint: string;
  icon: string;
  tone: 'warn' | 'danger' | 'muted';
};

const COPY: Record<ErrorCode, ErrorCopy> = {
  403: {
    code: 403,
    title: 'Accesso non consentito',
    lead: 'Non hai i permessi necessari per aprire questa pagina.',
    hint: 'Se pensi sia un errore, contatta un amministratore o torna a un\'area a cui sei autorizzato.',
    icon: 'lock',
    tone: 'warn',
  },
  404: {
    code: 404,
    title: 'Pagina non trovata',
    lead: 'L\'indirizzo potrebbe essere errato oppure la pagina non esiste più.',
    hint: 'Controlla l\'URL oppure usa i collegamenti qui sotto per continuare la navigazione.',
    icon: 'circle-alert',
    tone: 'muted',
  },
  500: {
    code: 500,
    title: 'Errore del server',
    lead: 'Qualcosa è andato storto dai nostri sistemi.',
    hint: 'Riprova tra poco. Se il problema continua, segnalalo al supporto BizWeek.',
    icon: 'triangle-alert',
    tone: 'danger',
  },
};

@Component({
  selector: 'ins-error-page',
  standalone: true,
  imports: [CommonModule, RouterLink, LucideAngularModule],
  template: `
    <section class="err" [attr.data-variant]="variant" [attr.data-tone]="copy.tone" [attr.data-code]="copy.code">
      <div class="err-card">
        <div class="err-badge" aria-hidden="true">{{ copy.code }}</div>
        <div class="err-icon" aria-hidden="true">
          <lucide-icon [name]="copy.icon" [size]="28"></lucide-icon>
        </div>
        <p class="err-kicker">{{ kicker }}</p>
        <h1>{{ copy.title }}</h1>
        <p class="err-lead">{{ copy.lead }}</p>
        <p class="err-hint">{{ copy.hint }}</p>

        <div class="err-actions">
          <ng-container [ngSwitch]="variant">
            <ng-container *ngSwitchCase="'panel'">
              <a class="btn btn-primary" [routerLink]="homeLink">
                <lucide-icon name="layout-dashboard" [size]="16"></lucide-icon> Torna alla dashboard
              </a>
              <button type="button" class="btn btn-outline-secondary" (click)="goBack()">
                <lucide-icon name="arrow-left" [size]="16"></lucide-icon> Indietro
              </button>
              <button *ngIf="copy.code === 500" type="button" class="btn btn-light" (click)="reload()">
                <lucide-icon name="refresh-cw" [size]="16"></lucide-icon> Ricarica
              </button>
            </ng-container>
            <ng-container *ngSwitchCase="'area'">
              <a class="btn btn-primary" [routerLink]="homeLink">
                <lucide-icon name="layout-dashboard" [size]="16"></lucide-icon> Area riservata
              </a>
              <a class="btn btn-outline-secondary" routerLink="/">
                <lucide-icon name="home" [size]="16"></lucide-icon> Sito pubblico
              </a>
              <button *ngIf="copy.code === 500" type="button" class="btn btn-light" (click)="reload()">
                <lucide-icon name="refresh-cw" [size]="16"></lucide-icon> Ricarica
              </button>
            </ng-container>
            <ng-container *ngSwitchDefault>
              <a class="btn btn-accent" routerLink="/">
                <lucide-icon name="home" [size]="16"></lucide-icon> Torna alla home
              </a>
              <a class="btn btn-outline-secondary" routerLink="/cerca">
                <lucide-icon name="search" [size]="16"></lucide-icon> Cerca attività
              </a>
              <a class="btn btn-light" routerLink="/contatti">
                <lucide-icon name="mail" [size]="16"></lucide-icon> Contatti
              </a>
              <button *ngIf="copy.code === 500" type="button" class="btn btn-outline-secondary" (click)="reload()">
                <lucide-icon name="refresh-cw" [size]="16"></lucide-icon> Ricarica
              </button>
            </ng-container>
          </ng-container>
        </div>

        <p class="err-ref" *ngIf="path">Riferimento: <code>{{ path }}</code></p>
      </div>
    </section>
  `,
  styles: [`
    :host { display: block; }
    .err {
      min-height: min(70vh, 640px);
      display: grid; place-items: center;
      padding: 2rem 1rem 3rem;
    }
    .err[data-variant='panel'] {
      min-height: min(68vh, 620px);
      padding: 1.25rem 0 2rem;
    }
    .err-card {
      width: min(560px, 100%);
      background: #fff;
      border: 1px solid #E2E8F0;
      border-radius: 1.25rem;
      box-shadow: 0 18px 48px rgba(14, 26, 51, .08);
      padding: 2rem 1.75rem 1.75rem;
      text-align: center;
      position: relative;
      overflow: hidden;
    }
    .err[data-variant='panel'] .err-card {
      border-radius: 1rem;
      box-shadow: 0 10px 28px rgba(14, 26, 51, .06);
    }
    .err-badge {
      position: absolute; top: .9rem; right: 1rem;
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-weight: 800; font-size: .78rem; letter-spacing: .08em;
      color: #64748B; background: #F1F5F9; border-radius: 999px;
      padding: .2rem .55rem;
    }
    .err-icon {
      width: 3.5rem; height: 3.5rem; margin: 0 auto .9rem;
      border-radius: 1rem; display: grid; place-items: center;
      background: linear-gradient(145deg, rgba(45,70,230,.12), rgba(255,106,61,.1));
      color: #2D46E6;
    }
    .err[data-tone='warn'] .err-icon { background: linear-gradient(145deg, rgba(245,158,11,.2), rgba(251,146,60,.12)); color: #D97706; }
    .err[data-tone='danger'] .err-icon { background: linear-gradient(145deg, rgba(239,68,68,.18), rgba(249,115,22,.1)); color: #DC2626; }
    .err[data-tone='muted'] .err-icon { color: #475569; }
    .err-kicker {
      text-transform: uppercase; letter-spacing: .1em; font-size: .72rem; font-weight: 700;
      color: #64748B; margin: 0 0 .35rem;
    }
    h1 {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-size: clamp(1.45rem, 2.4vw, 1.85rem);
      font-weight: 800; color: #0E1A33; margin: 0 0 .65rem; line-height: 1.2;
    }
    .err-lead { color: #334155; margin: 0 0 .45rem; font-size: 1.02rem; }
    .err-hint { color: #64748B; margin: 0 0 1.35rem; font-size: .92rem; }
    .err-actions {
      display: flex; flex-wrap: wrap; gap: .55rem; justify-content: center;
    }
    .err-actions .btn {
      display: inline-flex; align-items: center; gap: .4rem;
      font-weight: 600;
    }
    .err-ref {
      margin: 1.25rem 0 0; font-size: .78rem; color: #94A3B8;
    }
    .err-ref code {
      font-size: .76rem; color: #64748B; background: #F8FAFC;
      border: 1px solid #E2E8F0; border-radius: .4rem; padding: .1rem .35rem;
      word-break: break-all;
    }
    :host-context(html[data-panel-theme='dark']) .err[data-variant='panel'] .err-card {
      background: #111827; border-color: #1F2937; box-shadow: none;
    }
    :host-context(html[data-panel-theme='dark']) .err[data-variant='panel'] h1 { color: #F8FAFC; }
    :host-context(html[data-panel-theme='dark']) .err[data-variant='panel'] .err-lead { color: #CBD5E1; }
    :host-context(html[data-panel-theme='dark']) .err[data-variant='panel'] .err-hint,
    :host-context(html[data-panel-theme='dark']) .err[data-variant='panel'] .err-kicker,
    :host-context(html[data-panel-theme='dark']) .err[data-variant='panel'] .err-badge { color: #94A3B8; }
    :host-context(html[data-panel-theme='dark']) .err[data-variant='panel'] .err-badge { background: #1F2937; }
    :host-context(html[data-panel-theme='dark']) .err[data-variant='panel'] .err-ref code {
      background: #0B1220; border-color: #1F2937; color: #94A3B8;
    }
  `],
})
export class ErrorPageComponent implements OnInit {
  @Input() code: ErrorCode = 404;
  @Input() variant: ErrorVariant = 'public';

  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private location = inject(Location);
  private seo = inject(SeoService);
  private auth = inject(AuthService);

  copy: ErrorCopy = COPY[404];
  path = '';
  homeLink = '/';
  kicker = 'BizWeek';

  ngOnInit(): void {
    const snap = this.deepestSnapshot(this.route);
    const data = snap.data || {};
    const paramRaw = snap.paramMap.get('code');
    const fromParam = paramRaw != null && paramRaw !== '' ? Number(paramRaw) : null;
    const fromData = data['code'] != null ? Number(data['code']) : null;
    const raw = fromData ?? fromParam ?? this.code;
    const code = ([403, 404, 500].includes(raw) ? raw : 404) as ErrorCode;
    this.code = code;

    const fromVariant = data['variant'] as ErrorVariant | undefined;
    if (fromVariant === 'public' || fromVariant === 'panel' || fromVariant === 'area') {
      this.variant = fromVariant;
    } else {
      const url = this.router.url.split('?')[0];
      this.variant = url.startsWith('/admin') ? 'panel' : url.startsWith('/area') ? 'area' : 'public';
    }

    this.copy = COPY[code];
    this.path = snap.queryParamMap.get('from') || this.route.snapshot.queryParamMap.get('from') || '';
    this.homeLink = this.variant === 'panel'
      ? '/admin'
      : this.variant === 'area'
        ? (this.auth.isCustomer ? '/area/cliente' : '/area')
        : '/';
    this.kicker = this.variant === 'panel' ? 'Pannello admin' : this.variant === 'area' ? 'Area riservata' : 'BizWeek';

    try {
      this.seo.status(code);
      this.seo.set({
        title: this.copy.title,
        description: this.copy.lead,
        noindex: true,
        path: this.router.url.split('?')[0],
      });
    } catch { /* SEO opzionale: non bloccare la pagina errore */ }
  }

  /** Snapshot della foglia attiva (utile con shell annidate). */
  private deepestSnapshot(route: ActivatedRoute) {
    let snap = route.snapshot;
    while (snap.firstChild) { snap = snap.firstChild; }
    return snap;
  }

  goBack(): void {
    if (window.history.length > 1) { this.location.back(); }
    else { void this.router.navigateByUrl(this.homeLink); }
  }

  reload(): void { window.location.reload(); }
}

/** Alias pubblici / pannello per il routing. */
@Component({
  selector: 'ins-public-error',
  standalone: true,
  imports: [ErrorPageComponent],
  template: `<ins-error-page [code]="code" variant="public"></ins-error-page>`,
})
export class PublicErrorComponent {
  code: ErrorCode = 404;
  constructor(route: ActivatedRoute) {
    const raw = Number(route.snapshot.data['code'] ?? route.snapshot.paramMap.get('code') ?? 404);
    this.code = ([403, 404, 500].includes(raw) ? raw : 404) as ErrorCode;
  }
}

@Component({
  selector: 'ins-panel-error',
  standalone: true,
  imports: [ErrorPageComponent],
  template: `<ins-error-page [code]="code" variant="panel"></ins-error-page>`,
})
export class PanelErrorComponent {
  code: ErrorCode = 404;
  constructor(route: ActivatedRoute) {
    const raw = Number(route.snapshot.data['code'] ?? route.snapshot.paramMap.get('code') ?? 404);
    this.code = ([403, 404, 500].includes(raw) ? raw : 404) as ErrorCode;
  }
}

@Component({
  selector: 'ins-area-error',
  standalone: true,
  imports: [ErrorPageComponent],
  template: `<ins-error-page [code]="code" variant="area"></ins-error-page>`,
})
export class AreaErrorComponent {
  code: ErrorCode = 404;
  constructor(route: ActivatedRoute) {
    const raw = Number(route.snapshot.data['code'] ?? route.snapshot.paramMap.get('code') ?? 404);
    this.code = ([403, 404, 500].includes(raw) ? raw : 404) as ErrorCode;
  }
}

/** Compat: wildcard pubblico storico. */
@Component({
  selector: 'ins-not-found',
  standalone: true,
  imports: [ErrorPageComponent],
  template: `<ins-error-page [code]="404" variant="public"></ins-error-page>`,
})
export class NotFoundComponent {}
