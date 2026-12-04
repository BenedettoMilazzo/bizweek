import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError, fieldErrors } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { ToastService } from '../../core/toast.service';
import { ConfirmService } from '../../core/confirm.service';
import { ChartComponent, COLORS } from './chart.component';
import { BOOKING_STATUS, FULFILMENT, MESSAGE_STATUS, ORDER_NEXT, ORDER_STATUS, couponValue, fromLocalInput, isoDay, toLocalInput } from './engagement-shared';

const STYLES = `
  .hero {
    border-radius: 1.2rem; padding: 1.35rem 1.5rem; color: #fff;
    background: linear-gradient(135deg, #0F172A, #312E81); margin-bottom: 1rem;
  }
  .hero .eyebrow { text-transform: uppercase; font-size: .72rem; font-weight: 800; letter-spacing: .08em; opacity: .75; margin-bottom: .3rem; }
  .hero h1 { font-family: 'Plus Jakarta Sans', Inter, sans-serif; font-weight: 800; margin: 0 0 .3rem; font-size: 1.55rem; letter-spacing: -.03em; }
  .hero .sub { margin: 0; opacity: .8; font-size: .92rem; }
  .ecard { border: 1px solid #E2E8F0; border-radius: 1rem; box-shadow: 0 3px 14px rgba(15,23,42,.04); background: #fff; }
  .row-item { cursor: pointer; }
  .row-item.active { background: #EEF2FF; }
  .bubble { border-radius: .9rem; padding: .7rem .9rem; margin-bottom: .6rem; max-width: 92%; white-space: pre-line; }
  .bubble.in { background: #F1F5F9; }
  .bubble.out { background: #E0E7FF; margin-left: auto; }
  .bubble.platform { background: #FEF3C7; margin-left: auto; }
  .bubble .meta { font-size: .72rem; color: #64748B; margin-bottom: .2rem; }
  .muted { color: #64748B; }
  .wd-chip { display: inline-flex; align-items: center; gap: .35rem; margin-right: .65rem; margin-bottom: .35rem; }
`;

const WEEKDAY_LABELS = [
  { v: 1, l: 'Lun' }, { v: 2, l: 'Mar' }, { v: 3, l: 'Mer' }, { v: 4, l: 'Gio' },
  { v: 5, l: 'Ven' }, { v: 6, l: 'Sab' }, { v: 7, l: 'Dom' },
];

// ---------------------------------------------------------------- Messaggi ricevuti
@Component({
  selector: 'ins-biz-messages', standalone: true, imports: [...COMMON, ...SHARED, FormsModule], styles: [STYLES],
  template: `
  <div class="hero d-flex flex-wrap justify-content-between align-items-end gap-2">
    <div><div class="eyebrow">Area attivita'</div><h1>Messaggi ricevuti</h1><p class="sub">Richieste dalla scheda pubblica. I clienti registrati vedono le risposte nella loro area.</p></div>
    <div class="d-flex gap-2">
      <input class="form-control" placeholder="Cerca nome, email, testo" [(ngModel)]="q" (keyup.enter)="load(1)" aria-label="Cerca">
      <select class="form-select w-auto" [(ngModel)]="status" (change)="load(1)" aria-label="Stato"><option value="">Tutti</option><option *ngFor="let s of statusKeys" [value]="s">{{ statuses[s]?.label }}</option></select>
    </div>
  </div>
  <div class="alert alert-danger" *ngIf="error">{{ error }}</div>
  <div class="row g-3">
    <div class="col-lg-5">
      <div class="card ecard"><div class="list-group list-group-flush">
        <button type="button" class="list-group-item list-group-item-action row-item text-start" *ngFor="let m of items" [class.active]="sel?.id === m.id" (click)="open(m)">
          <div class="d-flex justify-content-between gap-2"><strong class="text-truncate">{{ m.name }}</strong><span class="badge text-bg-{{ statuses[m.status]?.tone }}">{{ statuses[m.status]?.label }}</span></div>
          <div class="fs-7 text-truncate">{{ m.subject || m.body }}</div>
          <div class="fs-8 muted">{{ m.created_at | date:'dd/MM/yyyy HH:mm' }} · {{ m.replies_count }} rispost{{ m.replies_count === 1 ? 'a' : 'e' }}<span *ngIf="m.unread_customer_replies" class="badge text-bg-primary ms-1">{{ m.unread_customer_replies }} nuove dal cliente</span><span *ngIf="m.user_id" class="ms-1">· cliente registrato</span></div>
        </button>
      </div>
      <ins-empty *ngIf="!loading && !items.length" icon="message-circle" title="Nessun messaggio" text="Quando un visitatore ti scrive dalla scheda, il messaggio compare qui."></ins-empty>
      </div>
      <ins-pager [meta]="meta" (go)="load($event)"></ins-pager>
    </div>
    <div class="col-lg-7">
      <div class="card ecard" *ngIf="thread; else pick"><div class="card-body">
        <div class="d-flex flex-wrap justify-content-between gap-2 mb-2">
          <div><h2 class="h5 mb-0">{{ thread.subject || 'Messaggio' }}</h2><div class="fs-7 muted">{{ thread.name }} · <a [href]="'mailto:' + thread.email">{{ thread.email }}</a><span *ngIf="thread.phone"> · {{ thread.phone }}</span></div></div>
          <div class="btn-group btn-group-sm">
            <button class="btn btn-outline-secondary" *ngIf="thread.status !== 'archived'" (click)="setStatus('archived')">Archivia</button>
            <button class="btn btn-outline-secondary" *ngIf="thread.status === 'archived' || thread.status === 'spam'" (click)="setStatus('read')">Ripristina</button>
            <button class="btn btn-outline-danger" *ngIf="thread.status !== 'spam'" (click)="setStatus('spam')">Spam</button>
          </div>
        </div>
        <div class="bubble in"><div class="meta">{{ thread.name }} · {{ thread.created_at | date:'dd/MM/yyyy HH:mm' }}</div>{{ thread.body }}</div>
        <div *ngFor="let r of thread.replies" class="bubble" [ngClass]="r.sender_type === 'customer' ? 'in' : (r.sender_type === 'platform' ? 'platform' : 'out')">
          <div class="meta">{{ r.author }} · {{ r.created_at | date:'dd/MM/yyyy HH:mm' }}</div>{{ r.body }}
        </div>
        <div class="alert alert-info fs-7" *ngIf="!thread.is_customer">Il mittente non ha un account cliente: la risposta resta nello storico. Per fargliela arrivare scrivigli a <a [href]="'mailto:' + thread.email">{{ thread.email }}</a>.</div>
        <form (ngSubmit)="reply()" *ngIf="thread.status !== 'spam'">
          <label class="form-label fs-7" for="rep">Rispondi</label>
          <textarea id="rep" name="rep" rows="3" class="form-control mb-2" [(ngModel)]="body" maxlength="4000" required></textarea>
          <button class="btn btn-primary" [disabled]="busy || body.trim().length < 2"><lucide-icon name="send" [size]="15"></lucide-icon> Invia risposta</button>
        </form>
      </div></div>
      <ng-template #pick><div class="card ecard"><ins-empty icon="message-circle" title="Seleziona un messaggio" text="Apri una conversazione per leggerla e rispondere."></ins-empty></div></ng-template>
    </div>
  </div>`,
})
export class BizMessagesComponent implements OnInit {
  items: any[] = []; meta: any; q = ''; status = ''; loading = false; error = ''; sel: any; thread: any; body = ''; busy = false;
  statuses = MESSAGE_STATUS; statusKeys = Object.keys(MESSAGE_STATUS);
  constructor(private api: ApiService, private toast: ToastService) {}
  ngOnInit() { this.load(1); }
  load(page: number) {
    this.loading = true; this.error = '';
    this.api.page<any>('/business/messages', { page, q: this.q, status: this.status }).subscribe({
      next: r => { this.loading = false; this.items = r.items; this.meta = r.meta; },
      error: e => { this.loading = false; this.error = apiError(e); },
    });
  }
  open(m: any) {
    this.sel = m; this.body = '';
    this.api.get<any>('/business/messages/' + m.id).subscribe({ next: t => { this.thread = t; m.status = t.status; m.unread_customer_replies = 0; }, error: e => this.toast.error(apiError(e)) });
  }
  setStatus(status: string) {
    this.api.put<any>('/business/messages/' + this.thread.id, { status }).subscribe({
      next: () => { this.thread.status = status; if (this.sel) { this.sel.status = status; } this.toast.ok('Stato aggiornato'); },
      error: e => this.toast.error(apiError(e)),
    });
  }
  reply() {
    this.busy = true;
    this.api.post<any>('/business/messages/' + this.thread.id + '/replies', { body: this.body.trim() }).subscribe({
      next: t => { this.busy = false; this.thread = t; this.body = ''; if (this.sel) { this.sel.replies_count = t.replies.length; } this.toast.ok('Risposta inviata'); },
      error: e => { this.busy = false; this.toast.error(apiError(e)); },
    });
  }
}

