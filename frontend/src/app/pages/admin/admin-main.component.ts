import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError, fieldErrors } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';
import { ConfirmService } from '../../core/confirm.service';
import { SiteSettings } from '../../core/site-settings.service';
import { AuthService } from '../../core/auth.service';
import { ChartComponent, COLORS } from '../area/chart.component';
import { downloadProductTemplate, exportProducts, parseCatalogFile } from '../../shared/catalog-import.util';

@Component({
  selector: 'ins-admin-dashboard', standalone: true, imports: [...COMMON, ...SHARED, ChartComponent],
  styles: [`
    .page-hero .btn {
      display: inline-flex; align-items: center; gap: .4rem;
      white-space: nowrap;
    }
    .page-hero .btn lucide-icon, .page-hero .btn svg {
      flex-shrink: 0; display: block;
    }
    .alert-chip {
      display: inline-flex; align-items: center; gap: .4rem; border-radius: 999px; padding: .4rem .85rem;
      font-size: .82rem; font-weight: 600; text-decoration: none; border: 1px solid transparent;
    }
    .alert-chip.warn { background: #FFFBEB; color: #B45309; border-color: #FDE68A; }
    .alert-chip.danger { background: #FEF2F2; color: #B91C1C; border-color: #FECACA; }
    .alert-chip.info { background: #EFF6FF; color: #1D4ED8; border-color: #BFDBFE; }
    .panel-card {
      border-radius: 1.2rem; border: 1px solid rgba(226,232,240,.95);
      box-shadow: 0 8px 24px rgba(15,23,42,.05); background: #fff;
    }
    .panel-card .card-body { padding: 1.2rem 1.3rem; }
    .panel-card .section-title {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-size: 1rem; font-weight: 800; letter-spacing: -.02em;
      color: var(--brand-night, #0E1A33); margin: 0 0 .85rem;
    }
    .funnel-row { display: flex; align-items: center; gap: .75rem; margin-bottom: .55rem; }
    .funnel-bar { height: .55rem; border-radius: 999px; background: #EEF2FF; flex: 1; overflow: hidden; }
    .funnel-bar > span { display: block; height: 100%; border-radius: 999px; }
    .status-pill {
      font-size: .72rem; font-weight: 700; text-transform: uppercase; letter-spacing: .04em;
      padding: .2rem .5rem; border-radius: 999px; background: #F1F5F9; color: #475569; flex-shrink: 0;
    }
    .status-pill.published { background: #ECFDF5; color: #047857; }
    .status-pill.pending_review { background: #FFFBEB; color: #B45309; }
    .status-pill.draft { background: #F1F5F9; color: #64748B; }
    .status-pill.suspended { background: #FEF2F2; color: #B91C1C; }
    .status-pill.rejected { background: #FFF1F2; color: #BE123C; }
    .list-row {
      display: flex; justify-content: space-between; gap: .75rem; align-items: center;
      padding: .65rem 0; border-bottom: 1px solid #F1F5F9; text-decoration: none; color: inherit;
    }
    .list-row:last-child { border-bottom: 0; }
    .list-row:hover { background: #F8FAFC; margin: 0 -.5rem; padding-left: .5rem; padding-right: .5rem; border-radius: .65rem; }
    .stat-link { display: block; height: 100%; text-decoration: none; color: inherit; }
    .stat-link:hover { text-decoration: none; color: inherit; }
    .meta-strip {
      display: flex; flex-wrap: wrap; gap: .35rem .85rem; font-size: .78rem; color: #64748B;
      margin-top: .85rem; padding-top: .75rem; border-top: 1px solid #F1F5F9;
    }
    html[data-panel-theme='dark'] .panel-card {
      background: #111827; border-color: #1F2937; box-shadow: none;
    }
    html[data-panel-theme='dark'] .panel-card .section-title { color: #F8FAFC; }
    html[data-panel-theme='dark'] .list-row { border-bottom-color: #1F2937; }
    html[data-panel-theme='dark'] .list-row:hover { background: #0F172A; }
    html[data-panel-theme='dark'] .funnel-bar { background: #1E293B; }
    html[data-panel-theme='dark'] .meta-strip { border-top-color: #1F2937; color: #94A3B8; }
  `],
  template: `
  <ins-spinner *ngIf="hasDashboard && !d"></ins-spinner>
  <div class="alert alert-warning" *ngIf="!hasDashboard">
    Non hai il permesso per visualizzare la Dashboard. Usa una delle sezioni abilitate nel menu laterale.
  </div>
  <ng-container *ngIf="d">
    <div class="page-hero d-flex flex-wrap justify-content-between align-items-end gap-2">
      <div>
        <div class="text-uppercase fw-bold opacity-75 fs-8 mb-1" style="letter-spacing:.08em">Piattaforma</div>
        <h1 class="h3 mb-1">Dashboard</h1>
        <p class="mb-0 opacity-75 fs-7">{{ siteName }} · {{ today | date:'EEEE d MMMM y':'':'it' }} · Panoramica operativa</p>
      </div>
      <div class="d-flex flex-wrap gap-2">
        <a class="btn btn-sm btn-outline-light" routerLink="/admin/moderazione/recensioni">
          <lucide-icon name="flag" [size]="14"></lucide-icon> Moderazione
        </a>
        <a class="btn btn-sm btn-outline-light" routerLink="/admin/attivita">
          <lucide-icon name="building-2" [size]="14"></lucide-icon> Attivita'
        </a>
        <a class="btn btn-sm btn-outline-light" routerLink="/admin/utenti">
          <lucide-icon name="users" [size]="14"></lucide-icon> Utenti
        </a>
      </div>
    </div>

    <div class="d-flex flex-wrap gap-2 mb-3" *ngIf="d.alerts?.length">
      <a *ngFor="let a of d.alerts" class="alert-chip" [ngClass]="a.level" [routerLink]="a.link || null">
        <lucide-icon [name]="a.level === 'danger' ? 'triangle-alert' : (a.level === 'warn' ? 'clock' : 'info')" [size]="14"></lucide-icon>
        {{ a.text }}
      </a>
    </div>

    <div class="row g-3 mb-3">
      <div class="col-6 col-xl-3"><ins-stat label="MRR" icon="euro" tone="accent" [value]="d.totals.mrr_cents | euro"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="ARR" icon="chart-line" tone="success" [value]="d.totals.arr_cents | euro"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Utenti" icon="users" [value]="d.totals.users" [delta]="deltaUsers"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Attivita' pubblicate" icon="badge-check" tone="success" [value]="d.totals.published"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Siti pubblicati" icon="globe" [value]="d.totals.websites_published"></ins-stat></div>
      <div class="col-6 col-xl-3"><a routerLink="/admin/attivita" class="stat-link"><ins-stat label="In revisione" icon="clock" tone="warn" [value]="d.totals.pending_review"></ins-stat></a></div>
      <div class="col-6 col-xl-3"><ins-stat label="Attivita' totali" icon="store" [value]="d.totals.businesses" [delta]="deltaBusinesses"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Abbonamenti attivi" icon="crown" tone="accent" [value]="d.totals.active_subscriptions"></ins-stat></div>
    </div>

    <div class="row g-3 mb-3">
      <div class="col-lg-4"><div class="card panel-card h-100"><div class="card-body">
        <h2 class="section-title">Nuove registrazioni (30g)</h2>
        <ins-chart type="bar" [labels]="signLabels" [datasets]="signData" [height]="240"></ins-chart>
      </div></div></div>
      <div class="col-lg-4"><div class="card panel-card h-100"><div class="card-body">
        <h2 class="section-title">Ricavi (12 mesi)</h2>
        <ins-chart type="line" [labels]="revLabels" [datasets]="revData" [height]="240"></ins-chart>
      </div></div></div>
      <div class="col-lg-4"><div class="card panel-card h-100"><div class="card-body">
        <h2 class="section-title">Abbonamenti per piano</h2>
        <ins-chart type="doughnut" [labels]="planLabels" [datasets]="planData" [height]="240"></ins-chart>
      </div></div></div>
    </div>

    <div class="card panel-card mb-3"><div class="card-body">
      <h2 class="section-title mb-3">Funnel stati attivita'</h2>
      <div class="funnel-row" *ngFor="let f of funnelRows">
        <div style="width:7.5rem" class="fs-7 fw-semibold text-muted">{{ f.label }}</div>
        <div class="funnel-bar"><span [style.width.%]="f.pct" [style.background]="f.color"></span></div>
        <div class="fs-7 fw-bold" style="width:2.5rem;text-align:right">{{ f.count }}</div>
      </div>
    </div></div>

    <div class="row g-3 mb-3">
      <div class="col-lg-6"><div class="card panel-card h-100"><div class="card-body">
        <div class="d-flex justify-content-between align-items-center mb-2">
          <h2 class="section-title mb-0">Ultime attivita'</h2>
          <a routerLink="/admin/attivita" class="fs-7">Vedi tutte</a>
        </div>
        <a class="list-row" *ngFor="let b of d.recent_businesses" routerLink="/admin/attivita">
          <div class="min-w-0">
            <div class="fw-semibold text-truncate">{{ b.name }}</div>
            <div class="fs-8 text-muted">{{ b.city || '—' }} · {{ b.created_at | date:'d/M/y':'':'it' }}</div>
          </div>
          <span class="status-pill" [ngClass]="b.status">{{ statusLabel(b.status) }}</span>
        </a>
        <ins-empty *ngIf="!d.recent_businesses?.length" icon="store" title="Nessuna attivita'"></ins-empty>
      </div></div></div>
      <div class="col-lg-6"><div class="card panel-card h-100"><div class="card-body">
        <div class="d-flex justify-content-between align-items-center mb-2">
          <h2 class="section-title mb-0">Ultimi pagamenti</h2>
          <a routerLink="/admin/abbonamenti" class="fs-7">Abbonamenti</a>
        </div>
        <div class="list-row" *ngFor="let p of d.recent_payments">
          <div class="min-w-0">
            <div class="fw-semibold text-truncate">{{ p.business_name || '—' }}</div>
            <div class="fs-8 text-muted">{{ p.paid_at | date:'d/M/y HH:mm':'':'it' }}</div>
          </div>
          <div class="fw-bold text-success">{{ p.amount_cents | euro }}</div>
        </div>
        <ins-empty *ngIf="!d.recent_payments?.length" icon="receipt" title="Nessun pagamento"></ins-empty>
      </div></div></div>
    </div>

    <div class="card panel-card"><div class="card-body">
      <h2 class="section-title">Ricerche piu' frequenti</h2>
      <div class="d-flex justify-content-between border-bottom py-1 fs-7" *ngFor="let s of searches"><span>{{ s[0] }}</span><span class="fw-semibold">{{ s[1] }}</span></div>
      <ins-empty *ngIf="!searches.length" icon="search" title="Nessuna ricerca registrata"></ins-empty>
      <div class="meta-strip">
        <span>Ricerche senza risultati: <strong>{{ d.zero_result_searches }}</strong></span>
        <span>Media: <strong>{{ d.totals.media_count }}</strong></span>
        <span>Recensioni: <strong>{{ d.totals.reviews_total }}</strong></span>
        <span>Trial: <strong>{{ d.totals.trialing }}</strong></span>
        <span>Cancellati 30g: <strong>{{ d.totals.canceled_30d }}</strong></span>
      </div>
    </div></div>
  </ng-container>`,
})
export class AdminDashboardComponent implements OnInit {
  d: any;
  siteName = 'BizWeek';
  today = new Date();
  signLabels: string[] = []; signData: any[] = [];
  revLabels: string[] = []; revData: any[] = [];
  planLabels: string[] = []; planData: any[] = [];
  searches: any[] = [];
  hasDashboard = false;
  funnelRows: { key: string; label: string; count: number; pct: number; color: string }[] = [];
  deltaUsers: number | null = null;
  deltaBusinesses: number | null = null;

  private readonly statusMeta: Record<string, { label: string; color: string }> = {
    draft: { label: 'Bozza', color: '#94A3B8' },
    pending_review: { label: 'In revisione', color: '#F59E0B' },
    published: { label: 'Pubblicate', color: '#12B886' },
    suspended: { label: 'Sospese', color: '#EF4444' },
    rejected: { label: 'Respinte', color: '#BE123C' },
  };

  constructor(private api: ApiService, private toast: ToastService, settings: SiteSettings, auth: AuthService) {
    this.siteName = settings.get('site.name', 'BizWeek');
    this.hasDashboard = auth.can('admin.dashboard.view');
  }

  ngOnInit() {
    if (!this.hasDashboard) { return; }
    this.api.get<any>('/admin/dashboard').subscribe({
      next: d => {
        this.d = d;
        const days: string[] = [];
        for (let i = 29; i >= 0; i--) { const x = new Date(Date.now() - i * 864e5); days.push(x.toISOString().slice(0, 10)); }
        this.signLabels = days.map(x => x.slice(8, 10) + '/' + x.slice(5, 7));
        this.signData = [{ label: 'Registrazioni', data: days.map(x => d.signups_30d?.[x] || 0), backgroundColor: COLORS[0] }];

        const months: string[] = [];
        const now = new Date();
        for (let i = 11; i >= 0; i--) {
          const x = new Date(now.getFullYear(), now.getMonth() - i, 1);
          const y = x.getFullYear();
          const m = String(x.getMonth() + 1).padStart(2, '0');
          months.push(`${y}-${m}`);
        }
        this.revLabels = months.map(m => m.slice(5, 7) + '/' + m.slice(2, 4));
        this.revData = [{
          label: 'Ricavi (€)',
          data: months.map(m => Math.round(((d.revenue_12m?.[m] || 0) as number) / 100)),
          borderColor: COLORS[1], backgroundColor: 'rgba(255,106,61,.15)', fill: true, tension: .3,
        }];

        this.planLabels = Object.keys(d.subscriptions_by_plan || {});
        this.planData = [{ data: Object.values(d.subscriptions_by_plan || {}), backgroundColor: COLORS }];
        this.searches = Object.entries(d.top_searches || {});

        const funnel = d.funnel || {};
        const max = Math.max(1, ...Object.values(funnel).map((n: any) => Number(n) || 0));
        this.funnelRows = Object.keys(this.statusMeta).map(key => ({
          key,
          label: this.statusMeta[key].label,
          count: Number(funnel[key] || 0),
          pct: Math.round((Number(funnel[key] || 0) / max) * 100),
          color: this.statusMeta[key].color,
        }));

        this.deltaUsers = this.pctDelta(d.totals?.new_users_30d, d.growth?.users_prev_30d);
        this.deltaBusinesses = this.pctDelta(d.totals?.new_businesses_30d, d.growth?.businesses_prev_30d);
      },
      error: e => this.toast.error(apiError(e)),
    });
  }

  statusLabel(s: string): string { return this.statusMeta[s]?.label || s; }

  private pctDelta(cur?: number, prev?: number): number | null {
    if (cur === undefined || prev === undefined) { return null; }
    if (!prev) { return cur > 0 ? 100 : 0; }
    return Math.round(((cur - prev) / prev) * 100);
  }
}

