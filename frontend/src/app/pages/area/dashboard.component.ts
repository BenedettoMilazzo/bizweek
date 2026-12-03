import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { ToastService } from '../../core/toast.service';
import { ChartComponent, COLORS } from './chart.component';

@Component({
  selector: 'ins-area-dashboard', standalone: true, imports: [...COMMON, ...SHARED, ChartComponent],
  styles: [`
    .dash-head {
      display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start;
      gap: 1rem; margin-bottom: 1.5rem;
    }
    .dash-head .page-title {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-weight: 800; letter-spacing: -.03em; font-size: 1.65rem;
      color: var(--brand-night, #0E1A33); margin: 0 0 .35rem;
    }
    .dash-meta { color: #64748B; font-size: .9rem; display: flex; flex-wrap: wrap; gap: .45rem; align-items: center; }
    .dash-actions { display: flex; flex-wrap: wrap; gap: .5rem; }
    .dash-card {
      background: #fff; border: 1px solid #E2E8F0; border-radius: 1.2rem;
      box-shadow: 0 10px 28px rgba(15,23,42,.05); height: 100%;
      transition: transform .18s ease, box-shadow .18s ease;
    }
    .dash-card:hover { transform: translateY(-2px); box-shadow: 0 14px 32px rgba(15,23,42,.08); }
    .dash-card .card-body { padding: 1.25rem 1.3rem; }
    .dash-card .section-title {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-size: 1rem; font-weight: 800; letter-spacing: -.02em;
      margin: 0 0 1rem; color: var(--brand-night, #0E1A33);
    }
    .check-row {
      display: flex; align-items: center; gap: .45rem;
      padding: .4rem 0; font-size: .86rem; border-bottom: 1px solid #F1F5F9;
    }
    .check-row:last-child { border-bottom: 0; }
    .check-row a { text-decoration: none; }
    .check-row a:hover { color: var(--brand-primary, #2D46E6) !important; }
    .usage-row {
      display: flex; justify-content: space-between; align-items: center;
      padding: .45rem 0; font-size: .86rem; border-bottom: 1px solid #F1F5F9;
    }
    .usage-row:last-child { border-bottom: 0; }
    .usage-row span:last-child { font-weight: 700; color: var(--brand-night, #0E1A33); }
    .progress {
      height: 10px; border-radius: 999px; background: #F1F5F9; overflow: hidden;
    }
    .progress-bar {
      border-radius: 999px;
      background: linear-gradient(90deg, #10B981, #34D399);
    }
    .pct { font-size: .85rem; font-weight: 700; color: #059669; }
    .welcome-strip {
      background:
        linear-gradient(120deg, rgba(45,70,230,.08), rgba(255,106,61,.06));
      border: 1px solid #E2E8F0; border-radius: 1.2rem;
      padding: 1rem 1.2rem; margin-bottom: 1.25rem;
      display: flex; flex-wrap: wrap; gap: .75rem; align-items: center; justify-content: space-between;
    }
    .welcome-strip p { margin: 0; color: #475569; font-size: .9rem; }
  `],
  template: `
  <ins-spinner *ngIf="!d && !ownerMode && !error"></ins-spinner>
  <div class="alert alert-danger" *ngIf="error">{{ error }}</div>
  <ng-container *ngIf="ownerMode">
    <div class="dash-head"><div><h1 class="page-title">Ciao {{ (auth.user$ | async)?.first_name }}</h1><div class="dash-meta">Configura il tuo piano e avvia la tua presenza su BizWeek.</div></div></div>
    <div class="welcome-strip"><p>Scegli un piano per iniziare. Dopo la selezione completerai i dati minimi dell’attività e verrai portato al checkout.</p><span class="pct">Primo passo</span></div>
    <div class="row g-3">
      <div class="col-md-6 col-xl-3" *ngFor="let p of plans"><div class="dash-card"><div class="card-body d-flex flex-column">
        <h2 class="section-title">{{ p.name }}</h2><p class="text-muted fs-7">{{ p.description }}</p>
        <div class="h3 mb-3" *ngIf="price(p) !== null">{{ price(p) | euro }}<span class="fs-7 text-muted">/mese + IVA</span></div>
        <ul class="list-unstyled fs-7 flex-grow-1"><li *ngFor="let f of (p.features || []).slice(0, 5)"><lucide-icon name="check" [size]="14" class="text-success"></lucide-icon> {{ f.name }}</li></ul>
        <button class="btn btn-accent mt-2" (click)="choosePlan(p)">{{ p.code === 'FREE' ? 'Inizia gratis' : 'Scegli piano' }}</button>
      </div></div></div>
    </div>
  </ng-container>
  <ng-container *ngIf="d && !ownerMode">
    <div class="dash-head">
      <div>
        <h1 class="page-title">Ciao {{ (auth.user$ | async)?.first_name }}</h1>
        <div class="dash-meta">
          <span>{{ d.business.name }}</span>
          <span class="badge" [ngClass]="statusClass">{{ statusLabel }}</span>
          <span class="badge badge-plan" [ngClass]="d.entitlements.plan.code">{{ d.entitlements.plan.name }}</span>
        </div>
      </div>
      <div class="dash-actions">
        <a *ngIf="d.business.status === 'published'" class="btn btn-outline-secondary btn-sm" [routerLink]="['/attivita', d.business.slug]" target="_blank">
          <lucide-icon name="external-link" [size]="15"></lucide-icon> Vedi scheda
        </a>
        <button *ngIf="d.business.status === 'draft' || d.business.status === 'rejected'" class="btn btn-accent btn-sm" (click)="submit()" [disabled]="busy">
          <lucide-icon name="send" [size]="15"></lucide-icon> Invia per la pubblicazione
        </button>
      </div>
    </div>

    <div class="alert alert-warning" *ngIf="d.business.status_reason">{{ d.business.status_reason }}</div>

    <div class="welcome-strip" *ngIf="d.completion?.percent < 100">
      <p>Completa la scheda per farti trovare piu' facilmente dai clienti.</p>
      <span class="pct">{{ d.completion.percent }}% pronta</span>
    </div>

    <div class="row g-3 mb-3" *ngIf="d.stats">
      <div class="col-6 col-xl-3" insReveal="up" [revealDelay]="0"><ins-stat label="Visite scheda (30gg)" icon="eye" [value]="d.stats.totals.listing_views" [delta]="delta('listing_views')"></ins-stat></div>
      <div class="col-6 col-xl-3" insReveal="up" [revealDelay]="60"><ins-stat label="Visite sito (30gg)" icon="globe" [value]="d.stats.totals.website_views" [delta]="delta('website_views')"></ins-stat></div>
      <div class="col-6 col-xl-3" insReveal="up" [revealDelay]="120"><ins-stat label="Contatti generati" icon="phone" [value]="d.stats.contacts"></ins-stat></div>
      <div class="col-6 col-xl-3" insReveal="up" [revealDelay]="180"><ins-stat label="Tasso di contatto" icon="chart-line" [value]="d.stats.conversion_rate + '%'"></ins-stat></div>
    </div>

    <div class="alert alert-info d-flex flex-wrap justify-content-between align-items-center gap-2" *ngIf="!d.stats">
      <span>Le statistiche sono incluse dal piano Business.</span>
      <a routerLink="/area/abbonamento" class="btn btn-sm btn-primary">Vedi piani</a>
    </div>

    <div class="row g-3">
      <div class="col-lg-8" insReveal>
        <div class="dash-card">
          <div class="card-body">
            <h2 class="section-title">Andamento ultimi 30 giorni</h2>
            <ins-chart *ngIf="series" [labels]="series.labels" [datasets]="series.datasets"></ins-chart>
            <ins-empty *ngIf="!series" icon="chart-line" title="Statistiche non disponibili con il piano attuale"></ins-empty>
          </div>
        </div>
      </div>
      <div class="col-lg-4">
        <div class="dash-card mb-3" insReveal="right">
          <div class="card-body">
            <h2 class="section-title">Completezza scheda</h2>
            <div class="progress mb-2"><div class="progress-bar" [style.width.%]="d.completion.percent"></div></div>
            <div class="pct mb-3">{{ d.completion.percent }}% completata</div>
            <div class="check-row" *ngFor="let c of checks">
              <lucide-icon [name]="c.ok ? 'circle-check' : 'circle-alert'" [size]="15" [class.text-success]="c.ok" [class.text-warning]="!c.ok"></lucide-icon>
              <a [routerLink]="c.link" class="text-reset">{{ c.label }}</a>
            </div>
          </div>
        </div>
        <div class="dash-card" insReveal="right" [revealDelay]="80">
          <div class="card-body">
            <h2 class="section-title">Utilizzo del piano</h2>
            <div class="usage-row"><span>Foto</span><span>{{ d.media_usage.images.used }} / {{ lim(d.media_usage.images.limit) }}</span></div>
            <div class="usage-row"><span>Servizi e prodotti</span><span>{{ d.catalog_usage.used }} / {{ lim(d.catalog_usage.limit) }}</span></div>
            <div class="usage-row"><span>Sedi</span><span>{{ d.locations_usage.used }} / {{ lim(d.locations_usage.limit) }}</span></div>
            <div class="usage-row"><span>Recensioni in attesa</span><a routerLink="/area/recensioni">{{ d.pending_reviews }}</a></div>
          </div>
        </div>
      </div>
    </div>
  </ng-container>`,
})
export class AreaDashboardComponent implements OnInit {
  d: any; error = ''; series: any; busy = false; ownerMode = false; plans: any[] = [];
  constructor(private api: ApiService, public auth: AuthService, private toast: ToastService, private router: Router) {}
  get statusLabel() { return ({ draft: 'Bozza', pending_review: 'In revisione', published: 'Pubblicata', suspended: 'Sospesa', rejected: 'Da correggere' } as any)[this.d.business.status]; }
  get statusClass() { return ({ published: 'text-bg-success', pending_review: 'text-bg-warning', suspended: 'text-bg-danger', rejected: 'text-bg-danger' } as any)[this.d.business.status] || 'text-bg-secondary'; }
  checks: any[] = [];
  private buildChecks() {
    const L: any = { short_description: ['Descrizione breve', '/area/scheda'], description: ['Descrizione completa', '/area/scheda'], logo: ['Logo', '/area/media'], cover: ['Immagine di copertina', '/area/media'], contacts: ['Contatti', '/area/contatti-orari'], opening_hours: ['Orari', '/area/contatti-orari'], gallery: ['Galleria foto', '/area/media'], services: ['Servizi o prodotti', '/area/catalogo'] };
    return Object.entries(this.d.completion.checks).map(([k, v]) => ({ ok: v, label: L[k]?.[0] || k, link: L[k]?.[1] || '/area' }));
  }
  lim(v: number) { return (v === -1 || v === 0) ? 'illimitati' : v; }
  delta(k: string) { const c = this.d.stats.totals[k], p = this.d.stats.previous?.[k]; return p ? Math.round((c - p) / p * 100) : null; }
  ngOnInit() {
    this.ownerMode = !(this.auth.user?.businesses?.length);
    if (this.ownerMode) { this.api.get<any[]>('/subscription/plans').subscribe({ next: p => this.plans = p, error: e => this.error = apiError(e) }); return; }
    this.load();
  }
  price(p: any): number | null {
    const price = (p.prices || []).find((x: any) => x.interval === 'month');
    return price ? Number(price.amount_cents || 0) / 100 : null;
  }
  choosePlan(p: any) { this.router.navigate(['/area/nuova-attivita'], { queryParams: { plan: p.code, interval: 'month' } }); }
  load() {
    this.api.get<any>('/business/dashboard').subscribe({
      next: d => {
        this.d = d; this.checks = this.buildChecks();
        if (d.stats) {
          this.api.get<any>('/business/statistics/timeseries', { days: 30 }).subscribe(t => {
            const names: any = { listing_views: 'Visite scheda', website_views: 'Visite sito', phone_clicks: 'Chiamate', unique_visitors: 'Visitatori unici' };
            this.series = { labels: t.labels.map((l: string) => l.slice(8, 10) + '/' + l.slice(5, 7)), datasets: Object.keys(t.series).map((k, i) => ({ label: names[k] || k, data: t.series[k], borderColor: COLORS[i], backgroundColor: COLORS[i] + '22', fill: i === 0, tension: .35, pointRadius: 0 })) };
          });
        }
      },
      error: e => this.error = apiError(e),
    });
  }
  submit() { this.busy = true; this.api.put('/business/publication', { action: 'submit' }).subscribe({ next: () => { this.toast.ok('Scheda inviata'); this.busy = false; this.load(); }, error: e => { this.toast.error(apiError(e)); this.busy = false; } }); }
}