// ---------------------------------------------------------------- Ordini ricevuti
@Component({
  selector: 'ins-biz-orders', standalone: true, imports: [...COMMON, ...SHARED, FormsModule], styles: [STYLES],
  template: `
  <div class="hero d-flex flex-wrap justify-content-between align-items-end gap-2">
    <div><div class="eyebrow">Area attivita'</div><h1>Ordini ricevuti</h1><p class="sub">Ordini dal catalogo. Il pagamento avviene al ritiro o alla consegna.</p></div>
    <div class="d-flex gap-2">
      <input class="form-control" placeholder="Numero, nome o email" [(ngModel)]="q" (keyup.enter)="load(1)" aria-label="Cerca">
      <select class="form-select w-auto" [(ngModel)]="status" (change)="load(1)" aria-label="Stato"><option value="">Tutti</option><option *ngFor="let s of statusKeys" [value]="s">{{ statuses[s]?.label }}</option></select>
    </div>
  </div>
  <div class="alert alert-danger" *ngIf="error">{{ error }}</div>
  <div class="row g-3">
    <div class="col-lg-6">
      <div class="card ecard"><div class="table-responsive"><table class="table table-hover align-middle mb-0">
        <thead><tr><th>Ordine</th><th>Cliente</th><th>Totale</th><th>Stato</th></tr></thead>
        <tbody><tr *ngFor="let o of items" class="row-item" [class.active]="sel?.id === o.id" (click)="open(o)">
          <td><strong>{{ o.number }}</strong><div class="fs-8 muted">{{ o.created_at | date:'dd/MM/yyyy HH:mm' }}</div></td>
          <td>{{ o.customer_name }}<div class="fs-8 muted">{{ o.items_count }} articol{{ o.items_count === 1 ? 'o' : 'i' }} · {{ fulfilment[o.fulfilment] }}</div></td>
          <td>{{ o.total_cents | euro }}</td>
          <td><span class="badge text-bg-{{ statuses[o.status]?.tone }}">{{ statuses[o.status]?.label }}</span></td>
        </tr></tbody>
      </table></div>
      <ins-empty *ngIf="!loading && !items.length" icon="package" title="Nessun ordine" text="Gli ordini dei clienti dal tuo catalogo compariranno qui."></ins-empty></div>
      <ins-pager [meta]="meta" (go)="load($event)"></ins-pager>
    </div>
    <div class="col-lg-6">
      <div class="card ecard" *ngIf="order; else pick"><div class="card-body">
        <div class="d-flex justify-content-between align-items-start gap-2">
          <div><h2 class="h5 mb-0">{{ order.number }}</h2><div class="fs-7 muted">{{ order.created_at | date:'dd/MM/yyyy HH:mm' }}</div></div>
          <span class="badge text-bg-{{ statuses[order.status]?.tone }}">{{ statuses[order.status]?.label }}</span>
        </div>
        <dl class="row fs-7 mt-3 mb-2">
          <dt class="col-4">Cliente</dt><dd class="col-8">{{ order.customer_name }} · <a [href]="'mailto:' + order.customer_email">{{ order.customer_email }}</a><span *ngIf="order.customer_phone"> · {{ order.customer_phone }}</span></dd>
          <dt class="col-4">Modalita'</dt><dd class="col-8">{{ fulfilment[order.fulfilment] }}<span *ngIf="order.delivery_address"> · {{ order.delivery_address }}</span></dd>
          <dt class="col-4" *ngIf="order.payment_method">Pagamento</dt>
          <dd class="col-8" *ngIf="order.payment_method">
            {{ paymentMethodLabel(order.payment_method) }}
            <span class="badge ms-1" [class.text-bg-success]="order.payment_status === 'paid'" [class.text-bg-warning]="order.payment_status !== 'paid'">{{ order.payment_status === 'paid' ? 'Pagato' : 'In attesa' }}</span>
          </dd>
          <dt class="col-4" *ngIf="order.notes">Note cliente</dt><dd class="col-8" *ngIf="order.notes">{{ order.notes }}</dd>
          <dt class="col-4" *ngIf="order.business_note">Tua nota</dt><dd class="col-8" *ngIf="order.business_note">{{ order.business_note }}</dd>
        </dl>
        <table class="table table-sm fs-7"><thead><tr><th>Articolo</th><th class="text-end">Q.ta</th><th class="text-end">Prezzo</th><th class="text-end">Totale</th></tr></thead>
          <tbody><tr *ngFor="let i of order.items"><td>{{ i.name }}</td><td class="text-end">{{ i.quantity }}</td><td class="text-end">{{ i.unit_price_cents | euro }}</td><td class="text-end">{{ i.total_cents | euro }}</td></tr></tbody>
          <tfoot>
            <tr><td colspan="3" class="text-end">Subtotale</td><td class="text-end">{{ order.subtotal_cents | euro }}</td></tr>
            <tr *ngIf="order.discount_cents"><td colspan="3" class="text-end">Sconto {{ order.coupon_code }}</td><td class="text-end">-{{ order.discount_cents | euro }}</td></tr>
            <tr><th colspan="3" class="text-end">Totale</th><th class="text-end">{{ order.total_cents | euro }}</th></tr>
          </tfoot></table>
        <ng-container *ngIf="next[order.status]?.length">
          <label class="form-label fs-7" for="onote">Nota per il cliente (facoltativa)</label>
          <input id="onote" class="form-control mb-2" [(ngModel)]="note" maxlength="1000" placeholder="es. Pronto per le 19:30">
          <div class="d-flex flex-wrap gap-2"><button *ngFor="let a of next[order.status]" class="btn btn-sm" [ngClass]="a.cls" [disabled]="busy" (click)="move(a.status)">{{ a.label }}</button></div>
        </ng-container>
      </div></div>
      <ng-template #pick><div class="card ecard"><ins-empty icon="package" title="Seleziona un ordine" text="Apri un ordine per vederne il dettaglio e aggiornarne lo stato."></ins-empty></div></ng-template>
    </div>
  </div>`,
})
export class BizOrdersComponent implements OnInit {
  items: any[] = []; meta: any; q = ''; status = ''; loading = false; error = ''; sel: any; order: any; note = ''; busy = false;
  statuses = ORDER_STATUS; statusKeys = Object.keys(ORDER_STATUS); next = ORDER_NEXT; fulfilment = FULFILMENT;
  constructor(private api: ApiService, private toast: ToastService, private confirm: ConfirmService) {}
  ngOnInit() { this.load(1); }
  paymentMethodLabel(m: string): string {
    return ({ bank_transfer: 'Bonifico', cash: 'Contante', stripe: 'Carta', paypal: 'PayPal', nexi: 'Nexi', other: 'Altro' } as Record<string, string>)[m] || m;
  }
  load(page: number) {
    this.loading = true; this.error = '';
    this.api.page<any>('/business/orders', { page, q: this.q, status: this.status }).subscribe({
      next: r => { this.loading = false; this.items = r.items; this.meta = r.meta; },
      error: e => { this.loading = false; this.error = apiError(e); },
    });
  }
  open(o: any) { this.sel = o; this.note = ''; this.api.get<any>('/business/orders/' + o.id).subscribe({ next: d => this.order = d, error: e => this.toast.error(apiError(e)) }); }
  async move(status: string) {
    if (status === 'rejected' || status === 'cancelled') {
      const ok = await this.confirm.confirm({ title: status === 'rejected' ? 'Rifiutare l\'ordine?' : 'Annullare l\'ordine?', text: 'Il cliente ricevera\' una notifica nella sua area.', confirmText: 'Conferma', danger: true });
      if (!ok) { return; }
    }
    this.busy = true;
    this.api.put<any>('/business/orders/' + this.order.id + '/status', { status, note: this.note || null }).subscribe({
      next: d => { this.busy = false; this.order = d; if (this.sel) { this.sel.status = d.status; this.sel.payment_status = d.payment_status; } this.note = ''; this.toast.ok('Ordine aggiornato: ' + ORDER_STATUS[d.status]?.label); },
      error: e => { this.busy = false; this.toast.error(apiError(e)); },
    });
  }
}