@Component({
  selector: 'ins-admin-businesses', standalone: true, imports: [...COMMON, ...SHARED, FormsModule],
  styles: [`
    /* Tab scheda: stile primario in styles.scss (.ins-modal .sheet-tabs) per non dipendere dal lazy chunk */
    .sheet-tabs { display: flex; flex-wrap: wrap; gap: .35rem; margin-bottom: .85rem; list-style: none; padding: 0; }
    .sheet-tabs .nav-link {
      border: 1px solid #E2E8F0; background: #fff; border-radius: 999px; padding: .32rem .78rem;
      font-size: .78rem; font-weight: 650; color: #475569;
    }
    .sheet-tabs .nav-link.active { background: linear-gradient(135deg,#6366F1,#4F46E5); color: #fff; border-color: transparent; }
    .biz-modal-meta { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; margin-top: .35rem; }
    .sheet-card {
      background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: .95rem;
      padding: .85rem 1rem; margin-bottom: .75rem;
    }
    .sheet-card > .section-title,
    .sheet-card > .sheet-card-head .section-title {
      font-size: .95rem; font-weight: 800; letter-spacing: -.015em; color: #0E1A33; margin: 0 0 .65rem;
    }
    .sheet-card-head {
      display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center;
      gap: .5rem; margin-bottom: .65rem;
    }
    .sheet-card-head .section-title { margin-bottom: 0; }
    .sheet-card .row { --bs-gutter-y: .65rem; }
    .prod-form {
      border: 1px solid #E2E8F0; border-radius: 1rem; padding: 1rem 1.1rem;
      background: linear-gradient(180deg, #fff 0%, #F8FAFC 100%);
      box-shadow: 0 8px 20px rgba(15, 23, 42, .05);
    }
    .prod-form .prod-form-head {
      display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start;
      gap: .5rem; margin-bottom: .85rem; padding-bottom: .7rem; border-bottom: 1px solid #E2E8F0;
    }
    .prod-form .prod-form-head .eyebrow {
      font-size: .68rem; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: #64748B; margin-bottom: .2rem;
    }
    .media-thumb {
      aspect-ratio: 4/3; border-radius: .85rem; overflow: hidden; background: #F1F5F9;
      border: 1px solid #E2E8F0; display: grid; place-items: center;
    }
    .media-thumb img { width: 100%; height: 100%; object-fit: cover; }
    .map-box { border: 1px solid #E2E8F0; border-radius: .85rem; padding: .85rem; background: #fff; }
    .owner-pick { position: relative; }
    .owner-pick .owner-selected {
      display: flex; align-items: center; justify-content: space-between; gap: .5rem;
      border: 1px solid #E2E8F0; border-radius: .75rem; padding: .55rem .75rem; background: #F8FAFC;
    }
    .owner-pick .owner-selected .meta { min-width: 0; }
    .owner-pick .owner-selected .name { font-weight: 650; color: #0F172A; }
    .owner-pick .owner-selected .email { font-size: .78rem; color: #64748B; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .owner-pick .list-group { max-height: 220px; overflow: auto; }
    .page-hero {
      background: linear-gradient(135deg, #0F172A 0%, #1E1B4B 55%, #312E81 100%);
      color: #fff; border-radius: 1.25rem; padding: 1.15rem 1.35rem; margin-bottom: 1rem;
      box-shadow: 0 14px 34px rgba(15,23,42,.16);
    }
    .brand-preview { border: 1px solid #E2E8F0; border-radius: 1rem; overflow: hidden; background: #fff; }
    .brand-preview .cover {
      height: 120px; background: #E2E8F0 center/cover no-repeat; position: relative;
    }
    .brand-preview .logo {
      width: 64px; height: 64px; border-radius: .9rem; border: 3px solid #fff;
      background: #F8FAFC center/cover no-repeat; position: absolute; left: 1rem; bottom: -28px;
      box-shadow: 0 8px 18px rgba(15,23,42,.12);
    }
    .brand-preview .body { padding: 2.1rem 1rem .85rem; }
    .pay-hint {
      background: #F8FAFC; border: 1px dashed #CBD5E1; border-radius: 1rem; padding: .85rem 1rem;
    }
    .gateway-tile {
      border-radius: 1.1rem; border: 1px solid #E2E8F0; padding: 1rem 1.05rem; height: 100%;
      background: linear-gradient(180deg,#fff,#F8FAFC); box-shadow: 0 6px 16px rgba(15,23,42,.04);
      transition: border-color .15s ease, box-shadow .15s ease;
    }
    .gateway-tile.on { border-color: rgba(79,70,229,.4); box-shadow: 0 10px 24px rgba(79,70,229,.12); }
    .gateway-tile .head { display: flex; align-items: center; gap: .55rem; margin-bottom: .35rem; }
    .feature-gate {
      border-radius: 1.15rem; border: 1px solid #E2E8F0; padding: 1.05rem 1.15rem;
      background: linear-gradient(135deg,#F8FAFC,#EEF2FF); display: flex; flex-wrap: wrap;
      justify-content: space-between; align-items: center; gap: .85rem;
    }
    .feature-gate.on { border-color: rgba(79,70,229,.35); background: linear-gradient(135deg,#EEF2FF,#F5F3FF); }
    .cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: .35rem; }
    .preview-shell { border-radius: 1rem; overflow: hidden; border: 1px solid #E2E8F0; background: #fff; box-shadow: 0 8px 20px rgba(15,23,42,.06); }
    .preview-google { padding: .95rem 1.05rem; }
    .preview-google .url { color: #188038; font-size: .75rem; word-break: break-all; }
    .preview-google .title { color: #1a0dab; font-size: 1.08rem; line-height: 1.3; margin: .2rem 0; }
    .preview-google .desc { color: #4d5156; font-size: .84rem; }
    .preview-og .cover, .preview-tw .cover {
      height: 132px; background: var(--ins-night, #0F172A) center/cover no-repeat;
    }
    .preview-og .body, .preview-tw .body { padding: .85rem 1rem; }
    .preview-og .domain { font-size: .7rem; text-transform: uppercase; letter-spacing: .06em; color: #64748B; }
    .preview-og .t, .preview-tw .t { font-weight: 700; font-size: .95rem; }
    .schema-box {
      background: #0F172A; color: #E2E8F0; border-radius: .85rem; padding: .85rem 1rem;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .72rem;
      white-space: pre-wrap; max-height: 220px; overflow: auto;
    }
    .seo-photo-grid { display: grid; grid-template-columns: 1.4fr .8fr; gap: .75rem; }
    .seo-photo-tile {
      border: 1px solid #E2E8F0; border-radius: .9rem; overflow: hidden; background: #F8FAFC; min-height: 110px;
      display: grid; place-items: center; position: relative;
    }
    .seo-photo-tile img { width: 100%; height: 100%; object-fit: cover; position: absolute; inset: 0; }
    .seo-photo-tile .ph { color: #94A3B8; font-size: .78rem; font-weight: 600; text-align: center; padding: .75rem; }
    .seo-photo-tile.logo { aspect-ratio: 1; }
    .seo-photo-tile.cover { min-height: 120px; }
    .cal-cell {
      min-height: 68px; border: 1px solid #E2E8F0; border-radius: .65rem; padding: .35rem;
      background: #fff; cursor: pointer; text-align: left;
    }
    .cal-cell.muted { opacity: .45; }
    .cal-cell.selected { border-color: #6366F1; box-shadow: 0 0 0 2px rgba(99,102,241,.2); }
    .cal-cell .day { font-size: .78rem; font-weight: 700; color: #334155; }
    .cal-dot {
      display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin: 1px; background: #6366F1;
    }
    .cal-dot.pending { background: #F59E0B; }
    .cal-dot.confirmed { background: #10B981; }
    .cal-dot.cancelled { background: #94A3B8; }
    .event-form {
      border: 1px solid #E2E8F0; border-radius: 1rem; padding: 1rem 1.1rem; background: #F8FAFC;
    }
    .prod-img-zone {
      border: 1.5px dashed #CBD5E1; border-radius: 1rem; background: #fff;
      padding: .85rem; text-align: center; transition: border-color .15s ease, background .15s ease;
    }
    .prod-img-zone.drag, .prod-img-zone:hover { border-color: #818CF8; background: #EEF2FF; }
    .prod-img-preview {
      width: 100%; max-height: 180px; object-fit: contain; border-radius: .85rem;
      background: #0F172A08; margin-bottom: .65rem;
    }
    .prod-thumb {
      width: 40px; height: 40px; border-radius: .55rem; object-fit: cover;
      border: 1px solid #E2E8F0; background: #F1F5F9; flex-shrink: 0;
    }
    .prod-thumb-ph {
      width: 40px; height: 40px; border-radius: .55rem; border: 1px dashed #CBD5E1;
      background: #F8FAFC; display: grid; place-items: center; color: #94A3B8; flex-shrink: 0;
    }
    .prod-toolbar { display: flex; flex-wrap: wrap; gap: .4rem; align-items: center; }
    .prod-export { position: relative; }
    .prod-export .menu {
      position: absolute; right: 0; top: calc(100% + 4px); z-index: 20;
      background: #fff; border: 1px solid #E2E8F0; border-radius: .75rem;
      box-shadow: 0 12px 28px rgba(15,23,42,.12); min-width: 180px; padding: .35rem;
    }
    .prod-export .menu button {
      display: flex; align-items: center; gap: .45rem; width: 100%;
      border: 0; background: transparent; padding: .45rem .65rem; border-radius: .55rem;
      font-size: .85rem; color: #334155; text-align: left;
    }
    .prod-export .menu button:hover { background: #F1F5F9; }
  `],
  template: `
  <div class="page-hero d-flex flex-wrap justify-content-between align-items-end gap-2">
    <div>
      <div class="text-uppercase fw-bold opacity-75 fs-8 mb-1" style="letter-spacing:.08em">Directory</div>
      <h1 class="h3 mb-1">Attivita'</h1>
      <p class="mb-0 opacity-75 fs-7">Modifica schede, media, moderazione e azioni massive.</p>
    </div>
    <div class="d-flex flex-wrap gap-2">
      <select class="form-select form-select-sm w-auto" [(ngModel)]="f.status" (change)="load(1)"><option value="">Tutti gli stati</option><option value="draft">Bozza</option><option value="pending_review">In revisione</option><option value="published">Pubblicate</option><option value="suspended">Sospese</option><option value="rejected">Respinte</option></select>
      <select class="form-select form-select-sm w-auto" [(ngModel)]="f.plan" (change)="load(1)"><option value="">Tutti i piani</option><option *ngFor="let p of ['FREE','BUSINESS','PREMIUM','PRO']">{{ p }}</option></select>
    </div>
  </div>
  <ins-datatable
    [columns]="dtCols"
    [rows]="items"
    title="Attivita"
    filename="attivita"
    [serverMeta]="meta"
    [loading]="loading"
    [deletable]="true"
    (pageChange)="load($event)"
    (searchChange)="f.q=$event; load(1)"
    (selectionChange)="onSel($event)"
    (deleteMany)="bulkRemove($event)">
    <div dtBulk class="d-flex flex-wrap gap-2 align-items-center">
      <select class="form-select form-select-sm w-auto" [(ngModel)]="bulkAction"><option value="publish">Pubblica</option><option value="suspend">Sospendi</option><option value="activate">Riattiva</option><option value="verify">Verifica</option><option value="reject">Respingi</option></select>
      <button type="button" class="btn btn-sm btn-primary" (click)="bulk()">Applica azione</button>
    </div>
    <ng-template #rowActions let-b>
      <button type="button" class="btn-icon info" (click)="openEdit(b)" title="Modifica" aria-label="Modifica"><lucide-icon name="pencil" [size]="15"></lucide-icon></button>
      <button type="button" class="btn-icon success" *ngIf="b.status === 'pending_review' || b.status === 'draft'" (click)="act(b, 'publish')" title="Pubblica" aria-label="Pubblica"><lucide-icon name="send" [size]="15"></lucide-icon></button>
      <button type="button" class="btn-icon danger" *ngIf="b.status === 'pending_review'" (click)="act(b, 'reject')" title="Respingi" aria-label="Respingi"><lucide-icon name="x" [size]="15"></lucide-icon></button>
      <button type="button" class="btn-icon warning" *ngIf="b.status === 'published'" (click)="act(b, 'suspend')" title="Sospendi" aria-label="Sospendi"><lucide-icon name="ban" [size]="15"></lucide-icon></button>
      <button type="button" class="btn-icon success" *ngIf="b.status === 'suspended'" (click)="act(b, 'activate')" title="Riattiva" aria-label="Riattiva"><lucide-icon name="refresh-cw" [size]="15"></lucide-icon></button>
      <button type="button" class="btn-icon primary" *ngIf="!b.is_verified" (click)="act(b, 'verify')" title="Verifica" aria-label="Verifica"><lucide-icon name="badge-check" [size]="15"></lucide-icon></button>
      <button type="button" class="btn-icon danger" (click)="remove(b)" title="Elimina" aria-label="Elimina"><lucide-icon name="trash-2" [size]="15"></lucide-icon></button>
    </ng-template>
  </ins-datatable>

  <div class="modal d-block ins-modal-backdrop" *ngIf="form">
    <div class="modal-dialog modal-dialog-centered modal-xl modal-dialog-scrollable ins-modal"><div class="modal-content">
      <div class="modal-header">
        <div class="min-w-0">
          <div class="fs-8 text-uppercase text-muted fw-bold" style="letter-spacing:.08em">Scheda attivita'</div>
          <h5 class="modal-title mb-0 text-truncate">{{ form.name || 'Modifica' }}</h5>
          <div class="biz-modal-meta" *ngIf="form.status || form.plan">
            <span class="badge-status" [ngClass]="form.status" *ngIf="form.status">{{ statusLabels[form.status] || form.status }}</span>
            <span class="badge text-bg-light border" *ngIf="form.plan">Piano {{ form.plan }}</span>
            <span class="badge text-bg-success" *ngIf="form.is_verified">Verificata</span>
          </div>
        </div>
        <button class="btn-close" type="button" (click)="closeEdit()"></button>
      </div>
      <div class="modal-body">
        <ins-spinner *ngIf="detailLoading"></ins-spinner>
        <ng-container *ngIf="!detailLoading">
          <ul class="nav sheet-tabs" role="tablist">
            <li class="nav-item" *ngFor="let t of visibleTabs; trackBy: trackBizTab">
              <button type="button" class="nav-link" role="tab" [class.active]="tab === t.k" [attr.aria-selected]="tab === t.k" (click)="setBizTab(t.k)">{{ t.l }}</button>
            </li>
          </ul>

          <!-- Profilo -->
          <form *ngIf="tab === 'profilo'" (ngSubmit)="saveProfilo()">
            <div class="sheet-card">
              <h2 class="section-title">Anagrafica</h2>
              <div class="row g-2">
                <div class="col-md-6"><label class="form-label">Nome attivita' *</label><input class="form-control" name="name" [(ngModel)]="form.name" [class.is-invalid]="err['name']" required maxlength="191" placeholder="es. Trattoria da Mario"><div class="invalid-feedback">{{ err['name'] }}</div></div>
                <div class="col-md-6">
                  <label class="form-label">Slug URL *</label>
                  <input class="form-control font-monospace" name="slug_profile" [(ngModel)]="form.slug" [class.is-invalid]="err['slug']" required maxlength="180" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" placeholder="es. pizzeria-da-mario-siracusa" (ngModelChange)="onSlugInput($event)">
                  <div class="invalid-feedback">{{ err['slug'] || 'Usa solo lettere minuscole, numeri e trattini' }}</div>
                  <div class="form-text fs-8">Anteprima: <code>{{ slugPreviewPath }}</code></div>
                </div>
                <div class="col-md-6">
                  <label class="form-label">Titolare (account)</label>
                  <div class="owner-pick">
                    <div class="owner-selected mb-2" *ngIf="ownerUserId && ownerLabel">
                      <div class="meta">
                        <div class="name">{{ ownerLabel }}</div>
                        <div class="email" *ngIf="ownerEmail">{{ ownerEmail }}</div>
                      </div>
                      <button type="button" class="btn btn-sm btn-outline-secondary" (click)="clearOwner()" title="Rimuovi titolare">Rimuovi</button>
                    </div>
                    <div class="ins-input-icon"><span class="ico"><lucide-icon name="user" [size]="15"></lucide-icon></span>
                      <input class="form-control" name="owner_user_q" [(ngModel)]="ownerUserQ" (ngModelChange)="searchOwnerUsers($event)"
                        [placeholder]="ownerUserId ? 'Cambia titolare (solo ruolo user)...' : 'Cerca utente (solo ruolo user)...'"
                        autocomplete="off" [class.is-invalid]="err['owner_user_id']">
                    </div>
                    <div class="list-group position-absolute w-100 shadow-sm" style="z-index:6" *ngIf="ownerUserResults.length">
                      <button type="button" class="list-group-item list-group-item-action fs-7" *ngFor="let u of ownerUserResults" (click)="pickOwnerUser(u)">
                        <strong>{{ u.first_name }} {{ u.last_name }}</strong>
                        <span class="text-muted"> — {{ u.email }}</span>
                      </button>
                    </div>
                    <div class="invalid-feedback d-block" *ngIf="err['owner_user_id']">{{ err['owner_user_id'] }}</div>
                    <div class="fs-8 text-muted mt-1">Assegna l'account che gestira' l'attivita' dall'area riservata.</div>
                  </div>
                </div>
                <div class="col-md-6"><label class="form-label">Nome titolare (pubblico)</label><input class="form-control" name="owner" [(ngModel)]="ownerName" maxlength="191" placeholder="Mario Rossi"><div class="fs-8 text-muted mt-1">Etichetta testuale opzionale; se vuota viene presa dal nome utente.</div></div>
                <div class="col-md-4"><label class="form-label">Partita IVA</label><input class="form-control" name="vat" [(ngModel)]="fis.vat_number" [class.is-invalid]="err['vat_number']" placeholder="IT01234567890"><div class="invalid-feedback">{{ err['vat_number'] }}</div></div>
                <div class="col-md-4"><label class="form-label">Ragione sociale</label><input class="form-control" name="ln" [(ngModel)]="fis.legal_name" placeholder="es. Rossi Srl"></div>
                <div class="col-md-4"><label class="form-label">Anno di fondazione</label><input type="number" class="form-control" name="fy" [(ngModel)]="form.founded_year" [class.is-invalid]="err['founded_year']" placeholder="2010"><div class="invalid-feedback">{{ err['founded_year'] }}</div></div>
                <div class="col-md-4"><label class="form-label">Telefono</label><input class="form-control" name="phone" [(ngModel)]="contactForm.phone" placeholder="+39 ..."></div>
                <div class="col-md-4"><label class="form-label">Email</label><input type="email" class="form-control" name="email" [(ngModel)]="contactForm.email" placeholder="info@azienda.it"></div>
                <div class="col-md-4"><label class="form-label">PEC</label><input type="email" class="form-control" name="pec" [(ngModel)]="contactForm.pec" [class.is-invalid]="err['pec_email']" placeholder="azienda@pec.it"><div class="invalid-feedback">{{ err['pec_email'] }}</div></div>
                <div class="col-12"><label class="form-label">Descrizione breve <span class="text-muted fs-7">({{ (form.short_description || '').length }}/300)</span></label><input class="form-control" name="sd" [(ngModel)]="form.short_description" maxlength="300" placeholder="Una riga che compare nei risultati di ricerca"></div>
                <div class="col-12"><label class="form-label">Descrizione completa</label>
                  <ins-rich-editor name="d" [(ngModel)]="form.description" output="plain" size="lg" placeholder="Racconta l'attivita', i servizi, la storia..."></ins-rich-editor>
                </div>
                <div class="col-md-8"><label class="form-label">Tag (separati da virgola, max 20)</label><input class="form-control" name="tags" [(ngModel)]="tagsText" placeholder="es. pizza, asporto, gluten free"></div>
                <div class="col-md-4"><label class="form-label">Google Place ID</label><input class="form-control" name="gpid" [(ngModel)]="googlePlaceId" maxlength="255" placeholder="ChIJ..."></div>
              </div>
            </div>

            <div class="sheet-card">
              <h2 class="section-title">Mappa e sede</h2>
              <div class="map-box" *ngIf="primaryLoc; else noLoc">
                <div class="fw-semibold mb-1">{{ primaryLoc.name || 'Sede principale' }}</div>
                <div class="fs-7 text-muted mb-2">{{ primaryLoc.address_line }} {{ primaryLoc.street_number }}, {{ primaryLoc.postal_code }} {{ primaryLoc.municipality?.name }}</div>
                <div class="row g-2">
                  <div class="col-md-3"><label class="form-label fs-7 mb-0">Latitudine</label><input class="form-control form-control-sm" [value]="primaryLoc.latitude ?? '—'" readonly></div>
                  <div class="col-md-3"><label class="form-label fs-7 mb-0">Longitudine</label><input class="form-control form-control-sm" [value]="primaryLoc.longitude ?? '—'" readonly></div>
                  <div class="col-md-6" *ngIf="primaryLoc.latitude && primaryLoc.longitude">
                    <a class="btn btn-sm btn-outline-secondary" [href]="'https://www.openstreetmap.org/?mlat=' + primaryLoc.latitude + '&mlon=' + primaryLoc.longitude + '#map=16/' + primaryLoc.latitude + '/' + primaryLoc.longitude" target="_blank" rel="noopener">Apri mappa</a>
                  </div>
                </div>
              </div>
              <ng-template #noLoc><div class="alert alert-light border mb-0">Nessuna sede principale registrata.</div></ng-template>
            </div>

            <div class="sheet-card">
              <h2 class="section-title">Categorie</h2>
              <div class="row g-2">
                <div class="col-md-6"><label class="form-label">Categoria principale</label>
                  <select class="form-select" [(ngModel)]="primaryRootId" name="proot" [ngModelOptions]="{standalone: true}"
                    [compareWith]="compareCatId" (ngModelChange)="onPrimaryRootChange($event)">
                    <option [ngValue]="null">— Seleziona —</option>
                    <option *ngFor="let c of rootCats; trackBy: trackCatId" [ngValue]="c.id">{{ c.name }}</option>
                  </select>
                </div>
                <div class="col-md-6"><label class="form-label">Sottocategoria <span class="text-muted fs-7">(opzionale)</span></label>
                  <select class="form-select" [(ngModel)]="primaryChildId" name="pchild" [ngModelOptions]="{standalone: true}"
                    [compareWith]="compareCatId" [disabled]="!primaryRootId || !primaryChildren.length">
                    <option [ngValue]="null">— Nessuna / usa categoria padre —</option>
                    <option *ngFor="let c of primaryChildren; trackBy: trackCatId" [ngValue]="c.id">{{ c.name }}</option>
                  </select>
                </div>
              </div>
            </div>

            <div class="sheet-card mb-3">
              <h2 class="section-title">Logo e copertina</h2>
              <p class="text-muted fs-7 mb-2">Immagini brand della scheda pubblica (JPG, PNG o WEBP).</p>
              <div class="row g-3">
                <div class="col-lg-5">
                  <div class="brand-preview">
                    <div class="cover" [style.background-image]="logoCover.cover_url ? 'url(' + logoCover.cover_url + ')' : null">
                      <div class="logo" [style.background-image]="logoCover.logo_url ? 'url(' + logoCover.logo_url + ')' : null"></div>
                    </div>
                    <div class="body d-flex flex-wrap gap-2 align-items-center">
                      <span class="badge text-bg-primary" *ngIf="logoCover.logo_media_id">Logo #{{ logoCover.logo_media_id }}</span>
                      <span class="badge text-bg-warning" *ngIf="logoCover.cover_media_id">Copertina #{{ logoCover.cover_media_id }}</span>
                      <span class="text-muted fs-7" *ngIf="!logoCover.logo_media_id && !logoCover.cover_media_id">Nessuna immagine brand</span>
                    </div>
                  </div>
                </div>
                <div class="col-lg-7">
                  <div class="row g-3">
                    <div class="col-sm-6">
                      <label class="form-label">Logo</label>
                      <input type="file" class="form-control" accept="image/jpeg,image/png,image/webp" (change)="uploadBrand($event, 'logo')" [disabled]="brandBusy">
                      <button type="button" class="btn btn-sm btn-outline-secondary mt-2" *ngIf="logoCover.logo_url" (click)="clearBrand('logo_media_id')" [disabled]="brandBusy">Rimuovi logo</button>
                    </div>
                    <div class="col-sm-6">
                      <label class="form-label">Copertina</label>
                      <input type="file" class="form-control" accept="image/jpeg,image/png,image/webp" (change)="uploadBrand($event, 'cover')" [disabled]="brandBusy">
                      <button type="button" class="btn btn-sm btn-outline-secondary mt-2" *ngIf="logoCover.cover_url" (click)="clearBrand('cover_media_id')" [disabled]="brandBusy">Rimuovi copertina</button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <button class="btn btn-primary" [disabled]="busy"><lucide-icon name="save" [size]="16"></lucide-icon> Salva profilo</button>
          </form>

          <!-- Foto e video -->
          <div *ngIf="tab === 'media'">
            <div class="row g-3 mb-3">
              <div class="col-md-6">
                <label class="form-label">Aggiungi foto galleria</label>
                <input type="file" class="form-control" accept="image/jpeg,image/png,image/webp" (change)="uploadBrand($event, 'gallery')" [disabled]="brandBusy">
                <div class="form-text">Le foto vengono mostrate nella galleria pubblica. Logo e copertina si gestiscono nel tab Profilo.</div>
              </div>
            </div>
            <h2 class="section-title mb-1">Galleria</h2>
            <p class="text-muted fs-7 mb-3">Foto e video della galleria pubblica (logo e copertina sono nel tab Profilo).</p>
            <div class="row g-3" *ngIf="galleryMedia.length">
              <div class="col-6 col-md-4 col-xl-3" *ngFor="let m of galleryMedia">
                <div class="media-thumb">
                  <img *ngIf="m.kind === 'image'" [src]="m.url" [alt]="m.alt_text || ''">
                  <div *ngIf="m.kind !== 'image'" class="text-muted fs-7 text-center p-2"><lucide-icon name="clapperboard" [size]="28"></lucide-icon><div>{{ m.embed_provider || 'Video' }}</div></div>
                </div>
                <div class="fs-7 text-muted mt-1 text-truncate">{{ m.collection }} · {{ m.alt_text || m.caption || '—' }}</div>
              </div>
            </div>
            <ins-empty *ngIf="!galleryMedia.length" icon="images" title="Nessuna foto in galleria" text="Carica le foto della galleria da qui. Logo e copertina sono nel tab Profilo."></ins-empty>
          </div>

          <!-- Messaggi -->
          <div *ngIf="tab === 'messaggi'">
            <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
              <div><h2 class="section-title mb-1">Messaggi ricevuti</h2><p class="text-muted fs-7 mb-0">Richieste inviate dagli utenti dalla scheda pubblica.</p></div>
              <select class="form-select form-select-sm w-auto" [(ngModel)]="messageStatus" (change)="loadMessages()"><option value="">Tutti</option><option value="new">Nuovi</option><option value="read">Letti</option><option value="archived">Archiviati</option><option value="spam">Spam</option></select>
            </div>
            <ins-spinner *ngIf="messagesLoading"></ins-spinner>
            <div class="table-responsive" *ngIf="!messagesLoading && messages.length"><table class="table table-sm align-middle">
              <thead><tr><th>Data</th><th>Mittente</th><th>Oggetto</th><th>Messaggio</th><th>Stato</th></tr></thead>
              <tbody><tr *ngFor="let m of messages"><td class="text-nowrap">{{ m.created_at | date:'d MMM y, HH:mm':'':'it' }}</td><td><strong>{{ m.name }}</strong><div class="fs-8 text-muted">{{ m.email }}<span *ngIf="m.phone"> · {{ m.phone }}</span></div></td><td>{{ m.subject || '—' }}</td><td style="min-width:260px;max-width:440px;white-space:pre-wrap">{{ m.body }}</td><td><select class="form-select form-select-sm" [(ngModel)]="m.status" (change)="setMessageStatus(m)"><option value="new">Nuovo</option><option value="read">Letto</option><option value="archived">Archiviato</option><option value="spam">Spam</option></select></td></tr></tbody>
            </table></div>
            <ins-empty *ngIf="!messagesLoading && !messages.length" icon="mail" title="Nessun messaggio" text="Non ci sono messaggi ricevuti dagli utenti."></ins-empty>
          </div>

          <!-- Prenotazione -->
          <div *ngIf="tab === 'prenotazione'" class="row g-4">
            <div class="col-12">
              <div class="feature-gate" [class.on]="bookings.enabled">
                <div class="d-flex align-items-start gap-2 flex-grow-1">
                  <lucide-icon name="calendar" [size]="20" class="text-primary mt-1"></lucide-icon>
                  <div>
                    <div class="fw-bold">Servizio prenotazioni</div>
                    <div class="fs-7 text-muted mb-0">Opzionale: se spento non compare sulla scheda pubblica. Con attivo gestisci il calendario eventi qui sotto.</div>
                  </div>
                </div>
                <div class="form-check form-switch mb-0">
                  <input class="form-check-input" type="checkbox" id="adm-bk-en" [ngModel]="bookings.enabled" (ngModelChange)="toggleBookingsEnabled($event)" [ngModelOptions]="{standalone: true}" [disabled]="busy">
                  <label class="form-check-label fw-semibold" for="adm-bk-en">{{ bookings.enabled ? 'Attivo' : 'Disattivo' }}</label>
                </div>
              </div>
            </div>

            <div class="col-12" *ngIf="!bookings.enabled">
              <ins-empty icon="calendar" title="Prenotazioni disattivate" text="Attiva il servizio per usare il calendario e aggiungere eventi (orario, nome, servizio)."></ins-empty>
            </div>

            <ng-container *ngIf="bookings.enabled">
              <div class="col-12">
                <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                  <h2 class="section-title mb-0">Calendario eventi</h2>
                  <div class="d-flex flex-wrap gap-2 align-items-center">
                    <button type="button" class="btn btn-sm btn-outline-secondary" (click)="shiftAdminMonth(-1)"><lucide-icon name="chevron-left" [size]="14"></lucide-icon></button>
                    <div class="fw-semibold px-2">{{ adminCalMonthLabel }}</div>
                    <button type="button" class="btn btn-sm btn-outline-secondary" (click)="shiftAdminMonth(1)"><lucide-icon name="chevron-right" [size]="14"></lucide-icon></button>
                    <button type="button" class="btn btn-sm btn-accent" (click)="openAdminBookingForm()"><lucide-icon name="plus" [size]="14"></lucide-icon> Nuovo evento</button>
                  </div>
                </div>
                <ins-spinner *ngIf="bookingsLoading"></ins-spinner>
                <div *ngIf="!bookingsLoading">
                  <div class="cal-grid mb-2">
                    <div class="fs-7 text-muted text-center fw-semibold" *ngFor="let w of adminWeekdays">{{ w }}</div>
                  </div>
                  <div class="cal-grid">
                    <div class="cal-cell" *ngFor="let cell of adminCalendarCells" [class.muted]="!cell.inMonth" [class.selected]="cell.key === adminSelectedDay" (click)="selectAdminDay(cell)">
                      <div class="day">{{ cell.day }}</div>
                      <div>
                        <span class="cal-dot" *ngFor="let b of cell.bookings.slice(0, 4)" [class]="b.status" [title]="adminBookingTitle(b)"></span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div class="col-lg-5" *ngIf="adminBookingForm">
                <div class="event-form">
                  <div class="d-flex justify-content-between align-items-center mb-2">
                    <h2 class="section-title mb-0">{{ adminBookingForm.id ? 'Modifica evento' : 'Nuovo evento' }}</h2>
                    <button type="button" class="btn-close" (click)="adminBookingForm = null" aria-label="Chiudi"></button>
                  </div>
                  <div class="row g-2">
                    <div class="col-12">
                      <label class="form-label">Nome *</label>
                      <input class="form-control" [(ngModel)]="adminBookingForm.customer_name" name="abkname" maxlength="120" placeholder="Nome cliente" [class.is-invalid]="err['customer_name']">
                      <div class="invalid-feedback">{{ err['customer_name'] }}</div>
                    </div>
                    <div class="col-md-6">
                      <label class="form-label">Orario *</label>
                      <input type="datetime-local" class="form-control" [(ngModel)]="adminBookingForm.starts_local" name="abkstart" [class.is-invalid]="err['starts_at']">
                      <div class="invalid-feedback">{{ err['starts_at'] }}</div>
                    </div>
                    <div class="col-md-6">
                      <label class="form-label">Servizio</label>
                      <input class="form-control" [(ngModel)]="adminBookingForm.service" name="abkservice" maxlength="191" placeholder="es. Taglio, Tavolo, Consulenza">
                    </div>
                    <div class="col-md-6">
                      <label class="form-label">Email</label>
                      <input type="email" class="form-control" [(ngModel)]="adminBookingForm.customer_email" name="abkmail" maxlength="191" placeholder="opzionale">
                    </div>
                    <div class="col-md-6">
                      <label class="form-label">Telefono</label>
                      <input class="form-control" [(ngModel)]="adminBookingForm.customer_phone" name="abkphone" maxlength="40" placeholder="opzionale">
                    </div>
                    <div class="col-md-4">
                      <label class="form-label">Persone</label>
                      <input type="number" min="1" max="100" class="form-control" [(ngModel)]="adminBookingForm.party_size" name="abkparty">
                    </div>
                    <div class="col-md-8">
                      <label class="form-label">Stato</label>
                      <select class="form-select" [(ngModel)]="adminBookingForm.status" name="abkst">
                        <option value="pending">In attesa</option>
                        <option value="confirmed">Confermata</option>
                        <option value="cancelled">Annullata</option>
                        <option value="completed">Completata</option>
                        <option value="no_show">No-show</option>
                      </select>
                    </div>
                    <div class="col-12">
                      <label class="form-label">Note</label>
                      <ins-rich-editor [(ngModel)]="adminBookingForm.notes" name="abknotes" output="plain" size="sm" placeholder="Note interne sulla prenotazione..."></ins-rich-editor>
                    </div>
                    <div class="col-12 d-flex flex-wrap gap-2">
                      <button type="button" class="btn btn-primary" (click)="saveAdminBooking()" [disabled]="busy"><lucide-icon name="save" [size]="15"></lucide-icon> Salva evento</button>
                      <button type="button" class="btn btn-light" (click)="adminBookingForm = null">Annulla</button>
                    </div>
                  </div>
                </div>
              </div>

              <div class="col-lg-7" [class.col-lg-12]="!adminBookingForm">
                <div class="fw-semibold mb-2" *ngIf="adminSelectedDay">Eventi del {{ adminSelectedDayLabel }}</div>
                <ins-empty *ngIf="!adminDayBookings.length" icon="calendar" title="Nessun evento" text="Seleziona un giorno e clicca Nuovo evento per aggiungere orario, nome e servizio."></ins-empty>
                <div class="list-group" *ngIf="adminDayBookings.length">
                  <div class="list-group-item" *ngFor="let bk of adminDayBookings">
                    <div class="d-flex flex-wrap justify-content-between gap-2">
                      <div>
                        <div class="fw-semibold">{{ bk.customer_name }} <span class="badge text-bg-light">{{ bookStatusLabel(bk.status) }}</span></div>
                        <div class="fs-7 text-muted">
                          {{ bk.starts_at | date:'HH:mm':'':'it' }}
                          <span *ngIf="bk.service"> · {{ bk.service }}</span>
                          <span *ngIf="bk.party_size"> · {{ bk.party_size }} pers.</span>
                        </div>
                        <div class="fs-8 text-muted" *ngIf="bk.customer_email || bk.customer_phone">{{ bk.customer_email || '' }}{{ bk.customer_email && bk.customer_phone ? ' · ' : '' }}{{ bk.customer_phone || '' }}</div>
                        <div class="fs-7" *ngIf="bk.notes">{{ bk.notes }}</div>
                      </div>
                      <div class="d-flex flex-wrap gap-2 align-items-start">
                        <button type="button" class="btn btn-sm btn-outline-primary" (click)="openAdminBookingForm(bk)">Modifica</button>
                        <button type="button" class="btn btn-sm btn-outline-danger" (click)="deleteAdminBooking(bk)">Elimina</button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </ng-container>
          </div>

          <!-- Catalogo -->
          <div *ngIf="tab === 'catalogo'">
            <div class="sheet-card">
              <h2 class="section-title">Catalogo prodotti</h2>
              <p class="fs-7 text-muted mb-2">Aggiungi, modifica o elimina i prodotti della scheda. Le impostazioni e-commerce controllano la visibilita' pubblica del catalogo e del carrello.</p>
              <div class="row g-2 align-items-center">
                <div class="col-md-5"><div class="form-check form-switch mb-0"><input class="form-check-input" type="checkbox" id="adm-ec-en" [(ngModel)]="ecommerce.enabled" name="ecen"><label class="form-check-label fw-semibold" for="adm-ec-en">Catalogo prodotti abilitato</label></div></div>
                <div class="col-md-5"><div class="form-check form-switch mb-0"><input class="form-check-input" type="checkbox" id="adm-ec-cart" [(ngModel)]="ecommerce.cart_enabled" name="eccart" [disabled]="!ecommerce.enabled"><label class="form-check-label fw-semibold" for="adm-ec-cart">Carrello / acquisto online</label></div></div>
                <div class="col-md-2 text-md-end"><button type="button" class="btn btn-outline-primary btn-sm" (click)="saveEcommerce()" [disabled]="busy"><lucide-icon name="save" [size]="14"></lucide-icon> Salva</button></div>
              </div>
            </div>
            <div class="sheet-card mb-0">
              <div class="sheet-card-head">
                <h2 class="section-title">Prodotti <span class="fs-7 text-muted fw-normal">({{ products.length }})</span></h2>
                <div class="prod-toolbar">
                  <button type="button" class="btn btn-sm btn-outline-primary" (click)="downloadProductModel()" [disabled]="prodImportBusy" title="Scarica template Excel per l'import">
                    <lucide-icon name="file-spreadsheet" [size]="14"></lucide-icon> Scarica template Excel
                  </button>
                  <label class="btn btn-sm btn-outline-secondary mb-0" [class.disabled]="prodImportBusy">
                    <lucide-icon name="upload" [size]="14"></lucide-icon>
                    {{ prodImportBusy ? 'Import...' : 'Importa file' }}
                    <input type="file" hidden accept=".csv,.xls,.xlsx,.pdf,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/pdf" (change)="onAdminImportProducts($event)" [disabled]="prodImportBusy">
                  </label>
                  <div class="prod-export">
                    <button type="button" class="btn btn-sm btn-outline-secondary" (click)="prodExportOpen = !prodExportOpen" [disabled]="!products?.length">
                      <lucide-icon name="download" [size]="14"></lucide-icon> Esporta
                    </button>
                    <div class="menu" *ngIf="prodExportOpen" (mouseleave)="prodExportOpen = false">
                      <button type="button" (click)="exportAdminProducts('csv')"><lucide-icon name="file-spreadsheet" [size]="14"></lucide-icon> CSV</button>
                      <button type="button" (click)="exportAdminProducts('xls')"><lucide-icon name="file-spreadsheet" [size]="14"></lucide-icon> Excel (.xls)</button>
                      <button type="button" (click)="exportAdminProducts('xlsx')"><lucide-icon name="file-spreadsheet" [size]="14"></lucide-icon> Excel (.xlsx)</button>
                      <button type="button" (click)="exportAdminProducts('pdf')"><lucide-icon name="file-text" [size]="14"></lucide-icon> PDF</button>
                      <button type="button" (click)="exportAdminProducts('print')"><lucide-icon name="printer" [size]="14"></lucide-icon> Stampa</button>
                    </div>
                  </div>
                  <button type="button" class="btn btn-sm btn-primary" (click)="editAdminProduct()"><lucide-icon name="plus" [size]="14"></lucide-icon> Nuovo prodotto</button>
                </div>
              </div>
              <div class="table-responsive border rounded-3 bg-white" *ngIf="products?.length">
                <table class="table table-sm align-middle mb-0">
                  <thead><tr><th style="width:52px"></th><th>Nome</th><th>SKU</th><th>Prezzo</th><th>Disponibilita'</th><th>Stato</th><th></th></tr></thead>
                  <tbody>
                    <tr *ngFor="let p of products">
                      <td>
                        <img *ngIf="p.media_url" class="prod-thumb" [src]="p.media_url" [alt]="p.name || ''">
                        <div *ngIf="!p.media_url" class="prod-thumb-ph"><lucide-icon name="image" [size]="16"></lucide-icon></div>
                      </td>
                      <td>{{ p.name }}<div class="fs-8 text-muted text-truncate" style="max-width:280px">{{ p.description }}</div></td>
                      <td>{{ p.sku || '—' }}</td>
                      <td>{{ p.price != null ? (p.price | number:'1.2-2') + ' ' + (p.currency || 'EUR') : '—' }}</td>
                      <td>{{ productAvailabilityLabel(p.availability) }}</td>
                      <td><span class="badge" [class.text-bg-success]="p.is_active" [class.text-bg-secondary]="!p.is_active">{{ p.is_active ? 'Attivo' : 'Off' }}</span></td>
                      <td class="text-end text-nowrap">
                        <button type="button" class="btn-icon neutral" (click)="editAdminProduct(p)" title="Modifica"><lucide-icon name="pencil" [size]="14"></lucide-icon></button>
                        <button type="button" class="btn-icon danger" (click)="removeAdminProduct(p)" title="Elimina"><lucide-icon name="trash-2" [size]="14"></lucide-icon></button>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <ins-empty *ngIf="!products?.length && !adminProductForm" icon="package" title="Nessun prodotto" text="Clicca Nuovo prodotto per aggiungere il primo articolo al catalogo."></ins-empty>
            </div>
            <div class="mt-3" *ngIf="adminProductForm" id="admin-product-form">
              <div class="prod-form">
                <div class="prod-form-head">
                  <div>
                    <div class="eyebrow">Catalogo</div>
                    <h3 class="section-title mb-0">{{ adminProductForm.id ? 'Modifica prodotto' : 'Nuovo prodotto' }}</h3>
                  </div>
                  <button type="button" class="btn-close" (click)="cancelAdminProduct()" aria-label="Chiudi"></button>
                </div>
                <div class="row g-2">
                  <div class="col-lg-4">
                    <label class="form-label">Foto prodotto</label>
                    <div class="prod-img-zone" [class.drag]="prodImgDragging"
                      (dragover)="onProdImgDragOver($event)" (dragleave)="prodImgDragging = false" (drop)="onProdImgDrop($event)">
                      <img *ngIf="prodImgPreview" class="prod-img-preview" [src]="prodImgPreview" [alt]="adminProductForm.name || 'Anteprima'">
                      <div *ngIf="!prodImgPreview" class="py-3 text-muted">
                        <lucide-icon name="upload" [size]="26"></lucide-icon>
                        <div class="fw-semibold mt-1">Trascina un'immagine qui</div>
                        <div class="fs-8">JPG, PNG o WEBP · max 8 MB</div>
                      </div>
                      <div class="d-flex flex-wrap gap-2 justify-content-center">
                        <label class="btn btn-sm btn-primary mb-0" [class.disabled]="prodImgBusy">
                          <lucide-icon name="upload" [size]="14"></lucide-icon>
                          {{ prodImgBusy ? 'Caricamento...' : (prodImgPreview ? 'Cambia foto' : 'Carica foto') }}
                          <input type="file" hidden accept="image/jpeg,image/png,image/webp" (change)="uploadProductImage($event)" [disabled]="prodImgBusy">
                        </label>
                        <button type="button" class="btn btn-sm btn-outline-danger" *ngIf="prodImgPreview || adminProductForm.media_id" (click)="clearProductImage()" [disabled]="prodImgBusy">Rimuovi</button>
                      </div>
                    </div>
                    <div class="form-text fs-8">Oppure scegli una foto gia' in galleria.</div>
                    <label class="form-label mt-2">Dalla galleria</label>
                    <select class="form-select" [(ngModel)]="adminProductForm.media_id" name="prod_media" (ngModelChange)="onProductMediaPick($event)">
                      <option [ngValue]="null">Nessuna</option>
                      <option *ngFor="let m of media" [ngValue]="m.id" [disabled]="m.kind !== 'image'">{{ m.alt_text || m.original_name }} (#{{ m.id }})</option>
                    </select>
                  </div>
                  <div class="col-lg-8">
                    <div class="row g-2">
                      <div class="col-md-8"><label class="form-label">Nome *</label><input class="form-control" [(ngModel)]="adminProductForm.name" name="prod_name" maxlength="150" placeholder="es. Menu degustazione"></div>
                      <div class="col-md-4 d-flex align-items-end"><div class="form-check form-switch mb-2"><input class="form-check-input" type="checkbox" [(ngModel)]="adminProductForm.is_active" name="prod_active" id="prod_active"><label class="form-check-label fw-semibold" for="prod_active">Visibile</label></div></div>
                      <div class="col-12"><label class="form-label">Descrizione</label><textarea class="form-control" rows="2" [(ngModel)]="adminProductForm.description" name="prod_desc" maxlength="3000"></textarea></div>
                      <div class="col-md-3"><label class="form-label">Prezzo</label><input type="number" step="0.01" min="0" class="form-control" [(ngModel)]="adminProductForm.price" name="prod_price"></div>
                      <div class="col-md-3"><label class="form-label">Prezzo scontato</label><input type="number" step="0.01" min="0" class="form-control" [(ngModel)]="adminProductForm.sale_price" name="prod_sale"></div>
                      <div class="col-md-3"><label class="form-label">SKU</label><input class="form-control" [(ngModel)]="adminProductForm.sku" name="prod_sku" maxlength="64"></div>
                      <div class="col-md-3"><label class="form-label">Marca</label><input class="form-control" [(ngModel)]="adminProductForm.brand" name="prod_brand" maxlength="100"></div>
                      <div class="col-md-4"><label class="form-label">Disponibilita'</label>
                        <select class="form-select" [(ngModel)]="adminProductForm.availability" name="prod_av">
                          <option value="in_stock">Disponibile</option>
                          <option value="out_of_stock">Esaurito</option>
                          <option value="on_request">Su richiesta</option>
                          <option value="preorder">Preordine</option>
                        </select>
                      </div>
                      <div class="col-12 d-flex flex-wrap gap-2 pt-1">
                        <button type="button" class="btn btn-primary btn-sm" (click)="saveAdminProduct()" [disabled]="busy || prodImgBusy"><lucide-icon name="save" [size]="14"></lucide-icon> Salva prodotto</button>
                        <button type="button" class="btn btn-light btn-sm" (click)="cancelAdminProduct()">Annulla</button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Pagamenti (dell'attivita') -->
          <form *ngIf="tab === 'pagamenti'" (ngSubmit)="savePayments()" class="row g-3">
            <div class="col-12">
              <div class="pay-hint">
                <div class="fw-semibold mb-1">Metodi di pagamento dell'attivita'</div>
                <div class="fs-7 text-muted mb-0">Dati di incasso del cliente (Stripe, PayPal, Nexi, IBAN) per carrello e ordini di questa scheda. Le chiavi Stripe di piattaforma in <a routerLink="/admin/impostazioni">Impostazioni</a> restano solo per gli abbonamenti BizWeek.</div>
              </div>
            </div>

            <div class="col-md-6 col-xl-4">
              <div class="gateway-tile" [class.on]="payments.stripe_enabled">
                <div class="head">
                  <lucide-icon name="credit-card" [size]="18" class="text-primary"></lucide-icon>
                  <div class="fw-bold">Stripe (carte)</div>
                </div>
                <div class="form-check form-switch mb-2">
                  <input class="form-check-input" type="checkbox" id="adm-pay-stripe" [(ngModel)]="payments.stripe_enabled" name="payst">
                  <label class="form-check-label fw-semibold" for="adm-pay-stripe">Accetta carte via Stripe</label>
                </div>
                <div class="row g-2" *ngIf="payments.stripe_enabled">
                  <div class="col-12">
                    <label class="form-label fs-8 mb-0">Publishable key</label>
                    <input class="form-control form-control-sm font-monospace" [(ngModel)]="payments.stripe_publishable_key" name="stpk" maxlength="255" placeholder="pk_live_... o pk_test_..." autocomplete="off" [class.is-invalid]="err['settings.payments.stripe_publishable_key']">
                    <div class="invalid-feedback">{{ err['settings.payments.stripe_publishable_key'] }}</div>
                  </div>
                  <div class="col-12">
                    <label class="form-label fs-8 mb-0">Secret key</label>
                    <input type="password" class="form-control form-control-sm font-monospace" [(ngModel)]="payments.stripe_secret_key" name="stsk" maxlength="255" [placeholder]="payments.stripe_secret_configured ? 'Lascia vuoto per non cambiare' : 'sk_live_... o sk_test_...'" autocomplete="new-password" [class.is-invalid]="err['settings.payments.stripe_secret_key']">
                    <div class="invalid-feedback">{{ err['settings.payments.stripe_secret_key'] }}</div>
                    <div class="fs-8 text-success mt-1" *ngIf="payments.stripe_secret_configured && !payments.stripe_secret_key">Secret gia' salvata</div>
                  </div>
                </div>
              </div>
            </div>

            <div class="col-md-6 col-xl-4">
              <div class="gateway-tile" [class.on]="payments.paypal_enabled">
                <div class="head">
                  <lucide-icon name="wallet" [size]="18" class="text-primary"></lucide-icon>
                  <div class="fw-bold">PayPal</div>
                </div>
                <div class="form-check form-switch mb-2">
                  <input class="form-check-input" type="checkbox" id="adm-pay-paypal" [(ngModel)]="payments.paypal_enabled" name="paypp">
                  <label class="form-check-label fw-semibold" for="adm-pay-paypal">Accetta PayPal</label>
                </div>
                <div *ngIf="payments.paypal_enabled">
                  <label class="form-label fs-8 mb-0">Email PayPal business</label>
                  <input type="email" class="form-control form-control-sm" [(ngModel)]="payments.paypal_email" name="paypmail" maxlength="191" placeholder="pagamenti@esempio.it" [class.is-invalid]="err['settings.payments.paypal_email']">
                  <div class="invalid-feedback">{{ err['settings.payments.paypal_email'] }}</div>
                </div>
              </div>
            </div>

            <div class="col-md-6 col-xl-4">
              <div class="gateway-tile" [class.on]="payments.nexi_enabled">
                <div class="head">
                  <lucide-icon name="building-2" [size]="18" class="text-primary"></lucide-icon>
                  <div class="fw-bold">Nexi</div>
                </div>
                <div class="form-check form-switch mb-2">
                  <input class="form-check-input" type="checkbox" id="adm-pay-nexi" [(ngModel)]="payments.nexi_enabled" name="paynx">
                  <label class="form-check-label fw-semibold" for="adm-pay-nexi">Accetta Nexi / carte POS online</label>
                </div>
                <div class="row g-2" *ngIf="payments.nexi_enabled">
                  <div class="col-12">
                    <label class="form-label fs-8 mb-0">Merchant code</label>
                    <input class="form-control form-control-sm" [(ngModel)]="payments.nexi_merchant_code" name="nxmc" maxlength="64" placeholder="Codice esercente">
                  </div>
                  <div class="col-12">
                    <label class="form-label fs-8 mb-0">Terminal ID</label>
                    <input class="form-control form-control-sm" [(ngModel)]="payments.nexi_terminal_id" name="nxtid" maxlength="64" placeholder="ID terminale (opz.)">
                  </div>
                </div>
              </div>
            </div>

            <div class="col-md-6 col-xl-4">
              <div class="gateway-tile" [class.on]="payments.bank_transfer_enabled">
                <div class="head">
                  <lucide-icon name="landmark" [size]="18" class="text-primary"></lucide-icon>
                  <div class="fw-bold">Bonifico</div>
                </div>
                <div class="form-check form-switch mb-2">
                  <input class="form-check-input" type="checkbox" id="adm-pay-bank" [(ngModel)]="payments.bank_transfer_enabled" name="paybk">
                  <label class="form-check-label fw-semibold" for="adm-pay-bank">Accetta bonifico</label>
                </div>
                <div class="row g-2" *ngIf="payments.bank_transfer_enabled">
                  <div class="col-12">
                    <label class="form-label fs-8 mb-0">IBAN</label>
                    <input class="form-control form-control-sm" [(ngModel)]="payments.bank_iban" name="iban" maxlength="34" placeholder="IT60X0542811101000000123456" [class.is-invalid]="err['settings.payments.bank_iban']">
                    <div class="invalid-feedback">{{ err['settings.payments.bank_iban'] }}</div>
                  </div>
                  <div class="col-12">
                    <label class="form-label fs-8 mb-0">Intestatario</label>
                    <input class="form-control form-control-sm" [(ngModel)]="payments.bank_holder" name="holder" maxlength="120" placeholder="Nome o ragione sociale">
                  </div>
                </div>
              </div>
            </div>

            <div class="col-md-6 col-xl-4">
              <div class="gateway-tile" [class.on]="payments.cash_enabled">
                <div class="head">
                  <lucide-icon name="euro" [size]="18" class="text-primary"></lucide-icon>
                  <div class="fw-bold">Contanti</div>
                </div>
                <div class="form-check form-switch mb-2">
                  <input class="form-check-input" type="checkbox" id="adm-pay-cash" [(ngModel)]="payments.cash_enabled" name="paycash">
                  <label class="form-check-label fw-semibold" for="adm-pay-cash">Accetta pagamento in contanti</label>
                </div>
                <div *ngIf="payments.cash_enabled">
                  <label class="form-label fs-8 mb-0">Note per il cliente</label>
                  <input class="form-control form-control-sm" [(ngModel)]="payments.cash_instructions" name="cashnote" maxlength="500" placeholder="es. Pagamento alla consegna / in sede">
                </div>
              </div>
            </div>

            <div class="col-12"><label class="form-label">Istruzioni generali per il cliente</label>
              <ins-rich-editor [(ngModel)]="payments.instructions" name="payinstr" output="plain" size="sm" placeholder="Causale, tempi di conferma, note comuni a tutti i metodi..."></ins-rich-editor>
            </div>
            <div class="col-12"><button class="btn btn-primary" [disabled]="busy"><lucide-icon name="save" [size]="16"></lucide-icon> Salva pagamenti</button></div>
          </form>

          <!-- SEO -->
          <form *ngIf="tab === 'seo'" (ngSubmit)="saveSeo()">
            <div class="sheet-card">
              <h2 class="section-title">URL scheda</h2>
              <div class="row g-2">
                <div class="col-md-8">
                  <label class="form-label">Slug *</label>
                  <input class="form-control font-monospace" name="slug" [(ngModel)]="form.slug" [class.is-invalid]="err['slug']" required maxlength="180" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" placeholder="es. pizzeria-da-mario-siracusa" (ngModelChange)="onSlugInput($event)">
                  <div class="invalid-feedback">{{ err['slug'] || 'Usa solo lettere minuscole, numeri e trattini' }}</div>
                  <div class="form-text fs-8">Anteprima: <code>{{ slugPreviewPath }}</code></div>
                  <div class="form-text fs-8 text-muted">Cambiando lo slug viene creato un redirect 301 automatico dal vecchio URL.</div>
                </div>
                <div class="col-md-4 d-flex align-items-end">
                  <a class="btn btn-outline-secondary w-100" *ngIf="urlPath" [href]="urlPath" target="_blank" rel="noopener">Apri scheda</a>
                </div>
                <div class="col-12" *ngIf="bizRedirects?.length">
                  <div class="fs-8 text-uppercase text-muted fw-bold mb-2" style="letter-spacing:.06em">Redirect collegati</div>
                  <div class="table-responsive border rounded-3 bg-white">
                    <table class="table table-sm align-middle mb-0">
                      <thead><tr><th>Da</th><th>A</th><th>Codice</th><th></th></tr></thead>
                      <tbody>
                        <tr *ngFor="let r of bizRedirects">
                          <td><code class="fs-8">{{ r.from_path }}</code></td>
                          <td><code class="fs-8">{{ r.to_path }}</code></td>
                          <td>{{ r.status_code }} <span class="badge bg-secondary" *ngIf="r.is_automatic">auto</span></td>
                          <td class="text-muted fs-8">{{ r.hits || 0 }} hit</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <div class="form-text fs-8">Gestione completa anche in <a routerLink="/admin/archivi/redirects">Redirect portale</a>.</div>
                </div>
              </div>
            </div>
            <div class="sheet-card">
              <div class="sheet-card-head">
                <h2 class="section-title">Anteprime e meta</h2>
                <button type="button" class="btn btn-sm btn-outline-primary" (click)="autoFillSeo()"><lucide-icon name="wand-sparkles" [size]="14"></lucide-icon> Compila automatico</button>
              </div>
              <div class="row g-3">

            <div class="col-12">
              <div class="fw-semibold mb-2">Foto social (cover / logo)</div>
              <div class="seo-photo-grid mb-1">
                <div class="seo-photo-tile cover">
                  <img *ngIf="seoCoverUrl" [src]="seoCoverUrl" alt="Cover">
                  <div class="ph" *ngIf="!seoCoverUrl">Nessuna cover<br><span class="fw-normal">Caricala dal tab Profilo</span></div>
                </div>
                <div class="seo-photo-tile logo">
                  <img *ngIf="logoCover.logo_url" [src]="logoCover.logo_url" alt="Logo" style="object-fit:contain;padding:.65rem;background:#fff">
                  <div class="ph" *ngIf="!logoCover.logo_url">Nessun logo</div>
                </div>
              </div>
              <div class="form-text fs-8">Le anteprime OG/Twitter usano la cover (fallback logo).</div>
            </div>

            <div class="col-lg-6">
              <div class="fw-semibold mb-2">Anteprima Google (SERP)</div>
              <div class="preview-shell preview-google mb-3">
                <div class="url">{{ seoGoogleUrl }}</div>
                <div class="title">{{ seo.seo_title || form.name || 'Titolo scheda' }}</div>
                <div class="desc">{{ seoSerpDescription }}</div>
              </div>
              <div class="fw-semibold mb-2">Open Graph / Facebook</div>
              <div class="preview-shell preview-og mb-3">
                <div class="cover" [style.background-image]="seoCoverBg"></div>
                <div class="body">
                  <div class="domain">{{ seoPreviewDomain }}</div>
                  <div class="t">{{ seo.og_title || seo.seo_title || form.name || 'Titolo' }}</div>
                  <div class="fs-7 text-muted">{{ seoOgDescription }}</div>
                </div>
              </div>
            </div>
            <div class="col-lg-6">
              <div class="fw-semibold mb-2">Twitter / X Card</div>
              <div class="preview-shell preview-tw mb-3">
                <div class="cover" [style.background-image]="seoCoverBg"></div>
                <div class="body">
                  <div class="t">{{ seo.twitter_title || seo.og_title || seo.seo_title || form.name || 'Titolo' }}</div>
                  <div class="fs-7 text-muted">{{ seoTwitterDescription }}</div>
                  <div class="fs-8 text-muted mt-1">summary_large_image · {{ seoPreviewDomain }}</div>
                </div>
              </div>
              <div class="fw-semibold mb-2">Schema.org (JSON-LD)</div>
              <div class="schema-box">{{ seoSchemaPreview }}</div>
            </div>

            <div class="col-12 mt-1"><div class="fw-bold text-uppercase fs-8 text-muted" style="letter-spacing:.08em">Base SEO</div></div>
            <div class="col-md-8"><label class="form-label">Titolo SEO <span class="fs-7 text-muted">({{ (seo.seo_title || '').length }}/70)</span></label><input class="form-control" name="st" [(ngModel)]="seo.seo_title" maxlength="70" placeholder="Titolo nei risultati di ricerca"></div>
            <div class="col-md-4 d-flex align-items-end"><div class="form-check form-switch mb-2"><input class="form-check-input" type="checkbox" id="adm-ni" name="ni" [(ngModel)]="seo.seo_noindex"><label class="form-check-label" for="adm-ni">Noindex</label></div></div>
            <div class="col-12"><label class="form-label">Meta description <span class="fs-7 text-muted">({{ (seo.seo_description || '').length }}/170)</span></label><textarea class="form-control" rows="3" name="sdesc" [(ngModel)]="seo.seo_description" maxlength="170" placeholder="Breve descrizione per i motori di ricerca"></textarea></div>
            <div class="col-12"><label class="form-label">Keywords (una per riga)</label><textarea class="form-control" rows="3" name="kw" [(ngModel)]="keywordsText" placeholder="pizzeria&#10;asporto&#10;Siracusa"></textarea></div>

            <div class="col-12 mt-1"><div class="fw-bold text-uppercase fs-8 text-muted" style="letter-spacing:.08em">Open Graph</div></div>
            <div class="col-md-6"><label class="form-label">OG titolo</label><input class="form-control" [(ngModel)]="seo.og_title" name="ogt" maxlength="120" placeholder="Vuoto = titolo SEO"></div>
            <div class="col-md-6"><label class="form-label">OG description</label><textarea class="form-control" rows="2" [(ngModel)]="seo.og_description" name="ogd" maxlength="300" placeholder="Vuoto = meta description"></textarea></div>

            <div class="col-12 mt-1"><div class="fw-bold text-uppercase fs-8 text-muted" style="letter-spacing:.08em">Twitter Card</div></div>
            <div class="col-md-6"><label class="form-label">Twitter titolo</label><input class="form-control" [(ngModel)]="seo.twitter_title" name="twt" maxlength="120" placeholder="Vuoto = OG / SEO"></div>
            <div class="col-md-6"><label class="form-label">Twitter description</label><textarea class="form-control" rows="2" [(ngModel)]="seo.twitter_description" name="twd" maxlength="300" placeholder="Vuoto = OG / meta description"></textarea></div>
              </div>
            </div>

            <button class="btn btn-primary" [disabled]="busy"><lucide-icon name="save" [size]="16"></lucide-icon> Salva SEO</button>
          </form>

          <!-- Team (read-only) -->
          <div *ngIf="tab === 'team'">
            <h2 class="section-title mb-3">Team</h2>
            <div class="table-responsive" *ngIf="members?.length"><table class="table table-sm align-middle">
              <thead><tr><th>Nome</th><th>Email</th><th>Ruolo</th></tr></thead>
              <tbody>
                <tr *ngFor="let m of members">
                  <td>{{ m.first_name }} {{ m.last_name }}</td>
                  <td>{{ m.email }}</td>
                  <td>{{ memberRoleLabel(m) }}</td>
                </tr>
              </tbody>
            </table></div>
            <ins-empty *ngIf="!members?.length" icon="users" title="Nessun membro"></ins-empty>
          </div>

          <!-- Siti (read-only) -->
          <div *ngIf="tab === 'siti'">
            <h2 class="section-title mb-3">Siti</h2>
            <div class="table-responsive" *ngIf="websites?.length"><table class="table table-sm align-middle">
              <thead><tr><th>Slug</th><th>Stato</th><th>Pubblicato</th></tr></thead>
              <tbody>
                <tr *ngFor="let w of websites">
                  <td>{{ w.slug }}</td>
                  <td>{{ w.status }}</td>
                  <td>{{ w.published_at ? (w.published_at | date:'d/M/y':'':'it') : '—' }}</td>
                </tr>
              </tbody>
            </table></div>
            <ins-empty *ngIf="!websites?.length" icon="layout-template" title="Nessun sito"></ins-empty>
          </div>
        </ng-container>
      </div>
      <div class="modal-footer"><button class="btn btn-light" type="button" (click)="closeEdit()">Chiudi</button></div>
    </div></div>
  </div>`,
})
export class AdminBusinessesComponent implements OnInit {
  items: any[] = []; meta: any; f: any = { q: '', status: '', plan: '' }; sel: (string | number)[] = []; bulkAction = 'publish'; loading = false;
  form: any = null; err: Record<string, string> = {}; busy = false; detailLoading = false;
  tab = 'profilo';
  baseTabs = [
    { k: 'profilo', l: 'Profilo' },
    { k: 'media', l: 'Foto e video' },
    { k: 'messaggi', l: 'Messaggi' },
    { k: 'prenotazione', l: 'Prenotazione' },
    { k: 'catalogo', l: 'Catalogo' },
    { k: 'pagamenti', l: 'Pagamenti' },
    { k: 'seo', l: 'SEO' },
  ];
  fis: any = { legal_name: '', vat_number: '', tax_code: '', rea_number: '', sdi_code: '', pec_email: '' };
  seo: any = { seo_title: '', seo_description: '', seo_noindex: false, og_title: '', og_description: '', twitter_title: '', twitter_description: '' };
  keywordsText = ''; tagsText = '';
  urlPath = '';
  bizRedirects: any[] = [];
  private primaryCatSlug = 'attivita';
  contactForm = { phone: '', email: '', pec: '' };
  contactsRaw: any[] = [];
  primaryLoc: any = null;
  media: any[] = [];
  products: any[] = [];
  members: any[] = [];
  websites: any[] = [];
  logoCover = { logo_url: null as string | null, cover_url: null as string | null, logo_media_id: null as number | null, cover_media_id: null as number | null };
  brandBusy = false;
  ownerName = ''; googlePlaceId = '';
  ownerUserId: number | null = null;
  ownerLabel = '';
  ownerEmail = '';
  ownerUserQ = '';
  ownerUserResults: any[] = [];
  private ownerUserTimer: any;
  bookings = { enabled: false, mode: 'request', external_url: '', intro: '', confirm_message: '' };
  adminBookings: any[] = [];
  bookingsLoading = false;
  adminCalYear = new Date().getFullYear();
  adminCalMonth = new Date().getMonth();
  adminSelectedDay: string | null = null;
  adminCalendarCells: Array<{ key: string; day: number; inMonth: boolean; bookings: any[] }> = [];
  adminWeekdays = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
  adminBookingForm: any = null;
  messaging = { enabled: false, intro: '', notify_email: '' };
  messages: any[] = []; messageStatus = ''; messagesLoading = false;
  ecommerce = { enabled: false, cart_enabled: false };
  adminProductForm: any = null;
  prodImgBusy = false;
  prodImgDragging = false;
  prodImgPreview = '';
  prodImportBusy = false;
  prodExportOpen = false;
  private prodImgObjectUrl = '';
  payments = {
    stripe_enabled: false,
    stripe_publishable_key: '',
    stripe_secret_key: '',
    stripe_secret_configured: false,
    paypal_enabled: false,
    paypal_email: '',
    nexi_enabled: false,
    nexi_merchant_code: '',
    nexi_terminal_id: '',
    cash_enabled: false,
    cash_instructions: '',
    bank_transfer_enabled: false,
    bank_iban: '',
    bank_holder: '',
    instructions: '',
  };
  catTree: any[] = []; rootCats: any[] = []; flatCats: any[] = [];
  primaryRootId: number | null = null; primaryChildId: number | null = null;

