import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService } from '../../core/api.service';
import { SeoService } from '../../core/seo.service';
import { SiteSettings } from '../../core/site-settings.service';

/** Elenco categorie — layout ricostruito osservando :5173 (senza codice sorgente). */
@Component({
  selector: 'ins-categories', standalone: true, imports: [...COMMON, ...SHARED, FormsModule],
  styles: [`
    .catalog-hero {
      background: var(--brand-night, var(--ins-night));
      color: #fff; position: relative; overflow: hidden;
      border-radius: 0 0 28px 28px; padding: 2.75rem 0 3.5rem;
    }
    .catalog-hero::before {
      content: ''; position: absolute; right: -80px; top: -80px;
      width: 300px; height: 300px; border-radius: 50%;
      background: radial-gradient(circle, rgba(255,106,61,.4), transparent 70%);
      pointer-events: none;
    }
    .catalog-hero::after {
      content: ''; position: absolute; left: -60px; bottom: -90px;
      width: 260px; height: 260px; border-radius: 50%;
      background: radial-gradient(circle, rgba(45,70,230,.4), transparent 70%);
      pointer-events: none;
    }
    .catalog-hero .inner { position: relative; z-index: 1; }
    .catalog-hero .eyebrow {
      display: inline-block; font-size: .72rem; font-weight: 700;
      letter-spacing: .12em; text-transform: uppercase;
      color: #fbbf24; margin-bottom: .65rem;
    }
    .catalog-hero h1 {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-weight: 800; letter-spacing: -.02em;
    }
    .catalog-search {
      margin-top: 1.35rem; max-width: 28rem;
      display: flex; align-items: center; gap: .65rem;
      background: rgba(255,255,255,.12); border: 1px solid rgba(255,255,255,.18);
      border-radius: 999px; padding: .55rem 1rem; backdrop-filter: blur(8px);
    }
    .catalog-search input {
      flex: 1; border: 0; outline: 0; background: transparent; color: #fff;
      font-size: .95rem;
    }
    .catalog-search input::placeholder { color: rgba(255,255,255,.55); }
    .catalog-wrap { margin-top: -1.5rem; position: relative; z-index: 2; padding-bottom: 3rem; }
    .catalog-meta {
      display: flex; flex-wrap: wrap; gap: .5rem 1rem; align-items: center;
      margin-bottom: 1.1rem; color: #64748B; font-size: .88rem;
    }
    .cat-block {
      background: #fff; border: 1px solid var(--ins-line);
      border-radius: 1.15rem; overflow: hidden;
      height: 100%; box-shadow: 0 10px 28px rgba(15,23,42,.05);
      transition: transform .15s ease, box-shadow .15s ease;
      display: flex; flex-direction: column;
    }
    .cat-block:hover { transform: translateY(-4px); box-shadow: 0 16px 36px rgba(15,23,42,.1); }
    .cat-block .thumb {
      position: relative; aspect-ratio: 16/9;
      background: linear-gradient(135deg, #1E1B4B, #2D46E6);
      overflow: hidden;
    }
    .cat-block .thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .cat-block .thumb .ic-fallback {
      position: absolute; inset: 0; display: grid; place-items: center; color: rgba(255,255,255,.9);
    }
    .cat-block .pad { padding: 1.15rem 1.35rem 1.35rem; display: flex; flex-direction: column; flex: 1; }
    .cat-block .ic {
      width: 48px; height: 48px; border-radius: 14px;
      display: grid; place-items: center;
      background: color-mix(in srgb, var(--ins-blue) 12%, #fff);
      color: var(--ins-blue); margin-bottom: .85rem;
    }
    .cat-block h2 {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-size: 1.15rem; font-weight: 800; margin: 0 0 .25rem;
    }
    .cat-block .count { font-size: .82rem; color: var(--ins-muted); margin-bottom: .55rem; }
    .cat-block .desc {
      font-size: .9rem; color: #475569; margin-bottom: .85rem;
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
      text-align: justify; text-justify: inter-word;
    }
    .cat-block .subs { display: flex; flex-wrap: wrap; gap: .4rem; margin-bottom: 1rem; }
    .cat-block .subs a {
      font-size: .78rem; padding: .28rem .65rem; border-radius: 999px;
      background: #f1f5f9; color: #334155; text-decoration: none;
    }
    .cat-block .subs a:hover { background: color-mix(in srgb, var(--ins-blue) 14%, #fff); color: var(--ins-blue); }
    .cat-block .explore {
      margin-top: auto; font-weight: 700; font-size: .9rem;
      color: var(--ins-blue); text-decoration: none;
    }
    .cat-block .explore:hover { color: var(--ins-coral); }
  `],
  template: `
  <section class="catalog-hero">
    <div class="container inner">
      <ins-breadcrumb current="Categorie" [onDark]="true"></ins-breadcrumb>
      <div class="eyebrow">Indice directory</div>
      <h1 class="mb-2">Tutte le categorie</h1>
      <p class="opacity-75 mb-0" style="max-width:36rem">Una mappa chiara dei settori: apri una categoria, filtra le sottocategorie e trova l'attivita' giusta.</p>
      <label class="catalog-search" aria-label="Filtra categorie">
        <lucide-icon name="search" [size]="18" class="opacity-75"></lucide-icon>
        <input type="search" [(ngModel)]="q" name="q" placeholder="Cerca una categoria o sottocategoria…">
      </label>
    </div>
  </section>

  <div class="container catalog-wrap">
    <ins-spinner *ngIf="!cats.length"></ins-spinner>
    <ng-container *ngIf="cats.length">
      <div class="catalog-meta">
        <span>{{ filtered.length }} categor{{ filtered.length === 1 ? 'ia' : 'ie' }}</span>
        <span *ngIf="q.trim()">per “{{ q.trim() }}”</span>
        <button type="button" class="btn btn-link btn-sm p-0" *ngIf="q.trim()" (click)="q=''">Azzera filtro</button>
      </div>
      <div class="row g-3 g-lg-4" *ngIf="filtered.length; else noCats">
        <div class="col-md-6 col-xl-4" *ngFor="let c of filtered; let i = index" insReveal="up" [revealDelay]="(i % 6) * 60">
          <div class="cat-block">
            <a class="thumb" [routerLink]="['/categorie', c.slug]" [attr.aria-label]="c.name">
              <img *ngIf="c.image_url" [src]="c.image_url" [alt]="c.name" loading="lazy">
              <span class="ic-fallback" *ngIf="!c.image_url"><lucide-icon [name]="c.icon || 'store'" [size]="36"></lucide-icon></span>
            </a>
            <div class="pad">
              <div class="ic" *ngIf="!c.image_url"><lucide-icon [name]="c.icon || 'store'" [size]="22"></lucide-icon></div>
              <h2><a [routerLink]="['/categorie', c.slug]" class="text-reset text-decoration-none">{{ c.name }}</a></h2>
              <div class="count">{{ totalOf(c) }} attivita'</div>
              <p class="desc" *ngIf="c.description">{{ c.description }}</p>
              <div class="subs" *ngIf="c.children?.length">
                <a *ngFor="let s of topChildren(c)" [routerLink]="['/categorie', s.slug]">{{ s.name }}</a>
              </div>
              <a class="explore" [routerLink]="['/categorie', c.slug]">Esplora {{ c.name }} →</a>
            </div>
          </div>
        </div>
      </div>
      <ng-template #noCats>
        <ins-empty icon="search" title="Nessuna categoria trovata" text="Prova con un altro termine o azzera il filtro."></ins-empty>
      </ng-template>
    </ng-container>
  </div>`,
})
export class CategoriesComponent implements OnInit {
  cats: any[] = [];
  q = '';
  constructor(private api: ApiService, private seo: SeoService) {}
  get filtered(): any[] {
    const term = this.q.trim().toLowerCase();
    if (!term) { return this.cats; }
    return this.cats.filter(c => {
      const inName = (c.name || '').toLowerCase().includes(term);
      const inDesc = (c.description || '').toLowerCase().includes(term);
      const inKids = (c.children || []).some((s: any) => (s.name || '').toLowerCase().includes(term));
      return inName || inDesc || inKids;
    });
  }
  ngOnInit() {
    this.seo.set({ title: "Categorie di attivita'", path: '/categorie', description: "Esplora tutte le categorie di attivita' locali su BizWeek." });
    this.api.get<any[]>('/public/categories').subscribe(c => this.cats = c);
  }
  totalOf(c: any): number {
    const own = c.businesses_count || 0;
    const kids = (c.children || []).reduce((a: number, s: any) => a + (s.businesses_count || 0), 0);
    return own || kids;
  }
  topChildren(c: any): any[] {
    return (c.children || []).slice(0, 6);
  }
}