// ---------------------------------------------------------------- Prenotazioni
@Component({
  selector: 'ins-biz-bookings', standalone: true, imports: [...COMMON, ...SHARED, FormsModule], styles: [STYLES],
  template: `
  <div class="hero d-flex flex-wrap justify-content-between align-items-end gap-2">
    <div><div class="eyebrow">Area attivita'</div><h1>Prenotazioni</h1><p class="sub">Monitora le richieste di prenotazione dei clienti e gestisci l'agenda.</p></div>
    <button class="btn btn-accent" (click)="edit()"><lucide-icon name="plus" [size]="16"></lucide-icon> Nuova prenotazione</button>
  </div>

  <div class="card ecard mb-3">
    <div class="card-body">
      <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
        <div>
          <h2 class="h6 mb-1"><lucide-icon name="calendar-clock" [size]="16"></lucide-icon> Disponibilita' prenotazioni</h2>
          <p class="muted fs-7 mb-0">Configura giorni, finestre orarie e capacita' mostrati sulla scheda pubblica.</p>
        </div>
        <div class="form-check form-switch mb-0">
          <input class="form-check-input" type="checkbox" id="bk-en" [(ngModel)]="avail.enabled" name="bk-en">
          <label class="form-check-label fw-semibold" for="bk-en">{{ avail.enabled ? 'Attivo' : 'Disattivo' }}</label>
        </div>
      </div>
      <div class="row g-2" *ngIf="avail.enabled">
        <div class="col-12">
          <label class="form-label fs-7 mb-1">Giorni disponibili</label>
          <div>
            <label class="wd-chip form-check" *ngFor="let d of weekdayLabels">
              <input class="form-check-input" type="checkbox" [checked]="hasWeekday(d.v)" (change)="toggleWeekday(d.v, $event)"> {{ d.l }}
            </label>
          </div>
        </div>
        <div class="col-12">
          <label class="form-label fs-7 mb-1">Finestre orarie</label>
          <div class="row g-2 align-items-center mb-1" *ngFor="let w of avail.windows; let i = index">
            <div class="col-auto"><input type="time" class="form-control form-control-sm" [(ngModel)]="w.start" [name]="'ws'+i"></div>
            <div class="col-auto muted">–</div>
            <div class="col-auto"><input type="time" class="form-control form-control-sm" [(ngModel)]="w.end" [name]="'we'+i"></div>
            <div class="col-auto"><button type="button" class="btn btn-sm btn-link text-danger" (click)="avail.windows.splice(i, 1)" aria-label="Rimuovi"><lucide-icon name="trash-2" [size]="14"></lucide-icon></button></div>
          </div>
          <button type="button" class="btn btn-sm btn-outline-secondary" (click)="avail.windows.push({ start: '09:00', end: '13:00' })"><lucide-icon name="plus" [size]="14"></lucide-icon> Aggiungi finestra</button>
        </div>
        <div class="col-md-3"><label class="form-label fs-7" for="bk-slot">Durata slot</label><select id="bk-slot" class="form-select" [(ngModel)]="avail.slot_minutes" name="bk-slot"><option [ngValue]="30">30 minuti</option><option [ngValue]="60">60 minuti</option></select></div>
        <div class="col-md-3"><label class="form-label fs-7" for="bk-cap">Capacita' per slot</label><input id="bk-cap" type="number" min="1" max="500" class="form-control" [(ngModel)]="avail.capacity_per_slot" name="bk-cap"></div>
        <div class="col-md-3"><label class="form-label fs-7" for="bk-mps">Max persone</label><input id="bk-mps" type="number" min="1" max="200" class="form-control" [(ngModel)]="avail.max_party_size" name="bk-mps"></div>
        <div class="col-md-3 d-flex align-items-end">
          <div class="form-check mb-2">
            <input class="form-check-input" type="checkbox" id="bk-rps" [ngModel]="!!avail.require_party_size" (ngModelChange)="avail.require_party_size = $event ? true : false" name="bk-rps">
            <label class="form-check-label" for="bk-rps">Richiedi n. persone</label>
          </div>
        </div>
        <div class="col-md-6"><label class="form-label fs-7" for="bk-intro">Intro scheda pubblica</label><textarea id="bk-intro" rows="2" class="form-control" [(ngModel)]="avail.intro" name="bk-intro" maxlength="2000" placeholder="Es. Prenota un tavolo o un appuntamento"></textarea></div>
        <div class="col-md-6"><label class="form-label fs-7" for="bk-cfm">Messaggio di conferma</label><textarea id="bk-cfm" rows="2" class="form-control" [(ngModel)]="avail.confirm_message" name="bk-cfm" maxlength="2000" placeholder="Es. Grazie! Ti ricontatteremo per confermare."></textarea></div>
      </div>
      <div class="mt-3"><button type="button" class="btn btn-primary btn-sm" [disabled]="availBusy" (click)="saveAvail()"><lucide-icon name="save" [size]="14"></lucide-icon> Salva disponibilita'</button></div>
    </div>
  </div>

  <div class="card ecard mb-3"><div class="card-body d-flex flex-wrap gap-2 align-items-end">
    <div><label class="form-label fs-7 mb-1" for="bf">Dal</label><input id="bf" type="date" class="form-control" [(ngModel)]="from" (change)="load()"></div>
    <div><label class="form-label fs-7 mb-1" for="bt">Al</label><input id="bt" type="date" class="form-control" [(ngModel)]="to" (change)="load()"></div>
    <div><label class="form-label fs-7 mb-1" for="bs">Stato</label><select id="bs" class="form-select" [(ngModel)]="status" (change)="load()"><option value="">Tutti</option><option *ngFor="let s of statusKeys" [value]="s">{{ statuses[s]?.label }}</option></select></div>
  </div></div>
  <div class="alert alert-danger" *ngIf="error">{{ error }}</div>

  <div class="card ecard mb-3" *ngIf="form"><div class="card-body">
    <h2 class="h6">{{ form.id ? 'Modifica prenotazione' : 'Nuova prenotazione' }}</h2>
    <form class="row g-2" (ngSubmit)="save()">
      <div class="col-md-4"><label class="form-label fs-7" for="b-n">Nome cliente *</label><div class="ins-input-icon"><span class="ico"><lucide-icon name="user" [size]="16"></lucide-icon></span><input id="b-n" name="n" class="form-control" [(ngModel)]="form.customer_name" required [class.is-invalid]="err['customer_name']"></div><div class="invalid-feedback d-block" *ngIf="err['customer_name']">{{ err['customer_name'] }}</div></div>
      <div class="col-md-4"><label class="form-label fs-7" for="b-e">Email</label><div class="ins-input-icon"><span class="ico"><lucide-icon name="mail" [size]="16"></lucide-icon></span><input id="b-e" name="e" type="email" class="form-control" [(ngModel)]="form.customer_email" [class.is-invalid]="err['customer_email']"></div><div class="invalid-feedback d-block" *ngIf="err['customer_email']">{{ err['customer_email'] }}</div></div>
      <div class="col-md-4"><label class="form-label fs-7" for="b-p">Telefono</label><div class="ins-input-icon"><span class="ico"><lucide-icon name="phone" [size]="16"></lucide-icon></span><input id="b-p" name="p" class="form-control" [(ngModel)]="form.customer_phone"></div></div>
      <div class="col-md-4"><label class="form-label fs-7" for="b-s">Servizio</label><div class="ins-input-icon"><span class="ico"><lucide-icon name="briefcase" [size]="16"></lucide-icon></span><input id="b-s" name="s" class="form-control" [(ngModel)]="form.service" placeholder="es. Tavolo, Taglio, Visita"></div></div>
      <div class="col-md-3"><label class="form-label fs-7" for="b-st">Inizio *</label><div class="ins-input-icon"><span class="ico"><lucide-icon name="calendar" [size]="16"></lucide-icon></span><input id="b-st" name="st" type="datetime-local" class="form-control" [(ngModel)]="form.starts_at" required [class.is-invalid]="err['starts_at']"></div><div class="invalid-feedback d-block" *ngIf="err['starts_at']">{{ err['starts_at'] }}</div></div>
      <div class="col-md-3"><label class="form-label fs-7" for="b-en">Fine</label><div class="ins-input-icon"><span class="ico"><lucide-icon name="calendar-clock" [size]="16"></lucide-icon></span><input id="b-en" name="en" type="datetime-local" class="form-control" [(ngModel)]="form.ends_at" [class.is-invalid]="err['ends_at']"></div><div class="invalid-feedback d-block" *ngIf="err['ends_at']">{{ err['ends_at'] }}</div></div>
      <div class="col-md-2"><label class="form-label fs-7" for="b-ps">Persone</label><div class="ins-input-icon"><span class="ico"><lucide-icon name="users" [size]="16"></lucide-icon></span><input id="b-ps" name="ps" type="number" min="1" max="100" class="form-control" [(ngModel)]="form.party_size"></div></div>
      <div class="col-md-3"><label class="form-label fs-7" for="b-x">Stato</label><select id="b-x" name="x" class="form-select" [(ngModel)]="form.status"><option *ngFor="let s of statusKeys" [value]="s">{{ statuses[s]?.label }}</option></select></div>
      <div class="col-md-9"><label class="form-label fs-7" for="b-no">Note</label><div class="ins-input-icon"><span class="ico"><lucide-icon name="file-text" [size]="16"></lucide-icon></span><input id="b-no" name="no" class="form-control" [(ngModel)]="form.notes" maxlength="2000"></div></div>
      <div class="col-12 d-flex gap-2"><button class="btn btn-primary" [disabled]="busy">Salva</button><button type="button" class="btn btn-outline-secondary" (click)="form = null">Chiudi</button></div>
    </form>
  </div></div>

  <div class="card ecard"><div class="table-responsive"><table class="table align-middle mb-0">
    <thead><tr><th>Quando</th><th>Cliente</th><th>Servizio</th><th>Persone</th><th>Stato</th><th></th></tr></thead>
    <tbody><tr *ngFor="let b of items">
      <td><strong>{{ b.starts_at | date:'EEE dd/MM/yyyy' }}</strong><div class="fs-8 muted">{{ b.starts_at | date:'HH:mm' }}<span *ngIf="b.ends_at"> - {{ b.ends_at | date:'HH:mm' }}</span></div></td>
      <td>{{ b.customer_name }}<div class="fs-8 muted">{{ b.customer_email }} {{ b.customer_phone }}</div></td>
      <td>{{ b.service || '—' }}</td><td>{{ b.party_size || '—' }}</td>
      <td><select class="form-select form-select-sm w-auto" [ngModel]="b.status" (ngModelChange)="setStatus(b, $event)" [attr.aria-label]="'Stato ' + b.customer_name"><option *ngFor="let s of statusKeys" [value]="s">{{ statuses[s]?.label }}</option></select></td>
      <td class="text-end text-nowrap"><button class="btn btn-sm btn-outline-secondary me-1" (click)="edit(b)" aria-label="Modifica"><lucide-icon name="pencil" [size]="14"></lucide-icon></button><button class="btn btn-sm btn-outline-danger" (click)="remove(b)" aria-label="Elimina"><lucide-icon name="trash-2" [size]="14"></lucide-icon></button></td>
    </tr></tbody>
  </table></div>
  <ins-empty *ngIf="!loading && !items.length" icon="calendar" title="Nessuna prenotazione nel periodo" text="Aggiungi una prenotazione oppure cambia l'intervallo di date."></ins-empty></div>`,
})
export class BizBookingsComponent implements OnInit {
  items: any[] = []; from = isoDay(new Date()); to = isoDay(new Date(Date.now() + 60 * 864e5)); status = '';
  loading = false; error = ''; form: any = null; err: Record<string, string> = {}; busy = false;
  statuses = BOOKING_STATUS; statusKeys = Object.keys(BOOKING_STATUS);
  weekdayLabels = WEEKDAY_LABELS;
  avail: any = {
    enabled: false, mode: 'calendar', intro: '', confirm_message: '',
    slot_minutes: 60, capacity_per_slot: 1, max_party_size: 20, require_party_size: false,
    weekdays: [1, 2, 3, 4, 5], windows: [{ start: '12:00', end: '15:00' }, { start: '19:00', end: '23:00' }],
  };
  availBusy = false;
  constructor(private api: ApiService, private toast: ToastService, private confirm: ConfirmService) {}
  ngOnInit() { this.loadAvail(); this.load(); }
  loadAvail() {
    this.api.get<any>('/business/bookings/settings').subscribe({
      next: r => {
        this.avail = {
          ...this.avail, ...r,
          weekdays: Array.isArray(r.weekdays) ? [...r.weekdays] : [1, 2, 3, 4, 5],
          windows: Array.isArray(r.windows) && r.windows.length ? r.windows.map((w: any) => ({ start: (w.start || '').slice(0, 5), end: (w.end || '').slice(0, 5) })) : [{ start: '12:00', end: '15:00' }],
          require_party_size: r.require_party_size === true,
        };
      },
      error: e => this.toast.error(apiError(e)),
    });
  }
  hasWeekday(v: number) { return (this.avail.weekdays || []).includes(v); }
  toggleWeekday(v: number, ev: Event) {
    const on = (ev.target as HTMLInputElement).checked;
    const set = new Set<number>(this.avail.weekdays || []);
    if (on) { set.add(v); } else { set.delete(v); }
    this.avail.weekdays = Array.from(set).sort((a, b) => a - b);
  }
  saveAvail() {
    this.availBusy = true;
    const body = {
      enabled: !!this.avail.enabled,
      mode: this.avail.mode || 'calendar',
      intro: this.avail.intro || '',
      confirm_message: this.avail.confirm_message || '',
      slot_minutes: +this.avail.slot_minutes || 60,
      capacity_per_slot: +this.avail.capacity_per_slot || 1,
      max_party_size: +this.avail.max_party_size || 20,
      require_party_size: !!this.avail.require_party_size,
      weekdays: this.avail.weekdays || [],
      windows: (this.avail.windows || []).map((w: any) => ({ start: (w.start || '').slice(0, 5), end: (w.end || '').slice(0, 5) })),
    };
    this.api.put<any>('/business/bookings/settings', body).subscribe({
      next: r => { this.availBusy = false; this.avail = { ...this.avail, ...r, windows: (r.windows || body.windows).map((w: any) => ({ start: (w.start || '').slice(0, 5), end: (w.end || '').slice(0, 5) })), require_party_size: r.require_party_size === true }; this.toast.ok('Disponibilita\' salvata'); },
      error: e => { this.availBusy = false; this.toast.error(apiError(e)); },
    });
  }
  load() {
    this.loading = true; this.error = '';
    this.api.get<any[]>('/business/bookings', { from: this.from, to: this.to, status: this.status }).subscribe({
      next: r => { this.loading = false; this.items = r; },
      error: e => { this.loading = false; this.error = apiError(e); },
    });
  }
  edit(b?: any) {
    this.err = {};
    this.form = b ? { ...b, starts_at: toLocalInput(b.starts_at), ends_at: toLocalInput(b.ends_at) } : { customer_name: '', status: 'confirmed', party_size: 2, starts_at: '' };
  }
  save() {
    this.busy = true; this.err = {};
    const f = this.form;
    const body = { customer_name: f.customer_name, customer_email: f.customer_email || null, customer_phone: f.customer_phone || null, service: f.service || null,
      starts_at: fromLocalInput(f.starts_at), ends_at: fromLocalInput(f.ends_at), party_size: f.party_size || null, status: f.status, notes: f.notes || null };
    const req = f.id ? this.api.put<any>('/business/bookings/' + f.id, body) : this.api.post<any>('/business/bookings', body);
    req.subscribe({
      next: () => { this.busy = false; this.form = null; this.toast.ok('Prenotazione salvata'); this.load(); },
      error: e => { this.busy = false; this.err = fieldErrors(e); this.toast.error(apiError(e)); },
    });
  }
  setStatus(b: any, status: string) {
    this.api.put<any>('/business/bookings/' + b.id, { status }).subscribe({ next: d => { b.status = d.status; this.toast.ok('Stato aggiornato'); }, error: e => { this.toast.error(apiError(e)); this.load(); } });
  }
  async remove(b: any) {
    if (!await this.confirm.confirm({ title: 'Eliminare la prenotazione?', text: b.customer_name, confirmText: 'Elimina', danger: true })) { return; }
    this.api.delete('/business/bookings/' + b.id).subscribe({ next: () => { this.toast.ok('Prenotazione eliminata'); this.load(); }, error: e => this.toast.error(apiError(e)) });
  }
}

