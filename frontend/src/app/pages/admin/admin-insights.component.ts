import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';
import { ConfirmService } from '../../core/confirm.service';
import { AuthService } from '../../core/auth.service';
import { SiteSettings } from '../../core/site-settings.service';
import { ChartComponent, COLORS } from '../area/chart.component';

@Component({
  selector: 'ins-admin-stats', standalone: true, imports: [...COMMON, ...SHARED, ChartComponent],
  styles: [`
    .panel-card { border-radius: 1.2rem; border: 1px solid rgba(226,232,240,.95); box-shadow: 0 8px 24px rgba(15,23,42,.05); }
    .funnel-row { display: flex; align-items: center; gap: .75rem; margin-bottom: .55rem; }
    .funnel-bar { height: .55rem; border-radius: 999px; background: #EEF2FF; flex: 1; overflow: hidden; }
    .funnel-bar > span { display: block; height: 100%; border-radius: 999px; }
  `],
  template: `
  <ins-spinner *ngIf="!d"></ins-spinner>
  <ng-container *ngIf="d">
    <div class="page-hero d-flex flex-wrap justify-content-between align-items-end gap-2">
      <div>
        <div class="text-uppercase fw-bold opacity-75 fs-8 mb-1" style="letter-spacing:.08em">Analisi</div>
        <h1 class="h3 mb-1">Statistiche</h1>
        <p class="mb-0 opacity-75 fs-7">KPI, trend e funnel della piattaforma · {{ siteName }}</p>
      </div>
    </div>

    <div class="row g-3 mb-3">
      <div class="col-6 col-xl-3"><ins-stat label="MRR" icon="euro" tone="accent" [value]="d.totals.mrr_cents | euro"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="ARR" icon="chart-line" tone="success" [value]="d.totals.arr_cents | euro"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Utenti" icon="users" [value]="d.totals.users" [delta]="deltaUsers"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Attivita' pubblicate" icon="badge-check" tone="success" [value]="d.totals.published"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Abbonamenti attivi" icon="crown" tone="accent" [value]="d.totals.active_subscriptions"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Siti pubblicati" icon="globe" [value]="d.totals.websites_published"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Attivita' totali" icon="store" [value]="d.totals.businesses" [delta]="deltaBusinesses"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="In revisione" icon="clock" tone="warn" [value]="d.totals.pending_review"></ins-stat></div>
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
  </ng-container>`,
})
export class AdminStatsComponent implements OnInit {
  d: any;
  siteName = 'BizWeek';
  signLabels: string[] = []; signData: any[] = [];
  revLabels: string[] = []; revData: any[] = [];
  planLabels: string[] = []; planData: any[] = [];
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

  constructor(private api: ApiService, private toast: ToastService, settings: SiteSettings) {
    this.siteName = settings.get('site.name', 'BizWeek');
  }