  readonly statusLabels: Record<string, string> = {
    published: 'Pubblicata', pending_review: 'In revisione', draft: 'Bozza', suspended: 'Sospesa', rejected: 'Respinta',
  };

  get dtCols(): any[] {
    const esc = (v: string) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const initialsOf = (name: string) => {
      const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
      return esc(((parts[0]?.[0] || '?') + (parts[1]?.[0] || '')).toUpperCase());
    };
    const labels = this.statusLabels;
    return [
      {
        key: 'name', label: 'Attivita\'', html: true,
        format: (b: any) => {
          const name = esc(b.name || '');
          const cats = Array.isArray(b.categories) ? b.categories.join(', ') : '';
          const sub = esc((b.is_verified ? '✓ ' : '') + (cats || b.slug || ''));
          const avatar = b.logo_url
            ? `<img class="biz-avatar" src="${esc(b.logo_url)}" alt="">`
            : `<span class="biz-avatar-ph" aria-hidden="true">${initialsOf(b.name || '?')}</span>`;
          return `<div class="biz-name-cell">${avatar}<div class="meta"><div class="title">${name}</div><div class="sub">${sub}</div></div></div>`;
        },
      },
      { key: 'city', label: "Citta'" },
      {
        key: 'plan', label: 'Piano', html: true,
        format: (b: any) => b.plan ? `<span class="badge badge-plan ${esc(b.plan)}">${esc(b.plan)}</span>` : '—',
      },
      {
        key: 'status', label: 'Stato', html: true,
        format: (b: any) => {
          const s = b.status || '';
          return `<span class="badge-status ${esc(s)}">${esc(labels[s] || s)}</span>`;
        },
      },
      { key: 'rating_avg', label: 'Voto', format: (b: any) => (b.rating_avg ? `${b.rating_avg} (${b.reviews_count})` : '—') },
    ];
  }

