import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService } from '../../core/api.service';
import { SeoService } from '../../core/seo.service';
import { SiteSettings } from '../../core/site-settings.service';

/** Directory /attivita — layout ricco ispirato a elencomenu (tema chiaro BizWeek). */
@Component({
  selector: 'ins-listings', standalone: true, imports: [...COMMON, ...SHARED, FormsModule],
  styles: [`
    .page {
      background:
        radial-gradient(ellipse 70% 45% at 0% -10%, rgba(45,70,230,.10), transparent 55%),
        radial-gradient(ellipse 50% 40% at 100% 0%, rgba(255,106,61,.10), transparent 50%),
        #F8FAFC;
      min-height: 70vh;
    }
    .page-hero {
      position: relative; overflow: hidden; color: #fff;
      background: linear-gradient(145deg, #0E1A33 0%, #152447 48%, #1e3a8a 100%);
      border-radius: 0 0 2rem 2rem;
      padding: clamp(1.6rem, 3.5vw, 2.6rem) 0 clamp(3.2rem, 6vw, 4.4rem);
    }
    .page-hero::before {
      content: ''; position: absolute; right: -80px; top: -90px;
      width: 280px; height: 280px; border-radius: 50%;
      background: radial-gradient(circle, rgba(255,106,61,.42), transparent 70%);
      pointer-events: none;
    }
    .page-hero::after {
      content: ''; position: absolute; left: -60px; bottom: -100px;
      width: 240px; height: 240px; border-radius: 50%;
      background: radial-gradient(circle, rgba(45,70,230,.45), transparent 70%);
      pointer-events: none;
    }
    .page-hero .inner { position: relative; z-index: 1; max-width: 46rem; }
    .eyebrow {
      display: inline-flex; align-items: center; gap: .4rem;
      margin-bottom: .85rem; padding: .3rem .8rem;
      border: 1px solid rgba(255,106,61,.45); border-radius: 999px;
      color: #FFB089; font-size: .72rem; font-weight: 800; letter-spacing: .14em; text-transform: uppercase;
    }
    .page-hero h1 {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-weight: 800; letter-spacing: -.03em;
      font-size: clamp(1.85rem, 3.4vw, 2.65rem); margin: 0; line-height: 1.1;
    }
    .page-hero .lead {
      margin: .85rem 0 0; color: rgba(255,255,255,.78); font-size: 1.02rem; line-height: 1.55; max-width: 34rem;
    }
    .listings-body {
      padding: 0 0 3.5rem; margin-top: -2.2rem; position: relative; z-index: 2;
      overflow-x: clip;
    }
    .listings-row { --bs-gutter-x: 1.25rem; --bs-gutter-y: 1.25rem; }
    @media (max-width: 991.98px) {
      .listings-row { --bs-gutter-x: 0; --bs-gutter-y: 1rem; }
    }
    .filter-aside { min-width: 0; }
    .filter-panel {
      background: linear-gradient(180deg, #fff 0%, #FCFDFE 100%);
      border: 1px solid rgba(226,232,240,.98);
      border-radius: 1.25rem;
      padding: 1.15rem 1.05rem 1.2rem;
      box-shadow: 0 14px 36px rgba(15,23,42,.07), 0 0 0 1px rgba(45,70,230,.035);
      width: 100%; max-width: 100%;
      min-width: 0;
    }
    @media (min-width: 992px) {
      .filter-panel { position: sticky; top: 6.25rem; padding: 1.25rem 1.15rem 1.3rem; }
    }
    .filter-panel h2 {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-size: 1.02rem; font-weight: 800; letter-spacing: -.01em;
      display: flex; align-items: center; gap: .55rem;
      margin: 0 0 .95rem; padding-bottom: .85rem;
      border-bottom: 1px solid #EEF2F7;
      color: var(--brand-night, #0E1A33);
    }
    .filter-panel h2 .ico {
      width: 2rem; height: 2rem; border-radius: .7rem; display: grid; place-items: center; flex-shrink: 0;
      background: linear-gradient(145deg, rgba(45,70,230,.14), rgba(255,106,61,.12));
      color: var(--brand-primary, #2D46E6);
    }
    .filter-panel .field { margin-bottom: .95rem; }
    .filter-panel .form-label {
      display: block;
      font-size: .7rem; font-weight: 800; letter-spacing: .07em; text-transform: uppercase;
      color: #64748b; margin-bottom: .4rem;
    }
    .filter-panel .form-control,
    .filter-panel .form-select {
      border-radius: .85rem; border: 1px solid #E2E8F0; font-size: .9rem;
      padding-top: .62rem; padding-bottom: .62rem; padding-right: .85rem; padding-left: .85rem;
      background: #F8FAFC; width: 100%; max-width: 100%;
      min-height: 2.65rem;
    }
    /* Non azzerare il padding-left delle input con icona */
    .filter-panel .ins-input-icon { position: relative; display: block; width: 100%; }
    .filter-panel .ins-input-icon > .ico {
      position: absolute; left: .8rem; top: 50%; transform: translateY(-50%);
      color: #94A3B8; pointer-events: none; z-index: 2;
      display: grid; place-items: center; line-height: 0;
    }
    .filter-panel .ins-input-icon .form-control {
      padding-left: 2.4rem !important;
    }
    .filter-panel .form-control:focus,
    .filter-panel .form-select:focus {
      background: #fff;
      border-color: color-mix(in srgb, var(--brand-primary, #2D46E6) 55%, #fff);
      box-shadow: 0 0 0 .2rem rgba(45,70,230,.14);
    }
    .filter-panel .checks {
      display: grid; gap: .55rem;
      padding: .7rem .75rem;
      background: #F8FAFC; border: 1px solid #EEF2F7; border-radius: .9rem;
      margin-bottom: .25rem;
    }
    .filter-panel .form-check {
      display: flex; align-items: center; gap: .55rem;
      margin: 0; min-height: 0; padding-left: 0;
    }
    .filter-panel .form-check-input {
      float: none; margin: 0; flex-shrink: 0;
      width: 1.05rem; height: 1.05rem;
      border-radius: .3rem; border-color: #CBD5E1;
      cursor: pointer;
    }
    .filter-panel .form-check-input:checked {
      background-color: var(--brand-primary, #2D46E6);
      border-color: var(--brand-primary, #2D46E6);
    }
    .filter-panel .form-check-label {
      font-size: .9rem; color: #334155; font-weight: 600; cursor: pointer; line-height: 1.25;
    }
    .range-row {
      display: flex; align-items: center; justify-content: space-between; gap: .5rem;
      margin-bottom: .45rem;
    }
    .range-val {
      font-size: .78rem; font-weight: 800; color: var(--ins-blue, #2D46E6);
      background: color-mix(in srgb, var(--ins-blue, #2D46E6) 10%, #fff);
      padding: .22rem .55rem; border-radius: 999px; white-space: nowrap;
    }
    .filter-panel .form-range {
      width: 100%; max-width: 100%; display: block;
      accent-color: var(--ins-blue, #2D46E6); margin: 0; height: 1.25rem;
    }
    .filter-actions {
      display: grid; gap: .55rem; margin-top: 1.05rem;
      padding-top: .95rem; border-top: 1px solid #EEF2F7;
    }
    .filter-actions .btn {
      border-radius: .8rem; font-weight: 700; font-size: .875rem;
      padding: .62rem .9rem; width: 100%;
      display: inline-flex; align-items: center; justify-content: center; gap: .35rem;
    }
    .btn-search {
      background: linear-gradient(135deg, #FFC93C, #FF6A3D); border: 0; color: #0E1A33;
    }
    .btn-search:hover { filter: brightness(1.03); color: #0E1A33; }
    .btn-reset {
      border: 0; background: transparent; color: #64748B; font-size: .82rem; font-weight: 650;
      padding: .35rem; text-decoration: underline; text-underline-offset: 2px;
    }
    .btn-reset:hover { color: var(--brand-primary, #2D46E6); }
    .results-toolbar {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: .85rem 1rem; margin-bottom: 1.15rem;
      background: #fff; border: 1px solid #E2E8F0; border-radius: 1.15rem;
      padding: .85rem 1.05rem; box-shadow: 0 8px 24px rgba(15,23,42,.04);
    }
    .results-toolbar .count {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-weight: 800; font-size: 1.08rem; color: var(--brand-night, #0E1A33);
    }
    .results-toolbar .count small {
      display: block; font-size: .78rem; font-weight: 600; color: #64748B; letter-spacing: 0;
    }
    .results-toolbar .sort-wrap {
      display: flex; align-items: center; gap: .5rem; font-size: .88rem; color: #64748B; font-weight: 600;
    }
    .results-toolbar .form-select {
      width: auto; min-width: 10.5rem; border-radius: .8rem; font-size: .88rem; font-weight: 600;
    }
    .listing-grid {
      display: grid; gap: 1.15rem;
      grid-template-columns: 1fr;
    }
    @media (min-width: 576px) {
      .listing-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (min-width: 1200px) {
      .listing-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    }
    .geo-msg { font-size: .8rem; color: #64748B; margin-top: .45rem; }
    .geo-msg.err { color: #DC2626; }
    .quick-cats {
      display: flex; flex-wrap: wrap; gap: .45rem; margin-top: 1.1rem;
    }
    .quick-cats a {
      text-decoration: none; color: rgba(255,255,255,.9); font-size: .78rem; font-weight: 700;
      padding: .35rem .7rem; border-radius: 999px;
      background: rgba(255,255,255,.1); border: 1px solid rgba(255,255,255,.16);
    }
    .quick-cats a:hover { background: rgba(255,255,255,.18); color: #fff; }
  `],
  template: `
  <div class="page">
  <section class="page-hero">
    <div class="container inner">
      <ins-breadcrumb current="Attivita'" [onDark]="true"></ins-breadcrumb>
      <div class="eyebrow"><lucide-icon name="sparkles" [size]="13"></lucide-icon> Directory locale</div>
      <h1>Trova attivita' vicino a te</h1>
      <p class="lead">Filtra per categoria, citta' e raggio. Apri le schede con foto, servizi, recensioni e contatti.</p>
      <div class="quick-cats" *ngIf="topCats.length">
        <a *ngFor="let c of topCats" [routerLink]="['/attivita']" [queryParams]="{category: c.slug}">{{ c.name }}</a>
      </div>
    </div>
  </section>

  <div class="container listings-body">
    <div class="row listings-row">
      <aside class="col-lg-3 filter-aside">
        <form class="filter-panel" (ngSubmit)="apply()">
          <h2><span class="ico"><lucide-icon name="sliders-horizontal" [size]="16"></lucide-icon></span> Filtri di ricerca</h2>

          <div class="field">
            <label class="form-label" for="lq">Cosa cerchi</label>
            <div class="ins-input-icon">
              <span class="ico"><lucide-icon name="search" [size]="16"></lucide-icon></span>
              <input id="lq" class="form-control" name="q" [(ngModel)]="f.q" placeholder="Digita qualsiasi cosa" autocomplete="off">
            </div>
          </div>

          <div class="field">
            <label class="form-label" for="lcat">Categoria</label>
            <select id="lcat" class="form-select" name="category" [(ngModel)]="f.category">
              <option value="">Qualsiasi categoria</option>
              <optgroup *ngFor="let c of cats" [label]="c.name">
                <option [value]="c.slug">{{ c.name }} (tutte)</option>
                <option *ngFor="let s of c.children" [value]="s.slug">{{ s.name }}</option>
              </optgroup>
            </select>
          </div>

          <div class="field">
            <label class="form-label" for="lwhere">Citta'</label>
            <div class="ins-input-icon">
              <span class="ico"><lucide-icon name="map-pin" [size]="16"></lucide-icon></span>
              <input id="lwhere" class="form-control" name="where" [(ngModel)]="f.where" placeholder="Qualsiasi citta'" autocomplete="address-level2">
            </div>
          </div>

          <div class="field">
            <div class="range-row">
              <label class="form-label mb-0" for="lradius">Raggio di ricerca</label>
              <span class="range-val">{{ f.radius_km }} km</span>
            </div>
            <input id="lradius" class="form-range" type="range" name="radius_km" [(ngModel)]="f.radius_km" min="1" max="100" step="1">
          </div>

          <div class="checks">
            <div class="form-check">
              <input class="form-check-input" type="checkbox" id="lopen" name="open_now" [(ngModel)]="f.open_now">
              <label class="form-check-label" for="lopen">Aperto ora</label>
            </div>
            <div class="form-check">
              <input class="form-check-input" type="checkbox" id="lver" name="verified" [(ngModel)]="f.verified">
              <label class="form-check-label" for="lver">Solo verificate</label>
            </div>
          </div>

          <div class="filter-actions">
            <button class="btn btn-search" type="submit">
              <lucide-icon name="search" [size]="16"></lucide-icon> Cerca
            </button>
            <button class="btn btn-outline-secondary" type="button" (click)="nearMe()" [disabled]="geoBusy">
              <lucide-icon name="map-pin" [size]="15"></lucide-icon>
              {{ geoBusy ? 'Rilevamento…' : 'Vicino a me' }}
            </button>
            <button *ngIf="hasFilters" class="btn-reset" type="button" (click)="resetFilters()">Azzera filtri</button>
          </div>
          <div class="geo-msg" [class.err]="!!geoError" *ngIf="geoMsg || geoError">{{ geoError || geoMsg }}</div>
        </form>
      </aside>

      <div class="col-lg-9">
        <div class="results-toolbar">
          <div class="count">
            {{ heading }}
            <small *ngIf="f.category || f.where || f.q">Filtri attivi sulla directory</small>
          </div>
          <div class="sort-wrap">
            <span>Ordina</span>
            <select class="form-select" name="sort" [(ngModel)]="f.sort" (ngModelChange)="apply()">
              <option value="relevance">Rilevanza</option>
              <option value="rating">Valutazione</option>
              <option value="distance" [disabled]="!hasGeo">Distanza</option>
              <option value="recent">Piu' recenti</option>
              <option value="name">Nome</option>
            </select>
          </div>
        </div>

        <ins-spinner *ngIf="loading"></ins-spinner>
        <div class="listing-grid" *ngIf="!loading && items.length">
          <div class="h-100" *ngFor="let b of items; let i = index" insReveal="up" [revealDelay]="(i % 8) * 50">
            <ins-business-card [b]="b"></ins-business-card>
          </div>
        </div>
        <ins-empty *ngIf="!loading && !items.length" icon="store" title="Nessuna attivita' trovata" text="Prova a modificare i filtri o ad allargare la zona."></ins-empty>
        <ins-pager [meta]="meta" (go)="page($event)"></ins-pager>
      </div>
    </div>
  </div>
  </div>`,
})
export class ListingsComponent implements OnInit {
  f: any = {
    q: '', where: '', category: '', sort: 'relevance',
    radius_km: 25, open_now: false, verified: false,
    lat: null as number | null, lng: null as number | null,
  };
  items: any[] = []; meta: any; loading = true; cats: any[] = []; topCats: any[] = [];
  geoBusy = false; geoMsg = ''; geoError = '';