  ngOnInit() {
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

  private pctDelta(cur?: number, prev?: number): number | null {
    if (cur === undefined || prev === undefined) { return null; }
    if (!prev) { return cur > 0 ? 100 : 0; }
    return Math.round(((cur - prev) / prev) * 100);
  }
}

const ANALYTICS_NAMES: Record<string, string> = {
  listing_views: 'Visite scheda',
  website_views: 'Visite sito',
  phone_clicks: 'Chiamate',
  whatsapp_clicks: 'WhatsApp',
  email_clicks: 'Email',
  website_clicks: 'Click sito',
  directions_clicks: 'Indicazioni',
  share_clicks: 'Condivisioni',
  search_impressions: 'Impressioni in ricerca',
  form_submissions: 'Moduli inviati',
  unique_visitors: 'Visitatori unici',
  contacts: 'Click contatto',
  listing_view: 'Visite scheda',
  website_view: 'Visite sito',
  phone_click: 'Chiamate',
  whatsapp_click: 'WhatsApp',
  email_click: 'Email',
  website_click: 'Click sito',
  directions_click: 'Indicazioni',
  share_click: 'Condivisioni',
  search_impression: 'Impressioni',
  form_submit: 'Moduli',
  portal: 'Portale',
  website: 'Sito attività',
  directory: 'Directory',
  search: 'Ricerca',
  desktop: 'Desktop',
  mobile: 'Mobile',
  tablet: 'Tablet',
  unknown: 'Sconosciuto',
  windows: 'Windows',
  macos: 'macOS',
  ios: 'iOS',
  android: 'Android',
  linux: 'Linux',
  chromeos: 'ChromeOS',
};

@Component({
  selector: 'ins-admin-analytics', standalone: true, imports: [...COMMON, ...SHARED, FormsModule, ChartComponent],
  styles: [`
    .panel-card { border-radius: 1.2rem; border: 1px solid rgba(226,232,240,.95); box-shadow: 0 8px 24px rgba(15,23,42,.05); }
    .today-strip { display: flex; flex-wrap: wrap; gap: .75rem; margin-bottom: 1rem; }
    .today-chip {
      background: #fff; border: 1px solid #E2E8F0; border-radius: 999px;
      padding: .4rem .9rem; font-size: .85rem; display: inline-flex; align-items: center; gap: .4rem;
    }
    .today-chip strong { font-variant-numeric: tabular-nums; }
    .rate-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: .75rem; }
    .rate-card { background: #F8FAFC; border-radius: .9rem; padding: .85rem 1rem; }
    .rate-card .label { font-size: .75rem; color: #64748B; margin-bottom: .15rem; }
    .rate-card .value { font-size: 1.35rem; font-weight: 700; color: #0F172A; }
    .funnel-list { list-style: none; padding: 0; margin: 0; }
    .funnel-list li { display: flex; align-items: center; gap: .75rem; margin-bottom: .65rem; }
    .funnel-bar-wrap { flex: 1; height: 10px; background: #EEF2FF; border-radius: 999px; overflow: hidden; }
    .funnel-bar { height: 100%; background: linear-gradient(90deg, #6366F1, #FF6A3D); border-radius: 999px; min-width: 2px; }
    .funnel-step { width: 9rem; font-size: .8rem; color: #475569; flex-shrink: 0; }
    .funnel-val { width: 3rem; text-align: right; font-weight: 600; font-variant-numeric: tabular-nums; font-size: .85rem; }
    .ref-table { width: 100%; font-size: .85rem; }
    .ref-table th { color: #64748B; font-weight: 500; border-bottom: 1px solid #E2E8F0; padding: .4rem 0; }
    .ref-table td { padding: .45rem 0; border-bottom: 1px solid #F1F5F9; }
    .zone-tabs { display: flex; gap: .35rem; margin-bottom: .75rem; }
    .zone-tabs button {
      border: 1px solid #E2E8F0; background: #fff; border-radius: 999px;
      padding: .25rem .75rem; font-size: .8rem; color: #64748B;
    }
    .zone-tabs button.active { background: #EEF2FF; border-color: #C7D2FE; color: #4338CA; font-weight: 600; }
  `],
  template: `
  <div class="page-hero d-flex flex-wrap justify-content-between align-items-end gap-2">
    <div>
      <div class="text-uppercase fw-bold opacity-75 fs-8 mb-1" style="letter-spacing:.08em">Analisi</div>
      <h1 class="h3 mb-1">Analytics</h1>
      <p class="mb-0 opacity-75 fs-7">Visite, click, dispositivi, sistemi operativi, funnel e KPI di piattaforma</p>
    </div>
    <div class="d-flex flex-wrap gap-2 align-items-center">
      <select class="form-select form-select-sm w-auto" [(ngModel)]="days" (change)="load()" [disabled]="resetBusy">
        <option [ngValue]="7">7 giorni</option>
        <option [ngValue]="30">30 giorni</option>
        <option [ngValue]="90">90 giorni</option>
        <option [ngValue]="365">12 mesi</option>
      </select>
      <button type="button" class="btn btn-sm btn-outline-light" (click)="resetAnalytics()" [disabled]="resetBusy || loading">
        <lucide-icon name="trash-2" [size]="14"></lucide-icon>
        {{ resetBusy ? 'Azzeramento...' : 'Azzera dati' }}
      </button>
    </div>
  </div>

  <ins-spinner *ngIf="loading"></ins-spinner>
  <div class="alert alert-warning" *ngIf="error">{{ error }}</div>

  <ng-container *ngIf="d && !loading">
    <div class="today-strip" *ngIf="d.today as t">
      <span class="today-chip"><lucide-icon name="eye" [size]="14"></lucide-icon> Oggi unici: <strong>{{ t.unique_views_today || 0 }}</strong></span>
      <span class="today-chip"><lucide-icon name="layout-dashboard" [size]="14"></lucide-icon> Scheda: <strong>{{ t.listing_views_today || 0 }}</strong></span>
      <span class="today-chip"><lucide-icon name="globe" [size]="14"></lucide-icon> Sito: <strong>{{ t.website_views_today || 0 }}</strong></span>
      <span class="today-chip"><lucide-icon name="mouse-pointer-click" [size]="14"></lucide-icon> Contatti: <strong>{{ t.contacts_today || 0 }}</strong></span>
    </div>

    <div class="row g-3 mb-3">
      <div class="col-6 col-md-4 col-xl-3" *ngFor="let k of trafficKeys">
        <ins-stat [label]="names[k] || k" [value]="d.totals[k] || 0" [delta]="delta(k)"></ins-stat>
      </div>
    </div>

    <div class="row g-3 mb-3">
      <div class="col-6 col-xl-3"><ins-stat label="MRR" icon="euro" tone="accent" [value]="(d.platform?.mrr_cents || 0) | euro"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Utenti" icon="users" [value]="d.platform?.users || 0"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Attivita' pubblicate" icon="badge-check" tone="success" [value]="d.platform?.published || 0"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Abbonamenti attivi" icon="crown" tone="accent" [value]="d.platform?.active_subscriptions || 0"></ins-stat></div>
    </div>

    <div class="row g-3 mb-3">
      <div class="col-lg-8"><div class="card panel-card h-100"><div class="card-body">
        <h2 class="section-title">Andamento visite e contatti</h2>
        <ins-chart *ngIf="viewsChart" [labels]="viewsChart.labels" [datasets]="viewsChart.datasets" [height]="280"></ins-chart>
        <p class="text-muted fs-7 mb-0" *ngIf="!viewsChart">Nessuna serie temporale nel periodo.</p>
      </div></div></div>
      <div class="col-lg-4"><div class="card panel-card h-100"><div class="card-body">
        <h2 class="section-title">Mix contatti</h2>
        <ins-chart type="doughnut" *ngIf="mixChart" [labels]="mixChart.labels" [datasets]="mixChart.datasets" [height]="220"></ins-chart>
        <div class="rate-grid mt-3" *ngIf="d.rates as r">
          <div class="rate-card"><div class="label">Tasso contatto</div><div class="value">{{ r.contact_rate }}%</div></div>
          <div class="rate-card"><div class="label">CTR ricerca</div><div class="value">{{ r.search_ctr }}%</div></div>
          <div class="rate-card"><div class="label">Tasso share</div><div class="value">{{ r.share_rate }}%</div></div>
          <div class="rate-card"><div class="label">Tasso form</div><div class="value">{{ r.form_rate }}%</div></div>
        </div>
      </div></div></div>
    </div>

    <div class="row g-3 mb-3">
      <div class="col-lg-6"><div class="card panel-card h-100"><div class="card-body">
        <h2 class="section-title">Funnel interazioni</h2>
        <ul class="funnel-list" *ngIf="funnelMax > 0">
          <li *ngFor="let step of d.funnel || []">
            <span class="funnel-step">{{ step.step }}</span>
            <div class="funnel-bar-wrap"><div class="funnel-bar" [style.width.%]="funnelPct(step.value)"></div></div>
            <span class="funnel-val">{{ step.value }}</span>
          </li>
        </ul>
        <p class="text-muted fs-7 mb-0" *ngIf="funnelMax === 0">Nessuna interazione nel periodo.</p>
      </div></div></div>
      <div class="col-lg-6"><div class="card panel-card h-100"><div class="card-body">
        <h2 class="section-title">Engagement nel tempo</h2>
        <ins-chart *ngIf="engageChart" [labels]="engageChart.labels" [datasets]="engageChart.datasets" [height]="240"></ins-chart>
        <p class="text-muted fs-7 mb-0" *ngIf="!engageChart">Nessun dato di engagement.</p>
      </div></div></div>
    </div>

    <div class="row g-3 mb-3">
      <div class="col-md-4"><div class="card panel-card h-100"><div class="card-body">
        <h2 class="section-title">Dispositivi</h2>
        <ins-chart type="doughnut" *ngIf="deviceChart" [labels]="deviceChart.labels" [datasets]="deviceChart.datasets" [height]="220"></ins-chart>
        <p class="text-muted fs-7 mb-0" *ngIf="!deviceChart">Nessun dato dispositivo.</p>
      </div></div></div>
      <div class="col-md-4"><div class="card panel-card h-100"><div class="card-body">
        <h2 class="section-title">Sistemi operativi</h2>
        <ins-chart type="doughnut" *ngIf="osChart" [labels]="osChart.labels" [datasets]="osChart.datasets" [height]="220"></ins-chart>
        <p class="text-muted fs-7 mb-0" *ngIf="!osChart">Nessun dato OS (gli eventi nuovi includono il sistema operativo).</p>
      </div></div></div>
      <div class="col-md-4"><div class="card panel-card h-100"><div class="card-body">
        <h2 class="section-title">Fonti / tipi evento</h2>
        <ins-chart type="doughnut" *ngIf="sourceChart" [labels]="sourceChart.labels" [datasets]="sourceChart.datasets" [height]="200"></ins-chart>
        <ins-chart class="mt-2" type="doughnut" *ngIf="typeChart" [labels]="typeChart.labels" [datasets]="typeChart.datasets" [height]="180"></ins-chart>
        <p class="text-muted fs-7 mb-0" *ngIf="!sourceChart && !typeChart">Nessun evento tipizzato.</p>
      </div></div></div>
    </div>

    <div class="row g-3 mb-3">
      <div class="col-lg-6"><div class="card panel-card h-100"><div class="card-body">
        <h2 class="section-title">Visite per scheda</h2>
        <table class="ref-table" *ngIf="d.top_businesses?.length">
          <thead><tr><th>Attivita'</th><th class="text-end">Scheda</th><th class="text-end">Unici</th><th class="text-end">Sito</th></tr></thead>
          <tbody>
            <tr *ngFor="let b of d.top_businesses">
              <td>{{ b.name }}</td>
              <td class="text-end"><strong>{{ b.listing_views }}</strong></td>
              <td class="text-end">{{ b.unique_visitors }}</td>
              <td class="text-end">{{ b.website_views }}</td>
            </tr>
          </tbody>
        </table>
        <p class="text-muted fs-7 mb-0" *ngIf="!d.top_businesses?.length">Nessuna visita a schede nel periodo.</p>
      </div></div></div>
      <div class="col-lg-6"><div class="card panel-card h-100"><div class="card-body">
        <h2 class="section-title">Visite per zona</h2>
        <div class="zone-tabs">
          <button type="button" [class.active]="zoneTab === 'province'" (click)="zoneTab = 'province'">Provincia</button>
          <button type="button" [class.active]="zoneTab === 'city'" (click)="zoneTab = 'city'">Citta'</button>
        </div>
        <table class="ref-table" *ngIf="zoneTab === 'province' && d.by_province?.length">
          <thead><tr><th>Provincia</th><th class="text-end">Scheda</th><th class="text-end">Unici</th></tr></thead>
          <tbody>
            <tr *ngFor="let z of d.by_province">
              <td>{{ z.name }} <span class="text-muted" *ngIf="z.code">({{ z.code }})</span></td>
              <td class="text-end"><strong>{{ z.listing_views }}</strong></td>
              <td class="text-end">{{ z.unique_visitors }}</td>
            </tr>
          </tbody>
        </table>
        <table class="ref-table" *ngIf="zoneTab === 'city' && d.by_city?.length">
          <thead><tr><th>Citta'</th><th class="text-end">Scheda</th><th class="text-end">Unici</th></tr></thead>
          <tbody>
            <tr *ngFor="let z of d.by_city">
              <td>{{ z.name }} <span class="text-muted" *ngIf="z.province">({{ z.province }})</span></td>
              <td class="text-end"><strong>{{ z.listing_views }}</strong></td>
              <td class="text-end">{{ z.unique_visitors }}</td>
            </tr>
          </tbody>
        </table>
        <p class="text-muted fs-7 mb-0" *ngIf="zoneTab === 'province' && !d.by_province?.length">Nessun dato per provincia.</p>
        <p class="text-muted fs-7 mb-0" *ngIf="zoneTab === 'city' && !d.by_city?.length">Nessun dato per citta'.</p>
      </div></div></div>
    </div>

    <div class="row g-3 mb-3">
      <div class="col-lg-6"><div class="card panel-card h-100"><div class="card-body">
        <h2 class="section-title">Top referrer</h2>
        <table class="ref-table" *ngIf="d.top_referrers?.length">
          <thead><tr><th>Origine</th><th class="text-end">Eventi</th></tr></thead>
          <tbody>
            <tr *ngFor="let r of d.top_referrers"><td>{{ r.host }}</td><td class="text-end"><strong>{{ r.count }}</strong></td></tr>
          </tbody>
        </table>
        <p class="text-muted fs-7 mb-0" *ngIf="!d.top_referrers?.length">Nessun referrer registrato.</p>
      </div></div></div>
      <div class="col-lg-6"><div class="card panel-card h-100"><div class="card-body">
        <div class="d-flex justify-content-between align-items-center mb-2">
          <h2 class="section-title mb-0">Ricerche piu' frequenti</h2>
          <span class="fs-7 text-muted">Zero risultati: {{ d.zero_result_searches || 0 }}</span>
        </div>
        <div class="d-flex justify-content-between border-bottom py-1 fs-7" *ngFor="let s of searches">
          <span>{{ s[0] }}</span><span class="fw-semibold">{{ s[1] }}</span>
        </div>
        <ins-empty *ngIf="!searches.length" icon="search" title="Nessuna ricerca registrata"></ins-empty>
      </div></div></div>
    </div>

    <div class="row g-3 mb-3">
      <div class="col-lg-6"><div class="card panel-card h-100"><div class="card-body">
        <h2 class="section-title">Nuove registrazioni (30g)</h2>
        <ins-chart type="bar" *ngIf="signChart" [labels]="signChart.labels" [datasets]="signChart.datasets" [height]="220"></ins-chart>
      </div></div></div>
      <div class="col-lg-6"><div class="card panel-card h-100"><div class="card-body">
        <h2 class="section-title">Abbonamenti per piano</h2>
        <ins-chart type="doughnut" *ngIf="planChart" [labels]="planChart.labels" [datasets]="planChart.datasets" [height]="220"></ins-chart>
      </div></div></div>
    </div>
  </ng-container>

  <div class="card panel-card mb-3"><div class="card-body pb-2">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
      <h2 class="section-title mb-0">Log ricerche</h2>
      <div class="form-check mb-0" *ngIf="!logsDenied">
        <input class="form-check-input" type="checkbox" id="ck-zero" [(ngModel)]="zeroOnly" (ngModelChange)="loadLogs(1)">
        <label class="form-check-label fs-7" for="ck-zero">Solo zero risultati</label>
      </div>
    </div>
  </div></div>

  <ng-container *ngIf="logsDenied">
    <ins-empty icon="lock" title="Log non disponibili" text="Serve il permesso admin.audit.view per visualizzare i log delle ricerche."></ins-empty>
  </ng-container>

  <ins-datatable
    *ngIf="!logsDenied"
    [columns]="dtCols"
    [rows]="items"
    title="Log ricerche"
    filename="search-logs"
    [serverMeta]="meta"
    [loading]="logsLoading"
    [deletable]="false"
    [selectable]="false"
    (pageChange)="loadLogs($event)"
    (searchChange)="q=$event; loadLogs(1)">
  </ins-datatable>`,
})
export class AdminAnalyticsComponent implements OnInit {
  d: any;
  days = 30;
  loading = true;
  error = '';
  resetBusy = false;
  zoneTab: 'province' | 'city' = 'province';
  names = ANALYTICS_NAMES;
  trafficKeys = [
    'listing_views', 'website_views', 'unique_visitors', 'search_impressions',
    'phone_clicks', 'whatsapp_clicks', 'directions_clicks', 'form_submissions',
  ];
  searches: any[] = [];
  viewsChart: any; mixChart: any; engageChart: any;
  deviceChart: any; osChart: any; sourceChart: any; typeChart: any;
  signChart: any; planChart: any;

