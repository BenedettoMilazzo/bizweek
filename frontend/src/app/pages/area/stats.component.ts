import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError } from '../../core/api.service';
import { ChartComponent, COLORS } from './chart.component';

const NAMES: Record<string, string> = {
  listing_views: 'Visite scheda', website_views: 'Visite sito', phone_clicks: 'Chiamate', whatsapp_clicks: 'WhatsApp',
  email_clicks: 'Email', website_clicks: 'Click sito', directions_clicks: 'Indicazioni', share_clicks: 'Condivisioni',
  search_impressions: 'Impressioni in ricerca', form_submissions: 'Moduli inviati', unique_visitors: 'Visitatori unici',
};

const PANEL_STYLES = `
  .panel-card { border-radius: 1.2rem; border: 1px solid rgba(226,232,240,.95); box-shadow: 0 8px 24px rgba(15,23,42,.05); }
  .funnel-list { list-style: none; padding: 0; margin: 0; }
  .funnel-list li { display: flex; align-items: center; gap: .75rem; margin-bottom: .65rem; }
  .funnel-bar-wrap { flex: 1; height: 10px; background: #EEF2FF; border-radius: 999px; overflow: hidden; }
  .funnel-bar { height: 100%; background: linear-gradient(90deg, #6366F1, #FF6A3D); border-radius: 999px; min-width: 2px; }
  .funnel-step { width: 9rem; font-size: .8rem; color: #475569; flex-shrink: 0; }
  .funnel-val { width: 3rem; text-align: right; font-weight: 600; font-variant-numeric: tabular-nums; font-size: .85rem; }
  .rate-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: .75rem; }
  .rate-card { background: #F8FAFC; border-radius: .9rem; padding: .85rem 1rem; }
  .rate-card .label { font-size: .75rem; color: #64748B; margin-bottom: .15rem; }
  .rate-card .value { font-size: 1.35rem; font-weight: 700; color: #0F172A; }
  .ref-table { width: 100%; font-size: .85rem; }
  .ref-table th { color: #64748B; font-weight: 500; border-bottom: 1px solid #E2E8F0; padding: .4rem 0; }
  .ref-table td { padding: .45rem 0; border-bottom: 1px solid #F1F5F9; }
`;

@Component({
  selector: 'ins-stats', standalone: true, imports: [...COMMON, ...SHARED, FormsModule, ChartComponent],
  styles: [PANEL_STYLES],
  template: `
  <div class="page-hero d-flex flex-wrap justify-content-between align-items-end gap-2">
    <div>
      <div class="text-uppercase fw-bold opacity-75 fs-8 mb-1" style="letter-spacing:.08em">Analisi</div>
      <h1 class="h3 mb-1">Statistiche</h1>
      <p class="mb-0 opacity-75 fs-7">KPI, trend e azioni di contatto della tua scheda</p>
    </div>
    <div class="d-flex flex-wrap gap-2 align-items-center">
      <select class="form-select form-select-sm w-auto" [(ngModel)]="days" (change)="load()">
        <option [ngValue]="7">7 giorni</option>
        <option [ngValue]="30">30 giorni</option>
        <option [ngValue]="90">90 giorni</option>
        <option [ngValue]="365">12 mesi</option>
      </select>
      <button class="btn btn-sm btn-outline-light text-nowrap" type="button" (click)="csv()">
        <lucide-icon name="download" [size]="14"></lucide-icon> CSV
      </button>
    </div>
  </div>

  <div class="alert alert-warning" *ngIf="error">{{ error }}</div>
  <ins-spinner *ngIf="loading"></ins-spinner>

  <ng-container *ngIf="s && !loading">
    <div class="row g-3 mb-3">
      <div class="col-6 col-md-4 col-xl-3" *ngFor="let k of keys">
        <ins-stat [label]="names[k]" [value]="s.totals[k]" [delta]="delta(k)" [icon]="iconFor(k)" [tone]="toneFor(k)"></ins-stat>
      </div>
    </div>

    <div class="row g-3 mb-3">
      <div class="col-lg-8">
        <div class="card panel-card h-100"><div class="card-body">
          <h2 class="section-title">Andamento visite</h2>
          <ins-chart *ngIf="views" [labels]="views.labels" [datasets]="views.datasets" [height]="280"></ins-chart>
          <p class="text-muted fs-7 mb-0" *ngIf="!views">Nessuna serie temporale nel periodo.</p>
        </div></div>
      </div>
      <div class="col-lg-4">
        <div class="card panel-card h-100"><div class="card-body">
          <h2 class="section-title">Mix contatti</h2>
          <ins-chart type="doughnut" *ngIf="mix" [labels]="mix.labels" [datasets]="mix.datasets" [height]="220"></ins-chart>
          <div class="rate-grid mt-3">
            <div class="rate-card">
              <div class="label">Tasso contatto</div>
              <div class="value">{{ contactRate }}%</div>
            </div>
            <div class="rate-card">
              <div class="label">Visitatori unici</div>
              <div class="value">{{ s.totals.unique_visitors || 0 }}</div>
            </div>
          </div>
        </div></div>
      </div>
    </div>

    <div class="row g-3 mb-3">
      <div class="col-lg-6">
        <div class="card panel-card h-100"><div class="card-body">
          <h2 class="section-title">Funnel interazioni</h2>
          <ul class="funnel-list" *ngIf="funnelMax > 0">
            <li *ngFor="let step of funnel">
              <span class="funnel-step">{{ step.label }}</span>
              <div class="funnel-bar-wrap"><div class="funnel-bar" [style.width.%]="funnelPct(step.value)"></div></div>
              <span class="funnel-val">{{ step.value }}</span>
            </li>
          </ul>
          <p class="text-muted fs-7 mb-0" *ngIf="funnelMax === 0">Nessuna interazione nel periodo.</p>
        </div></div>
      </div>
      <div class="col-lg-6">
        <div class="card panel-card h-100"><div class="card-body">
          <h2 class="section-title">Dettaglio azioni</h2>
          <table class="ref-table" *ngIf="actionRows.length">
            <thead><tr><th>Azione</th><th class="text-end">Totale</th><th class="text-end">vs prec.</th></tr></thead>
            <tbody>
              <tr *ngFor="let r of actionRows">
                <td>{{ r.label }}</td>
                <td class="text-end"><strong>{{ r.value }}</strong></td>
                <td class="text-end" [class.text-success]="r.delta != null && r.delta >= 0" [class.text-danger]="r.delta != null && r.delta < 0">
                  <ng-container *ngIf="r.delta != null">{{ r.delta >= 0 ? '+' : '' }}{{ r.delta }}%</ng-container>
                  <span *ngIf="r.delta == null" class="text-muted">—</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div></div>
      </div>
    </div>
  </ng-container>
  `,
})
export class StatsComponent implements OnInit {
  days = 30;
  s: any;
  views: any;
  mix: any;
  funnel: { key: string; label: string; value: number }[] = [];
  funnelMax = 0;
  actionRows: { label: string; value: number; delta: number | null }[] = [];
  error = '';
  loading = true;
  names = NAMES;
  keys = ['listing_views', 'website_views', 'unique_visitors', 'search_impressions', 'phone_clicks', 'whatsapp_clicks', 'directions_clicks', 'form_submissions'];

