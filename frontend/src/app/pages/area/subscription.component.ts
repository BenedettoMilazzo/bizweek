import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';
import { ConfirmService } from '../../core/confirm.service';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth.service';
import { OWNER_PANEL_STYLES } from './owner-panel.styles';

type PayMethod = {
  id: string;
  label: string;
  mode: string;
  description?: string | null;
  configured?: boolean;
  surcharge?: number | null;
  currency?: string | null;
};

type PayInstructions = {
  type?: string;
  title?: string;
  summary?: string;
  details?: Record<string, string>;
  notes?: string | null;
  amount?: number;
  currency?: string;
};

/** Abbonamento owner: catalogo piani, checkout, fatture/pagamenti — stile pannello area. */
@Component({
  selector: 'ins-area-subscription',
  standalone: true,
  imports: [...COMMON, ...SHARED, FormsModule],
  styles: [OWNER_PANEL_STYLES, `
    .sub-hero {
      position: relative; overflow: hidden;
      border-radius: 1.35rem; padding: 1.45rem 1.55rem; color: #fff; margin-bottom: 1.1rem;
      background:
        radial-gradient(ellipse 70% 100% at 100% 0%, rgba(99,102,241,.42), transparent 55%),
        radial-gradient(ellipse 50% 80% at 0% 100%, rgba(16,185,129,.18), transparent 50%),
        linear-gradient(135deg, #0B1224, #1E1B4B 55%, #0F172A);
      box-shadow: 0 18px 40px rgba(15, 23, 42, .16);
    }
    .sub-hero .eyebrow {
      text-transform: uppercase; font-size: .7rem; font-weight: 800;
      letter-spacing: .1em; opacity: .72; margin-bottom: .35rem;
    }
    .sub-hero h1 {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-weight: 800; letter-spacing: -.03em; font-size: clamp(1.4rem, 2.2vw, 1.75rem);
      margin: 0 0 .4rem;
    }
    .sub-hero .sub { margin: 0; opacity: .84; font-size: .92rem; max-width: 40rem; }
    .sub-hero .meta { display: flex; flex-wrap: wrap; gap: .4rem; margin-top: .85rem; }
    .sub-pill {
      display: inline-flex; align-items: center; gap: .3rem;
      border-radius: 999px; padding: .28rem .7rem; font-size: .74rem; font-weight: 700;
      background: rgba(255,255,255,.12); border: 1px solid rgba(255,255,255,.16);
    }
    .sub-pill.ok { background: rgba(16,185,129,.22); border-color: rgba(16,185,129,.35); }
    .sub-pill.warn { background: rgba(245,158,11,.22); border-color: rgba(245,158,11,.35); }
    .sub-pill.bad { background: rgba(239,68,68,.25); border-color: rgba(239,68,68,.4); }
    .sub-actions { display: flex; flex-wrap: wrap; gap: .5rem; }
    .sub-actions .btn-light { font-weight: 700; border-radius: .75rem; border: 0; }
    .sub-actions .btn-ghost {
      font-weight: 700; border-radius: .75rem; color: #fff;
      background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.18);
    }
    .sub-actions .btn-ghost:hover { background: rgba(255,255,255,.14); color: #fff; }
    .sub-actions .btn-danger-ghost {
      font-weight: 700; border-radius: .75rem; color: #fff;
      background: rgba(239,68,68,.22); border: 1px solid rgba(239,68,68,.4);
    }

    .cancel-banner {
      border-radius: 1.1rem; padding: 1rem 1.15rem; margin-bottom: 1.1rem;
      border: 1px solid rgba(245,158,11,.45);
      background: linear-gradient(120deg, rgba(245,158,11,.14), rgba(255,106,61,.06));
      display: flex; flex-wrap: wrap; gap: .75rem; align-items: center; justify-content: space-between;
    }
    .cancel-banner p { margin: 0; color: #92400E; font-size: .9rem; max-width: 42rem; }
    .cancel-banner strong { color: #78350F; }

    .billing-switch {
      display: inline-flex; padding: .22rem; border-radius: 999px;
      background: #EEF2FF; border: 1px solid #C7D2FE; gap: .15rem;
    }
    .billing-switch button {
      border: 0; background: transparent; color: #3730A3; font-weight: 700;
      font-size: .84rem; padding: .4rem .95rem; border-radius: 999px; cursor: pointer;
    }
    .billing-switch button.active {
      background: linear-gradient(135deg, #4F46E5, #2D46E6); color: #fff;
      box-shadow: 0 6px 16px rgba(45,70,230,.28);
    }

    .plan-card {
      border: 1px solid #E8EEF7; border-radius: 1.25rem; height: 100%;
      background: #fff; box-shadow: 0 10px 28px rgba(15,23,42,.05);
      transition: transform .18s ease, box-shadow .18s ease, border-color .18s ease;
      overflow: hidden; display: flex; flex-direction: column;
    }
    .plan-card:hover { transform: translateY(-3px); box-shadow: 0 16px 36px rgba(15,23,42,.1); }
    .plan-card.is-current { border-color: #818CF8; box-shadow: 0 14px 32px rgba(79,70,229,.14); }
    .plan-card.is-highlight { border-color: rgba(255,106,61,.55); }
    .plan-body { padding: 1.2rem 1.2rem 1.25rem; display: flex; flex-direction: column; flex: 1; }
    .plan-body h3 {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-size: 1.1rem; font-weight: 800; margin: 0 0 .35rem; color: #0F172A;
      display: flex; flex-wrap: wrap; align-items: center; gap: .4rem;
    }
    .plan-price {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-size: 1.65rem; font-weight: 800; letter-spacing: -.03em; color: #0F172A;
      margin: .35rem 0 .15rem;
    }
    .plan-price span { font-size: .78rem; font-weight: 650; color: #64748B; letter-spacing: 0; }
    .feat-list { list-style: none; padding: 0; margin: .85rem 0 1.1rem; flex: 1; }
    .feat-list li {
      display: flex; gap: .45rem; align-items: flex-start;
      font-size: .82rem; color: #334155; padding: .28rem 0;
    }

    .pay-option {
      display: flex; gap: .75rem; align-items: flex-start;
      padding: .95rem 1.05rem; border: 1px solid #E2E8F0; border-radius: 1rem;
      cursor: pointer; margin-bottom: .65rem; background: #fff;
      transition: border-color .15s ease, background .15s ease;
    }
    .pay-option.active { border-color: #4F46E5; background: #EEF2FF; }
    .pay-option.disabled { opacity: .55; cursor: not-allowed; }
    .pay-option strong { display: block; color: #0F172A; }
    .pay-option small { display: block; color: #64748B; margin-top: .15rem; }
    .pay-option .warn { color: #B45309; }

    .instructions-details { display: grid; gap: .55rem; margin: 0; }
    .instructions-details .detail-row {
      display: grid; grid-template-columns: minmax(7rem, 9rem) 1fr; gap: .5rem;
      padding: .5rem 0; border-bottom: 1px solid #E2E8F0;
    }
    .instructions-details dt { margin: 0; color: #64748B; font-size: .8rem; font-weight: 700; }
    .instructions-details dd { margin: 0; font-weight: 650; color: #0F172A; }

    .list-row {
      display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center;
      gap: .5rem; padding: .7rem 0; border-bottom: 1px solid #F1F5F9; font-size: .86rem;
    }
    .list-row:last-child { border-bottom: 0; }
  `],
  template: `
  <ins-spinner *ngIf="loading"></ins-spinner>

  <ng-container *ngIf="!loading && cur">
    <div class="sub-hero">
      <div class="d-flex flex-wrap justify-content-between align-items-end gap-3">
        <div>
          <div class="eyebrow">Area attivita'</div>
          <h1 *ngIf="step === 'catalog'">Abbonamento</h1>
          <h1 *ngIf="step === 'payment'">Come vuoi pagare?</h1>
          <h1 *ngIf="step === 'instructions'">{{ paymentInstructions?.title || 'Istruzioni di pagamento' }}</h1>
          <p class="sub" *ngIf="step === 'catalog'">Gestisci il piano, i rinnovi, le fatture e i metodi di pagamento.</p>
          <p class="sub" *ngIf="step === 'payment'">Piano <strong>{{ selectedPlan?.name }}</strong> · scegli un metodo attivo.</p>
          <p class="sub" *ngIf="step === 'instructions'">Segui le istruzioni per completare il pagamento offline.</p>
          <div class="meta" *ngIf="step === 'catalog'">
            <span class="sub-pill">{{ cur.plan?.name || 'Nessun piano' }}</span>
            <span class="sub-pill ok" *ngIf="cur.subscription?.status === 'active'">Attivo</span>
            <span class="sub-pill warn" *ngIf="cur.subscription?.status === 'trialing'">In prova</span>
            <span class="sub-pill warn" *ngIf="cur.subscription?.status === 'incomplete'">In attesa di pagamento</span>
            <span class="sub-pill warn" *ngIf="cur.subscription?.status === 'past_due'">Pagamento in ritardo</span>
            <span class="sub-pill bad" *ngIf="cur.subscription?.cancel_at_period_end">Disdetta richiesta</span>
          </div>
        </div>
        <div class="sub-actions" *ngIf="step === 'catalog' && cur.subscription && cur.plan.code !== 'FREE' && cur.subscription.status !== 'incomplete'">
          <button class="btn btn-ghost btn-sm" type="button" (click)="portal()" [disabled]="!stripeReady || busy">
            <lucide-icon name="credit-card" [size]="15"></lucide-icon> Metodo di pagamento
          </button>
          <button class="btn btn-danger-ghost btn-sm" type="button" *ngIf="!cur.subscription.cancel_at_period_end" (click)="cancel()" [disabled]="busy">
            <lucide-icon name="ban" [size]="15"></lucide-icon> Disdici
          </button>
          <button class="btn btn-light btn-sm" type="button" *ngIf="cur.subscription.cancel_at_period_end" (click)="resume()" [disabled]="busy">
            <lucide-icon name="undo-2" [size]="15"></lucide-icon> Annulla disdetta
          </button>
        </div>
      </div>
    </div>

    <div class="alert alert-success ecard mb-3" *ngIf="banner === 'success'">Pagamento confermato. Il piano e' attivo.</div>
    <div class="alert alert-secondary ecard mb-3" *ngIf="banner === 'cancel'">Checkout annullato: nessun addebito effettuato.</div>
    <div class="alert alert-danger ecard mb-3" *ngIf="error">{{ error }}</div>

    <div class="cancel-banner" *ngIf="step === 'catalog' && cur.subscription?.cancel_at_period_end">
      <p>
        <strong>Hai richiesto la disdetta.</strong>
        Resta sul piano {{ cur.plan?.name }} fino al
        {{ cur.subscription.current_period_end | date:'d MMMM y':'':'it' }}.
        Puoi annullare la richiesta in qualsiasi momento.
      </p>
      <button class="btn btn-sm btn-primary" type="button" (click)="resume()" [disabled]="busy">Annulla disdetta</button>
    </div>

    <div class="cancel-banner" *ngIf="step === 'catalog' && cur.subscription?.grace_ends_at && !cur.subscription?.cancel_at_period_end" style="border-color:rgba(239,68,68,.4);background:linear-gradient(120deg,rgba(239,68,68,.1),rgba(255,106,61,.05))">
      <p style="color:#991B1B">
        <strong>Pagamento non riuscito.</strong>
        Aggiorna il metodo di pagamento entro il {{ cur.subscription.grace_ends_at | date:'d MMMM y':'':'it' }}.
      </p>
      <button class="btn btn-sm btn-primary" type="button" (click)="portal()" [disabled]="!stripeReady || busy">Aggiorna pagamento</button>
    </div>

    <!-- CATALOG -->
    <ng-container *ngIf="step === 'catalog'">
      <div class="ecard mb-3">
        <div class="card-body d-flex flex-wrap justify-content-between gap-3 align-items-center">
          <div>
            <div class="text-muted fs-7 fw-bold text-uppercase" style="letter-spacing:.06em">Piano attuale</div>
            <div class="h4 mb-1 mt-1" style="font-family:'Plus Jakarta Sans',Inter,sans-serif;font-weight:800">{{ cur.plan.name }}</div>
            <div class="fs-7 muted" *ngIf="cur.subscription?.current_period_end">
              {{ cur.subscription.cancel_at_period_end ? 'Termina il' : 'Rinnovo il' }}
              {{ cur.subscription.current_period_end | date:'d MMMM y':'':'it' }}
            </div>
            <div class="fs-7 muted" *ngIf="!cur.subscription">Nessun abbonamento a pagamento attivo.</div>
          </div>
        </div>
      </div>

      <div class="d-flex justify-content-center mb-3">
        <div class="billing-switch" role="group" aria-label="Periodicita' prezzo">
          <button type="button" [class.active]="interval === 'month'" (click)="interval = 'month'">Mensile</button>
          <button type="button" [class.active]="interval === 'year'" (click)="interval = 'year'">Annuale</button>
        </div>
      </div>
      <p class="text-muted fs-7 text-center mb-3">Seleziona un piano. Dopo la scelta ti chiederemo il metodo di pagamento.</p>

      <div class="row g-3 mb-4">
        <div class="col-md-6 col-xl-3" *ngFor="let p of plans">
          <div class="plan-card" [class.is-current]="p.code === cur.plan.code" [class.is-highlight]="!!p.highlight_label && p.code !== cur.plan.code">
            <div class="plan-body">
              <h3>
                {{ p.name }}
                <span class="badge text-bg-warning fs-8" *ngIf="p.highlight_label">{{ p.highlight_label }}</span>
              </h3>
              <div class="fs-7 muted mb-1">{{ p.description }}</div>
              <div class="plan-price">
                {{ priceCents(p) | euro }}
                <span>/{{ interval === 'month' ? 'mese' : 'anno' }} + IVA</span>
              </div>
              <ul class="feat-list">
                <li *ngFor="let f of p._top">
                  <lucide-icon [name]="f.value === false ? 'x' : 'check'" [size]="14"
                    [class.text-success]="f.value !== false" [class.text-muted]="f.value === false"></lucide-icon>
                  <span>{{ f.name }}<span *ngIf="f.type !== 'boolean'">: {{ (f.value === 0 || f.value === -1) ? 'illimitato' : f.value }}</span></span>
                </li>
              </ul>
              <button class="btn btn-outline-secondary w-100" type="button" disabled *ngIf="p.code === cur.plan.code && hasPaidActive">Piano attuale</button>
              <button class="btn btn-accent w-100" type="button" *ngIf="!(p.code === cur.plan.code && hasPaidActive)"
                (click)="choosePlan(p)" [disabled]="busy || p.code === 'FREE'">
                {{ chooseLabel(p) }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="row g-3">
        <div class="col-lg-6">
          <div class="ecard h-100"><div class="card-body">
            <h2 class="section-title">Fatture</h2>
            <ins-empty *ngIf="!invoices.length" icon="inbox" title="Nessuna fattura"></ins-empty>
            <div class="list-row" *ngFor="let i of invoices">
              <span>{{ i.number }} · {{ i.issue_date | date:'d/M/y':'':'it' }}</span>
              <span class="fw-bold">{{ i.total_cents | euro }}</span>
              <button class="btn btn-sm btn-outline-primary" type="button" (click)="pdf(i)"><lucide-icon name="download" [size]="14"></lucide-icon> PDF</button>
            </div>
          </div></div>
        </div>
        <div class="col-lg-6">
          <div class="ecard h-100"><div class="card-body">
            <h2 class="section-title">Pagamenti</h2>
            <ins-empty *ngIf="!payments.length" icon="credit-card" title="Nessun pagamento"></ins-empty>
            <div class="list-row" *ngFor="let p of payments">
              <span>{{ (p.paid_at || p.created_at) | date:'d/M/y':'':'it' }}</span>
              <span class="fw-bold">{{ p.amount_cents | euro }}</span>
              <span class="badge" [ngClass]="p.status === 'succeeded' ? 'text-bg-success' : 'text-bg-warning'">{{ p.status }}</span>
            </div>
          </div></div>
        </div>
      </div>
    </ng-container>

    <!-- PAYMENT METHOD -->
    <ng-container *ngIf="step === 'payment' && selectedPlan">
      <div class="ecard mb-3"><div class="card-body">
        <p class="mb-1">
          Piano selezionato: <strong>{{ selectedPlan.name }}</strong>
          ({{ priceCents(selectedPlan) | euro }} /{{ interval === 'month' ? 'mese' : 'anno' }}).
        </p>
        <p class="text-muted fs-7 mb-0">Scegli uno dei metodi attivi in Impostazioni → Pagamenti.</p>
      </div></div>

      <div class="alert alert-warning ecard mb-3" *ngIf="!paymentMethods.length">
        Nessun metodo di pagamento attivo. Chiedi all'amministrazione di abilitarne uno in
        <strong>Impostazioni → Pagamenti</strong>.
      </div>

      <div class="ecard mb-3" *ngIf="paymentMethods.length"><div class="card-body">
        <label
          class="pay-option"
          *ngFor="let method of paymentMethods"
          [class.active]="selectedPaymentMethod === method.id"
          [class.disabled]="method.configured === false"
        >
          <input
            type="radio"
            name="payment_method"
            [value]="method.id"
            [(ngModel)]="selectedPaymentMethod"
            [ngModelOptions]="{ standalone: true }"
            [disabled]="method.configured === false || busy"
          />
          <span>
            <strong>{{ method.label }}</strong>
            <small *ngIf="method.description">{{ method.description }}</small>
            <small class="warn" *ngIf="method.configured === false">Non configurato</small>
          </span>
        </label>
      </div></div>

      <div class="d-flex gap-2 justify-content-end">
        <button type="button" class="btn btn-outline-secondary" (click)="backToCatalog()" [disabled]="busy">Cambia piano</button>
        <button type="button" class="btn btn-accent" (click)="confirmPayment()"
          [disabled]="busy || !selectedPaymentMethod || !paymentMethods.length">
          <span *ngIf="busy" class="spinner-border spinner-border-sm me-1"></span>
          Procedi al pagamento
        </button>
      </div>
    </ng-container>

    <!-- OFFLINE INSTRUCTIONS -->
    <ng-container *ngIf="step === 'instructions' && paymentInstructions">
      <div class="ecard mb-3"><div class="card-body">
        <p>{{ paymentInstructions.summary }}</p>
        <dl class="instructions-details" *ngIf="instructionEntries().length">
          <div class="detail-row" *ngFor="let row of instructionEntries()">
            <dt>{{ row.label }}</dt>
            <dd>{{ row.value }}</dd>
          </div>
        </dl>
        <p class="fs-7 text-muted mb-0" *ngIf="paymentInstructions.notes">{{ paymentInstructions.notes }}</p>
      </div></div>
      <div class="d-flex gap-2 justify-content-end">
        <button type="button" class="btn btn-accent" (click)="backToCatalog()">Ho preso nota</button>
      </div>
    </ng-container>
  </ng-container>
  `,
})
export class AreaSubscriptionComponent implements OnInit {
  cur: any;
  plans: any[] = [];
  invoices: any[] = [];
  payments: any[] = [];
  paymentMethods: PayMethod[] = [];
  interval: 'month' | 'year' = 'month';
  busy = false;
  loading = true;
  banner = '';
  error = '';