/** Pagina categoria con le attivita' (ricerca filtrata). */
@Component({
  selector: 'ins-category', standalone: true, imports: [...COMMON, ...SHARED],
  styles: [`
    .cat-hero {
      background: var(--brand-night, var(--ins-night));
      color: #fff; border-radius: 0 0 24px 24px; padding: 2rem 0 2.5rem;
      position: relative; overflow: hidden;
    }
    .cat-hero::before {
      content: ''; position: absolute; right: -60px; top: -60px;
      width: 220px; height: 220px; border-radius: 50%;
      background: radial-gradient(circle, rgba(255,106,61,.35), transparent 70%);
    }
    .cat-hero h1 {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-weight: 800; letter-spacing: -.02em;
    }
    .cat-body { margin-top: -1.25rem; position: relative; z-index: 2; padding-bottom: 3rem; }
    .subs a {
      font-size: .8rem; padding: .35rem .75rem; border-radius: 999px;
      background: #fff; border: 1px solid var(--ins-line); color: #334155; text-decoration: none;
      box-shadow: 0 4px 12px rgba(15,23,42,.04);
    }
    .subs a:hover { border-color: var(--ins-blue); color: var(--ins-blue); }
  `],
  template: `
  <ng-container *ngIf="cat">
    <section class="cat-hero">
      <div class="container">
        <ins-breadcrumb [items]="crumbs" [onDark]="true"></ins-breadcrumb>
        <h1 class="mt-2 mb-2">{{ cat.category.name }}</h1>
        <p class="opacity-75 mb-0" *ngIf="cat.category.description">{{ cat.category.description }}</p>
      </div>
    </section>
    <div class="container cat-body">
      <div class="subs d-flex flex-wrap gap-2 mb-4" *ngIf="cat.children?.length">
        <a *ngFor="let s of cat.children" [routerLink]="['/categorie', s.slug]">{{ s.name }}</a>
      </div>
      <div class="row g-3"><div class="col-sm-6 col-lg-4 col-xl-3" *ngFor="let b of items"><ins-business-card [b]="b"></ins-business-card></div></div>
      <ins-empty *ngIf="loaded && !items.length" title="Nessuna attivita' in questa categoria" text="Sei il primo? Aggiungi la tua attivita' gratis."><a routerLink="/registrati" class="btn btn-accent mt-3">Aggiungi attivita'</a></ins-empty>
      <ins-pager [meta]="meta" (go)="load($event)"></ins-pager>
    </div>
  </ng-container>
  <div class="container py-5" *ngIf="missing"><ins-empty title="Categoria non trovata"></ins-empty></div>`,
})
export class CategoryComponent implements OnInit {
  cat: any; items: any[] = []; meta: any; loaded = false; missing = false; slug = '';
  constructor(private api: ApiService, private route: ActivatedRoute, private seo: SeoService) {}
  get crumbs() {
    const list: { label: string; link?: string | any[] }[] = [{ label: 'Categorie', link: '/categorie' }];
    if (this.cat?.parent) { list.push({ label: this.cat.parent.name, link: ['/categorie', this.cat.parent.slug] }); }
    if (this.cat?.category) { list.push({ label: this.cat.category.name }); }
    return list;
  }
  ngOnInit() {
    this.route.paramMap.subscribe(p => {
      this.slug = p.get('slug')!;
      this.loaded = false; this.missing = false; this.cat = null; this.items = [];
      this.api.get<any>('/public/categories/' + this.slug).subscribe({
        next: c => { this.cat = c; this.seo.set({ title: c.category.seo_title || c.category.name + ' in Italia', description: c.category.seo_description || c.category.description, path: '/categorie/' + this.slug }); this.load(1); },
        error: () => { this.missing = true; this.seo.status(404); this.seo.set({ title: 'Categoria non trovata', noindex: true }); },
      });
    });
  }
  load(page: number) { this.api.page<any>('/public/search', { category: this.slug, page, per_page: 24 }).subscribe(r => { this.items = r.items; this.meta = r.meta; this.loaded = true; }); }
}