  private tabsCache: { k: string; l: string }[] = [];
  private tabsSig = '';
  get visibleTabs() {
    const sig = `${this.members?.length || 0}:${this.websites?.length || 0}`;
    if (sig !== this.tabsSig) {
      this.tabsSig = sig;
      const extra: { k: string; l: string }[] = [];
      if (this.members?.length) { extra.push({ k: 'team', l: 'Team' }); }
      if (this.websites?.length) { extra.push({ k: 'siti', l: 'Siti' }); }
      this.tabsCache = [...this.baseTabs, ...extra];
    }
    return this.tabsCache;
  }
  trackBizTab = (_: number, t: { k: string }) => t.k;
  get primaryChildren(): any[] {
    if (this.primaryRootId == null) { return []; }
    const root = this.catTree.find((c: any) => Number(c.id) === Number(this.primaryRootId));
    return root?.children || [];
  }
  get effectivePrimaryId(): number | null {
    const id = this.primaryChildId ?? this.primaryRootId;
    return id == null || !Number.isFinite(Number(id)) ? null : Number(id);
  }
  /** Confronto ID categoria per i select (evita mismatch number/string). */
  compareCatId = (a: any, b: any): boolean => {
    if (a == null && b == null) { return true; }
    if (a == null || b == null) { return false; }
    return Number(a) === Number(b);
  };
  trackCatId = (_: number, c: any) => Number(c?.id);
  get slugPreviewPath(): string {
    const slug = (this.form?.slug || '').trim() || '…';
    return `/attivita/${this.primaryCatSlug || 'attivita'}/${slug}`;
  }
  readonly seoDescFallback = 'Meta description della scheda attivita.';
  readonly seoOgFallback = 'Descrizione di anteprima social.';
  readonly seoTwFallback = 'Descrizione card Twitter.';