// ---------------------------------------------------------------- Coupon / Promozioni + aggiornamenti ai follower
@Component({
  selector: 'ins-biz-coupons', standalone: true, imports: [...COMMON, ...SHARED, FormsModule], styles: [STYLES],
  template: `
  <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
    <div><h1 class="page-title">Coupon e promozioni</h1><p class="muted mb-0">Coupon validi sugli ordini dal tuo catalogo e aggiornamenti inviati ai clienti che seguono la tua scheda ({{ followers }} follower).</p></div>
    <button class="btn btn-primary" *ngIf="canCoupons" (click)="edit()"><lucide-icon name="plus" [size]="16"></lucide-icon> Nuovo coupon</button>
  </div>
  <div class="alert alert-danger" *ngIf="error">{{ error }}</div>

  <ng-container *ngIf="canCoupons">
  <div class="card ecard mb-3" *ngIf="form"><div class="card-body">
    <h2 class="h6">{{ form.id ? 'Modifica coupon' : 'Nuovo coupon' }}</h2>
    <form class="row g-2" (ngSubmit)="save()">
      <div class="col-md-3"><label class="form-label fs-7" for="c-c">Codice *</label><input id="c-c" name="c" class="form-control text-uppercase" [(ngModel)]="form.code" required [class.is-invalid]="err['code']"><div class="invalid-feedback">{{ err['code'] }}</div></div>
      <div class="col-md-5"><label class="form-label fs-7" for="c-t">Titolo *</label><input id="c-t" name="t" class="form-control" [(ngModel)]="form.title" required [class.is-invalid]="err['title']"><div class="invalid-feedback">{{ err['title'] }}</div></div>
      <div class="col-md-2"><label class="form-label fs-7" for="c-ty">Tipo</label><select id="c-ty" name="ty" class="form-select" [(ngModel)]="form.discount_type"><option value="percent">Percentuale</option><option value="fixed">Importo fisso</option><option value="free">Omaggio</option></select></div>
      <div class="col-md-2" *ngIf="form.discount_type !== 'free'"><label class="form-label fs-7" for="c-v">{{ form.discount_type === 'percent' ? 'Sconto %' : 'Sconto €' }}</label><input id="c-v" name="v" type="number" min="0" [step]="form.discount_type === 'percent' ? 1 : 0.5" class="form-control" [(ngModel)]="form.value" [class.is-invalid]="err['discount_value']"><div class="invalid-feedback">{{ err['discount_value'] }}</div></div>
      <div class="col-12"><label class="form-label fs-7" for="c-d">Descrizione</label><input id="c-d" name="d" class="form-control" [(ngModel)]="form.description" maxlength="2000"></div>
      <div class="col-md-3"><label class="form-label fs-7" for="c-m">Ordine minimo €</label><input id="c-m" name="m" type="number" min="0" step="0.5" class="form-control" [(ngModel)]="form.min_order"></div>
      <div class="col-md-3"><label class="form-label fs-7" for="c-s">Valido dal</label><input id="c-s" name="s" type="date" class="form-control" [(ngModel)]="form.starts_at"></div>
      <div class="col-md-3"><label class="form-label fs-7" for="c-e">Valido fino al</label><input id="c-e" name="e" type="date" class="form-control" [(ngModel)]="form.ends_at" [class.is-invalid]="err['ends_at']"><div class="invalid-feedback">{{ err['ends_at'] }}</div></div>
      <div class="col-md-3"><label class="form-label fs-7" for="c-x">Utilizzi massimi</label><input id="c-x" name="x" type="number" min="1" class="form-control" [(ngModel)]="form.max_redemptions"></div>
      <div class="col-12 d-flex flex-wrap gap-3">
        <div class="form-check form-switch"><input class="form-check-input" type="checkbox" id="c-a" name="a" [(ngModel)]="form.is_active"><label class="form-check-label" for="c-a">Attivo</label></div>
        <div class="form-check" *ngIf="!form.id"><input class="form-check-input" type="checkbox" id="c-n" name="n" [(ngModel)]="form.notify_followers"><label class="form-check-label" for="c-n">Annuncia ai follower</label></div>
      </div>
      <div class="col-12 d-flex gap-2"><button class="btn btn-primary" [disabled]="busy">Salva coupon</button><button type="button" class="btn btn-outline-secondary" (click)="form = null">Chiudi</button></div>
    </form>
  </div></div>

  <div class="card ecard mb-4"><div class="table-responsive"><table class="table align-middle mb-0">
    <thead><tr><th>Codice</th><th>Sconto</th><th>Validita'</th><th>Utilizzi</th><th>Stato</th><th></th></tr></thead>
    <tbody><tr *ngFor="let c of coupons">
      <td><strong>{{ c.code }}</strong><div class="fs-8 muted">{{ c.title }}</div></td>
      <td>{{ value(c) }}<div class="fs-8 muted" *ngIf="c.min_order_cents">min. {{ c.min_order_cents | euro }}</div></td>
      <td class="fs-7">{{ c.starts_at ? (c.starts_at | date:'dd/MM/yyyy') : 'subito' }} → {{ c.ends_at ? (c.ends_at | date:'dd/MM/yyyy') : 'senza scadenza' }}</td>
      <td>{{ c.redemptions_count }}<span *ngIf="c.max_redemptions"> / {{ c.max_redemptions }}</span></td>
      <td><span class="badge" [ngClass]="c.is_available ? 'text-bg-success' : 'text-bg-secondary'">{{ c.is_available ? 'Disponibile' : (c.is_active ? 'Non valido ora' : 'Disattivato') }}</span></td>
      <td class="text-end text-nowrap">
        <button class="btn btn-sm btn-outline-secondary me-1" (click)="toggle(c)">{{ c.is_active ? 'Disattiva' : 'Attiva' }}</button>
        <button class="btn btn-sm btn-outline-secondary me-1" (click)="edit(c)" aria-label="Modifica"><lucide-icon name="pencil" [size]="14"></lucide-icon></button>
        <button class="btn btn-sm btn-outline-danger" (click)="remove(c)" aria-label="Elimina"><lucide-icon name="trash-2" [size]="14"></lucide-icon></button>
      </td>
    </tr></tbody>
  </table></div>
  <ins-empty *ngIf="!coupons.length" icon="tag" title="Nessun coupon" text="Crea un coupon: i clienti lo useranno quando ordinano dal tuo catalogo."></ins-empty></div>
  </ng-container>

  <h2 class="h5 mb-2">Aggiornamenti ai follower</h2>
  <div class="card ecard mb-3" *ngIf="canPublish"><div class="card-body">
    <form class="row g-2" (ngSubmit)="publish()">
      <div class="col-md-5"><label class="form-label fs-7" for="u-t">Titolo *</label><input id="u-t" name="ut" class="form-control" [(ngModel)]="upd.title" maxlength="150" required></div>
      <div class="col-md-7"><label class="form-label fs-7" for="u-l">Link (facoltativo)</label><input id="u-l" name="ul" type="url" class="form-control" [(ngModel)]="upd.link_url" placeholder="https://"></div>
      <div class="col-12"><label class="form-label fs-7" for="u-b">Testo</label><textarea id="u-b" name="ub" rows="2" class="form-control" [(ngModel)]="upd.body" maxlength="4000"></textarea></div>
      <div class="col-12"><button class="btn btn-primary" [disabled]="busy || !upd.title.trim()"><lucide-icon name="send" [size]="15"></lucide-icon> Pubblica ai follower</button></div>
    </form>
  </div></div>
  <div class="card ecard"><div class="list-group list-group-flush">
    <div class="list-group-item" *ngFor="let u of updates">
      <div class="d-flex justify-content-between gap-2"><strong>{{ u.title }}</strong><button *ngIf="canPublish" class="btn btn-sm btn-link text-danger p-0" (click)="removeUpdate(u)">Elimina</button></div>
      <div class="fs-7" style="white-space:pre-line">{{ u.body }}</div>
      <div class="fs-8 muted">{{ u.published_at | date:'dd/MM/yyyy HH:mm' }}<span *ngIf="u.coupon"> · coupon {{ u.coupon.code }}</span></div>
    </div>
  </div>
  <ins-empty *ngIf="!updates.length" icon="bell" title="Nessun aggiornamento" text="Gli aggiornamenti pubblicati arrivano nell'area riservata dei clienti che seguono la scheda."></ins-empty></div>`,
})
export class BizCouponsComponent implements OnInit {
  coupons: any[] = []; updates: any[] = []; followers = 0; form: any = null; err: Record<string, string> = {}; busy = false; error = '';
  upd = { title: '', body: '', link_url: '' }; canCoupons = false; canPublish = false; value = couponValue;
  constructor(private api: ApiService, private toast: ToastService, private confirm: ConfirmService, auth: AuthService) {
    this.canCoupons = auth.canBusiness('business.coupons.manage'); this.canPublish = auth.canBusiness('business.updates.publish');
  }
  ngOnInit() { this.load(); }
  load() {
    this.error = '';
    if (this.canCoupons) { this.api.get<any[]>('/business/coupons').subscribe({ next: r => this.coupons = r, error: e => this.error = apiError(e) }); }
    this.api.get<any>('/business/updates').subscribe({ next: r => { this.updates = r.items; this.followers = r.followers_count; }, error: e => this.error = apiError(e) });
  }
  edit(c?: any) {
    this.err = {};
    this.form = c ? { ...c, value: c.discount_type === 'fixed' ? c.discount_value / 100 : c.discount_value, min_order: c.min_order_cents ? c.min_order_cents / 100 : null, starts_at: c.starts_at?.slice(0, 10) || '', ends_at: c.ends_at?.slice(0, 10) || '' }
      : { code: '', title: '', discount_type: 'percent', value: 10, is_active: true, notify_followers: true };
  }
  save() {
    const f = this.form; this.busy = true; this.err = {};
    const body: any = { code: (f.code || '').trim(), title: f.title, description: f.description || null, discount_type: f.discount_type,
      discount_value: f.discount_type === 'free' ? 0 : (f.discount_type === 'fixed' ? Math.round((+f.value || 0) * 100) : Math.round(+f.value || 0)),
      min_order_cents: f.min_order ? Math.round(+f.min_order * 100) : null, starts_at: f.starts_at || null, ends_at: f.ends_at ? f.ends_at + ' 23:59:59' : null,
      max_redemptions: f.max_redemptions || null, is_active: !!f.is_active };
    if (!f.id) { body.notify_followers = !!f.notify_followers; }
    const req = f.id ? this.api.put<any>('/business/coupons/' + f.id, body) : this.api.post<any>('/business/coupons', body);
    req.subscribe({
      next: () => { this.busy = false; this.form = null; this.toast.ok('Coupon salvato'); this.load(); },
      error: e => { this.busy = false; this.err = fieldErrors(e); this.toast.error(apiError(e)); },
    });
  }
  toggle(c: any) { this.api.put<any>('/business/coupons/' + c.id, { is_active: !c.is_active }).subscribe({ next: () => this.load(), error: e => this.toast.error(apiError(e)) }); }
  async remove(c: any) {
    if (!await this.confirm.confirm({ title: 'Eliminare il coupon?', text: c.code + ': gli ordini gia\' ricevuti restano invariati.', confirmText: 'Elimina', danger: true })) { return; }
    this.api.delete('/business/coupons/' + c.id).subscribe({ next: () => { this.toast.ok('Coupon eliminato'); this.load(); }, error: e => this.toast.error(apiError(e)) });
  }
  publish() {
    this.busy = true;
    this.api.post<any>('/business/updates', { title: this.upd.title.trim(), body: this.upd.body || null, link_url: this.upd.link_url || null }).subscribe({
      next: () => { this.busy = false; this.upd = { title: '', body: '', link_url: '' }; this.toast.ok('Aggiornamento pubblicato ai follower'); this.load(); },
      error: e => { this.busy = false; this.toast.error(apiError(e)); },
    });
  }
  async removeUpdate(u: any) {
    if (!await this.confirm.confirm({ title: 'Eliminare l\'aggiornamento?', text: u.title, confirmText: 'Elimina', danger: true })) { return; }
    this.api.delete('/business/updates/' + u.id).subscribe({ next: () => this.load(), error: e => this.toast.error(apiError(e)) });
  }
}