/** Landing SEO "categoria a citta'" (es. /ristoranti/catania). */
@Component({
  selector: 'ins-landing', standalone: true, imports: [...COMMON, ...SHARED],
  template: `
  <div class="container py-4" *ngIf="d">
    <nav class="fs-7 mb-2"><a routerLink="/">Home</a> / <a [routerLink]="['/categorie', d.category.slug]">{{ d.category.name }}</a> / {{ d.place.name }}</nav>
    <h1 class="page-title">{{ d.title }}</h1>
    <p class="text-muted">{{ d.seo_description }}</p>
    <div class="row g-3"><div class="col-sm-6 col-lg-4 col-xl-3" *ngFor="let b of d.results"><ins-business-card [b]="b"></ins-business-card></div></div>
    <ins-empty *ngIf="!d.results.length" title="Nessuna attivita' trovata in questa zona"></ins-empty>
  </div>
  <div class="container py-5" *ngIf="missing"><ins-empty title="Pagina non trovata"></ins-empty></div>`,
})
export class LandingComponent implements OnInit {
  d: any; missing = false;
  constructor(private api: ApiService, private route: ActivatedRoute, private seo: SeoService) {}
  ngOnInit() {
    this.route.paramMap.subscribe(p => {
      const c = p.get('category'), l = p.get('place');
      this.api.get<any>(`/public/landing/${c}/${l}`).subscribe({
        next: d => { this.d = d; this.seo.set({ title: d.title, description: d.seo_description, path: `/${c}/${l}`, noindex: !d.results.length }); },
        error: () => { this.missing = true; this.seo.status(404); this.seo.set({ title: 'Pagina non trovata', noindex: true }); },
      });
    });
  }
}

