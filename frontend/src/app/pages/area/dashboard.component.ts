import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { ToastService } from '../../core/toast.service';
import { ChartComponent, COLORS } from './chart.component';
import { OWNER_PANEL_STYLES } from './owner-panel.styles';

@Component({
  selector: 'ins-area-dashboard', standalone: true, imports: [...COMMON, ...SHARED, ChartComponent],
  styles: [OWNER_PANEL_STYLES, `
    .dash-hero {
      position: relative; overflow: hidden;
      border-radius: 1.35rem; padding: 1.5rem 1.6rem 1.4rem; color: #fff;
      background:
        radial-gradient(ellipse 80% 120% at 100% -20%, rgba(99,102,241,.45), transparent 55%),
        radial-gradient(ellipse 60% 80% at -10% 110%, rgba(255,106,61,.28), transparent 50%),
        linear-gradient(135deg, #0B1224 0%, #1E1B4B 55%, #0F172A 100%);
      margin-bottom: 1.15rem;
      box-shadow: 0 18px 40px rgba(15, 23, 42, .18);
    }
    .dash-hero::after {
      content: ''; position: absolute; inset: 0; pointer-events: none;
      background: linear-gradient(180deg, rgba(255,255,255,.06), transparent 40%);
    }
    .dash-hero .eyebrow {
      text-transform: uppercase; font-size: .7rem; font-weight: 800;
      letter-spacing: .1em; opacity: .7; margin-bottom: .35rem;
    }
    .dash-hero h1 {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-weight: 800; letter-spacing: -.035em; font-size: clamp(1.45rem, 2.4vw, 1.85rem);
      margin: 0 0 .45rem; position: relative;
    }
    .dash-hero .sub {
      margin: 0; opacity: .82; font-size: .92rem; max-width: 36rem; position: relative;
    }
    .dash-hero .meta-row {
      display: flex; flex-wrap: wrap; gap: .45rem; align-items: center;
      margin-top: .85rem; position: relative;
    }
    .pill {
      display: inline-flex; align-items: center; gap: .35rem;
      border-radius: 999px; padding: .28rem .7rem; font-size: .74rem; font-weight: 700;
      background: rgba(255,255,255,.12); border: 1px solid rgba(255,255,255,.14); color: #fff;
    }
    .pill.ok { background: rgba(16,185,129,.22); border-color: rgba(16,185,129,.35); }
    .pill.warn { background: rgba(245,158,11,.22); border-color: rgba(245,158,11,.35); }
    .pill.bad { background: rgba(239,68,68,.22); border-color: rgba(239,68,68,.35); }
    .hero-actions { display: flex; flex-wrap: wrap; gap: .5rem; position: relative; }
    .hero-actions .btn-light {
      font-weight: 700; border-radius: .75rem; border: 0;
      box-shadow: 0 8px 20px rgba(0,0,0,.15);
    }
    .hero-actions .btn-ghost {
      font-weight: 700; border-radius: .75rem; color: #fff;
      background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.18);
    }
    .hero-actions .btn-ghost:hover { background: rgba(255,255,255,.14); color: #fff; }

    .kpi {
      display: block; height: 100%; text-decoration: none; color: inherit;
      background: #fff; border: 1px solid #E8EEF7; border-radius: 1.15rem;
      padding: 1.05rem 1.1rem; box-shadow: 0 10px 28px rgba(15,23,42,.045);
      transition: transform .18s ease, box-shadow .18s ease, border-color .18s ease;
      position: relative; overflow: hidden;
    }
    a.kpi:hover {
      transform: translateY(-3px); box-shadow: 0 16px 36px rgba(15,23,42,.1);
      border-color: #D5DEF0; color: inherit;
    }
    .kpi .top { display: flex; justify-content: space-between; align-items: flex-start; gap: .5rem; }
    .kpi .label { font-size: .78rem; font-weight: 700; color: #64748B; letter-spacing: .01em; }
    .kpi .ico {
      width: 2.4rem; height: 2.4rem; border-radius: .85rem; display: grid; place-items: center; flex-shrink: 0;
    }
    .kpi .val {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-size: 1.65rem; font-weight: 800; letter-spacing: -.03em;
      color: var(--brand-night, #0E1A33); margin-top: .55rem; line-height: 1.1;
    }
    .kpi .delta { font-size: .75rem; font-weight: 700; margin-top: .35rem; }
    .kpi .delta.up { color: #059669; }
    .kpi .delta.down { color: #DC2626; }
    .kpi.t-blue .ico { background: linear-gradient(145deg, #EEF2FF, #E0E7FF); color: #4F46E5; }
    .kpi.t-cyan .ico { background: linear-gradient(145deg, #ECFEFF, #CFFAFE); color: #0891B2; }
    .kpi.t-amber .ico { background: linear-gradient(145deg, #FFFBEB, #FEF3C7); color: #D97706; }
    .kpi.t-rose .ico { background: linear-gradient(145deg, #FFF1F2, #FFE4E6); color: #E11D48; }
    .kpi.t-violet .ico { background: linear-gradient(145deg, #F5F3FF, #EDE9FE); color: #7C3AED; }
    .kpi.t-emerald .ico { background: linear-gradient(145deg, #ECFDF5, #D1FAE5); color: #059669; }
    .kpi.t-slate .ico { background: linear-gradient(145deg, #F8FAFC, #E2E8F0); color: #475569; }
    .kpi.t-orange .ico { background: linear-gradient(145deg, #FFF7ED, #FFEDD5); color: #EA580C; }

    .quick {
      display: flex; flex-wrap: wrap; gap: .55rem; margin: 0 0 1.15rem;
    }
    .quick a {
      display: inline-flex; align-items: center; gap: .45rem;
      padding: .55rem .9rem; border-radius: .85rem; text-decoration: none;
      background: #fff; border: 1px solid #E2E8F0; color: #0F172A;
      font-size: .84rem; font-weight: 700;
      box-shadow: 0 4px 14px rgba(15,23,42,.04);
      transition: border-color .15s ease, transform .15s ease, box-shadow .15s ease;
    }
    .quick a:hover {
      border-color: #C7D2FE; color: #3730A3; transform: translateY(-1px);
      box-shadow: 0 8px 18px rgba(79,70,229,.1);
    }
    .quick a .qico {
      width: 1.7rem; height: 1.7rem; border-radius: .55rem; display: grid; place-items: center;
      background: #EEF2FF; color: #4F46E5;
    }

    .panel {
      background: #fff; border: 1px solid #E8EEF7; border-radius: 1.25rem;
      box-shadow: 0 12px 32px rgba(15,23,42,.05); height: 100%;
    }
    .panel .body { padding: 1.2rem 1.25rem; }
    .panel .hd {
      display: flex; justify-content: space-between; align-items: center; gap: .75rem;
      margin-bottom: 1rem;
    }
    .panel .hd h2 {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-size: 1rem; font-weight: 800; letter-spacing: -.02em;
      margin: 0; color: var(--brand-night, #0E1A33);
    }
    .panel .hd a { font-size: .8rem; font-weight: 700; text-decoration: none; }

    .complete-ring {
      --p: 0; width: 5.5rem; height: 5.5rem; border-radius: 50%;
      background: conic-gradient(#10B981 calc(var(--p) * 1%), #E2E8F0 0);
      display: grid; place-items: center; margin: 0 auto .85rem;
    }
    .complete-ring > span {
      width: 4.15rem; height: 4.15rem; border-radius: 50%; background: #fff;
      display: grid; place-items: center;
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-weight: 800; font-size: 1.05rem; color: #0F172A;
    }
    .check-row {
      display: flex; align-items: center; gap: .5rem;
      padding: .48rem 0; font-size: .86rem; border-bottom: 1px solid #F1F5F9;
    }
    .check-row:last-child { border-bottom: 0; }
    .check-row a { color: inherit; text-decoration: none; font-weight: 600; }
    .check-row a:hover { color: #4F46E5; }

    .usage-row {
      display: flex; justify-content: space-between; align-items: center;
      padding: .5rem 0; font-size: .86rem; border-bottom: 1px solid #F1F5F9;
    }
    .usage-row:last-child { border-bottom: 0; }
    .usage-row span:last-child { font-weight: 750; color: var(--brand-night, #0E1A33); }

    .banner {
      border-radius: 1.1rem; padding: 1rem 1.15rem; margin-bottom: 1.1rem;
      display: flex; flex-wrap: wrap; gap: .75rem; align-items: center; justify-content: space-between;
      border: 1px solid #E2E8F0;
      background: linear-gradient(120deg, rgba(45,70,230,.07), rgba(255,106,61,.05));
    }
    .banner p { margin: 0; color: #475569; font-size: .9rem; max-width: 40rem; }
    .banner .tag {
      font-size: .78rem; font-weight: 800; color: #059669;
      background: rgba(16,185,129,.12); border-radius: 999px; padding: .3rem .7rem;
    }

    .plans-block { margin-top: 1.75rem; padding-top: 1.4rem; border-top: 1px solid #E2E8F0; }
    .interval-toggle {
      display: inline-flex; background: #F1F5F9; border-radius: 999px; padding: .28rem; gap: .15rem;
    }
    .interval-toggle button {
      border: 0; background: transparent; color: #64748B;
      font-weight: 700; font-size: .88rem; padding: .45rem 1.1rem;
      border-radius: 999px; cursor: pointer;
    }
    .interval-toggle button.active {
      background: #fff; color: var(--brand-night, #0E1A33);
      box-shadow: 0 4px 12px rgba(15,23,42,.08);
    }
    .plan {
      border: 1px solid #E2E8F0; border-radius: 1.35rem;
      background: #fff; box-shadow: 0 14px 36px rgba(15,23,42,.07);
      height: 100%; overflow: hidden; position: relative;
    }
    .plan.hl { border: 2px solid var(--brand-accent, #FF6A3D); }
    .plan.hl::before {
      content: ''; position: absolute; left: 0; right: 0; top: 0; height: 4px;
      background: linear-gradient(90deg, var(--brand-accent, #FF6A3D), var(--brand-primary, #2D46E6));
    }
    .plan .card-body { padding: 1.4rem 1.3rem; display: flex; flex-direction: column; height: 100%; }
    .plan-name {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-size: 1.1rem; font-weight: 800; margin: 0; color: var(--brand-night, #0E1A33);
    }
    .plan-badge {
      background: linear-gradient(120deg, #FF6A3D, #FF8A5B); color: #fff;
      border-radius: 999px; padding: .28rem .7rem; font-size: .72rem; font-weight: 800;
    }
    .price {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-size: 2rem; font-weight: 800; letter-spacing: -.03em;
      color: var(--brand-night, #0E1A33); line-height: 1; margin: .75rem 0 .35rem;
    }
    .price .unit { font-size: .88rem; font-weight: 600; color: #64748B; }
    .feat-list { list-style: none; padding: 0; margin: 0 0 1.1rem; flex-grow: 1; }
    .feat-list li {
      display: flex; gap: .5rem; align-items: flex-start;
      padding: .35rem 0; font-size: .86rem; color: #475569;
      border-bottom: 1px solid #F1F5F9;
    }
    .feat-list li:last-child { border-bottom: 0; }
    .feat-list .ic {
      width: 22px; height: 22px; border-radius: 999px; flex-shrink: 0;
      display: grid; place-items: center;
    }
    .feat-list .ic.on { background: rgba(16,185,129,.12); color: #059669; }
    .feat-list .ic.off { background: #F1F5F9; color: #94A3B8; }
    .empty-plans-title {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-weight: 800; letter-spacing: -.03em; font-size: 1.65rem;
      color: var(--brand-night, #0E1A33); margin: 0 0 .35rem;
    }
    .cancel-banner {
      border-radius: 1.15rem; padding: 1rem 1.2rem; margin-bottom: 1.1rem;
      border: 1px solid rgba(245,158,11,.45);
      background: linear-gradient(120deg, rgba(245,158,11,.14), rgba(255,106,61,.06));
      display: flex; flex-wrap: wrap; gap: .85rem; align-items: center; justify-content: space-between;
      box-shadow: 0 10px 28px rgba(180,83,9,.08);
    }
    .cancel-banner .copy { flex: 1; min-width: 220px; }
    .cancel-banner .eyebrow {
      text-transform: uppercase; font-size: .68rem; font-weight: 800;
      letter-spacing: .08em; color: #B45309; margin-bottom: .25rem;
    }
    .cancel-banner p { margin: 0; color: #92400E; font-size: .9rem; max-width: 44rem; }
    .cancel-banner strong { color: #78350F; }
    .cancel-banner .actions { display: flex; flex-wrap: wrap; gap: .45rem; }
  `],
  template: `
  <ins-spinner *ngIf="loading && !error"></ins-spinner>
  <div class="alert alert-danger" *ngIf="error">{{ error }}</div>

  <ng-container *ngIf="!loading && !hasBusiness">
    <div class="dash-hero">
      <div class="d-flex flex-wrap justify-content-between align-items-end gap-3">
        <div>
          <div class="eyebrow">Area attivita'</div>
          <h1>Ciao {{ (auth.user$ | async)?.first_name }}</h1>
          <p class="sub">Scegli un piano e crea la tua attivita' su BizWeek in pochi minuti.</p>
        </div>
      </div>
    </div>
    <div class="banner">
      <p>I piani sotto sono gli stessi di <a routerLink="/prezzi">/prezzi</a>. Dopo la scelta completerai i dati minimi dell'attivita'.</p>
      <span class="tag">Primo passo</span>
    </div>
    <ng-container *ngTemplateOutlet="plansTpl"></ng-container>
  </ng-container>

  <ng-container *ngIf="d">
    <div class="dash-hero">
      <div class="d-flex flex-wrap justify-content-between align-items-end gap-3">
        <div>
          <div class="eyebrow">Dashboard</div>
          <h1>Ciao {{ (auth.user$ | async)?.first_name }}</h1>
          <p class="sub">Panoramica di {{ d.business?.name }}: visite, contatti e stato della scheda.</p>
          <div class="meta-row">
            <span class="pill" [class.ok]="d.business?.status==='published'" [class.warn]="d.business?.status==='pending_review'" [class.bad]="d.business?.status==='rejected' || d.business?.status==='suspended'">{{ statusLabel }}</span>
            <span class="pill" *ngIf="d.entitlements?.plan?.name">{{ d.entitlements?.plan?.name }}</span>
            <span class="pill" *ngIf="hasCatalog">{{ catalogKindLabel }}</span>
          </div>
        </div>
        <div class="hero-actions">
          <a *ngIf="d.business?.status === 'published' && d.business?.slug" class="btn btn-ghost btn-sm" [routerLink]="['/attivita', d.business.slug]" target="_blank">
            <lucide-icon name="external-link" [size]="15"></lucide-icon> Vedi scheda
          </a>
          <button *ngIf="!needsPlan && (d.business?.status === 'draft' || d.business?.status === 'rejected')" class="btn btn-light btn-sm" (click)="submit()" [disabled]="busy">
            <lucide-icon name="send" [size]="15"></lucide-icon> Invia per pubblicazione
          </button>
          <a *ngIf="needsPlan" routerLink="/admin/abbonamento" class="btn btn-light btn-sm">
            <lucide-icon name="credit-card" [size]="15"></lucide-icon> Sottoscrivi un piano
          </a>
          <a *ngIf="!needsPlan" routerLink="/admin/scheda" class="btn btn-light btn-sm">
            <lucide-icon name="store" [size]="15"></lucide-icon> Modifica scheda
          </a>
        </div>
      </div>
    </div>

    <div class="alert alert-warning" *ngIf="d.business?.status_reason">{{ d.business.status_reason }}</div>

    <div class="cancel-banner" *ngIf="cancelPending">
      <div class="copy">
        <div class="eyebrow">Richiesta di annullamento</div>
        <p>
          Hai chiesto di disdire il piano <strong>{{ d.entitlements?.plan?.name }}</strong>.
          Resta attivo fino al
          <strong>{{ d.entitlements?.subscription?.current_period_end | date:'d MMMM y':'':'it' }}</strong>.
          Puoi annullare la richiesta e continuare il rinnovo automatico.
        </p>
      </div>
      <div class="actions">
        <button type="button" class="btn btn-sm btn-primary" (click)="resumeSubscription()" [disabled]="subBusy">
          <span *ngIf="subBusy" class="spinner-border spinner-border-sm me-1"></span>
          Annulla disdetta
        </button>
        <a routerLink="/admin/abbonamento" class="btn btn-sm btn-outline-secondary">Vai ad Abbonamento</a>
      </div>
    </div>

    <div class="banner" *ngIf="needsPlan">
      <p>Contatori e andamento della tua attivita'. Per <strong>attivare e modificare</strong> la scheda sottoscrivi un piano a pagamento.</p>
      <span class="tag">Sblocca la scheda</span>
    </div>
    <div class="banner" *ngIf="!needsPlan && (d.completion?.percent ?? 0) < 100">
      <p>Completa la scheda per farti trovare piu' facilmente dai clienti.</p>
      <span class="tag">{{ d.completion?.percent || 0 }}% pronta</span>
    </div>

    <div class="quick" *ngIf="!needsPlan">
      <a routerLink="/admin/scheda"><span class="qico"><lucide-icon name="store" [size]="14"></lucide-icon></span> Scheda</a>
      <a routerLink="/admin/scheda" [queryParams]="{ tab: 'gallery' }"><span class="qico"><lucide-icon name="images" [size]="14"></lucide-icon></span> Gallery</a>
      <a *ngIf="hasCatalog" routerLink="/admin/catalogo">
        <span class="qico"><lucide-icon [name]="catalogIcon" [size]="14"></lucide-icon></span>
        {{ catalogKindLabel }}
      </a>
      <a *ngIf="!hasCatalog" routerLink="/admin/scheda">
        <span class="qico"><lucide-icon name="package" [size]="14"></lucide-icon></span>
        Attiva catalogo
      </a>
      <a routerLink="/admin/prenotazioni"><span class="qico"><lucide-icon name="calendar" [size]="14"></lucide-icon></span> Prenotazioni</a>
      <a routerLink="/admin/messaggi"><span class="qico"><lucide-icon name="message-circle" [size]="14"></lucide-icon></span> Messaggi</a>
      <a routerLink="/admin/mie-statistiche"><span class="qico"><lucide-icon name="chart-bar" [size]="14"></lucide-icon></span> Statistiche</a>
    </div>

    <div class="row g-3 mb-3">
      <div class="col-6 col-xl-3">
        <a class="kpi t-blue" routerLink="/admin/mie-statistiche">
          <div class="top"><div class="label">Visite scheda (30gg)</div><span class="ico"><lucide-icon name="eye" [size]="18"></lucide-icon></span></div>
          <div class="val">{{ statTotal('listing_views') }}</div>
          <div class="delta" *ngIf="delta('listing_views') !== null" [class.up]="delta('listing_views')! >= 0" [class.down]="delta('listing_views')! < 0">
            {{ delta('listing_views')! >= 0 ? '+' : '' }}{{ delta('listing_views') }}% vs periodo prec.
          </div>
        </a>
      </div>
      <div class="col-6 col-xl-3">
        <div class="kpi t-cyan">
          <div class="top"><div class="label">Visite sito (30gg)</div><span class="ico"><lucide-icon name="globe" [size]="18"></lucide-icon></span></div>
          <div class="val">{{ statTotal('website_views') }}</div>
          <div class="delta" *ngIf="delta('website_views') !== null" [class.up]="delta('website_views')! >= 0" [class.down]="delta('website_views')! < 0">
            {{ delta('website_views')! >= 0 ? '+' : '' }}{{ delta('website_views') }}% vs periodo prec.
          </div>
        </div>
      </div>
      <div class="col-6 col-xl-3">
        <div class="kpi t-amber">
          <div class="top"><div class="label">Contatti generati</div><span class="ico"><lucide-icon name="phone" [size]="18"></lucide-icon></span></div>
          <div class="val">{{ contacts }}</div>
        </div>
      </div>
      <div class="col-6 col-xl-3">
        <div class="kpi t-rose">
          <div class="top"><div class="label">Tasso di contatto</div><span class="ico"><lucide-icon name="chart-line" [size]="18"></lucide-icon></span></div>
          <div class="val">{{ conversion }}%</div>
        </div>
      </div>
    </div>

    <div class="row g-3 mb-3">
      <div class="col-6 col-xl-3">
        <a class="kpi t-orange" routerLink="/admin/ordini">
          <div class="top"><div class="label">Ordini in attesa</div><span class="ico"><lucide-icon name="package" [size]="18"></lucide-icon></span></div>
          <div class="val">{{ eng('orders_pending') }}</div>
        </a>
      </div>
      <div class="col-6 col-xl-3">
        <a class="kpi t-violet" routerLink="/admin/messaggi">
          <div class="top"><div class="label">Messaggi nuovi</div><span class="ico"><lucide-icon name="message-circle" [size]="18"></lucide-icon></span></div>
          <div class="val">{{ eng('messages_new') }}</div>
        </a>
      </div>
      <div class="col-6 col-xl-3">
        <div class="kpi t-emerald">
          <div class="top"><div class="label">Follower</div><span class="ico"><lucide-icon name="users" [size]="18"></lucide-icon></span></div>
          <div class="val">{{ eng('followers') }}</div>
        </div>
      </div>
      <div class="col-6 col-xl-3">
        <a class="kpi t-slate" routerLink="/admin/prenotazioni">
          <div class="top"><div class="label">Prenotazioni</div><span class="ico"><lucide-icon name="calendar" [size]="18"></lucide-icon></span></div>
          <div class="val">{{ eng('bookings_upcoming') }}</div>
        </a>
      </div>
    </div>

    <div class="row g-3">
      <div class="col-lg-8">
        <div class="panel">
          <div class="body">
            <div class="hd">
              <h2>Andamento ultimi 30 giorni</h2>
              <a routerLink="/admin/mie-statistiche">Dettagli</a>
            </div>
            <ins-chart *ngIf="series" [labels]="series.labels" [datasets]="series.datasets"></ins-chart>
            <ins-empty *ngIf="!series" icon="chart-line" title="Nessun dato nel periodo" text="I grafici si popolano con le visite alla scheda pubblica."></ins-empty>
          </div>
        </div>
      </div>
      <div class="col-lg-4">
        <div class="panel mb-3">
          <div class="body">
            <div class="hd"><h2>Completezza scheda</h2></div>
            <div class="complete-ring" [style.--p]="d.completion?.percent || 0"><span>{{ d.completion?.percent || 0 }}%</span></div>
            <div class="check-row" *ngFor="let c of checks">
              <lucide-icon [name]="c.ok ? 'circle-check' : 'circle-alert'" [size]="15" [class.text-success]="c.ok" [class.text-warning]="!c.ok"></lucide-icon>
              <a *ngIf="!needsPlan" [routerLink]="c.link" [queryParams]="c.query || null">{{ c.label }}</a>
              <span *ngIf="needsPlan" class="text-muted">{{ c.label }}</span>
            </div>
          </div>
        </div>
        <div class="panel">
          <div class="body">
            <div class="hd"><h2>Utilizzo del piano</h2></div>
            <div class="usage-row"><span>Foto</span><span>{{ mediaUsed }} / {{ mediaLimit }}</span></div>
            <div class="usage-row"><span>{{ catalogKindLabel }}</span><span>{{ catalogUsed }} / {{ catalogLimit }}</span></div>
            <div class="usage-row"><span>Sedi</span><span>{{ locationsUsed }} / {{ locationsLimit }}</span></div>
            <div class="usage-row"><span>Recensioni in attesa</span><span>{{ d.pending_reviews || 0 }}</span></div>
          </div>
        </div>
      </div>
    </div>

    <div class="plans-block" *ngIf="needsPlan">
      <div class="d-flex flex-wrap justify-content-between align-items-end gap-2 mb-3">
        <div>
          <h2 class="empty-plans-title" style="font-size:1.35rem">Scegli un piano</h2>
          <div class="text-muted fs-7">Stessi piani di <a routerLink="/prezzi">Piani e prezzi</a>. Dopo il pagamento la scheda diventa modificabile.</div>
        </div>
        <div class="interval-toggle">
          <button type="button" [class.active]="interval==='month'" (click)="interval='month'">Mensile</button>
          <button type="button" [class.active]="interval==='year'" (click)="interval='year'">Annuale</button>
        </div>
      </div>
      <ng-container *ngTemplateOutlet="plansTpl"></ng-container>
    </div>
  </ng-container>

  <ng-template #plansTpl>
    <div class="row g-3" *ngIf="plans.length">
      <div class="col-md-6 col-xl-3" *ngFor="let p of plans">
        <div class="plan" [class.hl]="!!p.highlight_label">
          <div class="card-body">
            <div class="d-flex justify-content-between align-items-start gap-2 mb-1">
              <h3 class="plan-name">{{ p.name }}</h3>
              <span *ngIf="p.highlight_label" class="plan-badge">{{ p.highlight_label }}</span>
            </div>
            <div class="price">{{ planPriceCents(p) | euro:2 }}<span class="unit">/{{ interval === 'year' ? 'anno' : 'mese' }}</span></div>
            <p class="text-muted fs-7 mb-2">{{ p.description }}</p>
            <ul class="feat-list">
              <li *ngFor="let f of p._vis">
                <span class="ic" [class.on]="featOn(f)" [class.off]="!featOn(f)">
                  <lucide-icon [name]="featOn(f) ? 'check' : 'x'" [size]="13"></lucide-icon>
                </span>
                <span>{{ featLabel(f) }}</span>
              </li>
            </ul>
            <button class="btn w-100" [class.btn-accent]="!!p.highlight_label" [class.btn-outline-primary]="!p.highlight_label" (click)="choosePlan(p)" [disabled]="busy || (p.code === 'FREE' && hasBusiness && needsPlan)">
              {{ planCta(p) }}
            </button>
          </div>
        </div>
      </div>
    </div>
    <ins-spinner *ngIf="!plans.length && needsPlan"></ins-spinner>
  </ng-template>`,
})
export class AreaDashboardComponent implements OnInit {
  d: any; error = ''; series: any = null; busy = false; loading = true; subBusy = false;
  needsPlan = false; hasBusiness = false; plans: any[] = [];
  checks: any[] = []; interval: 'month' | 'year' = 'month';
  constructor(private api: ApiService, public auth: AuthService, private toast: ToastService, private router: Router) {}

