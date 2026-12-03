import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { forkJoin } from 'rxjs';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';
import { environment } from '../../../environments/environment';

/** Abbonamento: piano attuale, cambio piano (Stripe Checkout), disdetta, fatture PDF. */
@Component({
  selector: 'ins-area-subscription', standalone: true, imports: [...COMMON, ...SHARED],
  template: `
  <h1 class="page-title mb-3">Abbonamento</h1>
  <ins-spinner *ngIf="!cur"></ins-spinner>
  <ng-container *ngIf="cur">
    <div class="alert alert-success" *ngIf="result === 'success'">Pagamento completato: il piano verra' attivato appena ricevuta la conferma da Stripe.</div>
    <div class="alert alert-secondary" *ngIf="result === 'cancel'">Pagamento annullato: nessun addebito effettuato.</div>
    <div class="alert alert-warning" *ngIf="!cur.payments_enabled"><lucide-icon name="triangle-alert" [size]="16"></lucide-icon> I pagamenti online non sono ancora configurati su questa installazione (chiavi Stripe assenti): il cambio a un piano a pagamento non e' disponibile.</div>
    <div class="card mb-3"><div class="card-body d-flex flex-wrap justify-content-between gap-3 align-items-center">
      <div><div class="text-muted fs-7">Piano attuale</div><div class="h4 mb-0">{{ cur.plan.name }} <span class="badge text-bg-success fs-7 align-middle" *ngIf="cur.subscription?.status === 'active'">Attivo</span><span class="badge text-bg-warning fs-7 align-middle" *ngIf="cur.subscription && cur.subscription.status !== 'active'">{{ cur.subscription.status }}</span></div>
        <div class="fs-7" *ngIf="cur.subscription?.current_period_end">{{ cur.subscription.cancel_at_period_end ? 'Termina il' : 'Rinnovo il' }} {{ cur.subscription.current_period_end | date:'d MMMM y':'':'it' }}</div>
        <div class="fs-7 text-danger" *ngIf="cur.subscription?.grace_ends_at">Pagamento non riuscito: aggiorna il metodo di pagamento entro il {{ cur.subscription.grace_ends_at | date:'d MMMM':'':'it' }}</div></div>
      <div class="d-flex gap-2" *ngIf="cur.subscription && cur.plan.code !== 'FREE'">
        <button class="btn btn-outline-secondary" (click)="portal()" [disabled]="!cur.payments_enabled || busy">Metodo di pagamento</button>
        <button class="btn btn-outline-danger" *ngIf="!cur.subscription.cancel_at_period_end" (click)="cancel()" [disabled]="busy">Disdici</button>
        <button class="btn btn-primary" *ngIf="cur.subscription.cancel_at_period_end" (click)="resume()" [disabled]="busy">Riattiva</button>
      </div>
    </div></div>
    <div class="d-flex justify-content-center mb-3"><div class="btn-group"><button class="btn" [class.btn-primary]="interval === 'month'" [class.btn-outline-primary]="interval !== 'month'" (click)="interval = 'month'">Mensile</button><button class="btn" [class.btn-primary]="interval === 'year'" [class.btn-outline-primary]="interval !== 'year'" (click)="interval = 'year'">Annuale</button></div></div>
    <div class="row g-3 mb-4">
      <div class="col-md-6 col-xl-3" *ngFor="let p of plans"><div class="card h-100" [class.border-primary]="p.code === cur.plan.code" [class.border-2]="p.code === cur.plan.code">
        <div class="card-body d-flex flex-column">
          <h3 class="h5">{{ p.name }} <span class="badge text-bg-warning fs-8" *ngIf="p.highlight_label">{{ p.highlight_label }}</span></h3>
          <div class="fs-7 text-muted mb-2">{{ p.description }}</div>
          <div class="h3 mb-0">{{ price(p) | euro }}<span class="fs-7 text-muted">/{{ interval === 'month' ? 'mese' : 'anno' }} + IVA</span></div>
          <ul class="list-unstyled fs-7 my-3 flex-grow-1"><li *ngFor="let f of p._top"><lucide-icon [name]="f.value === false ? 'x' : 'check'" [size]="14" [class.text-success]="f.value !== false" [class.text-muted]="f.value === false"></lucide-icon> {{ f.name }}<span *ngIf="f.type !== 'boolean'">: {{ (f.value === 0 || f.value === -1) ? 'illimitato' : f.value }}</span></li></ul>
          <button class="btn btn-outline-secondary" disabled *ngIf="p.code === cur.plan.code">Piano attuale</button>
          <button class="btn btn-accent" *ngIf="p.code !== cur.plan.code" (click)="choose(p)" [disabled]="busy || (!cur.payments_enabled && price(p) > 0)">{{ p.rank_level > cur.plan.rank_level ? 'Passa a ' + p.name : 'Scegli ' + p.name }}</button>
        </div></div></div>
    </div>
    <div class="row g-3">
      <div class="col-lg-6"><div class="card"><div class="card-body"><h2 class="section-title">Fatture</h2>
        <ins-empty *ngIf="!invoices.length" icon="receipt" title="Nessuna fattura"></ins-empty>
        <div class="d-flex justify-content-between align-items-center border-bottom py-2 fs-7" *ngFor="let i of invoices"><span>{{ i.number }} · {{ i.issue_date | date:'d/M/y':'':'it' }}</span><span>{{ i.total_cents / 100 | euro }}</span><button class="btn btn-sm btn-outline-primary" (click)="pdf(i)"><lucide-icon name="download" [size]="14"></lucide-icon> PDF</button></div>
      </div></div></div>
      <div class="col-lg-6"><div class="card"><div class="card-body"><h2 class="section-title">Pagamenti</h2>
        <ins-empty *ngIf="!payments.length" icon="credit-card" title="Nessun pagamento"></ins-empty>
        <div class="d-flex justify-content-between border-bottom py-2 fs-7" *ngFor="let p of payments"><span>{{ (p.paid_at || p.created_at) | date:'d/M/y':'':'it' }}</span><span>{{ p.amount_cents / 100 | euro }}</span><span class="badge" [ngClass]="p.status === 'succeeded' ? 'text-bg-success' : 'text-bg-warning'">{{ p.status }}</span></div>
      </div></div></div>
    </div>
  </ng-container>`,
})
export class AreaSubscriptionComponent implements OnInit {
  cur: any; plans: any[] = []; invoices: any[] = []; payments: any[] = []; interval: 'month' | 'year' = 'month'; busy = false; result = '';
  constructor(private api: ApiService, private toast: ToastService, private route: ActivatedRoute) {}
  ngOnInit() { this.result = this.route.snapshot.queryParamMap.get('checkout') || ''; this.load(); }
  load() {
    forkJoin({ cur: this.api.get<any>('/subscription/current'), plans: this.api.get<any[]>('/subscription/plans') }).subscribe({ next: r => { this.cur = r.cur; this.plans = r.plans.map((p: any) => ({ ...p, _top: (p.features || []).slice(0, 8) })); }, error: e => this.toast.error(apiError(e)) });
    this.api.page<any>('/subscription/invoices').subscribe({ next: r => this.invoices = r.items, error: () => this.invoices = [] });
    this.api.page<any>('/subscription/payments').subscribe({ next: r => this.payments = r.items, error: () => this.payments = [] });
  }
  top(p: any): any[] { return (p.features || []).slice(0, 8); }
  price(p: any) { return (p.prices.find((x: any) => x.interval === this.interval)?.amount_cents || 0) / 100; }
  choose(p: any) {
    this.busy = true;
    const back = environment.siteUrl + '/area/abbonamento';
    const hasPaid = this.cur.subscription && this.cur.plan.code !== 'FREE';
    const req = hasPaid ? this.api.post<any>('/subscription/change-plan', { plan_code: p.code, interval: this.interval, apply: p.rank_level > this.cur.plan.rank_level ? 'now' : 'period_end' })
      : this.api.post<any>('/subscription/checkout', { plan_code: p.code, interval: this.interval, success_url: back + '?checkout=success', cancel_url: back + '?checkout=cancel' });
    req.subscribe({ next: r => { this.busy = false; if (r?.url) { window.location.href = r.url; } else { this.toast.ok('Piano aggiornato'); this.load(); } }, error: e => { this.busy = false; this.toast.error(apiError(e)); } });
  }
  cancel() { if (confirm('Disdire l\'abbonamento? Resterai sul piano attuale fino alla fine del periodo pagato.')) { this.busy = true; this.api.post('/subscription/cancel').subscribe({ next: () => { this.busy = false; this.toast.ok('Disdetta registrata'); this.load(); }, error: e => { this.busy = false; this.toast.error(apiError(e)); } }); } }
  resume() { this.busy = true; this.api.post('/subscription/resume').subscribe({ next: () => { this.busy = false; this.toast.ok('Abbonamento riattivato'); this.load(); }, error: e => { this.busy = false; this.toast.error(apiError(e)); } }); }
  portal() { this.busy = true; this.api.post<any>('/subscription/billing-portal', { return_url: environment.siteUrl + '/area/abbonamento' }).subscribe({ next: r => { window.location.href = r.url; }, error: e => { this.busy = false; this.toast.error(apiError(e)); } }); }
  pdf(i: any) { this.api.blob('/subscription/invoices/' + i.id + '/pdf').subscribe({ next: b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'fattura-' + i.number.replace('/', '-') + '.pdf'; a.click(); URL.revokeObjectURL(a.href); }, error: () => this.toast.error('PDF non disponibile') }); }
}