  step: 'catalog' | 'payment' | 'instructions' = 'catalog';
  selectedPlan: any = null;
  selectedPaymentMethod = '';
  paymentInstructions: PayInstructions | null = null;

  private pendingPlan: string | null = null;

  constructor(
    private api: ApiService,
    private toast: ToastService,
    private confirm: ConfirmService,
    private route: ActivatedRoute,
    private router: Router,
    private auth: AuthService,
  ) {}

  get hasPaidActive(): boolean {
    return !!this.cur?.subscription
      && ['active', 'trialing', 'past_due'].includes(this.cur.subscription.status)
      && this.cur?.plan?.code !== 'FREE';
  }

  get stripeReady(): boolean {
    return !!this.paymentMethods.find(m => m.id === 'stripe' && m.configured);
  }

  ngOnInit(): void {
    const q = this.route.snapshot.queryParamMap;
    const checkout = q.get('checkout') || '';
    const sessionId = q.get('session_id') || q.get('token') || '';
    this.pendingPlan = q.get('plan');
    const iv = q.get('interval');
    if (iv === 'month' || iv === 'year') {
      this.interval = iv;
    }

    if (checkout === 'success' && sessionId) {
      this.busy = true;
      this.loading = true;
      this.api.post<any>('/subscription/confirm', { session_id: sessionId }).subscribe({
        next: () => {
          this.auth.setSubscriptionApproved(true);
          this.toast.ok('Pagamento confermato. Ora puoi compilare la scheda attivita\'.');
          this.router.navigate(['/admin/scheda'], { replaceUrl: true });
        },
        error: e => {
          this.error = apiError(e);
          this.busy = false;
          this.banner = '';
          this.load();
        },
      });
      return;
    }

    if (checkout === 'cancel') {
      this.banner = 'cancel';
      this.toast.info('Checkout annullato.');
      this.router.navigate(['/admin/abbonamento'], { replaceUrl: true });
    } else if (checkout === 'success') {
      this.banner = 'success';
    }

    this.load();
  }