  items: any[] = [];
  meta: any;
  q = '';
  zeroOnly = false;
  logsLoading = false;
  logsDenied = false;
  objectEntries(value: Record<string, number> | null | undefined): [string, number][] { return Object.entries(value || {}) as [string, number][]; }

  readonly resetConfirmTitle = 'Azzerare i dati analytics?';
  readonly resetConfirmText = 'Verranno eliminati eventi, statistiche giornaliere e log ricerche. Operazione irreversibile.';

  dtCols = [
    { key: 'query', label: 'Query', format: (r: any) => r.query || r.normalized_query || '—' },
    {
      key: 'results_count', label: 'Risultati', html: true,
      format: (r: any) => {
        const n = Number(r.results_count ?? 0);
        if (n === 0) {
          return `<span style="display:inline-flex;align-items:center;font-size:.68rem;font-weight:700;text-transform:uppercase;letter-spacing:.04em;padding:.15rem .45rem;border-radius:999px;background:#FEF2F2;color:#B91C1C;border:1px solid #FECACA">0 · zero</span>`;
        }
        return String(n);
      },
    },
    {
      key: 'created_at', label: 'Data',
      format: (r: any) => r.created_at ? new Date(r.created_at).toLocaleString('it-IT') : '—',
    },
  ];

  get funnelMax(): number {
    return (this.d?.funnel || []).reduce((m: number, x: any) => Math.max(m, Number(x.value) || 0), 0);
  }