  get statusLabel() {
    return ({ draft: 'Bozza', pending_review: 'In revisione', published: 'Pubblicata', suspended: 'Sospesa', rejected: 'Da correggere' } as any)[this.d?.business?.status] || this.d?.business?.status || '';
  }
  get cancelPending(): boolean {
    const sub = this.d?.entitlements?.subscription;
    return !!sub?.cancel_at_period_end && ['active', 'trialing', 'past_due'].includes(sub?.status);
  }
  get contacts() { return this.d?.stats?.contacts ?? 0; }
  get conversion() { return this.d?.stats?.conversion_rate ?? 0; }
  get mediaUsed() { return this.d?.media_usage?.images?.used ?? 0; }
  get mediaLimit() { return this.lim(this.d?.media_usage?.images?.limit); }
  get catalogUsed() { return this.d?.catalog_usage?.used ?? 0; }
  get catalogLimit() { return this.lim(this.d?.catalog_usage?.limit); }
  get locationsUsed() { return this.d?.locations_usage?.used ?? 0; }
  get locationsLimit() { return this.lim(this.d?.locations_usage?.limit); }

  get hasCatalog(): boolean {
    return !!this.auth.business$.value?.online_sales;
  }
  get catalogKindLabel(): string {
    const kind = this.auth.business$.value?.catalog_kind;
    if (kind === 'products') { return 'Prodotti'; }
    if (kind === 'services') { return 'Servizi'; }
    return 'Catalogo';
  }
  get catalogIcon(): string {
    return this.auth.business$.value?.catalog_kind === 'products' ? 'package' : 'briefcase';
  }