/** Pagine CMS (FAQ accordion, Chi siamo e generiche) con hero brand. */
@Component({
  selector: 'ins-cms', standalone: true, imports: [...COMMON, ...SHARED],
  styles: [`
    .cms-hero {
      background: var(--brand-night, var(--ins-night));
      color: #fff; position: relative; overflow: hidden;
      border-radius: 0 0 28px 28px; padding: 2.6rem 0 3.1rem;
    }
    .cms-hero::before {
      content: ''; position: absolute; right: -80px; top: -80px;
      width: 280px; height: 280px; border-radius: 50%;
      background: radial-gradient(circle, rgba(255,106,61,.4), transparent 70%);
    }
    .cms-hero::after {
      content: ''; position: absolute; left: -50px; bottom: -90px;
      width: 240px; height: 240px; border-radius: 50%;
      background: radial-gradient(circle, rgba(45,70,230,.38), transparent 70%);
    }
    .cms-hero .inner { position: relative; z-index: 1; }
    .cms-hero .eyebrow {
      display: inline-block; font-size: .72rem; font-weight: 700;
      letter-spacing: .12em; text-transform: uppercase; color: #fbbf24; margin-bottom: .6rem;
    }
    .cms-hero h1 {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-weight: 800; letter-spacing: -.02em;
    }
    .cms-body { margin-top: -1.35rem; position: relative; z-index: 2; padding-bottom: 3.5rem; }
    .cms-panel {
      background: #fff; border: 1px solid #E2E8F0; border-radius: 1.25rem;
      box-shadow: 0 14px 40px rgba(15,23,42,.07); padding: 1.5rem 1.4rem 1.6rem;
    }
    .cms-panel.prose :is(h2,h3) {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-weight: 800; letter-spacing: -.01em; margin-top: 1.5rem; margin-bottom: .55rem;
      color: var(--brand-night, #0E1A33);
    }
    .cms-panel.prose :is(h2,h3):first-child { margin-top: 0; }
    .cms-panel.prose p { color: #475569; line-height: 1.65; margin-bottom: .9rem; text-align: justify; text-justify: inter-word; }
    .cms-panel.prose ul { padding-left: 1.1rem; color: #475569; }
    .faq-item {
      border: 1px solid #E2E8F0; border-radius: 1rem; background: #fff;
      margin-bottom: .75rem; overflow: hidden;
      box-shadow: 0 6px 18px rgba(15,23,42,.04);
    }
    .faq-item button {
      width: 100%; text-align: left; background: transparent; border: 0;
      padding: 1rem 1.15rem; display: flex; align-items: center; justify-content: space-between; gap: 1rem;
      font-family: 'Plus Jakarta Sans', Inter, sans-serif; font-weight: 750; font-size: 1rem;
      color: var(--brand-night, #0E1A33); cursor: pointer;
    }
    .faq-item button:hover { background: #F8FAFC; }
    .faq-item .ans {
      padding: 0 1.15rem 1.05rem; color: #475569; line-height: 1.6; font-size: .95rem;
    }
    .faq-item .chev { transition: transform .15s ease; color: #64748B; flex-shrink: 0; }
    .faq-item.open .chev { transform: rotate(180deg); color: var(--ins-blue); }
    .about-grid { display: grid; gap: 1rem; }
    @media (min-width: 768px) { .about-grid { grid-template-columns: 1fr 1fr; } }
    .about-card {
      border: 1px solid #E2E8F0; border-radius: 1.15rem; padding: 1.25rem 1.3rem;
      background: linear-gradient(180deg, #fff, #F8FAFC);
      height: 100%;
    }
    .about-card .ic {
      width: 44px; height: 44px; border-radius: 12px; display: grid; place-items: center;
      background: color-mix(in srgb, var(--ins-blue) 12%, #fff); color: var(--ins-blue); margin-bottom: .75rem;
    }
    .about-card h2 {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-size: 1.1rem; font-weight: 800; margin-bottom: .45rem;
    }
    .about-card p { color: #475569; margin: 0; line-height: 1.55; font-size: .95rem; }
    .cms-cta {
      margin-top: 1.25rem; padding: 1.15rem 1.25rem; border-radius: 1.1rem;
      background: var(--brand-night, #0E1A33); color: #fff;
      display: flex; flex-wrap: wrap; gap: .85rem; align-items: center; justify-content: space-between;
    }
    .cms-cta p { margin: 0; opacity: .85; font-size: .92rem; }
    .company-card {
      margin-top: 1.15rem; border: 1px solid #E2E8F0; border-radius: 1.15rem;
      background: #fff; padding: 1.15rem 1.25rem;
      box-shadow: 0 10px 28px rgba(15,23,42,.05);
    }
    .company-card .label {
      font-size: .72rem; font-weight: 700; letter-spacing: .1em; text-transform: uppercase;
      color: #64748B; margin-bottom: .35rem;
    }
    .company-card h3 {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-size: 1.05rem; font-weight: 800; margin: 0 0 .45rem;
      color: var(--brand-night, #0E1A33);
    }
    .company-card ul { list-style: none; padding: 0; margin: 0; color: #475569; font-size: .92rem; }
    .company-card li { padding: .15rem 0; }
  `],
  template: `
  <ng-container *ngIf="p">
    <section class="cms-hero">
      <div class="container inner">
        <ins-breadcrumb [current]="p.title" [onDark]="true"></ins-breadcrumb>
        <div class="eyebrow">{{ eyebrow }}</div>
        <h1 class="mb-2">{{ p.title }}</h1>
        <p class="opacity-75 mb-0" style="max-width:36rem">{{ lead }}</p>
      </div>
    </section>

    <div class="container cms-body" style="max-width:860px">
      <!-- FAQ accordion -->
      <ng-container *ngIf="isFaq && faqItems.length">
        <div class="faq-item" *ngFor="let item of faqItems; let i = index" [class.open]="openFaq === i">
          <button type="button" (click)="toggleFaq(i)" [attr.aria-expanded]="openFaq === i">
            <span>{{ item.q }}</span>
            <lucide-icon name="chevron-down" class="chev" [size]="18"></lucide-icon>
          </button>
          <div class="ans" *ngIf="openFaq === i">{{ item.a }}</div>
        </div>
        <div class="cms-cta">
          <p>Non hai trovato la risposta? Scrivici o consulta i piani.</p>
          <div class="d-flex flex-wrap gap-2">
            <a routerLink="/prezzi" class="btn btn-warning fw-bold">Vedi i piani</a>
            <a routerLink="/registrati" class="btn btn-outline-light">Inizia gratis</a>
          </div>
        </div>
      </ng-container>

      <!-- Chi siamo cards -->
      <ng-container *ngIf="isAbout && aboutBlocks.length">
        <div class="about-grid mb-3">
          <div class="about-card" *ngFor="let b of aboutBlocks; let i = index">
            <div class="ic"><lucide-icon [name]="i === 0 ? 'heart-handshake' : 'sparkles'" [size]="20"></lucide-icon></div>
            <h2>{{ b.title }}</h2>
            <p>{{ b.text }}</p>
          </div>
        </div>
        <div class="company-card" *ngIf="company as co">
          <div class="label">Dati dal pannello</div>
          <h3>{{ co.name }}</h3>
          <ul><li *ngFor="let line of co.lines">{{ line }}</li></ul>
        </div>
        <div class="cms-cta">
          <p>Vuoi mettere in vetrina la tua attivita'?</p>
          <div class="d-flex flex-wrap gap-2">
            <a routerLink="/registrati" class="btn btn-warning fw-bold">Registrati gratis</a>
            <a routerLink="/categorie" class="btn btn-outline-light">Esplora categorie</a>
          </div>
        </div>
      </ng-container>

      <!-- Generic CMS prose (privacy, cookie, termini, ...) -->
      <ng-container *ngIf="!isFaq && !isAbout">
        <div class="cms-panel prose" [innerHTML]="html"></div>
        <div class="company-card" *ngIf="isLegal && company as co">
          <div class="label">Titolare / gestore (da Impostazioni)</div>
          <h3>{{ co.name }}</h3>
          <ul><li *ngFor="let line of co.lines">{{ line }}</li></ul>
        </div>
      </ng-container>
    </div>
  </ng-container>
  <div class="container py-5" *ngIf="missing"><ins-empty title="Pagina non trovata"></ins-empty></div>`,
})
export class CmsComponent implements OnInit {
  p: any; html: SafeHtml = ''; missing = false; slug = '';
  openFaq = 0;
  faqItems: { q: string; a: string }[] = [];
  aboutBlocks: { title: string; text: string }[] = [];
  company: { name: string; lines: string[] } | null = null;