  get seoPreviewDomain(): string {
    try { return (typeof location !== 'undefined' && location.host) ? location.host : 'bizweek.it'; } catch { return 'bizweek.it'; }
  }
  get seoCoverUrl(): string | null {
    return this.logoCover?.cover_url || this.logoCover?.logo_url || null;
  }
  /** Media galleria/video (esclude logo e copertina, gestiti nel tab Profilo). */
  get galleryMedia(): any[] {
    return (this.media || []).filter((m: any) => !['logo', 'cover'].includes(String(m?.collection || '')));
  }
  get seoCoverBg(): string | null {
    const url = this.seoCoverUrl;
    if (!url) { return null; }
    const safe = String(url).replace(/"/g, '\\"');
    return `url("${safe}")`;
  }
  get seoGoogleUrl(): string {
    const path = (this.slugPreviewPath || '/attivita').replace(/^\//, '');
    return `${this.seoPreviewDomain} › ${path.replace(/\//g, ' › ')}`;
  }
  get seoSerpDescription(): string {
    return String(this.seo?.seo_description || this.form?.short_description || this.seoDescFallback).trim();
  }
  get seoOgDescription(): string {
    return String(this.seo?.og_description || this.seo?.seo_description || this.form?.short_description || this.seoOgFallback).trim();
  }
  get seoTwitterDescription(): string {
    return String(this.seo?.twitter_description || this.seo?.og_description || this.seo?.seo_description || this.form?.short_description || this.seoTwFallback).trim();
  }
  get seoSchemaPreview(): string {
    const name = this.form?.name || 'Attivita';
    const desc = this.seoSerpDescription === this.seoDescFallback ? '' : this.seoSerpDescription;
    const path = this.slugPreviewPath || '/attivita';
    return JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'LocalBusiness',
      name,
      description: String(desc || '').slice(0, 160),
      url: `https://${this.seoPreviewDomain}${path}`,
      image: this.seoCoverUrl || undefined,
    }, null, 2);
  }

  autoFillSeo() {
    if (!this.form) { return; }
    const name = String(this.form.name || 'Attivita').trim();
    const city = String(this.form.primary_location?.city || this.form.city || '').trim();
    const cat = String(this.form.primary_category?.name || '').trim();
    const title = [name, cat, city ? `a ${city}` : ''].filter(Boolean).join(' — ').slice(0, 70);
    const description = String(this.form.short_description || this.form.description || `Scopri ${name}${city ? ` a ${city}` : ''}: contatti, servizi, orari e informazioni utili.`).replace(/\s+/g, ' ').trim().slice(0, 170);
    // Sovrascrive i campi generabili: il pulsante deve sempre produrre un risultato visibile.
    this.seo.seo_title = title;
    this.seo.seo_description = description;
    this.seo.og_title = title;
    this.seo.og_description = description;
    this.seo.twitter_title = title;
    this.seo.twitter_description = description;
    const tags = String(this.tagsText || '').split(',').map(t => t.trim()).filter(Boolean).slice(0, 5);
    this.keywordsText = [name, cat, city, ...tags].filter(Boolean).join('\n');
    this.toast.ok('Campi SEO compilati: controlla e salva');
  }