  eng(k: string) { return this.d?.engagement?.[k] ?? 0; }
  lim(v: any) { return (v === -1 || v === 0 || v == null) ? 'illimitati' : v; }
  statTotal(k: string) { return this.d?.stats?.totals?.[k] ?? 0; }
  delta(k: string): number | null {
    if (!this.d?.stats?.totals) { return null; }
    const c = this.d.stats.totals[k], p = this.d.stats.previous?.[k];
    return p ? Math.round((c - p) / p * 100) : null;
  }

  resumeSubscription() {
    if (this.subBusy) { return; }
    this.subBusy = true;
    this.api.post('/subscription/resume').subscribe({
      next: () => {
        this.subBusy = false;
        this.toast.ok('Disdetta annullata: il piano restera\' attivo al rinnovo');
        this.load();
      },
      error: e => { this.subBusy = false; this.toast.error(apiError(e)); },
    });
  }

  ngOnInit() {
    this.hasBusiness = !!(this.auth.user?.businesses?.length);
    if (!this.hasBusiness) {
      this.needsPlan = true;
      this.loadPlans();
      this.loading = false;
      return;
    }
    this.api.get<any>('/subscription/current').subscribe({
      next: s => {
        this.needsPlan = !s.subscription || !['active', 'trialing', 'past_due'].includes(s.subscription.status) || s.plan?.code === 'FREE';
        this.auth.setSubscriptionApproved(!this.needsPlan);
        if (this.needsPlan) { this.loadPlans(); }
        this.load();
      },
      error: () => {
        this.needsPlan = true;
        this.auth.setSubscriptionApproved(false);
        this.loadPlans();
        this.load();
      },
    });
  }