  constructor(
    private api: ApiService,
    private toast: ToastService,
    private confirm: ConfirmService,
    public auth: AuthService,
  ) {}

  ngOnInit() {
    this.load();
    if (this.auth.can('admin.audit.view')) {
      this.loadLogs(1);
    } else {
      this.logsDenied = true;
    }
  }

  async resetAnalytics() {
    const ok = await this.confirm.confirm({
      title: this.resetConfirmTitle,
      text: this.resetConfirmText,
      confirmText: 'Azzera tutto',
      danger: true,
    });
    if (!ok) { return; }
    this.resetBusy = true;
    this.api.post<any>('/admin/analytics/reset', {}).subscribe({
      next: (r) => {
        this.resetBusy = false;
        const total = r?.total ?? 0;
        this.toast.ok(total ? `Analytics azzerate (${total} record)` : 'Analytics azzerate');
        this.load();
        if (!this.logsDenied) { this.loadLogs(1); }
      },
      error: (e) => {
        this.resetBusy = false;
        this.toast.error(apiError(e));
      },
    });
  }

  delta(k: string): number | null {
    const p = this.d?.previous?.[k];
    if (p === undefined || p === null) { return null; }
    if (!p) { return (this.d?.totals?.[k] || 0) > 0 ? 100 : 0; }
    return Math.round(((this.d.totals[k] || 0) - p) / p * 100);
  }