// ---------------------------------------------------------------- Analytics attivita'
@Component({
  selector: 'ins-biz-analytics', standalone: true, imports: [...COMMON, ...SHARED, FormsModule, ChartComponent],
  styles: [`
    .panel-card { border-radius: 1.2rem; border: 1px solid rgba(226,232,240,.95); box-shadow: 0 8px 24px rgba(15,23,42,.05); }
    .rate-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: .75rem; }
    .rate-card { background: #F8FAFC; border-radius: .9rem; padding: .85rem 1rem; }
    .rate-card .label { font-size: .75rem; color: #64748B; margin-bottom: .15rem; }
    .rate-card .value { font-size: 1.35rem; font-weight: 700; color: #0F172A; }
    .funnel-list { list-style: none; padding: 0; margin: 0; }
    .funnel-list li { display: flex; align-items: center; gap: .75rem; margin-bottom: .65rem; }
    .funnel-bar-wrap { flex: 1; height: 10px; background: #EEF2FF; border-radius: 999px; overflow: hidden; }
    .funnel-bar { height: 100%; background: linear-gradient(90deg, #6366F1, #FF6A3D); border-radius: 999px; min-width: 2px; }
    .funnel-step { width: 9rem; font-size: .8rem; color: #475569; flex-shrink: 0; }
    .funnel-val { width: 3.2rem; text-align: right; font-weight: 600; font-variant-numeric: tabular-nums; font-size: .85rem; }
    .ref-table { width: 100%; font-size: .85rem; }
    .ref-table th { color: #64748B; font-weight: 500; border-bottom: 1px solid #E2E8F0; padding: .4rem 0; }
    .ref-table td { padding: .45rem 0; border-bottom: 1px solid #F1F5F9; }
    .zone-tabs { display: flex; gap: .35rem; margin-bottom: .75rem; }
    .zone-tabs button {
      border: 1px solid #E2E8F0; background: #fff; border-radius: 999px; padding: .25rem .75rem;
      font-size: .78rem; color: #64748B; cursor: pointer;
    }
    .zone-tabs button.active { background: #EEF2FF; border-color: #C7D2FE; color: #4338CA; font-weight: 600; }
  `],
  template: `
  <div class="page-hero d-flex flex-wrap justify-content-between align-items-end gap-2">
    <div>
      <div class="text-uppercase fw-bold opacity-75 fs-8 mb-1" style="letter-spacing:.08em">Analisi</div>
      <h1 class="h3 mb-1">Analytics</h1>
      <p class="mb-0 opacity-75 fs-7">Ordini, ricavi, messaggi, prenotazioni e follower della tua attivita'</p>
    </div>
    <select class="form-select form-select-sm w-auto" [(ngModel)]="days" (change)="load()" aria-label="Periodo">
      <option [ngValue]="7">7 giorni</option>
      <option [ngValue]="30">30 giorni</option>
      <option [ngValue]="90">90 giorni</option>
      <option [ngValue]="365">12 mesi</option>
    </select>
  </div>

  <ins-spinner *ngIf="loading"></ins-spinner>
  <div class="alert alert-warning" *ngIf="error">{{ error }}</div>

  <ng-container *ngIf="a && !loading">
    <div class="row g-3 mb-3">
      <div class="col-6 col-xl-3"><ins-stat label="Ordini" icon="package" [value]="a.orders.count" [delta]="delta(a.orders.count, a.orders.previous_count)"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Incasso stimato" icon="euro" tone="success" [value]="a.orders.revenue_cents | euro" [delta]="delta(a.orders.revenue_cents, a.orders.previous_revenue_cents)"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Scontrino medio" icon="receipt" [value]="a.orders.average_cents | euro"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Conversione visite → ordini" icon="activity" tone="accent" [value]="a.orders.conversion_rate + '%'"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Messaggi" icon="message-circle" [value]="a.messages.count"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Tasso di risposta" icon="send" tone="success" [value]="a.messages.reply_rate + '%'"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Prenotazioni" icon="calendar" [value]="a.bookings.count"></ins-stat></div>
      <div class="col-6 col-xl-3"><ins-stat label="Follower (nuovi)" icon="heart-handshake" tone="warn" [value]="a.followers.total + ' (+' + a.followers.new + ')'"></ins-stat></div>
    </div>

    <div class="row g-3 mb-3">
      <div class="col-lg-8"><div class="card panel-card h-100"><div class="card-body">
        <h2 class="section-title">Andamento engagement</h2>
        <ins-chart [labels]="chart.labels" [datasets]="chart.datasets" [height]="280"></ins-chart>
      </div></div></div>
      <div class="col-lg-4"><div class="card panel-card h-100"><div class="card-body">
        <h2 class="section-title">Ordini per stato</h2>
        <ins-chart type="doughnut" *ngIf="mix.labels.length; else none" [labels]="mix.labels" [datasets]="mix.datasets" [height]="220"></ins-chart>
        <ng-template #none><p class="text-muted fs-7">Nessun ordine nel periodo.</p></ng-template>
        <div class="rate-grid mt-3">
          <div class="rate-card"><div class="label">Risposta media</div><div class="value">{{ a.messages.avg_first_reply_hours != null ? a.messages.avg_first_reply_hours + ' h' : '—' }}</div></div>
          <div class="rate-card"><div class="label">Coupon usati</div><div class="value">{{ a.coupons.redemptions || 0 }}</div></div>
        </div>
      </div></div></div>
    </div>

    <div class="row g-3 mb-3">
      <div class="col-lg-7"><div class="card panel-card h-100"><div class="card-body">
        <h2 class="section-title">Distribuzione mensile</h2>
        <ins-chart *ngIf="monthChart.labels.length" [labels]="monthChart.labels" [datasets]="monthChart.datasets" [height]="260"></ins-chart>
        <p class="text-muted fs-7 mb-0" *ngIf="!monthChart.labels.length">Nessuna serie mensile disponibile.</p>
      </div></div></div>
      <div class="col-lg-5"><div class="card panel-card h-100"><div class="card-body">
        <h2 class="section-title">Visite per zona</h2>
        <div class="zone-tabs">
          <button type="button" [class.active]="zoneTab === 'region'" (click)="zoneTab = 'region'">Regione / provincia</button>
          <button type="button" [class.active]="zoneTab === 'city'" (click)="zoneTab = 'city'">Citta'</button>
        </div>
        <table class="ref-table" *ngIf="zoneTab === 'region' && a.by_visitor_region?.length">
          <thead><tr><th>Zona</th><th class="text-end">Visite</th></tr></thead>
          <tbody>
            <tr *ngFor="let z of a.by_visitor_region">
              <td>{{ z.name }}</td>
              <td class="text-end"><strong>{{ z.views }}</strong></td>
            </tr>
          </tbody>
        </table>
        <table class="ref-table" *ngIf="zoneTab === 'city' && a.by_visitor_city?.length">
          <thead><tr><th>Citta'</th><th class="text-end">Visite</th></tr></thead>
          <tbody>
            <tr *ngFor="let z of a.by_visitor_city">
              <td>{{ z.name }} <span class="text-muted" *ngIf="z.region">({{ z.region }})</span></td>
              <td class="text-end"><strong>{{ z.views }}</strong></td>
            </tr>
          </tbody>
        </table>
        <p class="text-muted fs-7 mb-0" *ngIf="zoneTab === 'region' && !a.by_visitor_region?.length">Nessun dato geografico sui visitatori nel periodo.</p>
        <p class="text-muted fs-7 mb-0" *ngIf="zoneTab === 'city' && !a.by_visitor_city?.length">Nessun dato citta' sui visitatori nel periodo.</p>
      </div></div></div>
    </div>

    <div class="row g-3 mb-3">
      <div class="col-lg-6"><div class="card panel-card h-100"><div class="card-body">
        <h2 class="section-title">Funnel commerciale</h2>
        <ul class="funnel-list" *ngIf="funnelMax > 0">
          <li *ngFor="let step of funnel">
            <span class="funnel-step">{{ step.label }}</span>
            <div class="funnel-bar-wrap"><div class="funnel-bar" [style.width.%]="funnelPct(step.value)"></div></div>
            <span class="funnel-val">{{ step.value }}</span>
          </li>
        </ul>
        <p class="text-muted fs-7 mb-0" *ngIf="funnelMax === 0">Nessun dato funnel nel periodo.</p>
      </div></div></div>
      <div class="col-lg-6"><div class="card panel-card h-100"><div class="card-body">
        <h2 class="section-title">Prenotazioni per stato</h2>
        <table class="ref-table" *ngIf="bookingRows.length">
          <thead><tr><th>Stato</th><th class="text-end">Totale</th></tr></thead>
          <tbody>
            <tr *ngFor="let r of bookingRows"><td>{{ r.label }}</td><td class="text-end"><strong>{{ r.value }}</strong></td></tr>
          </tbody>
        </table>
        <p class="text-muted fs-7 mb-0" *ngIf="!bookingRows.length">Nessuna prenotazione nel periodo.</p>
      </div></div></div>
    </div>

    <div class="row g-3 mb-3">
      <div class="col-lg-6"><div class="card panel-card h-100"><div class="card-body">
        <h2 class="section-title">Prodotti / servizi piu' ordinati</h2>
        <table class="ref-table" *ngIf="a.orders.top_products?.length">
          <thead><tr><th>Nome</th><th class="text-end">Qty</th><th class="text-end">Importo</th></tr></thead>
          <tbody>
            <tr *ngFor="let p of a.orders.top_products">
              <td>{{ p.name }}</td>
              <td class="text-end">{{ p.qty }}</td>
              <td class="text-end"><strong>{{ +p.cents | euro }}</strong></td>
            </tr>
          </tbody>
        </table>
        <p class="text-muted fs-7 mb-0" *ngIf="!a.orders.top_products?.length">Nessun prodotto ordinato nel periodo.</p>
      </div></div></div>
      <div class="col-lg-6"><div class="card panel-card h-100"><div class="card-body">
        <h2 class="section-title">Coupon ({{ a.coupons.redemptions }} utilizzi)</h2>
        <table class="ref-table" *ngIf="a.coupons.top?.length">
          <thead><tr><th>Codice</th><th class="text-end">Utilizzi</th></tr></thead>
          <tbody>
            <tr *ngFor="let c of a.coupons.top">
              <td><strong>{{ c.code }}</strong> <span class="text-muted">{{ c.title }}</span></td>
              <td class="text-end"><strong>{{ c.redemptions_count }}</strong></td>
            </tr>
          </tbody>
        </table>
        <p class="text-muted fs-7 mb-0" *ngIf="!a.coupons.top?.length">Nessun coupon creato.</p>
      </div></div></div>
    </div>
  </ng-container>`,
})
export class BizAnalyticsComponent implements OnInit {
  days = 30;
  a: any;
  error = '';
  loading = true;
  chart: any = { labels: [], datasets: [] };
  monthChart: any = { labels: [], datasets: [] };
  mix: any = { labels: [], datasets: [] };
  funnel: { label: string; value: number }[] = [];
  funnelMax = 0;
  bookingRows: { label: string; value: number }[] = [];
  zoneTab: 'region' | 'city' = 'region';