  constructor(private api: ApiService, private route: ActivatedRoute, private router: Router, private seo: SeoService, private site: SiteSettings) {}

  get heading() {
    const t = this.meta?.pagination?.total ?? 0;
    let s = `${t} risultat${t === 1 ? 'o' : 'i'}`;
    if (this.f.q) { s += ` per "${this.f.q}"`; }
    if (this.f.where) { s += ` a ${this.f.where}`; }
    if (this.f.lat != null) { s += ' vicino a te'; }
    return s;
  }

  get hasGeo() { return this.f.lat != null && this.f.lng != null; }

  get hasFilters() {
    return !!(this.f.q || this.f.where || this.f.category || this.f.open_now || this.f.verified
      || this.f.lat != null || (this.f.radius_km && this.f.radius_km !== 25) || (this.f.sort && this.f.sort !== 'relevance'));
  }

  resetFilters() {
    this.geoMsg = ''; this.geoError = '';
    this.router.navigate(['/attivita'], {
      queryParams: { q: null, where: null, category: null, sort: null, radius_km: null, open_now: null, verified: null, lat: null, lng: null, page: null },
    });
  }

  ngOnInit() {
    this.seo.set({ title: "Trova attivita' vicino a te", path: '/attivita', description: "Sfoglia e filtra le attivita' locali su BizWeek." });
    this.api.get<any[]>('/public/categories').subscribe(c => {
      this.cats = c || [];
      this.topCats = (c || []).filter((x: any) => (x.businesses_count || 0) > 0).slice(0, 6);
    });
    this.route.queryParams.subscribe(p => {
      this.f = {
        ...this.f,
        q: p['q'] || '',
        where: p['where'] || '',
        category: p['category'] || '',
        sort: p['sort'] || 'relevance',
        radius_km: p['radius_km'] ? +p['radius_km'] : 25,
        open_now: p['open_now'] === '1' || p['open_now'] === 'true',
        verified: p['verified'] === '1' || p['verified'] === 'true',
        lat: p['lat'] != null && p['lat'] !== '' ? +p['lat'] : null,
        lng: p['lng'] != null && p['lng'] !== '' ? +p['lng'] : null,
      };
      this.load(+p['page'] || 1);
    });
  }