  load(): void {
    this.loading = true;
    this.error = '';
    forkJoin({
      cur: this.api.get<any>('/subscription/current'),
      plans: this.api.get<any[]>('/subscription/plans'),
    }).subscribe({
      next: r => {
        this.cur = r.cur;
        this.paymentMethods = r.cur?.payment_methods || [];
        const ok = !!r.cur.subscription
          && ['active', 'trialing', 'past_due'].includes(r.cur.subscription.status)
          && r.cur.plan?.code !== 'FREE';
        this.auth.setSubscriptionApproved(ok);
        this.plans = (r.plans || [])
          .filter((p: any) => p.code !== 'FREE')
          .map((p: any) => ({ ...p, _top: (p.features || []).slice(0, 8) }));
        this.loading = false;
        this.busy = false;
        this.resumePendingPlan();
      },
      error: e => {
        this.loading = false;
        this.busy = false;
        this.toast.error(apiError(e));
      },
    });
    this.api.page<any>('/subscription/invoices').subscribe({ next: r => this.invoices = r.items, error: () => this.invoices = [] });
    this.api.page<any>('/subscription/payments').subscribe({ next: r => this.payments = r.items, error: () => this.payments = [] });
  }

  private resumePendingPlan(): void {
    if (!this.pendingPlan) {
      return;
    }
    const code = this.pendingPlan;
    this.pendingPlan = null;
    const plan = this.plans.find(p => p.code === code);
    if (plan) {
      this.choosePlan(plan);
    }
  }