  onSlugInput(v: string) {
    if (!this.form) { return; }
    const cleaned = String(v || '')
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 180);
    if (cleaned !== this.form.slug) {
      this.form.slug = cleaned;
    }
  }

  constructor(private api: ApiService, private toast: ToastService, private confirm: ConfirmService) {}
  ngOnInit() { this.load(1); }
  load(page: number) {
    this.loading = true;
    this.api.page<any>('/admin/businesses', { ...this.f, page }).subscribe({
      next: r => { this.items = r.items; this.meta = r.meta; this.sel = []; this.loading = false; },
      error: e => { this.loading = false; this.toast.error(apiError(e)); },
    });
  }
  onSel(ids: (string | number)[]) { this.sel = ids; }
  private async reason(action: string): Promise<string | null | undefined> {
    if (!['reject', 'suspend'].includes(action)) return undefined;
    return this.confirm.prompt({
      title: action === 'reject' ? 'Motivo del rifiuto' : 'Motivo della sospensione',
      text: 'Visibile al titolare dell\'attivita\'.',
      placeholder: 'Scrivi la motivazione...',
      required: action === 'reject',
      confirmText: 'Continua',
    });
  }
  async act(b: any, action: string) {
    const reason = await this.reason(action);
    if (['reject', 'suspend'].includes(action) && reason === null) { return; }
    this.api.post(`/admin/businesses/${b.id}/${action}`, { reason: reason || null }).subscribe({ next: () => { this.toast.ok('Operazione eseguita'); this.load(this.meta?.pagination?.page || 1); }, error: e => this.toast.error(apiError(e)) });
  }
  async bulk() {
    if (!this.sel.length) { return; }
    const reason = await this.reason(this.bulkAction);
    if (['reject', 'suspend'].includes(this.bulkAction) && reason === null) { return; }
    this.api.post<any>('/admin/businesses/bulk', { ids: this.sel, action: this.bulkAction, reason: reason || null }).subscribe({ next: r => { this.toast.ok(r.updated + ' attivita\' aggiornate'); this.load(1); }, error: e => this.toast.error(apiError(e)) });
  }
  async remove(b: any) {
    const ok = await this.confirm.confirm({
      title: 'Eliminare attivita\'?',
      text: `Eliminare "${b.name}"? Operazione irreversibile.`,
      confirmText: 'Elimina',
      danger: true,
    });
    if (!ok) { return; }
    this.api.delete(`/admin/businesses/${b.id}`).subscribe({
      next: () => { this.toast.ok('Attivita\' eliminata'); this.load(this.meta?.pagination?.page || 1); },
      error: e => this.toast.error(apiError(e)),
    });
  }
  bulkRemove(ids: (string | number)[]) {
    this.api.post<any>('/admin/businesses/bulk-delete', { ids }).subscribe({
      next: r => {
        const msg = r.deleted + ' eliminat' + (r.deleted === 1 ? 'a' : 'e') + (r.skipped ? `, ${r.skipped} saltat` + (r.skipped === 1 ? 'a' : 'e') : '');
        this.toast.ok(msg);
        this.load(1);
      },
      error: e => this.toast.error(apiError(e)),
    });
  }

  closeEdit() {
    this.form = null;
    this.detailLoading = false;
    this.err = {};
    this.tab = 'profilo';
  }

  openEdit(b: any) {
    this.err = {};
    this.tab = 'profilo';
    this.detailLoading = true;
    this.form = { id: b.id, name: b.name, status: b.status, plan: b.plan };
    this.resetSheetState();
    forkJoin({
      detail: this.api.get<any>('/admin/businesses/' + b.id),
      cats: this.api.get<any[]>('/public/categories').pipe(catchError(() => of([]))),
    }).subscribe({
      next: ({ detail, cats }) => {
        const biz = detail.business || detail;
        this.hydrateFromDetail(biz, cats || []);
        this.detailLoading = false;
      },
      error: e => { this.detailLoading = false; this.form = null; this.toast.error(apiError(e)); },
    });
  }

  private esc(v: string): string {
    return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  private initials(name: string): string {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    const a = (parts[0]?.[0] || '?') + (parts[1]?.[0] || '');
    return this.esc(a.toUpperCase());
  }

  private resetSheetState() {
    this.fis = { legal_name: '', vat_number: '', tax_code: '', rea_number: '', sdi_code: '', pec_email: '' };
    this.seo = { seo_title: '', seo_description: '', seo_noindex: false, og_title: '', og_description: '', twitter_title: '', twitter_description: '' };
    this.keywordsText = ''; this.tagsText = '';
    this.urlPath = ''; this.bizRedirects = []; this.primaryCatSlug = 'attivita';
    this.contactForm = { phone: '', email: '', pec: '' };
    this.contactsRaw = []; this.primaryLoc = null; this.media = []; this.products = [];
    this.members = []; this.websites = [];
    this.logoCover = { logo_url: null, cover_url: null, logo_media_id: null, cover_media_id: null };
    this.brandBusy = false;
    this.ownerName = ''; this.googlePlaceId = '';
    this.ownerUserId = null; this.ownerLabel = ''; this.ownerEmail = '';
    this.ownerUserQ = ''; this.ownerUserResults = [];
    this.bookings = { enabled: false, mode: 'request', external_url: '', intro: '', confirm_message: '' };
    this.adminBookings = [];
    this.bookingsLoading = false;
    this.adminCalYear = new Date().getFullYear();
    this.adminCalMonth = new Date().getMonth();
    this.adminSelectedDay = null;
    this.adminCalendarCells = [];
    this.adminBookingForm = null;
    this.cancelAdminProduct();
    this.messages = []; this.messageStatus = ''; this.messagesLoading = false;
    this.messaging = { enabled: false, intro: '', notify_email: '' };
    this.ecommerce = { enabled: false, cart_enabled: false };
    this.payments = {
      stripe_enabled: false, stripe_publishable_key: '', stripe_secret_key: '', stripe_secret_configured: false,
      paypal_enabled: false, paypal_email: '',
      nexi_enabled: false, nexi_merchant_code: '', nexi_terminal_id: '',
      cash_enabled: false, cash_instructions: '',
      bank_transfer_enabled: false, bank_iban: '', bank_holder: '', instructions: '',
    };
    this.primaryRootId = null; this.primaryChildId = null;
  }

  private hydrateFromDetail(biz: any, cats: any[]) {
    const planCode = biz.entitlements?.plan?.code || biz.plan || this.form?.plan || null;
    this.form = {
      id: biz.id,
      name: biz.name || '',
      slug: biz.slug || '',
      status: biz.status || '',
      plan: planCode,
      short_description: biz.short_description || '',
      description: typeof biz.description === 'string' ? biz.description : (biz.description?.text || ''),
      founded_year: biz.founded_year || null,
    };
    this.fis = {
      legal_name: biz.legal_name || '',
      vat_number: biz.vat_number || '',
      tax_code: biz.tax_code || '',
      rea_number: biz.rea_number || '',
      sdi_code: biz.sdi_code || '',
      pec_email: biz.pec_email || '',
    };
    this.seo = {
      seo_title: biz.seo_title || '',
      seo_description: biz.seo_description || '',
      seo_noindex: !!biz.seo_noindex,
      og_title: biz.og_title || '',
      og_description: biz.og_description || '',
      twitter_title: biz.twitter_title || '',
      twitter_description: biz.twitter_description || '',
    };
    this.keywordsText = Array.isArray(biz.keywords) ? biz.keywords.join('\n') : '';
    this.tagsText = (biz.tags || []).map((t: any) => t.name ?? t).join(', ');
    this.urlPath = biz.url_path || '';
    this.bizRedirects = biz.redirects || [];
    this.primaryCatSlug = biz.categories?.find((c: any) => c.is_primary)?.slug
      || biz.categories?.[0]?.slug
      || (this.urlPath.match(/^\/attivita\/([^/]+)\//) || [])[1]
      || 'attivita';
    this.contactsRaw = biz.contacts || [];
    this.contactForm = {
      phone: this.pickContact('phone') || this.pickContact('mobile') || '',
      email: this.pickContact('email') || '',
      pec: this.pickContact('pec') || biz.pec_email || '',
    };
    const locs = biz.locations || [];
    this.primaryLoc = locs.find((l: any) => l.is_primary) || locs[0] || null;
    this.media = biz.media || [];
    this.products = biz.products || [];
    this.members = biz.members || [];
    this.websites = biz.websites || [];
    this.logoCover = {
      logo_url: biz.logo_url || null,
      cover_url: biz.cover_url || null,
      logo_media_id: biz.logo_media_id || null,
      cover_media_id: biz.cover_media_id || null,
    };
    const s = biz.settings || {};
    this.ownerName = s.owner_name || '';
    this.googlePlaceId = s.google_place_id || '';
    const owner = biz.owner || (biz.members || []).find((m: any) => m.role === 'business_owner') || null;
    this.ownerUserId = biz.owner_user_id ?? owner?.id ?? null;
    this.ownerLabel = owner ? `${owner.first_name || ''} ${owner.last_name || ''}`.trim() : '';
    this.ownerEmail = owner?.email || '';
    this.ownerUserQ = '';
    this.ownerUserResults = [];
    this.bookings = { ...this.bookings, ...(s.bookings || {}) };
    this.messaging = { ...this.messaging, ...(s.messaging || {}) };
    this.ecommerce = { ...this.ecommerce, ...(s.ecommerce || {}) };
    this.payments = { ...this.payments, ...(s.payments || {}), stripe_secret_key: '' };

    this.catTree = this.normalizeCatTree(cats || []);
    this.rootCats = this.catTree.slice();
    const flat: any[] = [];
    const walk = (l: any[]) => l.forEach(c => { flat.push(c); walk(c.children || []); });
    walk(this.catTree);
    this.flatCats = flat;
    const secondary = (biz.categories || [])
      .filter((c: any) => !c.is_primary)
      .map((c: any) => Number(c.id))
      .filter((id: number) => Number.isFinite(id));
    this.lastSecondaryIds = secondary;
    const primaryRaw = (biz.categories || []).find((c: any) => !!c.is_primary)
      || (biz.categories || [])[0]
      || null;
    this.applyPrimaryFromIds(
      primaryRaw ? Number(primaryRaw.id) : null,
      secondary,
      primaryRaw,
    );
  }

  /** Albero categorie con id/parent_id sempre number (select ngModel stabile). */
  private normalizeCatTree(cats: any[]): any[] {
    return (cats || []).map((c: any) => ({
      ...c,
      id: Number(c.id),
      parent_id: c.parent_id == null || c.parent_id === '' ? null : Number(c.parent_id),
      depth: Number(c.depth ?? 0),
      children: this.normalizeCatTree(c.children || []),
    })).filter((c: any) => Number.isFinite(c.id));
  }

  private pickContact(type: string): string {
    const items = this.contactsRaw.filter((c: any) => c.type === type);
    return (items.find((c: any) => c.is_primary) || items[0])?.value || '';
  }

  private applyPrimaryFromIds(primaryId: number | null, _secondary: number[], fromBiz?: any) {
    let root: number | null = null;
    let child: number | null = null;
    if (primaryId != null && Number.isFinite(primaryId)) {
      const cat = this.flatCats.find(c => Number(c.id) === primaryId);
      const parentId = cat?.parent_id != null
        ? Number(cat.parent_id)
        : (fromBiz?.parent_id != null && fromBiz.parent_id !== '' ? Number(fromBiz.parent_id) : null);
      const depth = Number(cat?.depth ?? fromBiz?.depth ?? 0);
      if (parentId != null && Number.isFinite(parentId) && depth > 0) {
        root = parentId;
        child = primaryId;
      } else {
        root = primaryId;
        child = null;
      }
    }
    // Reset + reapply: dopo *ngFor delle option il select altrimenti resta su "Seleziona".
    this.primaryRootId = null;
    this.primaryChildId = null;
    queueMicrotask(() => {
      this.primaryRootId = root;
      this.primaryChildId = child;
    });
  }

  onPrimaryRootChange(id: number | null) {
    this.primaryRootId = id == null || id === ('' as any) ? null : Number(id);
    this.primaryChildId = null;
  }

  private buildContactsPayload(): any[] {
    const keep = this.contactsRaw
      .filter((c: any) => !['phone', 'mobile', 'email', 'pec'].includes(c.type))
      .map((c: any) => ({
        type: c.type, value: c.value, label: c.label || null,
        is_primary: !!c.is_primary, is_public: c.is_public !== false, location_id: c.location_id || null,
      }));
    const add = (type: string, value: string, isPrimary = false) => {
      const v = (value || '').trim();
      if (!v) { return; }
      keep.push({ type, value: v, label: null, is_primary: isPrimary, is_public: true, location_id: null });
    };
    add('phone', this.contactForm.phone, true);
    add('email', this.contactForm.email, !keep.some(c => c.type === 'email' && c.is_primary));
    add('pec', this.contactForm.pec);
    return keep;
  }

  private put(payload: any, msg: string) {
    if (!this.form?.id) { return; }
    this.busy = true; this.err = {};
    this.api.put<any>(`/admin/businesses/${this.form.id}`, payload).subscribe({
      next: d => {
        this.busy = false;
        const biz = d.business || d;
        this.hydrateFromDetail(biz, this.catTree);
        this.toast.ok(msg);
        this.load(this.meta?.pagination?.page || 1);
      },
      error: e => { this.busy = false; this.err = fieldErrors(e); this.toast.error(apiError(e)); },
    });
  }

  private lastSecondaryIds: number[] = [];

  memberRoleLabel(m: any): string {
    const map: Record<string, string> = { business_owner: 'Titolare', business_editor: 'Collaboratore' };
    return map[m?.role] || m?.role || (m?.role_id ? `#${m.role_id}` : '—');
  }

  searchOwnerUsers(q: string) {
    clearTimeout(this.ownerUserTimer);
    const term = (q || '').trim();
    if (term.length < 2) { this.ownerUserResults = []; return; }
    this.ownerUserTimer = setTimeout(() => {
      this.api.page<any>('/admin/users', { page: 1, q: term, per_page: 12, status: 'active', role: 'user' }).subscribe({
        next: r => { this.ownerUserResults = r.items || []; },
        error: () => { this.ownerUserResults = []; },
      });
    }, 250);
  }

  pickOwnerUser(u: any) {
    this.ownerUserId = u.id;
    this.ownerLabel = `${u.first_name || ''} ${u.last_name || ''}`.trim() || u.email || `#${u.id}`;
    this.ownerEmail = u.email || '';
    this.ownerUserQ = '';
    this.ownerUserResults = [];
    if (!this.ownerName?.trim()) {
      this.ownerName = this.ownerLabel;
    }
  }

  clearOwner() {
    this.ownerUserId = null;
    this.ownerLabel = '';
    this.ownerEmail = '';
    this.ownerUserQ = '';
    this.ownerUserResults = [];
  }

  saveProfilo() {
    const tags = this.tagsText.split(',').map(t => t.trim()).filter(Boolean).slice(0, 20);
    const pec = (this.contactForm.pec || '').trim();
    const slug = String(this.form?.slug || '').trim();
    if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      this.err = { ...this.err, slug: 'Slug non valido (solo lettere minuscole, numeri e trattini)' };
      this.toast.error(this.err['slug']);
      return;
    }
    const payload: any = {
      name: this.form.name,
      slug,
      short_description: this.form.short_description || null,
      description: this.form.description || null,
      founded_year: this.form.founded_year || null,
      legal_name: this.fis.legal_name || null,
      vat_number: this.fis.vat_number || null,
      tax_code: this.fis.tax_code || null,
      rea_number: this.fis.rea_number || null,
      sdi_code: this.fis.sdi_code || null,
      pec_email: pec || this.fis.pec_email || null,
      owner_user_id: this.ownerUserId,
      settings: { owner_name: this.ownerName || null, google_place_id: this.googlePlaceId || null },
      contacts: this.buildContactsPayload(),
      tags,
    };
    if (this.effectivePrimaryId) {
      payload.primary_id = this.effectivePrimaryId;
      payload.secondary_ids = (this.lastSecondaryIds || [])
        .filter((id: number) => id !== this.effectivePrimaryId)
        .slice(0, 4);
    }
    this.put(payload, 'Profilo salvato');
  }

  saveMessaging() {
    this.put({ settings: { messaging: this.messaging } }, 'Messaggi salvati');
  }
  setBizTab(k: string) {
    this.tab = k;
    if (k === 'prenotazione') { this.loadAdminBookings(); }
    if (k === 'messaggi') { this.loadMessages(); }
    if (k === 'catalogo') { this.loadAdminProducts(); }
  }

  loadMessages() {
    if (!this.form?.id) { return; }
    this.messagesLoading = true;
    this.api.get<any>(`/admin/businesses/${this.form.id}/messages`, { status: this.messageStatus }).subscribe({
      next: r => { this.messages = r.items || r.data || []; this.messagesLoading = false; },
      error: e => { this.messages = []; this.messagesLoading = false; this.toast.error(apiError(e)); },
    });
  }
  setMessageStatus(m: any) {
    this.api.put(`/admin/businesses/${this.form.id}/messages/${m.id}`, { status: m.status }).subscribe({ error: e => { this.toast.error(apiError(e)); this.loadMessages(); } });
  }

  productAvailabilityLabel(v: string): string {
    return ({ in_stock: 'Disponibile', out_of_stock: 'Esaurito', on_request: 'Su richiesta', preorder: 'Preordine' } as Record<string, string>)[v] || '—';
  }
  loadAdminProducts() {
    if (!this.form?.id) { return; }
    this.api.get<any[]>(`/admin/businesses/${this.form.id}/products`).subscribe({ next: p => this.products = p || [], error: e => this.toast.error(apiError(e)) });
  }
  async downloadProductModel() {
    try { await downloadProductTemplate(); }
    catch (e: any) { this.toast.error(e?.message || 'Impossibile scaricare il modello'); }
  }
  async exportAdminProducts(format: 'csv' | 'xls' | 'xlsx' | 'pdf' | 'print') {
    this.prodExportOpen = false;
    try {
      const name = this.form?.name ? `Prodotti — ${this.form.name}` : 'Catalogo prodotti';
      await exportProducts(format, this.products || [], name);
    } catch (e: any) {
      this.toast.error(e?.message || 'Esportazione non riuscita');
    }
  }
  async onAdminImportProducts(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !this.form?.id) { return; }
    this.prodImportBusy = true;
    try {
      const rows = await parseCatalogFile(file);
      const withSku = rows.filter(r => !!r.sku).length;
      const ok = await this.confirm.confirm({
        title: 'Importare catalogo?',
        text: `Trovate ${rows.length} righe (${withSku} con SKU: aggiornamento se lo SKU esiste). Continuare?`,
        confirmText: 'Importa',
      });
      if (!ok) { this.prodImportBusy = false; return; }
      this.api.post<any>(`/admin/businesses/${this.form.id}/products/import`, { items: rows }).subscribe({
        next: r => {
          this.prodImportBusy = false;
          const errN = (r.errors || []).length;
          this.toast.ok(`Import: ${r.created || 0} creati, ${r.updated || 0} aggiornati` + (errN ? `, ${errN} errori` : ''));
          this.loadAdminProducts();
        },
        error: e => { this.prodImportBusy = false; this.toast.error(apiError(e)); },
      });
    } catch (e: any) {
      this.prodImportBusy = false;
      this.toast.error(e?.message || 'File non valido');
    }
  }
  editAdminProduct(p?: any) {
    this.revokeProdImgObjectUrl();
    this.adminProductForm = p
      ? { ...p, media_id: p.media_id ?? null }
      : { name: '', description: '', is_active: true, sku: '', price: null, sale_price: null, availability: 'in_stock', brand: '', media_id: null, media_url: null };
    this.prodImgPreview = p?.media_url || '';
    this.prodImgBusy = false;
    this.prodImgDragging = false;
    setTimeout(() => {
      const el = document.getElementById('admin-product-form');
      const body = el?.closest('.modal-body') as HTMLElement | null;
      if (!el || !body) { return; }
      const top = el.offsetTop - 12;
      body.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    }, 50);
  }
  cancelAdminProduct() {
    this.revokeProdImgObjectUrl();
    this.adminProductForm = null;
    this.prodImgPreview = '';
    this.prodImgBusy = false;
    this.prodImgDragging = false;
  }
  onProdImgDragOver(ev: DragEvent) {
    ev.preventDefault();
    this.prodImgDragging = true;
  }
  onProdImgDrop(ev: DragEvent) {
    ev.preventDefault();
    this.prodImgDragging = false;
    const file = ev.dataTransfer?.files?.[0];
    if (file) { this.handleProductImageFile(file); }
  }
  uploadProductImage(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) { this.handleProductImageFile(file); }
  }
  private handleProductImageFile(file: File) {
    if (!this.form?.id || !this.adminProductForm) { return; }
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      this.toast.error('Formato non supportato. Usa JPG, PNG o WEBP.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      this.toast.error('Immagine troppo grande (max 8 MB).');
      return;
    }
    this.revokeProdImgObjectUrl();
    this.prodImgObjectUrl = URL.createObjectURL(file);
    this.prodImgPreview = this.prodImgObjectUrl;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('collection', 'product');
    if (this.adminProductForm.name) { fd.append('alt_text', String(this.adminProductForm.name)); }
    this.prodImgBusy = true;
    this.api.upload<any>(`/admin/businesses/${this.form.id}/media`, fd).subscribe({
      next: r => {
        this.prodImgBusy = false;
        const m = r.media || r;
        this.adminProductForm.media_id = m.id;
        this.adminProductForm.media_url = m.url || this.prodImgPreview;
        this.prodImgPreview = m.url || this.prodImgPreview;
        if (m?.id) {
          this.media = [m, ...(this.media || []).filter((x: any) => x.id !== m.id)];
        }
        this.toast.ok('Foto prodotto caricata');
      },
      error: e => { this.prodImgBusy = false; this.toast.error(apiError(e)); },
    });
  }
  clearProductImage() {
    if (!this.adminProductForm) { return; }
    this.adminProductForm.media_id = null;
    this.adminProductForm.media_url = null;
    this.revokeProdImgObjectUrl();
    this.prodImgPreview = '';
  }
  onProductMediaPick(mediaId: number | null) {
    if (!this.adminProductForm) { return; }
    this.adminProductForm.media_id = mediaId;
    if (!mediaId) {
      this.revokeProdImgObjectUrl();
      this.prodImgPreview = '';
      this.adminProductForm.media_url = null;
      return;
    }
    const m = (this.media || []).find((x: any) => x.id === mediaId);
    this.revokeProdImgObjectUrl();
    this.prodImgPreview = m?.url || '';
    this.adminProductForm.media_url = m?.url || null;
  }
  private revokeProdImgObjectUrl() {
    if (this.prodImgObjectUrl) {
      URL.revokeObjectURL(this.prodImgObjectUrl);
      this.prodImgObjectUrl = '';
    }
  }
  saveAdminProduct() {
    if (!this.form?.id || !String(this.adminProductForm?.name || '').trim()) { this.toast.error('Inserisci il nome del prodotto'); return; }
    const body: any = {
      name: String(this.adminProductForm.name).trim(),
      description: this.adminProductForm.description || null,
      is_active: !!this.adminProductForm.is_active,
      sku: this.adminProductForm.sku || null,
      brand: this.adminProductForm.brand || null,
      availability: this.adminProductForm.availability || 'in_stock',
      price: this.adminProductForm.price === '' || this.adminProductForm.price == null ? null : Number(this.adminProductForm.price),
      sale_price: this.adminProductForm.sale_price === '' || this.adminProductForm.sale_price == null ? null : Number(this.adminProductForm.sale_price),
      media_id: this.adminProductForm.media_id || null,
    };
    this.busy = true;
    const req = this.adminProductForm.id
      ? this.api.put(`/admin/businesses/${this.form.id}/products/${this.adminProductForm.id}`, body)
      : this.api.post(`/admin/businesses/${this.form.id}/products`, body);
    req.subscribe({
      next: () => { this.busy = false; this.cancelAdminProduct(); this.toast.ok('Prodotto salvato'); this.loadAdminProducts(); },
      error: e => { this.busy = false; this.err = fieldErrors(e); this.toast.error(apiError(e)); },
    });
  }
  async removeAdminProduct(p: any) {
    const ok = await this.confirm.confirm({
      title: 'Eliminare prodotto?',
      text: `Rimuovere "${p.name}" dal catalogo?`,
      confirmText: 'Elimina',
      danger: true,
    });
    if (!ok) { return; }
    this.api.delete(`/admin/businesses/${this.form.id}/products/${p.id}`).subscribe({
      next: () => { this.toast.ok('Prodotto eliminato'); this.loadAdminProducts(); },
      error: e => this.toast.error(apiError(e)),
    });
  }
  saveBookings() {
    this.put({ settings: { bookings: this.bookings } }, 'Prenotazioni salvate');
  }
  toggleBookingsEnabled(on: boolean) {
    this.bookings.enabled = !!on;
    if (on && !this.bookings.mode) { this.bookings.mode = 'request'; }
    this.saveBookings();
    if (on) { this.loadAdminBookings(); }
  }

  get adminCalMonthLabel(): string {
    return new Date(this.adminCalYear, this.adminCalMonth, 1).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
  }
  get adminSelectedDayLabel(): string {
    if (!this.adminSelectedDay) { return ''; }
    const [y, m, d] = this.adminSelectedDay.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
  }
  get adminDayBookings(): any[] {
    if (!this.adminSelectedDay) { return []; }
    return (this.adminBookings || []).filter(b => String(b.starts_at).slice(0, 10) === this.adminSelectedDay);
  }

  bookStatusLabel(s: string): string {
    return ({ pending: 'In attesa', confirmed: 'Confermata', cancelled: 'Annullata', completed: 'Completata', no_show: 'No-show' } as Record<string, string>)[s] || s;
  }
  adminBookingTitle(b: any): string {
    const name = b?.customer_name || '';
    const service = b?.service ? (' - ' + b.service) : '';
    return name + service;
  }

  private adminMonthRange(): { from: string; to: string } {
    const from = new Date(this.adminCalYear, this.adminCalMonth, 1);
    const to = new Date(this.adminCalYear, this.adminCalMonth + 1, 0);
    const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return { from: fmt(from), to: fmt(to) };
  }

  loadAdminBookings() {
    if (!this.form?.id) { return; }
    this.bookingsLoading = true;
    const { from, to } = this.adminMonthRange();
    this.api.get<any>(`/admin/businesses/${this.form.id}/bookings`, { from, to }).subscribe({
      next: r => {
        this.bookingsLoading = false;
        this.adminBookings = Array.isArray(r) ? r : (r.items || r.data || []);
        this.buildAdminCalendar();
      },
      error: e => { this.bookingsLoading = false; this.adminBookings = []; this.buildAdminCalendar(); this.toast.error(apiError(e)); },
    });
  }

  shiftAdminMonth(delta: number) {
    const d = new Date(this.adminCalYear, this.adminCalMonth + delta, 1);
    this.adminCalYear = d.getFullYear();
    this.adminCalMonth = d.getMonth();
    this.adminSelectedDay = null;
    this.adminBookingForm = null;
    this.loadAdminBookings();
  }

  buildAdminCalendar() {
    const first = new Date(this.adminCalYear, this.adminCalMonth, 1);
    const startOffset = (first.getDay() + 6) % 7;
    const start = new Date(this.adminCalYear, this.adminCalMonth, 1 - startOffset);
    const byDay: Record<string, any[]> = {};
    (this.adminBookings || []).forEach(b => {
      const key = String(b.starts_at).slice(0, 10);
      (byDay[key] ||= []).push(b);
    });
    const cells: typeof this.adminCalendarCells = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      cells.push({ key, day: d.getDate(), inMonth: d.getMonth() === this.adminCalMonth, bookings: byDay[key] || [] });
    }
    this.adminCalendarCells = cells;
    if (!this.adminSelectedDay) {
      const today = new Date();
      const tkey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      this.adminSelectedDay = cells.find(c => c.key === tkey && c.inMonth)?.key || cells.find(c => c.inMonth)?.key || null;
    }
  }

  selectAdminDay(cell: { key: string }) {
    this.adminSelectedDay = cell.key;
  }

  private toLocalInput(iso: string | Date | null | undefined): string {
    if (!iso) { return ''; }
    const d = new Date(iso);
    if (isNaN(d.getTime())) { return ''; }
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  openAdminBookingForm(b?: any) {
    this.err = {};
    if (b) {
      this.adminBookingForm = {
        ...b,
        starts_local: this.toLocalInput(b.starts_at),
        service: b.service || '',
        party_size: b.party_size ?? null,
        notes: b.notes || '',
        customer_email: b.customer_email || '',
        customer_phone: b.customer_phone || '',
      };
    } else {
      const base = this.adminSelectedDay ? `${this.adminSelectedDay}T10:00` : this.toLocalInput(new Date());
      this.adminBookingForm = {
        customer_name: '', customer_email: '', customer_phone: '',
        starts_local: base, service: '', party_size: null, notes: '', status: 'confirmed',
      };
    }
  }

  saveAdminBooking() {
    if (!this.form?.id || !this.adminBookingForm) { return; }
    const body: any = {
      customer_name: (this.adminBookingForm.customer_name || '').trim(),
      customer_email: (this.adminBookingForm.customer_email || '').trim() || null,
      customer_phone: (this.adminBookingForm.customer_phone || '').trim() || null,
      starts_at: this.adminBookingForm.starts_local ? new Date(this.adminBookingForm.starts_local).toISOString() : null,
      service: (this.adminBookingForm.service || '').trim() || null,
      party_size: this.adminBookingForm.party_size || null,
      notes: (this.adminBookingForm.notes || '').trim() || null,
      status: this.adminBookingForm.status || 'confirmed',
    };
    this.busy = true; this.err = {};
    const req = this.adminBookingForm.id
      ? this.api.put(`/admin/businesses/${this.form.id}/bookings/${this.adminBookingForm.id}`, body)
      : this.api.post(`/admin/businesses/${this.form.id}/bookings`, body);
    req.subscribe({
      next: () => {
        this.busy = false;
        this.adminBookingForm = null;
        this.toast.ok('Evento salvato');
        this.loadAdminBookings();
      },
      error: e => { this.busy = false; this.err = fieldErrors(e); this.toast.error(apiError(e)); },
    });
  }

  async deleteAdminBooking(bk: any) {
    if (!this.form?.id || !bk?.id) { return; }
    const ok = await this.confirm.confirm({
      title: 'Eliminare evento?',
      text: `Eliminare la prenotazione di ${bk.customer_name}?`,
      confirmText: 'Elimina',
      danger: true,
    });
    if (!ok) { return; }
    this.api.delete(`/admin/businesses/${this.form.id}/bookings/${bk.id}`).subscribe({
      next: () => {
        this.toast.ok('Evento eliminato');
        if (this.adminBookingForm?.id === bk.id) { this.adminBookingForm = null; }
        this.loadAdminBookings();
      },
      error: e => this.toast.error(apiError(e)),
    });
  }
  saveEcommerce() {
    this.put({
      settings: { ecommerce: { enabled: !!this.ecommerce.enabled, cart_enabled: !!this.ecommerce.cart_enabled && !!this.ecommerce.enabled } },
    }, 'Catalogo aggiornato');
  }
  savePayments() {
    const pay: any = {
      stripe_enabled: !!this.payments.stripe_enabled,
      stripe_publishable_key: (this.payments.stripe_publishable_key || '').trim() || null,
      paypal_enabled: !!this.payments.paypal_enabled,
      paypal_email: (this.payments.paypal_email || '').trim() || null,
      nexi_enabled: !!this.payments.nexi_enabled,
      nexi_merchant_code: (this.payments.nexi_merchant_code || '').trim() || null,
      nexi_terminal_id: (this.payments.nexi_terminal_id || '').trim() || null,
      cash_enabled: !!this.payments.cash_enabled,
      cash_instructions: (this.payments.cash_instructions || '').trim() || null,
      bank_transfer_enabled: !!this.payments.bank_transfer_enabled,
      bank_iban: (this.payments.bank_iban || '').trim() || null,
      bank_holder: (this.payments.bank_holder || '').trim() || null,
      instructions: (this.payments.instructions || '').trim() || null,
    };
    const secret = (this.payments.stripe_secret_key || '').trim();
    if (secret) { pay.stripe_secret_key = secret; }
    this.put({ settings: { payments: pay } }, 'Pagamenti salvati');
  }

  uploadBrand(ev: Event, collection: 'logo' | 'cover' | 'gallery') {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f || !this.form?.id) { return; }
    const fd = new FormData();
    fd.append('file', f);
    fd.append('collection', collection);
    this.brandBusy = true;
    this.api.upload<any>(`/admin/businesses/${this.form.id}/media`, fd).subscribe({
      next: r => {
        this.brandBusy = false;
        input.value = '';
        this.logoCover = {
          logo_url: r.logo_url ?? this.logoCover.logo_url,
          cover_url: r.cover_url ?? this.logoCover.cover_url,
          logo_media_id: r.logo_media_id ?? this.logoCover.logo_media_id,
          cover_media_id: r.cover_media_id ?? this.logoCover.cover_media_id,
        };
        if (r.media) {
          this.media = [r.media, ...(this.media || []).filter((m: any) => m.id !== r.media.id)];
        }
        this.toast.ok(collection === 'logo' ? 'Logo aggiornato' : collection === 'cover' ? 'Copertina aggiornata' : 'Foto aggiunta alla galleria');
        this.load(this.meta?.pagination?.page || 1);
      },
      error: e => { this.brandBusy = false; this.toast.error(apiError(e)); },
    });
  }

  clearBrand(field: 'logo_media_id' | 'cover_media_id') {
    if (!this.form?.id) { return; }
    this.brandBusy = true;
    this.api.put<any>(`/admin/businesses/${this.form.id}`, { [field]: null }).subscribe({
      next: d => {
        this.brandBusy = false;
        const biz = d.business || d;
        this.hydrateFromDetail(biz, this.catTree);
        this.toast.ok('Immagine rimossa');
        this.load(this.meta?.pagination?.page || 1);
      },
      error: e => { this.brandBusy = false; this.toast.error(apiError(e)); },
    });
  }

  saveSeo() {
    const keywords = this.keywordsText.split(/\n|,/).map(t => t.trim()).filter(Boolean).slice(0, 30);
    const slug = String(this.form?.slug || '').trim();
    if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      this.err = { ...this.err, slug: 'Slug non valido (solo lettere minuscole, numeri e trattini)' };
      this.toast.error(this.err['slug']);
      return;
    }
    this.put({
      slug,
      seo_title: this.seo.seo_title || null,
      seo_description: this.seo.seo_description || null,
      seo_noindex: !!this.seo.seo_noindex,
      og_title: this.seo.og_title || null,
      og_description: this.seo.og_description || null,
      twitter_title: this.seo.twitter_title || null,
      twitter_description: this.seo.twitter_description || null,
      keywords,
    }, 'SEO salvata');
  }
}