  funnelPct(v: number): number {
    return this.funnelMax ? Math.round((v / this.funnelMax) * 100) : 0;
  }

  private doughnut(map: Record<string, number> | null | undefined) {
    if (!map || !Object.keys(map).length) { return null; }
    const keys = Object.keys(map).filter(k => (map[k] || 0) > 0);
    if (!keys.length) { return null; }
    return {
      labels: keys.map(k => ANALYTICS_NAMES[k] || k),
      datasets: [{ data: keys.map(k => map[k]), backgroundColor: COLORS }],
    };
  }

  load() {
    this.loading = true;
    this.error = '';
    this.api.get<any>('/admin/analytics', { days: this.days }).subscribe({
      next: d => {
        this.d = d;
        this.searches = Object.entries(d.top_searches || {});
        const contactKeys = ['phone_clicks', 'whatsapp_clicks', 'email_clicks', 'website_clicks', 'directions_clicks'];
        this.mixChart = {
          labels: contactKeys.map(k => ANALYTICS_NAMES[k]),
          datasets: [{ data: contactKeys.map(k => d.totals?.[k] || 0), backgroundColor: COLORS }],
        };

        const labels = (d.series?.labels || []).map((l: string) => l.slice(8, 10) + '/' + l.slice(5, 7));
        const metrics = d.series?.metrics || {};
        const viewKeys = ['listing_views', 'website_views', 'unique_visitors', 'contacts'];
        this.viewsChart = labels.length ? {
          labels,
          datasets: viewKeys.filter(k => metrics[k]).map((k, i) => ({
            label: ANALYTICS_NAMES[k] || k,
            data: metrics[k],
            borderColor: COLORS[i % COLORS.length],
            backgroundColor: COLORS[i % COLORS.length] + '22',
            tension: .35,
            pointRadius: 0,
            fill: i === 0,
          })),
        } : null;

        this.engageChart = labels.length && metrics.phone_clicks ? {
          labels,
          datasets: [{
            label: 'Chiamate',
            data: metrics.phone_clicks,
            borderColor: COLORS[2],
            backgroundColor: COLORS[2] + '22',
            tension: .35,
            pointRadius: 0,
            fill: false,
          }, {
            label: 'Contatti',
            data: metrics.contacts || [],
            borderColor: COLORS[3],
            backgroundColor: COLORS[3] + '22',
            tension: .35,
            pointRadius: 0,
            fill: false,
          }],
        } : null;

        this.deviceChart = this.doughnut(d.by_device);
        this.osChart = this.doughnut(d.by_os);
        this.sourceChart = this.doughnut(d.by_source);
        this.typeChart = this.doughnut(d.by_type);

        const days: string[] = [];
        for (let i = 29; i >= 0; i--) {
          const x = new Date(Date.now() - i * 864e5);
          days.push(x.toISOString().slice(0, 10));
        }
        this.signChart = {
          labels: days.map(x => x.slice(8, 10) + '/' + x.slice(5, 7)),
          datasets: [{
            label: 'Registrazioni',
            data: days.map(x => d.signups_30d?.[x] || 0),
            backgroundColor: COLORS[0],
          }],
        };
        this.planChart = {
          labels: Object.keys(d.subscriptions_by_plan || {}),
          datasets: [{ data: Object.values(d.subscriptions_by_plan || {}), backgroundColor: COLORS }],
        };

        this.loading = false;
      },
      error: e => {
        this.loading = false;
        this.d = null;
        this.error = apiError(e);
        if (e?.status !== 403) { this.toast.error(this.error); }
      },
    });
  }

  loadLogs(page: number) {
    this.logsLoading = true;
    this.api.page<any>('/admin/search-logs', {
      page,
      q: this.q || undefined,
      zero_results: this.zeroOnly ? 1 : undefined,
    }).subscribe({
      next: r => {
        this.items = r.items;
        this.meta = r.meta;
        this.logsLoading = false;
        this.logsDenied = false;
      },
      error: e => {
        this.logsLoading = false;
        this.items = [];
        this.meta = null;
        if (e?.status === 403) {
          this.logsDenied = true;
        } else {
          this.toast.error(apiError(e));
        }
      },
    });
  }
}