  priceCents(p: any): number {
    return (p?.prices || []).find((x: any) => x.interval === this.interval)?.amount_cents || 0;
  }

  chooseLabel(p: any): string {
    if (!this.cur?.plan) {
      return 'Scegli ' + p.name;
    }
    if (p.rank_level > (this.cur.plan.rank_level || 0)) {
      return 'Passa a ' + p.name;
    }
    return 'Scegli ' + p.name;
  }

  choosePlan(p: any): void {
    if (this.busy || p.code === 'FREE') {
      return;
    }

    if (this.hasPaidActive && this.cur?.subscription?.status !== 'incomplete') {
      this.busy = true;
      this.api.post<any>('/subscription/change-plan', {
        plan_code: p.code,
        interval: this.interval,
        apply: p.rank_level > this.cur.plan.rank_level ? 'now' : 'period_end',
      }).subscribe({
        next: r => {
          this.busy = false;
          if (r?.url) {
            window.location.href = r.url;
            return;
          }
          this.toast.ok('Piano aggiornato');
          this.load();
        },
        error: e => {
          this.busy = false;
          const msg = apiError(e);
          if (String(e?.error?.error?.code || '') === 'CHECKOUT_REQUIRED' || /checkout/i.test(msg)) {
            this.selectedPlan = p;
            this.selectedPaymentMethod = '';
            this.step = 'payment';
            this.error = '';
            return;
          }
          this.toast.error(msg);
        },
      });
      return;
    }

    if (this.priceCents(p) <= 0) {
      this.submitCheckout(p, null);
      return;
    }

    this.selectedPlan = p;
    this.selectedPaymentMethod = '';
    this.step = 'payment';
    this.error = '';
  }