  constructor(private api: ApiService, private route: ActivatedRoute, private seo: SeoService, private san: DomSanitizer, private settings: SiteSettings) {}

  get isFaq() { return this.slug === 'faq'; }
  get isAbout() { return this.slug === 'chi-siamo'; }
  get isLegal() {
    return ['privacy-policy', 'cookie-policy', 'termini-e-condizioni', 'note-legali'].includes(this.slug);
  }
  get eyebrow() {
    if (this.isFaq) { return 'Supporto'; }
    if (this.isAbout) { return 'La piattaforma'; }
    if (this.isLegal) { return 'Documenti legali'; }
    return 'Informazioni';
  }
  get lead() {
    if (this.p?.seo_description) { return this.p.seo_description; }
    if (this.isFaq) { return 'Risposte alle domande piu\' comuni su account, piani e gestione della scheda.'; }
    if (this.isAbout) { return 'Aiutiamo le attivita\' locali a farsi trovare online, con strumenti chiari per i titolari.'; }
    return '';
  }

  ngOnInit() {
    this.refreshCompany();
    this.settings.changes$.subscribe(() => this.refreshCompany());
    this.route.paramMap.subscribe(() => this.load());
    this.route.data.subscribe(() => this.load());
  }

  private refreshCompany() {
    this.company = this.settings.companyCard();
  }