@Component({
  selector: 'ins-admin-moderation', standalone: true, imports: [...COMMON, ...SHARED, FormsModule],
  styles: [`
    .page-hero .form-select {
      background-color: rgba(255,255,255,.12); border-color: rgba(255,255,255,.28); color: #fff;
    }
    .page-hero .form-select option { color: #0F172A; }
  `],
  template: `
  <div class="page-hero d-flex flex-wrap justify-content-between align-items-end gap-2">
    <div>
      <div class="text-uppercase fw-bold opacity-75 fs-8 mb-1" style="letter-spacing:.08em">Moderazione</div>
      <h1 class="h3 mb-1">{{ mode === 'reports' ? 'Ticket' : 'Recensioni' }}</h1>
      <p class="mb-0 opacity-75 fs-7">{{ mode === 'reports' ? pageSubtitleReports : pageSubtitleReviews }}</p>
    </div>
    <div class="d-flex flex-wrap gap-2" *ngIf="mode === 'reviews'">
      <button type="button" class="btn btn-sm btn-light" (click)="openAddReview()">
        <lucide-icon name="plus" [size]="14" class="me-1"></lucide-icon> Aggiungi recensione
      </button>
      <select class="form-select form-select-sm w-auto" [(ngModel)]="revStatus" (change)="loadRev(1)">
        <option value="pending">Da moderare</option>
        <option value="approved">Pubblicate</option>
        <option value="rejected">Respinte</option>
        <option value="hidden">Nascoste</option>
      </select>
    </div>
    <div class="d-flex flex-wrap gap-2" *ngIf="mode === 'reports'">
      <select class="form-select form-select-sm w-auto" [(ngModel)]="repStatus" (change)="loadRep(1)">
        <option value="">Aperti / in revisione</option>
        <option value="open">Aperti</option>
        <option value="in_review">In revisione</option>
        <option value="resolved">Risolti</option>
        <option value="dismissed">Archiviati</option>
      </select>
    </div>
  </div>

  <ins-datatable
    *ngIf="mode === 'reviews'"
    [columns]="revCols"
    [rows]="reviews"
    title="Recensioni"
    filename="recensioni"
    [serverMeta]="revMeta"
    [loading]="loading"
    [deletable]="false"
    [selectable]="false"
    (pageChange)="loadRev($event)"
    (searchChange)="revQ=$event; loadRev(1)">
    <ng-template #rowActions let-r>
      <button type="button" class="btn-icon success" (click)="moderate(r, 'approved')" title="Approva" aria-label="Approva"><lucide-icon name="check" [size]="15"></lucide-icon></button>
      <button type="button" class="btn-icon danger" (click)="moderate(r, 'rejected')" title="Respingi" aria-label="Respingi"><lucide-icon name="x" [size]="15"></lucide-icon></button>
      <button type="button" class="btn-icon warning" (click)="moderate(r, 'hidden')" title="Nascondi" aria-label="Nascondi"><lucide-icon name="eye-off" [size]="15"></lucide-icon></button>
    </ng-template>
  </ins-datatable>

  <ins-datatable
    *ngIf="mode === 'reports'"
    [columns]="repCols"
    [rows]="reports"
    title="Ticket"
    filename="ticket"
    [serverMeta]="repMeta"
    [loading]="loading"
    [deletable]="true"
    [selectable]="true"
    (pageChange)="loadRep($event)"
    (searchChange)="repQ=$event; loadRep(1)"
    (deleteMany)="bulkRemoveReports($event)">
    <ng-template #rowActions let-r>
      <button type="button" class="btn-icon info" *ngIf="r.status === 'open'" (click)="setReport(r, 'in_review')" title="Prendi in carico" aria-label="Prendi in carico"><lucide-icon name="inbox" [size]="15"></lucide-icon></button>
      <button type="button" class="btn-icon success" *ngIf="r.status === 'open' || r.status === 'in_review'" (click)="setReport(r, 'resolved')" title="Risolvi" aria-label="Risolvi"><lucide-icon name="circle-check" [size]="15"></lucide-icon></button>
      <button type="button" class="btn-icon warning" *ngIf="r.status === 'open' || r.status === 'in_review'" (click)="setReport(r, 'dismissed')" title="Archivia" aria-label="Archivia"><lucide-icon name="x" [size]="15"></lucide-icon></button>
      <button type="button" class="btn-icon danger" (click)="removeReport(r)" title="Elimina" aria-label="Elimina"><lucide-icon name="trash-2" [size]="15"></lucide-icon></button>
    </ng-template>
  </ins-datatable>

  <div class="modal d-block ins-modal-backdrop" *ngIf="addForm">
    <div class="modal-dialog modal-dialog-centered ins-modal"><div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title mb-0">Aggiungi recensione</h5>
        <button type="button" class="btn-close" (click)="closeAddReview()" aria-label="Chiudi"></button>
      </div>
      <div class="modal-body row g-3">
        <div class="col-12 position-relative">
          <label class="form-label fs-7 mb-0">Attivita'</label>
          <input class="form-control" placeholder="Cerca per nome..." [(ngModel)]="bizQ" (ngModelChange)="searchBiz($event)" autocomplete="off">
          <div class="fs-8 text-muted mt-1" *ngIf="addForm.business_id">Selezionata: {{ addForm.business_name }} (#{{ addForm.business_id }})</div>
          <div class="list-group position-absolute w-100 shadow-sm" style="z-index:5" *ngIf="bizResults.length">
            <button type="button" class="list-group-item list-group-item-action fs-7" *ngFor="let b of bizResults" (click)="pickBiz(b)">{{ b.name }} <span class="text-muted">— {{ b.slug }}</span></button>
          </div>
        </div>
        <div class="col-md-8">
          <label class="form-label fs-7 mb-0">Nome autore</label>
          <input class="form-control" [(ngModel)]="addForm.author_name" maxlength="100" placeholder="Es. Mario R.">
        </div>
        <div class="col-md-4">
          <label class="form-label fs-7 mb-0">Voto</label>
          <select class="form-select" [(ngModel)]="addForm.rating">
            <option [ngValue]="5">5 — Eccellente</option>
            <option [ngValue]="4">4 — Ottimo</option>
            <option [ngValue]="3">3 — Buono</option>
            <option [ngValue]="2">2 — Scarso</option>
            <option [ngValue]="1">1 — Pessimo</option>
          </select>
        </div>
        <div class="col-12">
          <label class="form-label fs-7 mb-0">Titolo (facoltativo)</label>
          <input class="form-control" [(ngModel)]="addForm.title" maxlength="150">
        </div>
        <div class="col-12">
          <label class="form-label fs-7 mb-0">Testo</label>
          <ins-rich-editor [(ngModel)]="addForm.body" output="plain" size="md" placeholder="Testo della recensione"></ins-rich-editor>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-light" (click)="closeAddReview()">Annulla</button>
        <button type="button" class="btn btn-primary" (click)="submitAddReview()" [disabled]="addBusy">Pubblica</button>
      </div>
    </div></div>
  </div>`,
})
export class AdminModerationComponent implements OnInit {
  mode: 'reviews' | 'reports' = 'reviews';
  readonly pageSubtitleReports = 'Ticket di supporto e segnalazioni da visitatori e utenti autenticati.';
  readonly pageSubtitleReviews = 'Approva, respingi o nascondi le recensioni delle attivita\'. Puoi anche aggiungerne di nuove (pubblicate subito).';
  reviews: any[] = []; revMeta: any; revStatus = 'pending'; revQ = '';
  reports: any[] = []; repMeta: any; repStatus = ''; repQ = '';
  loading = false;
  addForm: any = null;
  addBusy = false;
  bizQ = '';
  bizResults: any[] = [];
  private bizTimer: any;
  private esc(v: string) { return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  get revCols() {
    const esc = this.esc.bind(this);
    const labels: Record<string, string> = { pending: 'In attesa', published: 'Pubblicata', approved: 'Approvata', rejected: 'Respinta', hidden: 'Nascosta' };
    return [
      {
        key: '_rating', label: 'Voto / titolo', html: true,
        format: (r: any) => {
          const stars = '★'.repeat(Math.max(0, Math.min(5, +r.rating || 0))) + '☆'.repeat(Math.max(0, 5 - (+r.rating || 0)));
          return `<div><span class="text-warning">${esc(stars)}</span> <strong>${esc(r.title || '—')}</strong></div>`
            + (r.body ? `<div class="fs-8 text-muted text-truncate" style="max-width:280px">${esc(String(r.body).slice(0, 120))}</div>` : '');
        },
      },
      { key: '_biz', label: "Attivita'", format: (r: any) => r.business?.name || '—' },
      { key: 'author_name', label: 'Autore', format: (r: any) => r.author_name || '—' },
      {
        key: 'status', label: 'Stato', html: true,
        format: (r: any) => {
          const s = r.status || '';
          return `<span class="badge-status ${esc(s)}">${esc(labels[s] || s || '—')}</span>`;
        },
      },
      { key: 'created_at', label: 'Data', format: (r: any) => r.created_at ? new Date(r.created_at).toLocaleDateString('it-IT') : '—' },
    ];
  }
  get repCols() {
    const esc = this.esc.bind(this);
    const labels: Record<string, string> = { open: 'Aperto', in_review: 'In revisione', resolved: 'Risolto', dismissed: 'Archiviato' };
    const typeLabel = (t: string) => {
      if (!t) { return '—'; }
      if (/review/i.test(t)) { return 'Recensione'; }
      if (/^general$/i.test(t)) { return 'Supporto'; }
      if (/website/i.test(t)) { return 'Sito web'; }
      if (/business/i.test(t)) { return "Attivita'"; }
      const parts = String(t).split('\\');
      return parts[parts.length - 1] || t;
    };
    return [
      {
        key: 'status', label: 'Stato', html: true,
        format: (r: any) => {
          const s = r.status || '';
          return `<span class="badge-status ${esc(s)}">${esc(labels[s] || s || '—')}</span>`;
        },
      },
      {
        key: 'reason', label: 'Motivo',
        format: (r: any) => {
          if (/^(general|website)$/i.test(String(r.reportable_type || '')) && r.reason === 'other') { return 'Ticket'; }
          return r.reason || 'Segnalazione';
        },
      },
      { key: '_target', label: 'Tipo / ID', format: (r: any) => `${typeLabel(r.reportable_type)} #${r.reportable_id || '—'}` },
      {
        key: 'message', label: 'Messaggio',
        format: (r: any) => {
          const raw = String(r.message || '').trim();
          const parts = raw.split(/\n\n/);
          const m = parts.length > 1 ? `${parts[0]} — ${parts.slice(1).join(' ')}` : raw;
          return m ? (m.length > 90 ? m.slice(0, 90) + '…' : m) : '—';
        },
      },
      { key: 'created_at', label: 'Data', format: (r: any) => r.created_at ? new Date(r.created_at).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) : '—' },
    ];
  }
  constructor(private api: ApiService, private toast: ToastService, private confirm: ConfirmService, private route: ActivatedRoute) {}
  ngOnInit() {
    this.mode = this.route.snapshot.data['mode'] === 'reports' ? 'reports' : 'reviews';
    if (this.mode === 'reports') { this.loadRep(1); } else { this.loadRev(1); }
  }
  statusLabel(s: string): string {
    return ({ open: 'Aperto', in_review: 'In revisione', resolved: 'Risolto', dismissed: 'Archiviato' } as Record<string, string>)[s] || s;
  }
  loadRev(page: number) {
    this.loading = true;
    this.api.page<any>('/admin/reviews', { page, status: this.revStatus, q: this.revQ || undefined }).subscribe({
      next: r => { this.reviews = r.items; this.revMeta = r.meta; this.loading = false; },
      error: e => { this.loading = false; this.toast.error(apiError(e)); },
    });
  }
  openAddReview() {
    this.addForm = { business_id: null, business_name: '', author_name: '', rating: 5, title: '', body: '' };
    this.bizQ = '';
    this.bizResults = [];
    this.addBusy = false;
  }
  closeAddReview() {
    this.addForm = null;
    this.bizResults = [];
    this.bizQ = '';
  }
  searchBiz(q: string) {
    clearTimeout(this.bizTimer);
    if (!q || q.length < 2) { this.bizResults = []; return; }
    this.bizTimer = setTimeout(() => this.api.page<any>('/admin/businesses', { q, per_page: 8 }).subscribe(r => this.bizResults = r.items), 250);
  }
  pickBiz(b: any) {
    if (!this.addForm) { return; }
    this.addForm.business_id = b.id;
    this.addForm.business_name = b.name;
    this.bizQ = b.name;
    this.bizResults = [];
  }
  submitAddReview() {
    if (!this.addForm?.business_id) { this.toast.error('Seleziona un\'attivita'); return; }
    if (!String(this.addForm.author_name || '').trim()) { this.toast.error('Indica il nome dell\'autore'); return; }
    if (!String(this.addForm.body || '').trim()) { this.toast.error('Inserisci il testo della recensione'); return; }
    this.addBusy = true;
    const payload = {
      business_id: +this.addForm.business_id,
      author_name: String(this.addForm.author_name).trim(),
      rating: +this.addForm.rating,
      title: String(this.addForm.title || '').trim() || null,
      body: String(this.addForm.body).trim(),
    };
    this.api.post('/admin/reviews', payload).subscribe({
      next: () => {
        this.addBusy = false;
        this.closeAddReview();
        this.toast.ok('Recensione pubblicata');
        this.revStatus = 'approved';
        this.loadRev(1);
      },
      error: e => { this.addBusy = false; this.toast.error(apiError(e)); },
    });
  }
  loadRep(page: number) {
    this.loading = true;
    this.api.page<any>('/admin/reports', { page, status: this.repStatus || undefined, q: this.repQ || undefined }).subscribe({
      next: r => { this.reports = r.items; this.repMeta = r.meta; this.loading = false; },
      error: e => { this.loading = false; this.toast.error(apiError(e)); },
    });
  }
  async moderate(r: any, status: string) {
    let note: string | null = null;
    if (status !== 'approved') {
      note = await this.confirm.prompt({
        title: 'Nota di moderazione',
        text: 'Nota di moderazione (facoltativa)',
        placeholder: 'Es. Contenuto offensivo, spam...',
        required: false,
        confirmText: 'Continua',
      });
    }
    this.api.post(`/admin/reviews/${r.id}/moderate`, { status, note: note?.trim() || null }).subscribe({
      next: () => { this.toast.ok('Recensione aggiornata'); this.loadRev(this.revMeta?.pagination?.page || 1); },
      error: e => this.toast.error(apiError(e)),
    });
  }
  async setReport(r: any, status: string) {
    let resolution_note: string | null = null;
    if (status === 'resolved' || status === 'dismissed') {
      resolution_note = await this.confirm.prompt({
        title: status === 'resolved' ? 'Risolvi ticket' : 'Archivia ticket',
        text: 'Nota di chiusura (facoltativa)',
        placeholder: 'Es. Contattato l\'utente, contenuto rimosso...',
        required: false,
        confirmText: status === 'resolved' ? 'Risolvi' : 'Archivia',
      });
      if (resolution_note === null) { return; }
    }
    this.api.put(`/admin/reports/${r.id}`, { status, resolution_note: resolution_note?.trim() || null }).subscribe({
      next: () => { this.toast.ok('Ticket aggiornato'); this.loadRep(this.repMeta?.pagination?.page || 1); },
      error: e => this.toast.error(apiError(e)),
    });
  }
  async removeReport(r: any) {
    const ok = await this.confirm.confirm({
      title: 'Eliminare ticket?',
      text: `Eliminare definitivamente il ticket #${r.id}?`,
      confirmText: 'Elimina',
      danger: true,
    });
    if (!ok) { return; }
    this.api.delete(`/admin/reports/${r.id}`).subscribe({
      next: () => { this.toast.ok('Ticket eliminato'); this.loadRep(this.repMeta?.pagination?.page || 1); },
      error: e => this.toast.error(apiError(e)),
    });
  }
  bulkRemoveReports(ids: (string | number)[]) {
    this.api.post<any>('/admin/reports/bulk-delete', { ids }).subscribe({
      next: r => {
        const msg = r.deleted + ' eliminati' + (r.skipped ? `, ${r.skipped} saltati` : '');
        this.toast.ok(msg);
        this.loadRep(1);
      },
      error: e => this.toast.error(apiError(e)),
    });
  }
}