  constructor(private api: ApiService) {}
  ngOnInit() { this.load(); }
  delta(cur: number, prev: number) { return prev ? Math.round((cur - prev) / prev * 100) : null; }
  funnelPct(v: number) { return Math.round((v / this.funnelMax) * 100); }

  load() {
    this.error = '';
    this.loading = true;
    this.api.get<any>('/business/analytics', { days: this.days }).subscribe({
      next: a => {
        this.a = a;
        this.loading = false;
        const s = a.series || { labels: [], orders: [], messages: [], bookings: [], followers: [], views: [] };
        const labels = (s.labels || []).map((l: string) => l.length > 7 ? l.slice(8, 10) + '/' + l.slice(5, 7) : l);
        this.chart = {
          labels,
          datasets: [
            { label: 'Visite', data: s.views || [], borderColor: COLORS[3], tension: .35, pointRadius: 0 },
            { label: 'Ordini', data: s.orders || [], borderColor: COLORS[0], backgroundColor: COLORS[0] + '22', tension: .35, pointRadius: 0, fill: true },
            { label: 'Messaggi', data: s.messages || [], borderColor: COLORS[1], tension: .35, pointRadius: 0 },
            { label: 'Prenotazioni', data: s.bookings || [], borderColor: COLORS[2], tension: .35, pointRadius: 0 },
            { label: 'Nuovi follower', data: s.followers || [], borderColor: COLORS[5], tension: .35, pointRadius: 0 },
          ],
        };
        const sm = a.series_monthly || { labels: [], views: [], orders: [], followers: [] };
        const mLabels = (sm.labels || []).map((l: string) => {
          const [y, m] = String(l).split('-');
          const months = ['Gen','Feb','Mar','Apr','Mag','Giu','Lug','Ago','Set','Ott','Nov','Dic'];
          return (months[Number(m) - 1] || m) + ' ' + String(y).slice(2);
        });
        this.monthChart = {
          labels: mLabels,
          datasets: [
            { label: 'Visite', data: sm.views || [], borderColor: COLORS[3], backgroundColor: COLORS[3] + '22', tension: .35, pointRadius: 2, fill: true },
            { label: 'Ordini', data: sm.orders || [], borderColor: COLORS[0], tension: .35, pointRadius: 2 },
            { label: 'Follower', data: sm.followers || [], borderColor: COLORS[5], tension: .35, pointRadius: 2 },
          ],
        };
        const st = Object.keys(a.orders?.by_status || {});
        this.mix = {
          labels: st.map(k => ORDER_STATUS[k]?.label || k),
          datasets: [{ data: st.map(k => a.orders.by_status[k]), backgroundColor: COLORS }],
        };
        this.funnel = [
          { label: 'Follower', value: Number(a.followers?.total || 0) },
          { label: 'Messaggi', value: Number(a.messages?.count || 0) },
          { label: 'Prenotazioni', value: Number(a.bookings?.count || 0) },
          { label: 'Ordini', value: Number(a.orders?.count || 0) },
        ];
        this.funnelMax = Math.max(1, ...this.funnel.map(f => f.value));
        const by = a.bookings?.by_status || {};
        this.bookingRows = Object.entries(by).map(([k, v]) => ({
          label: BOOKING_STATUS[k]?.label || k,
          value: Number(v || 0),
        }));
      },
      error: e => { this.a = null; this.loading = false; this.error = apiError(e); },
    });
  }
}