  private load() {
    const fromParam = this.route.snapshot.paramMap.get('slug');
    const fromData = this.route.snapshot.data?.['slug'] as string | undefined;
    const next = fromParam || fromData || '';
    if (!next || (next === this.slug && this.p)) { return; }
    this.slug = next;
    this.missing = false; this.p = null; this.faqItems = []; this.aboutBlocks = []; this.openFaq = 0;
    this.refreshCompany();
    const short: Record<string, string> = {
      'chi-siamo': '/chi-siamo',
      'faq': '/faq',
      'privacy-policy': '/privacy',
      'cookie-policy': '/cookie',
      'termini-e-condizioni': '/termini',
    };
    const path = short[this.slug] || ('/pagine/' + this.slug);
    this.api.get<any>('/public/pages/' + this.slug).subscribe({
      next: p => {
        this.p = p;
        this.html = this.san.sanitize(1, this.render(p.content)) || '';
        this.faqItems = this.extractFaq(p.content);
        this.aboutBlocks = this.extractAbout(p.content);
        this.seo.set({ title: p.seo_title || p.title, description: p.seo_description || this.lead, path });
      },
      error: () => { this.missing = true; this.seo.status(404); },
    });
  }

  toggleFaq(i: number) { this.openFaq = this.openFaq === i ? -1 : i; }