@Component({
  selector: 'ins-admin-websites', standalone: true, imports: [...COMMON, ...SHARED, FormsModule],
  template: `
  <div class="page-hero d-flex flex-wrap justify-content-between align-items-end gap-2">
    <div>
      <div class="text-uppercase fw-bold opacity-75 fs-8 mb-1" style="letter-spacing:.08em">Contenuti</div>
      <h1 class="h3 mb-1">Siti web</h1>
      <p class="mb-0 opacity-75 fs-7">Modifica nome, slug e stato; sospendi o riattiva i siti delle attivita'.</p>
    </div>
    <div class="d-flex flex-wrap gap-2">
      <select class="form-select form-select-sm w-auto" [(ngModel)]="status" (change)="load(1)">
        <option value="">Tutti gli stati</option>
        <option value="published">Pubblicati</option>
        <option value="draft">Bozza</option>
        <option value="suspended">Sospesi</option>
      </select>
    </div>
  </div>
  <ins-datatable
    [columns]="dtCols"
    [rows]="items"
    title="Siti web"
    filename="siti"
    [serverMeta]="meta"
    [loading]="loading"
    [deletable]="false"
    (pageChange)="load($event)"
    (searchChange)="q=$event; load(1)">
    <ng-template #rowActions let-w>
      <button type="button" class="btn-icon info" (click)="openEdit(w)" title="Modifica" aria-label="Modifica"><lucide-icon name="pencil" [size]="15"></lucide-icon></button>
      <a class="btn-icon neutral" [href]="backend + '/sites/' + w.slug" target="_blank" title="Apri" aria-label="Apri"><lucide-icon name="external-link" [size]="14"></lucide-icon></a>
      <button type="button" class="btn-icon warning" *ngIf="w.status !== 'suspended'" (click)="suspend(w, true)" title="Sospendi" aria-label="Sospendi"><lucide-icon name="ban" [size]="15"></lucide-icon></button>
      <button type="button" class="btn-icon success" *ngIf="w.status === 'suspended'" (click)="suspend(w, false)" title="Riattiva" aria-label="Riattiva"><lucide-icon name="refresh-cw" [size]="15"></lucide-icon></button>
      <button type="button" class="btn-icon danger" (click)="remove(w)" title="Elimina" aria-label="Elimina"><lucide-icon name="trash-2" [size]="15"></lucide-icon></button>
    </ng-template>
  </ins-datatable>

  <div class="modal d-block ins-modal-backdrop" *ngIf="form"><div class="modal-dialog modal-dialog-centered ins-modal"><div class="modal-content">
    <div class="modal-header">
      <div>
        <div class="fs-8 text-uppercase text-muted fw-bold" style="letter-spacing:.08em">Sito web</div>
        <h5 class="modal-title mb-1">Modifica {{ form.name || 'sito' }}</h5>
        <div class="d-flex flex-wrap align-items-center gap-2">
          <span class="badge" [ngClass]="statusBadge(form.status)">{{ statusLabel(form.status) }}</span>
          <span class="fs-8 text-muted" *ngIf="form.published_at">Pubblicato il {{ form.published_at | date:'dd/MM/yyyy' }}</span>
          <span class="fs-8 text-muted" *ngIf="!form.published_at && form.status !== 'published'">Non ancora pubblicato</span>
        </div>
      </div>
      <button class="btn-close" (click)="form=null"></button>
    </div>
    <div class="modal-body row g-3">
      <div class="col-12" *ngIf="form.business">
        <div class="p-3 rounded-3 border bg-light">
          <div class="fs-8 text-uppercase text-muted fw-bold mb-1" style="letter-spacing:.06em">Attivita' collegata</div>
          <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
            <div class="fw-semibold">{{ form.business.name }}</div>
            <a class="btn btn-sm btn-outline-primary" [routerLink]="['/admin/attivita']" [queryParams]="{q: form.business.name}">
              <lucide-icon name="building-2" [size]="14"></lucide-icon> Apri in Attivita'
            </a>
          </div>
        </div>
      </div>
      <div class="col-12"><label class="form-label fs-7 mb-0">Nome</label><input class="form-control" [(ngModel)]="form.name" placeholder="es. Studio Rossi Online" [class.is-invalid]="err['name']"><div class="invalid-feedback">{{ err['name'] }}</div></div>
      <div class="col-md-8"><label class="form-label fs-7 mb-0">Slug</label><input class="form-control font-monospace" [(ngModel)]="form.slug" placeholder="es. studio-rossi" [class.is-invalid]="err['slug']"><div class="invalid-feedback">{{ err['slug'] }}</div><div class="form-text fs-8" *ngIf="form.slug">Anteprima: {{ backend }}/sites/{{ form.slug }}</div></div>
      <div class="col-md-4"><label class="form-label fs-7 mb-0">Stato</label><select class="form-select" [(ngModel)]="form.status"><option value="draft">Bozza</option><option value="published">Pubblicato</option><option value="suspended">Sospeso</option></select></div>
    </div>
    <div class="modal-footer"><button class="btn btn-light" type="button" (click)="form=null">Annulla</button><button class="btn btn-primary" type="button" (click)="saveEdit()" [disabled]="busy">Salva</button></div>
  </div></div></div>`,
})
export class AdminWebsitesComponent implements OnInit {
  items: any[] = []; meta: any; q = ''; status = ''; backend = ''; loading = false;
  form: any = null; err: Record<string, string> = {}; busy = false;
  private readonly statusLabels: Record<string, string> = { draft: 'Bozza', published: 'Pubblicato', suspended: 'Sospeso' };
  get dtCols() {
    const esc = (v: string) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const labels = this.statusLabels;
    return [
      { key: 'name', label: 'Sito', format: (w: any) => `${w.name || ''}${w.slug ? ' — ' + w.slug : ''}` },
      { key: '_biz', label: "Attivita'", format: (w: any) => w.business?.name || '—' },
      {
        key: 'status', label: 'Stato', html: true,
        format: (w: any) => {
          const s = w.status || '';
          return `<span class="badge-status ${esc(s)}">${esc(labels[s] || s)}</span>`;
        },
      },
      { key: 'published_at', label: 'Pubblicato', format: (w: any) => w.published_at ? new Date(w.published_at).toLocaleDateString('it-IT') : '—' },
    ];
  }
  constructor(private api: ApiService, private toast: ToastService, private confirm: ConfirmService) { this.backend = api.base.replace(/\/api\/v1$/, ''); }
  ngOnInit() { this.load(1); }
  statusLabel(s: string): string {
    return this.statusLabels[s] || s || '—';
  }
  statusBadge(s: string): string {
    return ({ draft: 'text-bg-secondary', published: 'text-bg-success', suspended: 'text-bg-warning' } as Record<string, string>)[s] || 'text-bg-light';
  }
  load(page: number) {
    this.loading = true;
    this.api.page<any>('/admin/websites', { page, q: this.q, status: this.status }).subscribe({
      next: r => { this.items = r.items; this.meta = r.meta; this.loading = false; },
      error: e => { this.loading = false; this.toast.error(apiError(e)); },
    });
  }
  openEdit(w: any) {
    this.err = {};
    this.form = {
      id: w.id,
      name: w.name || '',
      slug: w.slug || '',
      status: w.status || 'draft',
      business: w.business || null,
      published_at: w.published_at || null,
    };
  }
  saveEdit() {
    if (!this.form?.id) { return; }
    this.busy = true; this.err = {};
    this.api.put(`/admin/websites/${this.form.id}`, { name: this.form.name, slug: this.form.slug, status: this.form.status }).subscribe({
      next: () => { this.busy = false; this.form = null; this.toast.ok('Sito aggiornato'); this.load(this.meta?.pagination?.page || 1); },
      error: e => { this.busy = false; this.err = fieldErrors(e); this.toast.error(apiError(e)); },
    });
  }
  async suspend(w: any, suspend: boolean) {
    let reason: string | null = null;
    if (suspend) {
      reason = await this.confirm.prompt({
        title: 'Motivazione',
        placeholder: 'Scrivi la motivazione...',
        required: true,
        confirmText: 'Sospendi',
      });
      if (reason === null) { return; }
    }
    this.api.post(`/admin/websites/${w.id}/suspend`, { suspend, reason }).subscribe({ next: () => { this.toast.ok('Sito aggiornato'); this.load(1); }, error: e => this.toast.error(apiError(e)) });
  }
  async remove(w: any) {
    const ok = await this.confirm.confirm({
      title: 'Eliminare sito?',
      text: `Eliminare il sito "${w.name || w.slug}"? L'operazione e' irreversibile per i visitatori.`,
      confirmText: 'Elimina',
      danger: true,
    });
    if (!ok) { return; }
    this.api.delete(`/admin/websites/${w.id}`).subscribe({
      next: () => { this.toast.ok('Sito eliminato'); this.load(1); },
      error: e => this.toast.error(apiError(e)),
    });
  }
}