// ---------------------------------------------------------------- Follower della scheda
@Component({
  selector: 'ins-biz-followers', standalone: true, imports: [...COMMON, ...SHARED, FormsModule], styles: [STYLES, `
    .av {
      width: 44px; height: 44px; border-radius: 999px; object-fit: cover;
      border: 1px solid #E2E8F0; background: #EEF2FF; display: grid; place-items: center;
      color: #4F46E5; flex-shrink: 0; overflow: hidden;
    }
    .av img { width: 100%; height: 100%; object-fit: cover; }
    .chip {
      display: inline-flex; align-items: center; gap: .25rem; border-radius: 999px;
      padding: .2rem .55rem; font-size: .72rem; font-weight: 700;
      background: #F1F5F9; color: #475569;
    }
    .chip.on { background: #ECFDF5; color: #047857; }
  `],
  template: `
  <div class="hero d-flex flex-wrap justify-content-between align-items-end gap-2">
    <div>
      <div class="eyebrow">Area attivita'</div>
      <h1>Follower</h1>
      <p class="sub">Persone (clienti) che seguono la scheda della tua attivita'.</p>
    </div>
    <div class="d-flex flex-wrap gap-2 align-items-center">
      <span class="badge text-bg-primary" *ngIf="total != null">{{ total }} follower</span>
      <input class="form-control" style="min-width:220px" placeholder="Cerca nome o email" [(ngModel)]="q" (keyup.enter)="load(1)" aria-label="Cerca follower">
      <button type="button" class="btn btn-outline-light btn-sm" (click)="load(1)" title="Cerca"><lucide-icon name="search" [size]="16"></lucide-icon></button>
    </div>
  </div>
  <div class="alert alert-danger" *ngIf="error">{{ error }}</div>
  <div class="card ecard">
    <div class="list-group list-group-flush" *ngIf="items.length">
      <div class="list-group-item d-flex flex-wrap gap-3 align-items-center" *ngFor="let f of items">
        <div class="av">
          <img *ngIf="f.avatar_url" [src]="f.avatar_url" [alt]="f.name">
          <lucide-icon *ngIf="!f.avatar_url" name="user" [size]="20"></lucide-icon>
        </div>
        <div class="flex-grow-1" style="min-width:200px">
          <div class="fw-semibold">{{ f.name }}</div>
          <div class="fs-7 muted"><a *ngIf="f.email" [href]="'mailto:' + f.email">{{ f.email }}</a><span *ngIf="!f.email">Email non disponibile</span></div>
          <div class="fs-8 muted">Segue dal {{ f.followed_at | date:'dd/MM/yyyy' }}</div>
        </div>
        <span class="chip" [class.on]="f.notify">{{ f.notify ? 'Notifiche attive' : 'Notifiche off' }}</span>
      </div>
    </div>
    <ins-empty *ngIf="!loading && !items.length" icon="heart-handshake" title="Nessun follower" text="Quando un cliente preme Segui sulla tua scheda pubblica, compare qui."></ins-empty>
    <ins-spinner *ngIf="loading"></ins-spinner>
  </div>
  <ins-pager class="mt-2" [meta]="meta" (go)="load($event)"></ins-pager>
  `,
})
export class BizFollowersComponent implements OnInit {
  items: any[] = []; meta: any; q = ''; loading = false; error = ''; total: number | null = null;
  constructor(private api: ApiService) {}
  ngOnInit() { this.load(1); }
  load(page: number) {
    this.loading = true; this.error = '';
    this.api.page<any>('/business/followers', { page, q: this.q || undefined }).subscribe({
      next: r => {
        this.loading = false;
        this.items = r.items || [];
        this.meta = r.meta;
        this.total = r.meta?.followers_count ?? r.meta?.pagination?.total ?? this.items.length;
      },
      error: e => { this.loading = false; this.error = apiError(e); },
    });
  }
}