  private loadPlans() {
    this.api.get<any[]>('/subscription/plans').subscribe({
      next: p => this.plans = (p || []).filter((x: any) => x.code !== 'FREE').map((x: any) => ({ ...x, _vis: this.visible(x) })),
      error: e => { if (!this.d) { this.error = apiError(e); } },
    });
  }

  visible(p: any) { return (p.features || []).filter((f: any) => f.type !== 'enum' || f.value); }
  featOn(f: any) { return f.type === 'boolean' ? !!f.value : f.type === 'limit' ? f.value !== 0 : !!(f.value && f.value !== 'none'); }
  featLabel(f: any) {
    if (f.type === 'limit') { return f.name + ': ' + ((f.value === 0 || f.value === -1) ? 'illimitati' : f.value); }
    if (f.type === 'enum') { return f.name + ': ' + f.value; }
    return f.name;
  }
  planPriceCents(p: any) { return (p.prices || []).find((x: any) => x.interval === this.interval)?.amount_cents ?? 0; }
  planCta(p: any) {
    if (p.code === 'FREE' && this.hasBusiness && this.needsPlan) { return 'Piano attuale'; }
    if (!this.hasBusiness) { return p.code === 'FREE' ? 'Inizia gratis' : 'Scegli ' + p.name; }
    return p.code === 'FREE' ? 'Piano Free' : 'Scegli ' + p.name;
  }
  choosePlan(p: any) {
    if (p.code === 'FREE' && this.hasBusiness && this.needsPlan) {
      this.toast.info('Per attivare la scheda scegli un piano a pagamento.');
      return;
    }
    if (this.hasBusiness) {
      this.router.navigate(['/admin/abbonamento'], { queryParams: { plan: p.code, interval: this.interval } });
    } else {
      this.busy = true;
      this.api.post<any>('/businesses/onboarding-shell').subscribe({
        next: () => this.auth.refresh().subscribe({
          next: () => {
            this.busy = false;
            this.router.navigate(['/admin/abbonamento'], { queryParams: { plan: p.code, interval: this.interval } });
          },
          error: e => { this.busy = false; this.toast.error(apiError(e)); },
        }),
        error: e => { this.busy = false; this.toast.error(apiError(e)); },
      });
    }
  }