  backToCatalog(): void {
    this.step = 'catalog';
    this.selectedPlan = null;
    this.selectedPaymentMethod = '';
    this.paymentInstructions = null;
    this.error = '';
  }

  confirmPayment(): void {
    if (!this.selectedPlan || !this.selectedPaymentMethod || this.busy) {
      this.error = 'Seleziona un metodo di pagamento.';
      return;
    }
    this.submitCheckout(this.selectedPlan, this.selectedPaymentMethod);
  }

  private submitCheckout(plan: any, paymentMethod: string | null): void {
    this.busy = true;
    this.error = '';
    const back = environment.siteUrl + '/admin/abbonamento';
    const body: any = {
      plan_code: plan.code,
      interval: this.interval,
      success_url: back + '?checkout=success',
      cancel_url: back + '?checkout=cancel',
    };
    if (paymentMethod) {
      body.payment_method = paymentMethod;
    }

    this.api.post<any>('/subscription/checkout', body).subscribe({
      next: r => {
        const url = r?.checkout_url || r?.url;
        if (url) {
          window.location.href = url;
          return;
        }

        if (r?.mode === 'offline' || r?.payment_instructions) {
          this.busy = false;
          this.paymentInstructions = this.normalizeInstructions(r.payment_instructions);
          this.step = 'instructions';
          this.toast.ok('Richiesta registrata. Segui le istruzioni di pagamento.');
          this.load();
          return;
        }

        this.busy = false;
        this.toast.ok('Piano attivato. Ora puoi compilare la scheda attivita\'.');
        this.auth.setSubscriptionApproved(true);
        this.router.navigate(['/admin/scheda']);
      },
      error: e => {
        this.busy = false;
        this.error = apiError(e);
        this.toast.error(this.error);
      },
    });
  }