  constructor(private api: ApiService, route: ActivatedRoute) {
    // mode analytics redirected to dedicated page; keep stats-only here
    void route;
  }

  get contactRate(): number {
    const views = Number(this.s?.totals?.listing_views || 0);
    if (!views) { return 0; }
    const contacts = ['phone_clicks', 'whatsapp_clicks', 'email_clicks', 'website_clicks', 'directions_clicks', 'form_submissions']
      .reduce((sum, k) => sum + Number(this.s?.totals?.[k] || 0), 0);
    return Math.round((contacts / views) * 1000) / 10;
  }

  ngOnInit() { this.load(); }

  iconFor(k: string): string {
    return ({
      listing_views: 'eye', website_views: 'globe', unique_visitors: 'users', search_impressions: 'search',
      phone_clicks: 'phone', whatsapp_clicks: 'message-circle', directions_clicks: 'map-pin', form_submissions: 'mail',
    } as any)[k] || 'activity';
  }

  toneFor(k: string): 'default' | 'success' | 'warn' | 'danger' | 'accent' {
    if (k.includes('phone') || k.includes('whatsapp')) { return 'accent'; }
    if (k === 'unique_visitors') { return 'success'; }
    if (k === 'form_submissions') { return 'warn'; }
    return 'default';
  }

  delta(k: string) {
    const p = this.s?.previous?.[k];
    return p ? Math.round((this.s.totals[k] - p) / p * 100) : null;
  }

  funnelPct(v: number) { return Math.round((v / this.funnelMax) * 100); }

  load() {
    this.error = '';
    this.loading = true;
    this.api.get<any>('/business/statistics/summary', { days: this.days }).subscribe({
      next: s => {
        this.s = s;
        this.loading = false;
        const c = ['phone_clicks', 'whatsapp_clicks', 'email_clicks', 'website_clicks', 'directions_clicks', 'form_submissions'];
        this.mix = { labels: c.map(k => NAMES[k]), datasets: [{ data: c.map(k => s.totals[k] || 0), backgroundColor: COLORS }] };
        this.funnel = [
          { key: 'listing_views', label: 'Visite scheda', value: Number(s.totals.listing_views || 0) },
          { key: 'unique_visitors', label: 'Visitatori unici', value: Number(s.totals.unique_visitors || 0) },
          { key: 'contacts', label: 'Contatti', value: c.reduce((sum, k) => sum + Number(s.totals[k] || 0), 0) },
          { key: 'form_submissions', label: 'Moduli', value: Number(s.totals.form_submissions || 0) },
        ];
        this.funnelMax = Math.max(1, ...this.funnel.map(f => f.value));
        this.actionRows = c.map(k => ({ label: NAMES[k], value: Number(s.totals[k] || 0), delta: this.delta(k) }));
        this.api.get<any>('/business/statistics/timeseries', { days: this.days, metrics: 'listing_views,website_views,unique_visitors' }).subscribe({
          next: t => {
            this.views = {
              labels: t.labels.map((l: string) => l.slice(8, 10) + '/' + l.slice(5, 7)),
              datasets: Object.keys(t.series || {}).map((k, i) => ({
                label: NAMES[k] || k, data: t.series[k], borderColor: COLORS[i % COLORS.length],
                backgroundColor: COLORS[i % COLORS.length] + '22', tension: .35, pointRadius: 0, fill: i === 0,
              })),
            };
          },
          error: () => { this.views = null; },
        });
      },
      error: e => { this.s = null; this.loading = false; this.error = apiError(e); },
    });
  }

  csv() {
    this.api.blob('/business/statistics/export?days=' + this.days).subscribe({
      next: b => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = 'statistiche.csv';
        a.click();
        URL.revokeObjectURL(a.href);
      },
      error: () => this.error = 'Esportazione CSV disponibile con il piano Premium o superiore',
    });
  }
}
