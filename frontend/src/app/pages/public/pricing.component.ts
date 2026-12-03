import { Component, OnInit } from '@angular/core';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService } from '../../core/api.service';
import { SeoService } from '../../core/seo.service';

/** Piani e prezzi: letti dal database (subscription_plans, plan_prices, plan_features). */
@Component({
  selector: 'ins-pricing', standalone: true, imports: [...COMMON, ...SHARED],
  styles: [`
    .pricing-page { background: #F8FAFC; padding-bottom: 3.5rem; }
    .pricing-hero {
      background:
        linear-gradient(145deg, rgba(14,26,51,.96) 0%, rgba(30,27,75,.92) 48%, rgba(45,70,230,.82) 100%),
        radial-gradient(ellipse 70% 80% at 90% 10%, rgba(255,106,61,.4), transparent 55%),
        var(--brand-night, #0E1A33);
      color: #fff;
      position: relative;
      overflow: hidden;
      border-radius: 0 0 36px 36px;
      padding: 3.25rem 0 5rem;
    }
    .pricing-hero::before {
      content: ''; position: absolute; right: -80px; top: -80px;
      width: 340px; height: 340px; border-radius: 50%;
      background: radial-gradient(circle, rgba(255,106,61,.38), transparent 70%);
      pointer-events: none;
    }
    .pricing-hero::after {
      content: ''; position: absolute; left: -70px; bottom: -110px;
      width: 300px; height: 300px; border-radius: 50%;
      background: radial-gradient(circle, rgba(45,70,230,.4), transparent 70%);
      pointer-events: none;
    }
    .pricing-hero .inner { position: relative; z-index: 1; max-width: 40rem; margin: 0 auto; }
    .pricing-hero .eyebrow {
      display: inline-flex; align-items: center; gap: .4rem;
      background: rgba(255,255,255,.12); border: 1px solid rgba(255,255,255,.2);
      border-radius: 999px; padding: .35rem .9rem; font-size: .78rem; font-weight: 700;
      margin-bottom: 1rem; backdrop-filter: blur(8px);
    }
    .pricing-hero h1 {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-weight: 800; letter-spacing: -.03em;
      font-size: clamp(1.85rem, 4vw, 2.75rem); line-height: 1.1;
      margin-bottom: .85rem;
    }
    .pricing-hero .lead { opacity: .8; font-size: 1.02rem; margin-bottom: 1.5rem; }
    .interval-toggle {
      display: inline-flex; background: rgba(255,255,255,.12);
      border: 1px solid rgba(255,255,255,.16);
      border-radius: 999px; padding: .28rem; gap: .15rem;
    }
    .interval-toggle button {
      border: 0; background: transparent; color: rgba(255,255,255,.82);
      font-weight: 700; font-size: .88rem; padding: .5rem 1.2rem;
      border-radius: 999px; cursor: pointer; transition: .15s ease;
    }
    .interval-toggle button.active {
      background: #fff; color: var(--brand-night, #0E1A33);
      box-shadow: 0 6px 16px rgba(0,0,0,.18);
    }
    .save-pill {
      margin-left: .35rem; font-size: .68rem; font-weight: 800;
      background: rgba(255,106,61,.95); color: #fff;
      border-radius: 999px; padding: .12rem .45rem; vertical-align: middle;
    }
    .plans-wrap { margin-top: -2.75rem; position: relative; z-index: 2; }
    .plan {
      border: 1px solid #E2E8F0; border-radius: 1.35rem;
      background: #fff; box-shadow: 0 14px 36px rgba(15,23,42,.07);
      transition: transform .18s ease, box-shadow .18s ease;
      overflow: hidden; position: relative; height: 100%;
    }
    .plan:hover { transform: translateY(-4px); box-shadow: 0 22px 48px rgba(15,23,42,.12); }
    .plan.hl {
      border: 2px solid var(--brand-accent, #FF6A3D);
      box-shadow: 0 18px 44px rgba(255,106,61,.2);
    }
    .plan.hl::before {
      content: ''; position: absolute; left: 0; right: 0; top: 0; height: 4px;
      background: linear-gradient(90deg, var(--brand-accent, #FF6A3D), var(--brand-primary, #2D46E6));
    }
    .plan .card-body { padding: 1.5rem 1.4rem 1.35rem; display: flex; flex-direction: column; height: 100%; }
    .plan-name {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-size: 1.15rem; font-weight: 800; letter-spacing: -.02em;
      color: var(--brand-night, #0E1A33); margin: 0;
    }
    .plan-badge {
      display: inline-flex; align-items: center;
      background: linear-gradient(120deg, #FF6A3D, #FF8A5B);
      color: #fff; border-radius: 999px; padding: .28rem .7rem;
      font-size: .72rem; font-weight: 800; letter-spacing: .02em;
      box-shadow: 0 6px 14px rgba(255,106,61,.28);
    }
    .price {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-size: 2.35rem; font-weight: 800; letter-spacing: -.03em;
      color: var(--brand-night, #0E1A33); line-height: 1; margin: .85rem 0 .35rem;
    }
    .price .unit { font-size: .92rem; font-weight: 600; color: #64748B; letter-spacing: 0; }
    .trial {
      display: inline-flex; align-items: center; gap: .3rem;
      font-size: .8rem; font-weight: 700; color: var(--brand-primary, #2D46E6);
      background: rgba(45,70,230,.08); border-radius: 999px; padding: .3rem .7rem;
      margin-bottom: 1rem;
    }
    .feat-list { list-style: none; padding: 0; margin: 0 0 1.25rem; flex-grow: 1; }
    .feat-list li {
      display: flex; gap: .55rem; align-items: flex-start;
      padding: .4rem 0; font-size: .88rem; color: #475569;
      border-bottom: 1px solid #F1F5F9;
    }
    .feat-list li:last-child { border-bottom: 0; }
    .feat-list .ic {
      width: 22px; height: 22px; border-radius: 999px; flex-shrink: 0;
      display: grid; place-items: center; margin-top: .05rem;
    }
    .feat-list .ic.on { background: rgba(16,185,129,.12); color: #059669; }
    .feat-list .ic.off { background: #F1F5F9; color: #94A3B8; }
    .plan .btn {
      border-radius: .8rem; font-weight: 650; font-size: .875rem; padding: .55rem .95rem;
    }
    .pricing-note {
      text-align: center; color: #64748B; font-size: .88rem;
      margin-top: 2rem; padding: 0 1rem;
    }
  `],
  template: `
  <div class="pricing-page">
    <section class="pricing-hero" insReveal="fade">
      <div class="container inner text-center">
        <span class="eyebrow"><lucide-icon name="sparkles" [size]="14"></lucide-icon> Piani flessibili</span>
        <h1>Piani semplici, senza sorprese</h1>
        <p class="lead">Prezzi IVA esclusa. Disdici quando vuoi. Parti gratis e cresci quando sei pronto.</p>
        <div class="interval-toggle">
          <button type="button" [class.active]="interval==='month'" (click)="interval='month'">Mensile</button>
          <button type="button" [class.active]="interval==='year'" (click)="interval='year'">
            Annuale <span class="save-pill" *ngIf="interval==='year'">Risparmi</span>
          </button>
        </div>
      </div>
    </section>

    <div class="container plans-wrap">
      <ins-spinner *ngIf="!plans.length"></ins-spinner>
      <div class="row g-3 g-xl-4">
        <div class="col-md-6 col-xl-3" *ngFor="let p of plans; let i = index" insReveal="up" [revealDelay]="i * 80">
          <div class="plan" [class.hl]="!!p.highlight_label">
            <div class="card-body">
              <div class="d-flex justify-content-between align-items-start gap-2 mb-1">
                <h2 class="plan-name">{{ p.name }}</h2>
                <span *ngIf="p.highlight_label" class="plan-badge">{{ p.highlight_label }}</span>
              </div>
              <div class="price">{{ price(p) | euro:2 }}<span class="unit">/{{ interval === 'year' ? 'anno' : 'mese' }}</span></div>
              <div class="trial" *ngIf="p.trial_days"><lucide-icon name="badge-check" [size]="14"></lucide-icon> {{ p.trial_days }} giorni di prova</div>
              <ul class="feat-list">
                <li *ngFor="let f of p._vis">
                  <span class="ic" [class.on]="on(f)" [class.off]="!on(f)">
                    <lucide-icon [name]="on(f) ? 'check' : 'x'" [size]="13"></lucide-icon>
                  </span>
                  <span>{{ label(f) }}</span>
                </li>
              </ul>
              <a routerLink="/registrati" class="btn w-100" [class.btn-accent]="p.highlight_label" [class.btn-outline-primary]="!p.highlight_label">
                {{ p.code === 'FREE' ? 'Inizia gratis' : 'Scegli ' + p.name }}
              </a>
            </div>
          </div>
        </div>
      </div>
      <p class="pricing-note">Hai gia' un account? <a routerLink="/accedi">Accedi</a> e aggiorna il piano dall'area riservata.</p>
    </div>
  </div>`,
})
export class PricingComponent implements OnInit {
  plans: any[] = []; interval: 'month' | 'year' = 'month';
  constructor(private api: ApiService, private seo: SeoService) {}
  ngOnInit() {
    this.seo.set({ title: 'Piani e prezzi', path: '/prezzi', description: 'Free, Business, Premium e Pro: scegli il piano per la tua attivita\'.' });
    this.api.get<any[]>('/subscription/plans').subscribe(p => this.plans = p.map((x: any) => ({ ...x, _vis: this.visible(x) })));
  }
  price(p: any) { return p.prices.find((x: any) => x.interval === this.interval)?.amount_cents ?? 0; }
  visible(p: any) { return p.features.filter((f: any) => f.type !== 'enum' || f.value); }
  on(f: any) { return f.type === 'boolean' ? f.value : f.type === 'limit' ? f.value !== 0 : f.value && f.value !== 'none'; }
  label(f: any) {
    if (f.type === 'limit') { return f.name + ': ' + ((f.value === 0 || f.value === -1) ? 'illimitati' : f.value); }
    if (f.type === 'enum') { return f.name + ': ' + f.value; }
    return f.name;
  }
}
