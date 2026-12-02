import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError } from '../../core/api.service';
import { ChartComponent, COLORS } from './chart.component';

const NAMES: any = { listing_views: 'Visite scheda', website_views: 'Visite sito', phone_clicks: 'Chiamate', whatsapp_clicks: 'WhatsApp', email_clicks: 'Email', website_clicks: 'Click sito', directions_clicks: 'Indicazioni', share_clicks: 'Condivisioni', search_impressions: 'Impressioni in ricerca', form_submissions: 'Moduli inviati', unique_visitors: 'Visitatori unici' };

@Component({
  selector: 'ins-stats', standalone: true, imports: [...COMMON, ...SHARED, FormsModule, ChartComponent],
  template: `
  <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
    <h1 class="page-title">Statistiche</h1>
    <div class="d-flex gap-2">
      <select class="form-select" [(ngModel)]="days" (change)="load()"><option [ngValue]="7">7 giorni</option><option [ngValue]="30">30 giorni</option><option [ngValue]="90">90 giorni</option><option [ngValue]="365">12 mesi</option></select>
      <button class="btn btn-outline-secondary text-nowrap" (click)="csv()"><lucide-icon name="download" [size]="16"></lucide-icon> CSV</button>
    </div>
  </div>
  <div class="alert alert-warning" *ngIf="error">{{ error }}</div>
  <ng-container *ngIf="s">
    <div class="row g-3 mb-3"><div class="col-6 col-md-4 col-xl-3" *ngFor="let k of keys"><ins-stat [label]="names[k]" [value]="s.totals[k]" [delta]="delta(k)"></ins-stat></div></div>
    <div class="row g-3">
      <div class="col-lg-8"><div class="card"><div class="card-body"><h2 class="section-title">Visite</h2><ins-chart *ngIf="views" [labels]="views.labels" [datasets]="views.datasets"></ins-chart></div></div></div>
      <div class="col-lg-4"><div class="card"><div class="card-body"><h2 class="section-title">Azioni di contatto</h2><ins-chart type="doughnut" *ngIf="mix" [labels]="mix.labels" [datasets]="mix.datasets"></ins-chart></div></div></div>
    </div>
  </ng-container>`,
})
export class StatsComponent implements OnInit {
  days = 30; s: any; views: any; mix: any; error = ''; names = NAMES;
  keys = ['listing_views', 'website_views', 'unique_visitors', 'search_impressions', 'phone_clicks', 'whatsapp_clicks', 'directions_clicks', 'form_submissions'];
  constructor(private api: ApiService) {}
  ngOnInit() { this.load(); }
  delta(k: string) { const p = this.s.previous?.[k]; return p ? Math.round((this.s.totals[k] - p) / p * 100) : null; }
  load() {
    this.error = '';
    this.api.get<any>('/business/statistics/summary', { days: this.days }).subscribe({
      next: s => {
        this.s = s;
        const c = ['phone_clicks', 'whatsapp_clicks', 'email_clicks', 'website_clicks', 'directions_clicks', 'form_submissions'];
        this.mix = { labels: c.map(k => NAMES[k]), datasets: [{ data: c.map(k => s.totals[k]), backgroundColor: COLORS }] };
        this.api.get<any>('/business/statistics/timeseries', { days: this.days, metrics: 'listing_views,website_views,unique_visitors' }).subscribe(t => {
          this.views = { labels: t.labels.map((l: string) => l.slice(8, 10) + '/' + l.slice(5, 7)), datasets: Object.keys(t.series).map((k, i) => ({ label: NAMES[k], data: t.series[k], borderColor: COLORS[i], backgroundColor: COLORS[i] + '22', tension: .35, pointRadius: 0, fill: i === 0 })) };
        });
      },
      error: e => { this.s = null; this.error = apiError(e); },
    });
  }
  csv() {
    this.api.blob('/business/statistics/export?days=' + this.days).subscribe({
      next: b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'statistiche.csv'; a.click(); URL.revokeObjectURL(a.href); },
      error: () => this.error = 'Esportazione CSV disponibile con il piano Premium o superiore',
    });
  }
}