  load(page: number) {
    this.loading = true;
    const q: any = {
      q: this.f.q || null,
      where: this.f.where || null,
      category: this.f.category || null,
      sort: this.f.sort || 'relevance',
      radius_km: this.f.radius_km || null,
      open_now: this.f.open_now ? 1 : null,
      verified: this.f.verified ? 1 : null,
      lat: this.f.lat,
      lng: this.f.lng,
      page,
      per_page: Math.min(50, Math.max(5, +this.site.get('search.per_page', 20) || 20)),
    };
    Object.keys(q).forEach(k => (q[k] === null || q[k] === '' || q[k] === false) && delete q[k]);
    this.api.page<any>('/public/search', q).subscribe({
      next: r => { this.items = r.items; this.meta = r.meta; this.loading = false; },
      error: () => { this.items = []; this.loading = false; },
    });
  }

  apply() {
    const qp: any = {
      q: this.f.q || null,
      where: this.f.where || null,
      category: this.f.category || null,
      sort: this.f.sort || null,
      radius_km: this.f.radius_km || null,
      open_now: this.f.open_now ? 1 : null,
      verified: this.f.verified ? 1 : null,
      lat: this.f.lat,
      lng: this.f.lng,
      page: null,
    };
    Object.keys(qp).forEach(k => (qp[k] === null || qp[k] === '' || qp[k] === false) && (qp[k] = null));
    this.router.navigate(['/attivita'], { queryParams: qp });
  }

  page(n: number) {
    this.router.navigate(['/attivita'], { queryParams: { page: n }, queryParamsHandling: 'merge' });
  }

  nearMe() {
    this.geoError = ''; this.geoMsg = '';
    if (!navigator.geolocation) {
      this.geoError = 'Geolocalizzazione non disponibile su questo dispositivo.';
      return;
    }
    this.geoBusy = true;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.geoBusy = false;
        this.f.lat = +pos.coords.latitude.toFixed(6);
        this.f.lng = +pos.coords.longitude.toFixed(6);
        try { localStorage.setItem('ins_visitor_geo', JSON.stringify({ latitude: this.f.lat, longitude: this.f.lng })); } catch {}
        this.f.where = '';
        if (this.f.sort === 'relevance') { this.f.sort = 'distance'; }
        this.geoMsg = 'Posizione rilevata: mostriamo le attivita\' nel raggio selezionato.';
        this.apply();
      },
      () => {
        this.geoBusy = false;
        this.geoError = 'Impossibile ottenere la posizione. Controlla i permessi del browser.';
      },
      { enableHighAccuracy: false, timeout: 10000 },
    );
  }
}