  private buildChecks() {
    const checks = this.d?.completion?.checks || {};
    const gal = { tab: 'gallery' };
    const L: Record<string, { label: string; link: string; query?: any }> = {
      short_description: { label: 'Descrizione breve', link: '/admin/scheda' },
      description: { label: 'Descrizione completa', link: '/admin/scheda' },
      logo: { label: 'Logo', link: '/admin/scheda', query: gal },
      cover: { label: 'Immagine di copertina', link: '/admin/scheda', query: gal },
      contacts: { label: 'Contatti', link: '/admin/scheda' },
      opening_hours: { label: 'Orari', link: '/admin/scheda' },
      gallery: { label: 'Galleria foto', link: '/admin/scheda', query: gal },
      services: { label: this.catalogKindLabel, link: '/admin/catalogo' },
    };
    return Object.entries(checks).map(([k, v]) => ({
      ok: !!v,
      label: L[k]?.label || k,
      link: L[k]?.link || '/admin',
      query: L[k]?.query || null,
    }));
  }

  load() {
    this.loading = true;
    this.api.get<any>('/business/dashboard').subscribe({
      next: d => {
        this.d = d;
        this.checks = this.buildChecks();
        this.loading = false;
        this.error = '';
        this.loadSeries();
      },
      error: e => { this.loading = false; this.error = apiError(e); },
    });
  }