  private textOf(n: any): string {
    if (!n) { return ''; }
    if (n.type === 'text') { return n.text || ''; }
    return (n.content || []).map((c: any) => this.textOf(c)).join('');
  }

  private extractFaq(doc: any): { q: string; a: string }[] {
    const nodes = doc?.content || [];
    const items: { q: string; a: string }[] = [];
    let cur: { q: string; a: string } | null = null;
    for (const n of nodes) {
      if (n.type === 'heading') {
        if (cur) { items.push(cur); }
        cur = { q: this.textOf(n).trim(), a: '' };
      } else if (cur && (n.type === 'paragraph' || n.type === 'bulletList')) {
        const t = this.textOf(n).trim();
        cur.a = cur.a ? cur.a + ' ' + t : t;
      }
    }
    if (cur) { items.push(cur); }
    return items.filter(x => x.q);
  }

  private extractAbout(doc: any): { title: string; text: string }[] {
    return this.extractFaq(doc).map(x => ({ title: x.q, text: x.a }));
  }

  private esc(s: string) { return (s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as any)[c]); }
  render(n: any): string {
    if (!n) { return ''; }
    if (n.type === 'text') { let t = this.esc(n.text); (n.marks || []).forEach((m: any) => t = m.type === 'bold' ? `<strong>${t}</strong>` : m.type === 'italic' ? `<em>${t}</em>` : t); return t; }
    const inner = (n.content || []).map((c: any) => this.render(c)).join('');
    switch (n.type) {
      case 'paragraph': return `<p>${inner}</p>`;
      case 'heading': return `<h${n.attrs?.level || 2}>${inner}</h${n.attrs?.level || 2}>`;
      case 'bulletList': return `<ul>${inner}</ul>`;
      case 'listItem': return `<li>${inner}</li>`;
      default: return inner;
    }
  }
}

@Component({
  selector: 'ins-not-found', standalone: true, imports: [...COMMON, ...SHARED],
  template: `<div class="container py-5"><ins-empty icon="circle-alert" title="Pagina non trovata" text="L'indirizzo potrebbe essere errato o la pagina non esiste piu'."><a routerLink="/" class="btn btn-primary mt-3">Torna alla home</a></ins-empty></div>`,
})
export class NotFoundComponent { constructor(seo: SeoService) { seo.status(404); seo.set({ title: 'Pagina non trovata', noindex: true }); } }