  private normalizeInstructions(raw: PayInstructions | string | null | undefined): PayInstructions | null {
    if (!raw) {
      return null;
    }
    if (typeof raw === 'string') {
      return { title: 'Istruzioni di pagamento', summary: raw, details: {} };
    }
    return raw;
  }

  instructionEntries(): Array<{ label: string; value: string }> {
    const details = this.paymentInstructions?.details;
    if (!details) {
      return [];
    }
    return Object.entries(details).map(([label, value]) => ({ label, value: String(value) }));
  }

  async cancel(): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Disdire l\'abbonamento?',
      text: 'Resterai sul piano attuale fino alla fine del periodo gia\' pagato. Poi tornerai al piano gratuito.',
      confirmText: 'Disdici',
      danger: true,
    });
    if (!ok) {
      return;
    }
    this.busy = true;
    this.api.post('/subscription/cancel').subscribe({
      next: () => { this.busy = false; this.toast.ok('Disdetta registrata'); this.load(); },
      error: e => { this.busy = false; this.toast.error(apiError(e)); },
    });
  }

  resume(): void {
    this.busy = true;
    this.api.post('/subscription/resume').subscribe({
      next: () => { this.busy = false; this.toast.ok('Abbonamento riattivato'); this.load(); },
      error: e => { this.busy = false; this.toast.error(apiError(e)); },
    });
  }

  portal(): void {
    this.busy = true;
    this.api.post<any>('/subscription/billing-portal', { return_url: environment.siteUrl + '/admin/abbonamento' }).subscribe({
      next: r => { window.location.href = r.url; },
      error: e => { this.busy = false; this.toast.error(apiError(e)); },
    });
  }

  pdf(i: any): void {
    this.api.blob('/subscription/invoices/' + i.id + '/pdf').subscribe({
      next: b => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = 'fattura-' + i.number.replace('/', '-') + '.pdf';
        a.click();
        URL.revokeObjectURL(a.href);
      },
      error: () => this.toast.error('PDF non disponibile'),
    });
  }
}
