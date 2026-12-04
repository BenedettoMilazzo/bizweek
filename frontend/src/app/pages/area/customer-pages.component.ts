import { Component, Input, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { ToastService } from '../../core/toast.service';
import { ConfirmService } from '../../core/confirm.service';
import { ChartComponent, COLORS } from './chart.component';
import { FULFILMENT, ORDER_STATUS, couponValue } from './engagement-shared';

const STYLES = `
  .hero { border-radius: 1.2rem; padding: 1.35rem 1.5rem; color: #fff; background: linear-gradient(135deg,#0F172A,#312E81); margin-bottom: 1rem; }
  .hero h1 { font-weight: 800; margin: 0 0 .3rem; }
  .ecard { border: 1px solid #E2E8F0; border-radius: 1rem; box-shadow: 0 3px 14px rgba(15,23,42,.04); }
  .row-item { cursor: pointer; } .row-item.active { background: #EEF2FF; }
  .bubble { border-radius: .9rem; padding: .7rem .9rem; margin-bottom: .6rem; max-width: 92%; white-space: pre-line; }
  .bubble.mine { background: #E0E7FF; margin-left: auto; } .bubble.biz { background: #F1F5F9; } .bubble.platform { background: #FEF3C7; }
  .bubble .meta { font-size: .72rem; color: #64748B; margin-bottom: .2rem; }
  .muted { color: #64748B; }
  .coupon { border: 2px dashed #C7D2FE; border-radius: 1rem; padding: 1rem; background: #F8FAFF; height: 100%; }
  .coupon .code { font-family: monospace; font-weight: 800; font-size: 1.15rem; letter-spacing: .06em; }
  .logo { width: 48px; height: 48px; border-radius: .75rem; object-fit: cover; background: #EEF2FF; display: grid; place-items: center; color: #4F46E5; flex-shrink: 0; }
`;

const HERO = `<div class="hero"><div class="text-uppercase fs-8 fw-bold opacity-75 mb-1" style="letter-spacing:.08em">Area cliente</div><h1 class="h3">{{ title }}</h1><p class="mb-0 opacity-75">{{ subtitle }}</p></div>`;

// ---------------------------------------------------------------- Dashboard cliente
@Component({
  selector: 'ins-customer-dashboard', standalone: true, imports: [...COMMON, ...SHARED], styles: [STYLES],
  template: HERO + `
  <div class="alert alert-danger" *ngIf="error">{{ error }}</div>
  <ng-container *ngIf="d">
    <div class="row g-3 mb-3">
      <div class="col-6 col-xl-2"><a routerLink="/admin/cliente/schede-seguite" class="text-decoration-none"><ins-stat label="Schede seguite" icon="heart-handshake" [value]="d.counts.follows"></ins-stat></a></div>
      <div class="col-6 col-xl-2"><a routerLink="/admin/cliente/ordini" class="text-decoration-none"><ins-stat label="Ordini in corso" icon="package" tone="warn" [value]="d.counts.orders_open"></ins-stat></a></div>
      <div class="col-6 col-xl-2"><a routerLink="/admin/cliente/ordini" class="text-decoration-none"><ins-stat label="Ordini totali" icon="receipt" [value]="d.counts.orders_total"></ins-stat></a></div>
      <div class="col-6 col-xl-2"><a routerLink="/admin/cliente/statistiche" class="text-decoration-none"><ins-stat label="Spesa totale" icon="euro" tone="success" [value]="d.spending?.spent_cents | euro"></ins-stat></a></div>
      <div class="col-6 col-xl-2"><a routerLink="/admin/cliente/coupon" class="text-decoration-none"><ins-stat label="Promo attive" icon="tag" tone="accent" [value]="d.counts.coupons_available"></ins-stat></a></div>
      <div class="col-6 col-xl-2"><a routerLink="/admin/cliente/messaggi" class="text-decoration-none"><ins-stat label="Messaggi da leggere" icon="message-circle" [value]="d.counts.messages_unread"></ins-stat></a></div>
    </div>

    <div class="row g-3 mb-3" *ngIf="d.spending">
      <div class="col-md-4"><div class="card ecard h-100"><div class="card-body">
        <div class="fs-8 text-uppercase fw-bold muted mb-1">Spesa media ordine</div>
        <div class="h4 mb-0">{{ d.spending.average_cents | euro }}</div>
        <div class="fs-8 muted mt-1">su {{ d.spending.valid_orders }} ordini validi</div>
      </div></div></div>
      <div class="col-md-4"><div class="card ecard h-100"><div class="card-body">
        <div class="fs-8 text-uppercase fw-bold muted mb-1">Risparmiato con coupon</div>
        <div class="h4 mb-0 text-success">{{ d.spending.saved_cents | euro }}</div>
        <div class="fs-8 muted mt-1">{{ d.spending.with_coupon }} ordini con sconto</div>
      </div></div></div>
      <div class="col-md-4"><div class="card ecard h-100"><div class="card-body">
        <div class="fs-8 text-uppercase fw-bold muted mb-1">Modalita' ritiro / consegna</div>
        <div class="d-flex flex-wrap gap-2 mt-1" *ngIf="fulfilmentKeys.length; else noFul">
          <span class="badge text-bg-light border fs-7" *ngFor="let k of fulfilmentKeys">{{ fulfilment[k] || k }}: {{ d.spending.by_fulfilment[k] }}</span>
        </div>
        <ng-template #noFul><p class="muted fs-7 mb-0">Nessun ordine ancora.</p></ng-template>
        <div class="fs-8 muted mt-2">Il pagamento avviene presso l'attivita' (non online sulla piattaforma).</div>
      </div></div></div>
    </div>

    <div class="row g-3">
      <div class="col-lg-6"><div class="card ecard h-100"><div class="card-body">
        <div class="d-flex justify-content-between"><h2 class="h6">Attivita' che segui</h2><a routerLink="/admin/cliente/schede-seguite" class="fs-7">Tutte</a></div>
        <div class="list-group list-group-flush" *ngIf="d.followed?.length; else noFollowed">
          <a class="list-group-item list-group-item-action d-flex gap-2 align-items-center" *ngFor="let f of d.followed" [routerLink]="f.url_path || ('/attivita/' + f.slug)">
            <img *ngIf="f.logo" [src]="f.logo" [alt]="f.name" class="logo"><div *ngIf="!f.logo" class="logo"><lucide-icon name="store" [size]="18"></lucide-icon></div>
            <div class="flex-grow-1 min-w-0">
              <div class="fw-semibold text-truncate">{{ f.name }}</div>
              <div class="fs-8 muted text-truncate">{{ f.category }}<span *ngIf="f.city"> · {{ f.city }}</span><span *ngIf="f.active_coupons"> · {{ f.active_coupons }} promo</span></div>
            </div>
          </a>
        </div>
        <ng-template #noFollowed><p class="muted fs-7 mb-0">Non segui ancora nessuna attivita'. Apri una scheda e premi Segui.</p></ng-template>
      </div></div></div>

      <div class="col-lg-6"><div class="card ecard h-100"><div class="card-body">
        <div class="d-flex justify-content-between"><h2 class="h6">Promozioni attive</h2><a routerLink="/admin/cliente/coupon" class="fs-7">Tutte</a></div>
        <div *ngIf="d.promotions?.length; else noPromo">
          <div class="border-bottom py-2" *ngFor="let c of d.promotions">
            <div class="d-flex justify-content-between gap-2"><strong class="font-monospace">{{ c.code }}</strong><span class="badge text-bg-success">{{ promoValue(c) }}</span></div>
            <div class="fs-7">{{ c.title }}</div>
            <div class="fs-8 muted"><a [routerLink]="'/attivita/' + c.business?.slug">{{ c.business?.name }}</a><span *ngIf="c.ends_at"> · scade {{ c.ends_at | date:'dd/MM/yyyy' }}</span></div>
          </div>
        </div>
        <ng-template #noPromo><p class="muted fs-7 mb-0">Nessuna promozione attiva dalle schede che segui.</p></ng-template>
      </div></div></div>

      <div class="col-lg-6"><div class="card ecard h-100"><div class="card-body">
        <div class="d-flex justify-content-between"><h2 class="h6">Ultimi ordini</h2><a routerLink="/admin/cliente/ordini" class="fs-7">Tutti</a></div>
        <div class="mb-2" *ngIf="statusKeys.length">
          <span class="badge text-bg-{{ st[k]?.tone }} me-1 mb-1 fs-8" *ngFor="let k of statusKeys">{{ st[k]?.label || k }}: {{ d.spending?.by_status?.[k] }}</span>
        </div>
        <div class="list-group list-group-flush" *ngIf="d.recent_orders?.length; else noOrders">
          <a class="list-group-item list-group-item-action d-flex justify-content-between align-items-center" *ngFor="let o of d.recent_orders" routerLink="/admin/cliente/ordini" [queryParams]="{ id: o.id }">
            <div>
              <strong>{{ o.number }}</strong> · {{ o.business?.name }}
              <div class="fs-8 muted">{{ o.created_at | date:'dd/MM/yyyy HH:mm' }} · {{ fulfilment[o.fulfilment] || o.fulfilment }}</div>
            </div>
            <div class="text-end"><div>{{ o.total_cents | euro }}</div><span class="badge text-bg-{{ st[o.status]?.tone }}">{{ st[o.status]?.label }}</span></div>
          </a>
        </div>
        <ng-template #noOrders><p class="muted fs-7 mb-0">Non hai ancora effettuato ordini. Apri la scheda di un'attivita' con catalogo per ordinare.</p></ng-template>
      </div></div></div>

      <div class="col-lg-6"><div class="card ecard h-100"><div class="card-body">
        <div class="d-flex justify-content-between"><h2 class="h6">Aggiornamenti dalle schede seguite</h2><a routerLink="/admin/cliente/aggiornamenti" class="fs-7">Tutti</a></div>
        <div *ngFor="let u of d.updates" class="border-bottom py-2">
          <div class="fw-semibold">{{ u.title }}</div>
          <div class="fs-7 muted"><a [routerLink]="'/attivita/' + u.business?.slug">{{ u.business?.name }}</a> · {{ u.published_at | date:'dd/MM/yyyy' }}<span *ngIf="u.coupon?.is_available"> · codice <strong>{{ u.coupon.code }}</strong></span></div>
        </div>
        <p class="muted fs-7 mb-0" *ngIf="!d.updates?.length">Segui le schede delle attivita' per ricevere qui novita' e promozioni.</p>
      </div></div></div>

      <div class="col-12" *ngIf="d.top_businesses?.length"><div class="card ecard"><div class="card-body">
        <div class="d-flex justify-content-between"><h2 class="h6 mb-0">Dove hai speso di piu'</h2><a routerLink="/admin/cliente/analytics" class="fs-7">Analytics</a></div>
        <table class="table table-sm fs-7 mb-0 mt-2"><tbody>
          <tr *ngFor="let b of d.top_businesses"><td><a [routerLink]="'/attivita/' + b.slug">{{ b.name }}</a></td><td class="text-end">{{ b.orders }} ord.</td><td class="text-end fw-semibold">{{ +b.cents | euro }}</td></tr>
        </tbody></table>
      </div></div></div>

      <div class="col-12" *ngIf="d.notifications?.length"><div class="card ecard"><div class="card-body">
        <h2 class="h6">Notifiche recenti</h2>
        <div class="d-flex justify-content-between border-bottom py-2 fs-7" *ngFor="let n of d.notifications">
          <span [class.fw-semibold]="!n.read_at">{{ n.data?.title }}</span><span class="muted text-nowrap ms-2">{{ n.created_at | date:'dd/MM HH:mm' }}</span>
        </div>
      </div></div></div>
    </div>
  </ng-container>`,
})
export class CustomerDashboardComponent implements OnInit {
  title = 'Dashboard'; subtitle = ''; d: any; error = ''; st = ORDER_STATUS; fulfilment = FULFILMENT;
  promoValue = couponValue;
  constructor(private api: ApiService, auth: AuthService) {
    this.subtitle = `Ciao ${auth.user?.first_name || ''}: schede seguite, ordini, spese e promozioni.`;
  }
  get statusKeys(): string[] { return Object.keys(this.d?.spending?.by_status || {}); }
  get fulfilmentKeys(): string[] { return Object.keys(this.d?.spending?.by_fulfilment || {}); }
  ngOnInit() { this.api.get<any>('/me/dashboard').subscribe({ next: d => this.d = d, error: e => this.error = apiError(e) }); }
}

// ---------------------------------------------------------------- Schede seguite
@Component({
  selector: 'ins-customer-follows', standalone: true, imports: [...COMMON, ...SHARED, FormsModule], styles: [STYLES],
  template: HERO + `
  <div class="alert alert-danger" *ngIf="error">{{ error }}</div>
  <div class="card ecard"><div class="list-group list-group-flush">
    <div class="list-group-item d-flex flex-wrap gap-3 align-items-center" *ngFor="let f of items">
      <img *ngIf="f.logo" [src]="f.logo" [alt]="f.name" class="logo"><div *ngIf="!f.logo" class="logo"><lucide-icon name="store" [size]="20"></lucide-icon></div>
      <div class="flex-grow-1" style="min-width:200px">
        <a [routerLink]="f.url_path" class="fw-semibold">{{ f.name }}</a>
        <div class="fs-7 muted">{{ f.category }}<span *ngIf="f.city"> · {{ f.city }}</span> · seguita dal {{ f.followed_at | date:'dd/MM/yyyy' }}</div>
        <div class="fs-8 muted">{{ f.updates_count }} aggiornament{{ f.updates_count === 1 ? 'o' : 'i' }}<span *ngIf="f.active_coupons"> · {{ f.active_coupons }} coupon attiv{{ f.active_coupons === 1 ? 'o' : 'i' }}</span><span *ngIf="f.status !== 'published'"> · scheda non piu' pubblica</span></div>
      </div>
      <div class="form-check form-switch m-0"><input class="form-check-input" type="checkbox" [id]="'n' + f.business_id" [ngModel]="f.notify" (ngModelChange)="notify(f, $event)"><label class="form-check-label fs-7" [for]="'n' + f.business_id">Notifiche</label></div>
      <button class="btn btn-sm btn-outline-danger" (click)="unfollow(f)">Smetti di seguire</button>
    </div>
  </div>
  <ins-empty *ngIf="loaded && !items.length" icon="heart-handshake" title="Nessuna attivita' seguita" text="Apri la scheda di un'attivita' e premi “Segui” per ricevere aggiornamenti e coupon."><a routerLink="/cerca" class="btn btn-primary btn-sm mt-2">Cerca attivita'</a></ins-empty></div>`,
})
export class CustomerFollowsComponent implements OnInit {
  title = "Schede attivita' seguite"; subtitle = "Le attivita' di cui ricevi novita' e promozioni."; items: any[] = []; loaded = false; error = '';
  constructor(private api: ApiService, private toast: ToastService, private confirm: ConfirmService) {}
  ngOnInit() { this.load(); }
  load() { this.api.get<any[]>('/me/follows').subscribe({ next: r => { this.items = r; this.loaded = true; }, error: e => this.error = apiError(e) }); }
  notify(f: any, v: boolean) { this.api.put('/me/follows/' + f.business_id, { notify: v }).subscribe({ next: () => { f.notify = v; this.toast.ok(v ? 'Notifiche attivate' : 'Notifiche disattivate'); }, error: e => this.toast.error(apiError(e)) }); }
  async unfollow(f: any) {
    if (!await this.confirm.confirm({ title: 'Smettere di seguire?', text: f.name, confirmText: 'Smetti di seguire' })) { return; }
    this.api.delete('/me/follows/' + f.business_id).subscribe({ next: () => { this.toast.ok('Non segui piu\' ' + f.name); this.load(); }, error: e => this.toast.error(apiError(e)) });
  }
}

// ---------------------------------------------------------------- Ordini
@Component({
  selector: 'ins-customer-orders', standalone: true, imports: [...COMMON, ...SHARED, FormsModule], styles: [STYLES],
  template: HERO + `
  <div class="d-flex justify-content-end mb-2"><select class="form-select w-auto" [(ngModel)]="status" (change)="load(1)" aria-label="Stato"><option value="">Tutti gli stati</option><option *ngFor="let s of statusKeys" [value]="s">{{ st[s]?.label }}</option></select></div>
  <div class="alert alert-danger" *ngIf="error">{{ error }}</div>
  <div class="row g-3">
    <div class="col-lg-6"><div class="card ecard"><div class="list-group list-group-flush">
      <button type="button" class="list-group-item list-group-item-action row-item text-start" *ngFor="let o of items" [class.active]="order?.id === o.id" (click)="open(o.id)">
        <div class="d-flex justify-content-between"><strong>{{ o.number }}</strong><span class="badge text-bg-{{ st[o.status]?.tone }}">{{ st[o.status]?.label }}</span></div>
        <div class="fs-7">{{ o.business?.name }} · {{ o.total_cents | euro }}</div>
        <div class="fs-8 muted">{{ o.created_at | date:'dd/MM/yyyy HH:mm' }} · {{ o.items_count }} articol{{ o.items_count === 1 ? 'o' : 'i' }}</div>
      </button>
    </div>
    <ins-empty *ngIf="loaded && !items.length" icon="package" title="Nessun ordine" text="Gli ordini effettuati dai cataloghi delle attivita' compariranno qui."></ins-empty></div>
    <ins-pager [meta]="meta" (go)="load($event)"></ins-pager></div>
    <div class="col-lg-6">
      <div class="card ecard" *ngIf="order; else pick"><div class="card-body">
        <div class="d-flex justify-content-between align-items-start"><div><h2 class="h5 mb-0">{{ order.number }}</h2><div class="fs-7 muted"><a [routerLink]="'/attivita/' + order.business?.slug">{{ order.business?.name }}</a> · {{ order.created_at | date:'dd/MM/yyyy HH:mm' }}</div></div><span class="badge text-bg-{{ st[order.status]?.tone }}">{{ st[order.status]?.label }}</span></div>
        <div class="fs-7 mt-2">{{ fulfilment[order.fulfilment] }}<span *ngIf="order.delivery_address"> · {{ order.delivery_address }}</span></div>
        <div class="fs-7 mt-1" *ngIf="order.payment_method">
          Pagamento: {{ paymentMethodLabel(order.payment_method) }}
          · {{ order.payment_status === 'paid' ? 'confermato' : 'in attesa' }}
        </div>
        <div class="alert alert-info fs-7 mt-2 mb-2" *ngIf="order.business_note">Nota dell'attivita': {{ order.business_note }}</div>
        <table class="table table-sm fs-7 mt-2"><tbody><tr *ngFor="let i of order.items"><td>{{ i.quantity }} × {{ i.name }}</td><td class="text-end">{{ i.total_cents | euro }}</td></tr></tbody>
          <tfoot><tr *ngIf="order.discount_cents"><td>Sconto {{ order.coupon_code }}</td><td class="text-end">-{{ order.discount_cents | euro }}</td></tr><tr><th>Totale</th><th class="text-end">{{ order.total_cents | euro }}</th></tr></tfoot></table>
        <button *ngIf="order.status === 'pending'" class="btn btn-outline-danger btn-sm" [disabled]="busy" (click)="cancel()">Annulla ordine</button>
      </div></div>
      <ng-template #pick><div class="card ecard"><ins-empty icon="package" title="Seleziona un ordine" text="Apri un ordine per vederne il dettaglio."></ins-empty></div></ng-template>
    </div>
  </div>`,
})
export class CustomerOrdersComponent implements OnInit {
  title = 'Ordini'; subtitle = "Ordini effettuati presso i cataloghi delle attivita'."; items: any[] = []; meta: any; loaded = false; error = ''; status = ''; order: any; busy = false;
  st = ORDER_STATUS; statusKeys = Object.keys(ORDER_STATUS); fulfilment = FULFILMENT;
  private readonly payLabels: Record<string, string> = { bank_transfer: 'Bonifico', cash: 'Contante', stripe: 'Carta', paypal: 'PayPal', nexi: 'Nexi', other: 'Altro' };
  constructor(private api: ApiService, private toast: ToastService, private confirm: ConfirmService, private route: ActivatedRoute) {}
  ngOnInit() { this.load(1); const id = this.route.snapshot.queryParamMap.get('id'); if (id) { this.open(+id); } }
  paymentMethodLabel(m: string): string { return this.payLabels[m] || m; }
  load(page: number) { this.api.page<any>('/me/orders', { page, status: this.status }).subscribe({ next: r => { this.items = r.items; this.meta = r.meta; this.loaded = true; }, error: e => this.error = apiError(e) }); }
  open(id: number) { this.api.get<any>('/me/orders/' + id).subscribe({ next: o => this.order = o, error: e => this.toast.error(apiError(e)) }); }
  async cancel() {
    if (!await this.confirm.confirm({ title: 'Annullare l\'ordine?', text: this.order.number, confirmText: 'Annulla ordine', cancelText: 'Indietro', danger: true })) { return; }
    this.busy = true;
    this.api.post<any>('/me/orders/' + this.order.id + '/cancel').subscribe({
      next: o => { this.busy = false; this.toast.ok('Ordine annullato'); this.open(o.id); this.load(1); },
      error: e => { this.busy = false; this.toast.error(apiError(e)); },
    });
  }
}

// ---------------------------------------------------------------- Messaggi
@Component({
  selector: 'ins-customer-messages', standalone: true, imports: [...COMMON, ...SHARED, FormsModule], styles: [STYLES],
  template: HERO + `
  <div class="alert alert-danger" *ngIf="error">{{ error }}</div>
  <div class="row g-3">
    <div class="col-lg-5"><div class="card ecard"><div class="list-group list-group-flush">
      <button type="button" class="list-group-item list-group-item-action row-item text-start" *ngFor="let m of items" [class.active]="thread?.id === m.id" (click)="open(m)">
        <div class="d-flex justify-content-between gap-2"><strong class="text-truncate">{{ m.business?.name }}</strong><span class="badge text-bg-primary" *ngIf="m.unread_replies">{{ m.unread_replies }} nuove</span></div>
        <div class="fs-7 text-truncate">{{ m.subject || m.body }}</div>
        <div class="fs-8 muted">{{ m.created_at | date:'dd/MM/yyyy' }} · {{ m.replies_count }} rispost{{ m.replies_count === 1 ? 'a' : 'e' }}</div>
      </button>
    </div>
    <ins-empty *ngIf="loaded && !items.length" icon="message-circle" title="Nessun messaggio" text="Scrivi a un'attivita' dalla sua scheda mentre sei connesso: le risposte arriveranno qui."></ins-empty></div>
    <ins-pager [meta]="meta" (go)="load($event)"></ins-pager></div>
    <div class="col-lg-7">
      <div class="card ecard" *ngIf="thread; else pick"><div class="card-body">
        <h2 class="h5 mb-0">{{ thread.subject || 'Messaggio' }}</h2>
        <div class="fs-7 muted mb-3"><a [routerLink]="'/attivita/' + thread.business?.slug">{{ thread.business?.name }}</a></div>
        <div class="bubble mine"><div class="meta">Tu · {{ thread.created_at | date:'dd/MM/yyyy HH:mm' }}</div>{{ thread.body }}</div>
        <div *ngFor="let r of thread.replies" class="bubble" [ngClass]="r.sender_type === 'customer' ? 'mine' : (r.sender_type === 'platform' ? 'platform' : 'biz')">
          <div class="meta">{{ r.sender_type === 'customer' ? 'Tu' : r.author }} · {{ r.created_at | date:'dd/MM/yyyy HH:mm' }}</div>{{ r.body }}
        </div>
        <form (ngSubmit)="reply()">
          <textarea name="b" rows="3" class="form-control mb-2" [(ngModel)]="body" maxlength="4000" placeholder="Scrivi una risposta" aria-label="Risposta"></textarea>
          <button class="btn btn-primary" [disabled]="busy || body.trim().length < 2"><lucide-icon name="send" [size]="15"></lucide-icon> Invia</button>
        </form>
      </div></div>
      <ng-template #pick><div class="card ecard"><ins-empty icon="message-circle" title="Seleziona una conversazione" text="Le risposte delle attivita' e dello staff della piattaforma compaiono qui."></ins-empty></div></ng-template>
    </div>
  </div>`,
})
export class CustomerMessagesComponent implements OnInit {
  title = 'Messaggi'; subtitle = "Risposte ricevute dalle attivita' e dalla piattaforma."; items: any[] = []; meta: any; loaded = false; error = ''; thread: any; body = ''; busy = false;
  constructor(private api: ApiService, private toast: ToastService) {}
  ngOnInit() { this.load(1); }
  load(page: number) { this.api.page<any>('/me/messages', { page }).subscribe({ next: r => { this.items = r.items; this.meta = r.meta; this.loaded = true; }, error: e => this.error = apiError(e) }); }
  open(m: any) { this.body = ''; this.api.get<any>('/me/messages/' + m.id).subscribe({ next: t => { this.thread = t; m.unread_replies = 0; }, error: e => this.toast.error(apiError(e)) }); }
  reply() {
    this.busy = true;
    this.api.post<any>('/me/messages/' + this.thread.id + '/replies', { body: this.body.trim() }).subscribe({
      next: t => { this.busy = false; this.thread = t; this.body = ''; this.toast.ok('Risposta inviata'); this.load(1); },
      error: e => { this.busy = false; this.toast.error(apiError(e)); },
    });
  }
}

// ---------------------------------------------------------------- Coupon e aggiornamenti
@Component({
  selector: 'ins-customer-coupons', standalone: true, imports: [...COMMON, ...SHARED], styles: [STYLES],
  template: HERO + `
  <div class="alert alert-danger" *ngIf="error">{{ error }}</div>
  <ng-container *ngIf="mode === 'coupons'">
    <div class="row g-3" *ngIf="coupons.length">
      <div class="col-md-6 col-xl-4" *ngFor="let c of coupons"><div class="coupon">
        <div class="d-flex justify-content-between"><span class="code">{{ c.code }}</span><span class="badge text-bg-success">{{ value(c) }}</span></div>
        <div class="fw-semibold mt-1">{{ c.title }}</div>
        <div class="fs-7 muted">{{ c.description }}</div>
        <div class="fs-8 muted mt-2"><a [routerLink]="'/attivita/' + c.business?.slug">{{ c.business?.name }}</a><span *ngIf="c.min_order_cents"> · ordine minimo {{ c.min_order_cents | euro }}</span><span *ngIf="c.ends_at"> · scade il {{ c.ends_at | date:'dd/MM/yyyy' }}</span><span *ngIf="c.remaining !== null"> · ne restano {{ c.remaining }}</span></div>
        <div class="fs-8 mt-1">Inserisci il codice quando ordini dal catalogo dell'attivita'.</div>
      </div></div>
    </div>
    <div class="card ecard" *ngIf="loaded && !coupons.length"><ins-empty icon="tag" title="Nessun coupon disponibile" text="I coupon attivi delle attivita' che segui compaiono qui."></ins-empty></div>
  </ng-container>
  <ng-container *ngIf="mode === 'updates'">
    <div class="card ecard"><div class="list-group list-group-flush">
      <div class="list-group-item" *ngFor="let u of updates">
        <div class="d-flex justify-content-between gap-2"><strong>{{ u.title }}</strong><span class="fs-8 muted text-nowrap">{{ u.published_at | date:'dd/MM/yyyy HH:mm' }}</span></div>
        <div class="fs-7" style="white-space:pre-line">{{ u.body }}</div>
        <div class="fs-8 muted"><a [routerLink]="'/attivita/' + u.business?.slug">{{ u.business?.name }}</a><span *ngIf="u.link_url"> · <a [href]="u.link_url" target="_blank" rel="noopener">apri link</a></span><span *ngIf="u.coupon"> · coupon <strong>{{ u.coupon.code }}</strong> {{ u.coupon.is_available ? '(valido)' : '(non piu' valido)' }}</span></div>
      </div>
    </div>
    <ins-empty *ngIf="loaded && !updates.length" icon="bell" title="Nessun aggiornamento" text="Segui le schede delle attivita' per ricevere novita' e promozioni."></ins-empty></div>
    <ins-pager [meta]="meta" (go)="loadUpdates($event)"></ins-pager>
  </ng-container>`,
})
export class CustomerCouponsComponent implements OnInit {
  @Input() mode: 'coupons' | 'updates' = 'coupons';
  title = ''; subtitle = ''; coupons: any[] = []; updates: any[] = []; meta: any; loaded = false; error = ''; value = couponValue;
  constructor(private api: ApiService, route: ActivatedRoute) {
    const d = route.snapshot.data || {};
    if (d['mode'] === 'updates' || d['section'] === 'updates') { this.mode = 'updates'; }
  }
  ngOnInit() {
    if (this.mode === 'coupons') {
      this.title = 'Coupon'; this.subtitle = "Coupon attivi delle attivita' che segui o presso cui hai ordinato.";
      this.api.get<any[]>('/me/coupons').subscribe({ next: r => { this.coupons = r; this.loaded = true; }, error: e => this.error = apiError(e) });
    } else {
      this.title = 'Aggiornamenti'; this.subtitle = "Novita' e promozioni pubblicate dalle schede che segui.";
      this.loadUpdates(1);
    }
  }
  loadUpdates(page: number) { this.api.page<any>('/me/updates', { page }).subscribe({ next: r => { this.updates = r.items; this.meta = r.meta; this.loaded = true; }, error: e => this.error = apiError(e) }); }
}

// ---------------------------------------------------------------- Statistiche / Analytics cliente
@Component({
  selector: 'ins-customer-insights', standalone: true, imports: [...COMMON, ...SHARED, FormsModule, ChartComponent], styles: [STYLES],
  template: HERO + `
  <div class="alert alert-danger" *ngIf="error">{{ error }}</div>
  <ng-container *ngIf="mode === 'stats' && s">
    <div class="row g-3 mb-3">
      <div class="col-6 col-xl-3"><ins-stat label="Ordini validi" icon="package" [value]="s.orders.valid + ' / ' + s.orders.total"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Spesa totale" icon="euro" tone="success" [value]="s.orders.spent_cents | euro"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Spesa media" icon="receipt" [value]="s.orders.average_cents | euro"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Risparmiato con i coupon" icon="tag" tone="accent" [value]="s.orders.saved_cents | euro"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Attivita' da cui hai ordinato" icon="store" [value]="s.orders.businesses"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Schede seguite" icon="heart-handshake" [value]="s.follows"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Messaggi inviati / risposte" icon="message-circle" [value]="s.messages.sent + ' / ' + s.messages.replies_received"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Recensioni pubblicate" icon="star" tone="warn" [value]="s.reviews.published + ' / ' + s.reviews.written"></ins-stat></div>
    </div>
    <div class="card ecard"><div class="card-body"><h2 class="h6">Ordini per stato</h2>
      <div class="d-flex flex-wrap gap-2" *ngIf="statusKeys(s.orders.by_status).length; else none"><span *ngFor="let k of statusKeys(s.orders.by_status)" class="badge text-bg-{{ st[k]?.tone }} fs-7">{{ st[k]?.label || k }}: {{ s.orders.by_status[k] }}</span></div>
      <ng-template #none><p class="muted fs-7 mb-0">Nessun ordine effettuato.</p></ng-template>
    </div></div>
  </ng-container>
  <ng-container *ngIf="mode === 'analytics' && a">
    <div class="d-flex justify-content-end mb-2"><select class="form-select w-auto" [(ngModel)]="months" (change)="load()" aria-label="Periodo"><option [ngValue]="3">3 mesi</option><option [ngValue]="6">6 mesi</option><option [ngValue]="12">12 mesi</option><option [ngValue]="24">24 mesi</option></select></div>
    <div class="row g-3">
      <div class="col-lg-8"><div class="card ecard"><div class="card-body"><h2 class="h6">Spesa mensile (€)</h2><ins-chart type="bar" [labels]="labels" [datasets]="spend"></ins-chart></div></div></div>
      <div class="col-lg-4"><div class="card ecard h-100"><div class="card-body"><h2 class="h6">Attivita' per spesa</h2>
        <table class="table table-sm fs-7 mb-0" *ngIf="a.by_business.length; else nb"><tbody><tr *ngFor="let b of a.by_business"><td><a [routerLink]="'/attivita/' + b.slug">{{ b.name }}</a></td><td class="text-end">{{ b.orders }} ord.</td><td class="text-end">{{ +b.cents | euro }}</td></tr></tbody></table><ng-template #nb><p class="muted fs-7 mb-0">Nessun ordine nel periodo.</p></ng-template>
      </div></div></div>
      <div class="col-lg-8"><div class="card ecard"><div class="card-body"><h2 class="h6">Attivita' mensile</h2><ins-chart [labels]="labels" [datasets]="activity"></ins-chart></div></div></div>
      <div class="col-lg-4"><div class="card ecard h-100"><div class="card-body">
        <h2 class="h6">Categorie</h2>
        <table class="table table-sm fs-7" *ngIf="a.by_category.length; else nc"><tbody><tr *ngFor="let c of a.by_category"><td>{{ c.name }}</td><td class="text-end">{{ +c.cents | euro }}</td></tr></tbody></table><ng-template #nc><p class="muted fs-7">—</p></ng-template>
        <h2 class="h6 mt-3">Prodotti preferiti</h2>
        <table class="table table-sm fs-7 mb-0" *ngIf="a.top_products.length; else np"><tbody><tr *ngFor="let p of a.top_products"><td>{{ p.name }}</td><td class="text-end">{{ p.qty }} pz</td></tr></tbody></table><ng-template #np><p class="muted fs-7 mb-0">—</p></ng-template>
      </div></div></div>
    </div>
  </ng-container>`,
})
export class CustomerInsightsComponent implements OnInit {
  @Input() mode: 'stats' | 'analytics' = 'stats';
  title = ''; subtitle = ''; s: any; a: any; error = ''; months = 12; st = ORDER_STATUS;
  labels: string[] = []; spend: any[] = []; activity: any[] = [];
  constructor(private api: ApiService, route: ActivatedRoute) {
    const d = route.snapshot.data || {};
    if (d['mode'] === 'analytics' || d['section'] === 'analytics') { this.mode = 'analytics'; }
  }
  ngOnInit() {
    this.title = this.mode === 'stats' ? 'Statistiche' : 'Analytics';
    this.subtitle = this.mode === 'stats' ? 'Il riepilogo del tuo account: ordini, spesa, messaggi e recensioni.' : "Come cambiano nel tempo i tuoi ordini e la tua attivita' sul portale.";
    this.load();
  }
  statusKeys(o: any) { return Object.keys(o || {}); }
  load() {
    this.error = '';
    if (this.mode === 'stats') { this.api.get<any>('/me/statistics').subscribe({ next: s => this.s = s, error: e => this.error = apiError(e) }); return; }
    this.api.get<any>('/me/analytics', { months: this.months }).subscribe({
      next: a => {
        this.a = a; const s = a.series;
        this.labels = s.labels.map((l: string) => l.slice(5, 7) + '/' + l.slice(2, 4));
        this.spend = [{ label: 'Spesa', data: s.spent_cents.map((c: number) => c / 100), backgroundColor: COLORS[0] }];
        this.activity = [
          { label: 'Ordini', data: s.orders, borderColor: COLORS[0], tension: .35, pointRadius: 2 },
          { label: 'Messaggi', data: s.messages, borderColor: COLORS[1], tension: .35, pointRadius: 2 },
          { label: 'Nuove schede seguite', data: s.follows, borderColor: COLORS[2], tension: .35, pointRadius: 2 },
        ];
      },
      error: e => this.error = apiError(e),
    });
  }
}