  private loadSeries() {
    this.api.get<any>('/business/statistics/timeseries', { days: 30 }).subscribe({
      next: t => {
        if (!t?.labels?.length) { this.series = null; return; }
        const names: any = { listing_views: 'Visite scheda', website_views: 'Visite sito', phone_clicks: 'Chiamate', unique_visitors: 'Visitatori unici' };
        const keys = Object.keys(t.series || {});
        this.series = {
          labels: t.labels.map((l: string) => l.slice(8, 10) + '/' + l.slice(5, 7)),
          datasets: keys.map((k, i) => ({
            label: names[k] || k, data: t.series[k],
            borderColor: COLORS[i % COLORS.length], backgroundColor: COLORS[i % COLORS.length] + '22',
            fill: i === 0, tension: .35, pointRadius: 0,
          })),
        };
      },
      error: () => {
        const labels = Array.from({ length: 14 }, (_, i) => {
          const d = new Date(); d.setDate(d.getDate() - (13 - i));
          return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0');
        });
        this.series = {
          labels,
          datasets: [{
            label: 'Visite scheda', data: labels.map(() => 0),
            borderColor: COLORS[0], backgroundColor: COLORS[0] + '22',
            fill: true, tension: .35, pointRadius: 0,
          }],
        };
      },
    });
  }

  submit() {
    this.busy = true;
    this.api.put('/business/publication', { action: 'submit' }).subscribe({
      next: () => { this.toast.ok('Scheda inviata'); this.busy = false; this.load(); },
      error: e => { this.toast.error(apiError(e)); this.busy = false; },
    });
  }
}
