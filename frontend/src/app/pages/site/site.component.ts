import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin } from 'rxjs';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError, fieldErrors } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';
import { OWNER_PANEL_STYLES } from '../area/owner-panel.styles';

const FONTS = ['Inter', 'Plus Jakarta Sans', 'Manrope', 'DM Sans', 'Poppins', 'Lora', 'Playfair Display', 'Merriweather', 'Montserrat', 'Nunito', 'Cormorant Garamond', 'Space Grotesk'];
const COLOR_KEYS: [string, string][] = [['primary', 'Primario'], ['secondary', 'Secondario'], ['accent', 'Accento'], ['background', 'Sfondo'], ['surface', 'Superfici'], ['text', 'Testo'], ['muted', 'Testo secondario']];

/** Hub Site Builder: sito web dell'attivita' (non le pagine pubbliche di BizWeek). */
@Component({
  selector: 'ins-site', standalone: true, imports: [...COMMON, ...SHARED, FormsModule],
  styles: [OWNER_PANEL_STYLES, `
    .sb-hero {
      position: relative; overflow: hidden;
      border-radius: 1.35rem; padding: 1.45rem 1.55rem; color: #fff; margin-bottom: 1.1rem;
      background:
        radial-gradient(ellipse 70% 100% at 100% 0%, rgba(99,102,241,.42), transparent 55%),
        radial-gradient(ellipse 50% 80% at 0% 100%, rgba(255,106,61,.22), transparent 50%),
        linear-gradient(135deg, #0B1224, #1E1B4B 55%, #0F172A);
      box-shadow: 0 18px 40px rgba(15, 23, 42, .16);
    }
    .sb-hero .eyebrow {
      text-transform: uppercase; font-size: .7rem; font-weight: 800;
      letter-spacing: .1em; opacity: .72; margin-bottom: .35rem;
    }
    .sb-hero h1 {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-weight: 800; letter-spacing: -.03em; font-size: clamp(1.4rem, 2.2vw, 1.75rem);
      margin: 0 0 .4rem;
    }
    .sb-hero .sub { margin: 0; opacity: .84; font-size: .92rem; max-width: 40rem; }
    .sb-hero .meta { display: flex; flex-wrap: wrap; gap: .4rem; margin-top: .85rem; }
    .sb-pill {
      display: inline-flex; align-items: center; gap: .3rem;
      border-radius: 999px; padding: .28rem .7rem; font-size: .74rem; font-weight: 700;
      background: rgba(255,255,255,.12); border: 1px solid rgba(255,255,255,.16);
    }
    .sb-pill.ok { background: rgba(16,185,129,.22); border-color: rgba(16,185,129,.35); }
    .sb-pill.warn { background: rgba(245,158,11,.22); border-color: rgba(245,158,11,.35); }
    .sb-actions { display: flex; flex-wrap: wrap; gap: .5rem; }
    .sb-actions .btn-light { font-weight: 700; border-radius: .75rem; border: 0; }
    .sb-actions .btn-ghost {
      font-weight: 700; border-radius: .75rem; color: #fff;
      background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.18);
    }
    .sb-actions .btn-ghost:hover { background: rgba(255,255,255,.14); color: #fff; }

    .callout {
      border-radius: 1.1rem; padding: 1rem 1.15rem; margin-bottom: 1.1rem;
      border: 1px solid #E2E8F0;
      background: linear-gradient(120deg, rgba(45,70,230,.07), rgba(255,106,61,.05));
      display: flex; flex-wrap: wrap; gap: .75rem; align-items: center; justify-content: space-between;
    }
    .callout p { margin: 0; color: #475569; font-size: .9rem; max-width: 42rem; }
    .callout strong { color: #0F172A; }

    .nav-pills-soft { gap: .35rem; flex-wrap: wrap; border: 0; margin-bottom: 1rem; }
    .nav-pills-soft .nav-link {
      border: 0; border-radius: .75rem; font-weight: 700; font-size: .86rem;
      color: #64748B; padding: .55rem .9rem; background: transparent; text-decoration: none;
    }
    .nav-pills-soft .nav-link.active {
      background: #fff; color: var(--brand-primary, #2D46E6);
      box-shadow: 0 6px 16px rgba(15, 23, 42, .07); border: 1px solid #E2E8F0;
    }

    .tpl-card {
      border: 1px solid #E8EEF7; border-radius: 1.2rem; overflow: hidden; height: 100%;
      background: #fff; box-shadow: 0 10px 28px rgba(15,23,42,.05);
      transition: transform .18s ease, box-shadow .18s ease, border-color .18s ease;
    }
    .tpl-card:hover { transform: translateY(-3px); box-shadow: 0 16px 36px rgba(15,23,42,.1); }
    .tpl-card.picked { border-color: #818CF8; box-shadow: 0 14px 32px rgba(79,70,229,.14); }
    .tpl-swatch { height: 72px; display: flex; }
    .tpl-swatch > div { flex: 1; }
    .tpl-body { padding: 1.1rem 1.15rem 1.2rem; }
    .tpl-body h3 {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-size: 1.05rem; font-weight: 800; margin: 0 0 .35rem; color: #0F172A;
    }

    .page-row {
      display: flex; flex-wrap: wrap; gap: .85rem; align-items: center;
      padding: 1rem 1.1rem; border-bottom: 1px solid #F1F5F9;
    }
    .page-row:last-child { border-bottom: 0; }
    .page-ico {
      width: 2.5rem; height: 2.5rem; border-radius: .85rem; flex-shrink: 0;
      display: grid; place-items: center; background: #EEF2FF; color: #4F46E5;
    }
    .page-meta { flex: 1; min-width: 180px; }
    .page-meta .title { font-weight: 750; color: #0F172A; }
    .page-meta .path { font-size: .78rem; color: #64748B; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    .page-controls { display: flex; flex-wrap: wrap; gap: .45rem; align-items: center; }

    .hint-card {
      border-radius: 1.1rem; border: 1px dashed #C7D2FE; background: #F8FAFF;
      padding: 1rem 1.15rem; font-size: .88rem; color: #4338CA;
    }
  `],
  template: `
  <ins-spinner *ngIf="loading"></ins-spinner>

  <!-- Nessun sito: onboarding -->
  <ng-container *ngIf="!loading && !site">
    <div class="sb-hero">
      <div class="eyebrow">Sito della tua attivita'</div>
      <h1>Site Builder</h1>
      <p class="sub">Costruisci il sito web della tua attivita': pagine, tema, dominio e pubblicazione. Non modifica le pagine del portale BizWeek.</p>
    </div>

    <div class="callout">
      <p>
        <strong>Contenuti dalla scheda.</strong>
        Contatti, orari, servizi/prodotti e recensioni vengono presi dalla Scheda attivita'. Qui progetti layout e pagine del tuo sito.
      </p>
      <a class="btn btn-sm btn-outline-primary" routerLink="/admin/scheda">Apri scheda</a>
    </div>

    <div class="card ecard mb-3"><div class="card-body">
      <h2 class="section-title">Indirizzo del sito</h2>
      <div class="row g-3">
        <div class="col-md-7">
          <div class="input-group">
            <input class="form-control" [(ngModel)]="newSlug" placeholder="nome-attivita" [class.is-invalid]="err['slug']">
            <span class="input-group-text">.{{ baseDomain }}</span>
          </div>
          <div class="invalid-feedback d-block" *ngIf="err['slug']">{{ err['slug'] }}</div>
          <div class="form-text">Lascia vuoto per generarlo dal nome dell'attivita'. Potrai collegare un dominio tuo in seguito.</div>
        </div>
      </div>
    </div></div>

    <h2 class="section-title mb-2">Scegli un modello</h2>
    <div class="row g-3">
      <div class="col-md-6 col-xl-4" *ngFor="let t of templates">
        <div class="tpl-card" [class.picked]="pick === t.code">
          <div class="tpl-swatch"><div *ngFor="let c of t._sw" [style.background]="c"></div></div>
          <div class="tpl-body">
            <div class="d-flex justify-content-between align-items-start gap-2 mb-1">
              <h3>{{ t.name }}</h3>
              <span class="badge text-bg-warning" *ngIf="t.premium">Premium</span>
            </div>
            <p class="fs-7 text-muted mb-2">{{ t.description }}</p>
            <div class="fs-7 muted mb-3">{{ t.pages?.length }} pagine · {{ pageNames(t) }}</div>
            <button class="btn btn-sm w-100" type="button"
              [class.btn-primary]="t.available" [class.btn-outline-secondary]="!t.available"
              [disabled]="!t.available || busy" (click)="create(t.code)">
              {{ t.available ? 'Usa questo modello' : 'Richiede piano superiore' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </ng-container>

  <ng-container *ngIf="!loading && site">
    <div class="sb-hero">
      <div class="d-flex flex-wrap justify-content-between align-items-end gap-3">
        <div>
          <div class="eyebrow">Sito della tua attivita'</div>
          <h1>{{ site.name }}</h1>
          <p class="sub">Editor, tema, dominio e hosting del sito web della tua attivita'. Indipendente dalle pagine del portale BizWeek.</p>
          <div class="meta">
            <span class="sb-pill" [class.ok]="site.status === 'published'" [class.warn]="site.status !== 'published'">
              {{ site.status === 'published' ? 'Pubblicato' : 'Bozza' }}
            </span>
            <span class="sb-pill warn" *ngIf="site.has_unpublished_changes">Modifiche da pubblicare</span>
            <a class="sb-pill" [href]="site.local_url || site.public_url" target="_blank" rel="noopener" style="color:inherit;text-decoration:none">
              <lucide-icon name="external-link" [size]="12"></lucide-icon>
              {{ site.public_url || site.local_url }}
            </a>
          </div>
        </div>
        <div class="sb-actions">
          <a class="btn btn-light btn-sm" [routerLink]="['/builder', site.id, homeId]">
            <lucide-icon name="layout-template" [size]="15"></lucide-icon> Apri editor
          </a>
          <button class="btn btn-ghost btn-sm" type="button" (click)="preview()">
            <lucide-icon name="eye" [size]="15"></lucide-icon> Anteprima
          </button>
          <button class="btn btn-light btn-sm" type="button" (click)="publish()" [disabled]="busy">
            <lucide-icon name="send" [size]="15"></lucide-icon> Pubblica sito
          </button>
          <button class="btn btn-ghost btn-sm" type="button" (click)="publishFtp()" [disabled]="busy || !ftpReady" title="Carica HTML sul tuo hosting">
            <lucide-icon name="cloud-upload" [size]="15"></lucide-icon> Hosting
          </button>
          <button class="btn btn-ghost btn-sm" type="button" *ngIf="site.status === 'published'" (click)="unpublish()" [disabled]="busy">Ritira</button>
        </div>
      </div>
    </div>

    <ul class="nav nav-pills nav-pills-soft">
      <li class="nav-item" *ngFor="let t of tabs">
        <a class="nav-link" [class.active]="tab === t.k" [routerLink]="t.k === 'pagine' ? ['/admin/sito'] : ['/admin/sito', t.k]">{{ t.l }}</a>
      </li>
    </ul>

    <!-- Pagine -->
    <div *ngIf="tab === 'pagine'">
      <div class="hint-card mb-3">
        Ogni riga e' una pagina del <strong>sito della tua attivita'</strong>. "Apri editor" apre il costruttore visuale (blocchi, sezioni, layout).
      </div>

      <div class="card ecard mb-3">
        <div class="page-row" *ngFor="let p of site.pages; let i = index">
          <div class="page-ico"><lucide-icon [name]="p.page_type === 'home' ? 'home' : 'file-text'" [size]="16"></lucide-icon></div>
          <div class="page-meta">
            <input class="form-control form-control-sm mb-1" [(ngModel)]="p.title" (change)="updatePage(p, { title: p.title })" [name]="'pt'+p.id">
            <div class="d-flex flex-wrap gap-2 align-items-center">
              <span class="path">/</span>
              <input class="form-control form-control-sm" style="max-width:160px" [(ngModel)]="p.slug" (change)="updatePage(p, { slug: p.slug })" [disabled]="p.page_type === 'home'" [name]="'ps'+p.id">
              <div class="form-check form-switch m-0">
                <input type="checkbox" class="form-check-input" [id]="'mn'+p.id" [(ngModel)]="p.in_menu" (change)="updatePage(p, { in_menu: p.in_menu })" [name]="'pm'+p.id">
                <label class="form-check-label fs-7" [for]="'mn'+p.id">In menu</label>
              </div>
            </div>
          </div>
          <div class="page-controls">
            <select class="form-select form-select-sm w-auto" [(ngModel)]="p.status" (change)="updatePage(p, { status: p.status })" [name]="'pst'+p.id">
              <option value="published">Visibile</option>
              <option value="draft">Bozza</option>
              <option value="hidden">Nascosta</option>
            </select>
            <button class="btn btn-sm btn-light" type="button" (click)="move(i, -1)" [disabled]="i === 0" title="Su"><lucide-icon name="arrow-up" [size]="15"></lucide-icon></button>
            <button class="btn btn-sm btn-light" type="button" (click)="move(i, 1)" [disabled]="i === site.pages.length - 1" title="Giu"><lucide-icon name="arrow-down" [size]="15"></lucide-icon></button>
            <a class="btn btn-sm btn-primary" [routerLink]="['/builder', site.id, p.id]">
              <lucide-icon name="pencil" [size]="14"></lucide-icon> Editor
            </a>
            <button class="btn btn-sm btn-outline-secondary" type="button" (click)="seoPage = p" title="SEO"><lucide-icon name="search" [size]="15"></lucide-icon></button>
            <button class="btn btn-sm btn-outline-secondary" type="button" (click)="duplicate(p)" title="Duplica"><lucide-icon name="copy" [size]="15"></lucide-icon></button>
            <button class="btn btn-sm btn-outline-danger" type="button" (click)="removePage(p)" [disabled]="p.page_type === 'home'" title="Elimina"><lucide-icon name="trash-2" [size]="15"></lucide-icon></button>
          </div>
        </div>
      </div>

      <form class="card ecard mb-3" (ngSubmit)="addPage()"><div class="card-body row g-2 align-items-end">
        <div class="col-md-6">
          <label class="form-label">Nuova pagina del sito</label>
          <input class="form-control" name="np" [(ngModel)]="newPage" placeholder="es. Chi siamo, Menu, Contatti">
        </div>
        <div class="col-md-3">
          <button class="btn btn-outline-primary" [disabled]="!newPage || busy">
            <lucide-icon name="plus" [size]="16"></lucide-icon> Aggiungi pagina
          </button>
        </div>
        <div class="col-md-3 fs-7 muted">
          {{ site.pages.length }} / {{ (site.limits.pages_max === -1 || site.limits.pages_max === 0) ? 'illimitate' : site.limits.pages_max }} pagine del piano
        </div>
      </div></form>

      <div class="card ecard" *ngIf="seoPage"><div class="card-body row g-3">
        <div class="col-12 d-flex flex-wrap justify-content-between align-items-center gap-2">
          <h2 class="section-title mb-0">SEO pagina: {{ seoPage.title }}</h2>
          <button type="button" class="btn btn-sm btn-outline-primary" (click)="autoFillPageSeo()">
            <lucide-icon name="wand-sparkles" [size]="14"></lucide-icon> Compila automaticamente
          </button>
        </div>
        <div class="col-md-6"><label class="form-label">Titolo SEO</label><input class="form-control" maxlength="70" [(ngModel)]="seoPage.seo_title" name="seot"></div>
        <div class="col-md-6"><label class="form-label">Meta description</label><input class="form-control" maxlength="170" [(ngModel)]="seoPage.seo_description" name="seod"></div>
        <div class="col-12 form-check ms-2"><input type="checkbox" class="form-check-input" id="nix" [(ngModel)]="seoPage.noindex" name="seoni"><label for="nix" class="form-check-label">noindex</label></div>
        <div class="col-12">
          <button class="btn btn-primary btn-sm me-2" type="button" (click)="updatePage(seoPage, { seo_title: seoPage.seo_title || null, seo_description: seoPage.seo_description || null, noindex: !!seoPage.noindex }); seoPage = null">Salva SEO</button>
          <button class="btn btn-light btn-sm" type="button" (click)="seoPage = null">Chiudi</button>
        </div>
      </div></div>
    </div>

    <!-- Tema e impostazioni -->
    <div *ngIf="tab === 'tema' && theme" class="row g-3">
      <div class="col-lg-7"><div class="card ecard"><div class="card-body">
        <h2 class="section-title">Colori del sito</h2>
        <div class="row g-2 mb-3"><div class="col-6 col-md-4" *ngFor="let c of colorKeys"><label class="form-label fs-7">{{ c[1] }}</label><div class="input-group input-group-sm"><input type="color" class="form-control form-control-color" [(ngModel)]="theme.colors[c[0]]" [name]="'tc'+c[0]"><input class="form-control" [(ngModel)]="theme.colors[c[0]]" maxlength="7" [name]="'tx'+c[0]"></div></div></div>
        <h2 class="section-title">Tipografia e stile</h2>
        <div class="row g-2">
          <div class="col-md-6"><label class="form-label fs-7">Font titoli</label><select class="form-select form-select-sm" [(ngModel)]="theme.typography.headingFont" name="thf"><option *ngFor="let f of fonts">{{ f }}</option></select></div>
          <div class="col-md-6"><label class="form-label fs-7">Font testo</label><select class="form-select form-select-sm" [(ngModel)]="theme.typography.bodyFont" name="tbf"><option *ngFor="let f of fonts">{{ f }}</option></select></div>
          <div class="col-md-3"><label class="form-label fs-7">Dimensione base</label><input type="number" min="14" max="20" class="form-control form-control-sm" [(ngModel)]="theme.typography.baseSize" name="tbs"></div>
          <div class="col-md-3"><label class="form-label fs-7">Arrotondamento</label><select class="form-select form-select-sm" [(ngModel)]="theme.radius" name="tr"><option *ngFor="let r of ['none','sm','md','lg','xl','full']">{{ r }}</option></select></div>
          <div class="col-md-3"><label class="form-label fs-7">Spaziatura</label><select class="form-select form-select-sm" [(ngModel)]="theme.spacing" name="tsp"><option value="compact">Compatta</option><option value="normal">Normale</option><option value="relaxed">Ariosa</option></select></div>
          <div class="col-md-3"><label class="form-label fs-7">Pulsanti</label><select class="form-select form-select-sm" [(ngModel)]="theme.buttonStyle" name="tbtn"><option value="solid">Pieni</option><option value="outline">Bordo</option><option value="soft">Tenui</option></select></div>
          <div class="col-md-3"><label class="form-label fs-7">Modalita'</label><select class="form-select form-select-sm" [(ngModel)]="theme.mode" name="tm"><option value="light">Chiara</option><option value="dark">Scura</option></select></div>
        </div>
        <button class="btn btn-primary mt-3" type="button" (click)="saveTheme()" [disabled]="busy">Salva tema</button>
      </div></div></div>
      <div class="col-lg-5"><div class="card ecard"><div class="card-body">
        <h2 class="section-title">Impostazioni sito attivita'</h2>
        <label class="form-label fs-7">Nome del sito</label><input class="form-control form-control-sm mb-2" [(ngModel)]="site.name" name="sname">
        <label class="form-label fs-7">Lingua</label><select class="form-select form-select-sm mb-2" [(ngModel)]="settings.language" name="slang"><option value="it">Italiano</option><option value="en">English</option><option value="de">Deutsch</option><option value="fr">Francais</option><option value="es">Espanol</option></select>
        <label class="form-label fs-7">Google Analytics 4 (G-XXXX)</label><input class="form-control form-control-sm mb-2" [(ngModel)]="ga" name="sga" [class.is-invalid]="err['site_settings.analytics.ga4MeasurementId']">
        <div class="form-check form-switch"><input type="checkbox" class="form-check-input" id="cb" [(ngModel)]="settings.cookieBanner" name="scb"><label class="form-check-label" for="cb">Banner cookie</label></div>
        <div class="form-check form-switch"><input type="checkbox" class="form-check-input" id="pb" [(ngModel)]="settings.showPlatformBadge" name="spb" [disabled]="!site.limits.branding_remove"><label class="form-check-label" for="pb">Mostra badge "Realizzato con BizWeek" sul tuo sito</label></div>
        <div class="fs-7 text-muted" *ngIf="!site.limits.branding_remove">La rimozione del badge e' inclusa nel piano Pro.</div>
        <button class="btn btn-primary mt-3 me-2" type="button" (click)="saveSettings()" [disabled]="busy">Salva impostazioni</button>
        <hr>
        <h2 class="section-title">Cambia modello</h2>
        <div class="fs-7 text-muted mb-2">Sostituisce le pagine in bozza del sito attivita'. Il sito gia' pubblicato resta invariato finche' non pubblichi di nuovo.</div>
        <div class="input-group input-group-sm"><select class="form-select" [(ngModel)]="pick" name="tpick"><option *ngFor="let t of templates" [value]="t.code" [disabled]="!t.available">{{ t.name }}</option></select><button class="btn btn-outline-danger" type="button" (click)="applyTemplate()" [disabled]="!pick || busy">Applica</button></div>
        <hr><button class="btn btn-sm btn-outline-danger" type="button" (click)="destroy()">Elimina sito attivita'</button>
      </div></div></div>
    </div>

    <!-- Domini -->
    <div *ngIf="tab === 'domini'">
      <div class="card ecard mb-3"><div class="card-body">
        <h2 class="section-title">Sottodominio incluso</h2>
        <a [href]="site.subdomain_url" target="_blank" rel="noopener">{{ site.subdomain_url }}</a>
        <div class="fs-7 text-muted">Ambiente locale: <a [href]="site.local_url" target="_blank">{{ site.local_url }}</a></div>
      </div></div>
      <div class="alert alert-info" *ngIf="!site.limits.custom_domain">Il dominio personalizzato e' incluso dal piano Premium. <a routerLink="/admin/abbonamento">Vedi piani</a></div>
      <div class="card ecard" *ngIf="site.limits.custom_domain"><div class="card-body">
        <h2 class="section-title">Dominio personalizzato</h2>
        <form class="row g-2 mb-3" (ngSubmit)="addDomain()"><div class="col-md-6"><input class="form-control" name="h" [(ngModel)]="hostname" placeholder="www.miaattivita.it"></div><div class="col-md-3"><button class="btn btn-primary" [disabled]="!hostname || busy">Collega dominio</button></div></form>
        <div class="border rounded-3 p-3 mb-2" *ngFor="let d of domains">
          <div class="d-flex justify-content-between flex-wrap gap-2"><div><strong>{{ d.hostname }}</strong> <span class="badge" [ngClass]="d.status === 'active' ? 'text-bg-success' : (d.status === 'failed' ? 'text-bg-danger' : 'text-bg-warning')">{{ d.status }}</span> <span class="badge text-bg-primary" *ngIf="d.is_primary">Principale</span> <span class="fs-7 text-muted">SSL: {{ d.ssl_status }}</span></div>
            <div class="d-flex gap-1"><button class="btn btn-sm btn-outline-primary" type="button" (click)="verify(d)"><lucide-icon name="refresh-cw" [size]="14"></lucide-icon> Verifica</button><button class="btn btn-sm btn-outline-secondary" type="button" *ngIf="d.status === 'active' && !d.is_primary" (click)="primary(d)">Rendi principale</button><button class="btn btn-sm btn-outline-danger" type="button" (click)="removeDomain(d)"><lucide-icon name="trash-2" [size]="14"></lucide-icon></button></div></div>
          <div class="text-danger fs-7" *ngIf="d.failure_reason">{{ d.failure_reason }}</div>
          <div class="fs-7 mt-2" *ngIf="d.status !== 'active'"><div class="mb-1">Configura questi record DNS presso il tuo provider:</div>
            <table class="table table-sm fs-7 mb-0"><tr><th>Tipo</th><th>Nome</th><th>Valore</th></tr><tr><td>TXT</td><td><code>{{ d.instructions.txt.name }}</code></td><td><code>{{ d.instructions.txt.value }}</code></td></tr><tr><td>CNAME</td><td><code>{{ d.instructions.cname.name }}</code></td><td><code>{{ d.instructions.cname.value }}</code></td></tr></table></div>
        </div>
      </div></div>
      <div class="card ecard mt-3"><div class="card-body">
        <h2 class="section-title">Reindirizzamenti</h2>
        <form class="row g-2 mb-2" (ngSubmit)="addRedirect()"><div class="col-md-4"><input class="form-control form-control-sm" name="rf" [(ngModel)]="rd.from_path" placeholder="/vecchia-pagina"></div><div class="col-md-4"><input class="form-control form-control-sm" name="rt" [(ngModel)]="rd.to_path" placeholder="/nuova-pagina o https://..."></div><div class="col-md-2"><select class="form-select form-select-sm" name="rs" [(ngModel)]="rd.status_code"><option [ngValue]="301">301</option><option [ngValue]="302">302</option><option [ngValue]="410">410</option></select></div><div class="col-md-2"><button class="btn btn-sm btn-outline-primary w-100" [disabled]="!rd.from_path || !rd.to_path">Aggiungi</button></div></form>
        <div class="d-flex justify-content-between border-bottom py-1 fs-7" *ngFor="let r of redirects"><span><code>{{ r.from_path }}</code> → <code>{{ r.to_path }}</code> ({{ r.status_code }})</span><button class="btn btn-sm btn-link text-danger p-0" type="button" (click)="removeRedirect(r)">Elimina</button></div>
      </div></div>
    </div>

    <!-- Versioni -->
    <div *ngIf="tab === 'versioni'" class="card ecard"><div class="table-responsive"><table class="table table-owner align-middle mb-0">
      <thead><tr><th>Versione</th><th>Pubblicata il</th><th>Nota</th><th></th></tr></thead>
      <tbody><tr *ngFor="let v of versions"><td>v{{ v.version_number }} <span class="badge text-bg-success" *ngIf="v.is_live">Online</span></td><td>{{ v.published_at | date:'d MMM y, HH:mm':'':'it' }}</td><td>{{ v.note }}</td>
        <td class="text-end"><button class="btn btn-sm btn-outline-primary" type="button" *ngIf="!v.is_live" (click)="restoreVersion(v)">Ripristina e pubblica</button></td></tr></tbody></table>
      <ins-empty *ngIf="!versions.length" icon="history" title="Nessuna versione pubblicata" text="Le pubblicazioni del sito attivita' appariranno qui."></ins-empty></div></div>

    <!-- Messaggi -->
    <div *ngIf="tab === 'messaggi'">
      <div class="d-flex gap-2 mb-2"><select class="form-select w-auto" [(ngModel)]="subStatus" name="subst" (change)="loadSubs(1)"><option value="">Tutti</option><option value="new">Nuovi</option><option value="read">Letti</option><option value="archived">Archiviati</option><option value="spam">Spam</option></select></div>
      <ins-empty *ngIf="!subs.length" icon="inbox" title="Nessun messaggio" text="I messaggi inviati dal modulo contatti del sito della tua attivita' appariranno qui."></ins-empty>
      <div class="card ecard mb-2" *ngFor="let s of subs"><div class="card-body">
        <div class="d-flex justify-content-between"><div class="fs-7 text-muted">{{ s.created_at | date:'d MMM y, HH:mm':'':'it' }}<span *ngIf="s.sender_email"> &middot; {{ s.sender_email }}</span></div><span class="badge" [ngClass]="s.status === 'new' ? 'text-bg-primary' : 'text-bg-light'">{{ s.status }}</span></div>
        <dl class="row mb-2 mt-2 fs-7"><ng-container *ngFor="let f of s._entries"><dt class="col-sm-3">{{ f[0] }}</dt><dd class="col-sm-9">{{ f[1] }}</dd></ng-container></dl>
        <div class="d-flex gap-1"><button class="btn btn-sm btn-outline-secondary" type="button" *ngFor="let st of ['read','archived','spam']" (click)="setSub(s, st)" [disabled]="s.status === st">{{ subLabel(st) }}</button></div>
      </div></div>
      <ins-pager [meta]="subMeta" (go)="loadSubs($event)"></ins-pager>
    </div>

    <!-- Hosting FTP -->
    <div *ngIf="tab === 'hosting'" class="row g-3">
      <div class="col-lg-8"><div class="card ecard"><div class="card-body">
        <h2 class="section-title">Credenziali hosting FTP</h2>
        <p class="fs-7 text-muted mb-3">Pubblica una copia statica HTML del <strong>sito della tua attivita'</strong> sul tuo spazio web (FTP, FTPS o SFTP). La pubblicazione sul sottodominio BizWeek resta indipendente.</p>
        <div class="row g-2">
          <div class="col-md-8"><label class="form-label fs-7">Host</label><div class="ins-input-icon"><span class="ico"><lucide-icon name="server" [size]="16"></lucide-icon></span><input class="form-control" [(ngModel)]="ftp.host" name="fth" placeholder="ftp.tuodominio.it" [class.is-invalid]="err['host']"></div><div class="invalid-feedback d-block" *ngIf="err['host']">{{ err['host'] }}</div></div>
          <div class="col-md-4"><label class="form-label fs-7">Porta</label><div class="ins-input-icon"><span class="ico"><lucide-icon name="hash" [size]="16"></lucide-icon></span><input type="number" class="form-control" [(ngModel)]="ftp.port" name="ftp" min="1" max="65535"></div></div>
          <div class="col-md-6"><label class="form-label fs-7">Protocollo</label><div class="ins-input-icon"><span class="ico"><lucide-icon name="shield" [size]="16"></lucide-icon></span><select class="form-select" [(ngModel)]="ftp.protocol" name="ftpr" (ngModelChange)="onFtpProtocol()"><option value="ftp">FTP</option><option value="ftps">FTPS</option><option value="sftp">SFTP</option></select></div></div>
          <div class="col-md-6"><label class="form-label fs-7">Cartella remota</label><div class="ins-input-icon"><span class="ico"><lucide-icon name="folder" [size]="16"></lucide-icon></span><input class="form-control" [(ngModel)]="ftp.root_path" name="ftr" placeholder="/public_html"></div></div>
          <div class="col-md-6"><label class="form-label fs-7">Username</label><div class="ins-input-icon"><span class="ico"><lucide-icon name="user" [size]="16"></lucide-icon></span><input class="form-control" [(ngModel)]="ftp.username" name="ftu" autocomplete="off" [class.is-invalid]="err['username']"></div><div class="invalid-feedback d-block" *ngIf="err['username']">{{ err['username'] }}</div></div>
          <div class="col-md-6"><label class="form-label fs-7">Password <span class="text-muted fw-normal" *ngIf="ftp.password_set">(lascia vuoto per non cambiarla)</span></label><div class="ins-input-icon"><span class="ico"><lucide-icon name="key-round" [size]="16"></lucide-icon></span><input type="password" class="form-control" [(ngModel)]="ftp.password" name="ftpw" autocomplete="new-password" placeholder="{{ ftp.password_set ? '••••••••' : '' }}" [class.is-invalid]="err['password']"></div><div class="invalid-feedback d-block" *ngIf="err['password']">{{ err['password'] }}</div></div>
          <div class="col-12 form-check ms-2 mt-1" *ngIf="ftp.protocol !== 'sftp'"><input type="checkbox" class="form-check-input" id="ftpPassive" [(ngModel)]="ftp.passive" name="ftpa"><label class="form-check-label" for="ftpPassive">Modalita' passiva (consigliata)</label></div>
        </div>
        <div class="d-flex flex-wrap gap-2 mt-3">
          <button class="btn btn-primary" type="button" (click)="saveFtp()" [disabled]="busy"><lucide-icon name="save" [size]="16"></lucide-icon> Salva</button>
          <button class="btn btn-outline-secondary" type="button" (click)="testFtp()" [disabled]="busy || !ftp.host"><lucide-icon name="plug" [size]="16"></lucide-icon> Test connessione</button>
          <button class="btn btn-accent" type="button" (click)="publishFtp()" [disabled]="busy || !ftpReady"><lucide-icon name="cloud-upload" [size]="16"></lucide-icon> Pubblica su hosting</button>
        </div>
      </div></div></div>
      <div class="col-lg-4"><div class="card ecard"><div class="card-body">
        <h2 class="section-title">Come funziona</h2>
        <ol class="fs-7 ps-3 mb-0">
          <li class="mb-2">Inserisci le credenziali del tuo hosting (le trovi nel pannello del provider).</li>
          <li class="mb-2">Salva e prova la connessione.</li>
          <li class="mb-2">"Pubblica su hosting" genera le pagine HTML del sito attivita' e le carica nella cartella remota.</li>
          <li>La pubblicazione sul sottodominio BizWeek non viene modificata.</li>
        </ol>
        <div class="alert alert-info fs-7 mt-3 mb-0" *ngIf="!ftpReady">Configura e salva le credenziali per abilitare la pubblicazione su hosting.</div>
        <div class="alert alert-success fs-7 mt-3 mb-0" *ngIf="ftpReady">Credenziali salvate: puoi pubblicare su hosting.</div>
      </div></div></div>
    </div>
  </ng-container>`,
})
export class SiteComponent implements OnInit {
  loading = true; site: any = null; templates: any[] = []; pick = ''; newSlug = ''; err: Record<string, string> = {}; busy = false; tab = 'pagine';
  tabs = [{ k: 'pagine', l: 'Pagine' }, { k: 'tema', l: 'Tema' }, { k: 'domini', l: 'Domini' }, { k: 'hosting', l: 'Hosting FTP' }, { k: 'versioni', l: 'Versioni' }, { k: 'messaggi', l: 'Messaggi' }];
  theme: any; settings: any = {}; ga = ''; fonts = FONTS; colorKeys = COLOR_KEYS; newPage = ''; seoPage: any = null;
  domains: any[] = []; hostname = ''; redirects: any[] = []; rd: any = { from_path: '', to_path: '', status_code: 301 }; versions: any[] = [];
  subs: any[] = []; subMeta: any; subStatus = ''; baseDomain = 'insegna.site';
  ftp: any = { host: '', port: 21, username: '', password: '', root_path: '/', protocol: 'ftp', passive: true, password_set: false };
  constructor(private api: ApiService, private toast: ToastService, private route: ActivatedRoute, private router: Router) {}
  get homeId() { return this.site?.pages?.find((p: any) => p.page_type === 'home')?.id ?? this.site?.pages?.[0]?.id; }
  get ftpReady() { return !!(this.ftp?.host && this.ftp?.username && this.ftp?.password_set); }
  ngOnInit() {
    this.route.paramMap.subscribe(pm => { this.tab = pm.get('tab') || 'pagine'; if (this.site) { this.loadTab(); } });
    this.load();
  }
  swatches(t: any) { const c = t.theme?.colors || {}; return [c.primary, c.secondary, c.accent, c.background].filter(Boolean); }
  pageNames(t: any) { return (t.pages || []).map((p: any) => p.title).join(', '); }
  entries(o: any) { return Object.entries(o || {}).map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : String(v)]); }
  load() {
    forkJoin({ list: this.api.get<any[]>('/websites'), tpl: this.api.get<any[]>('/builder/templates') }).subscribe({ next: r => {
      this.templates = r.tpl.map((t: any) => ({ ...t, _sw: this.swatches(t) }));
      if (!r.list.length) { this.site = null; this.loading = false; return; }
      this.api.get<any>('/websites/' + r.list[0].id).subscribe(s => { this.setSite(s); this.loading = false; this.loadTab(); });
    }, error: e => { this.loading = false; this.toast.error(apiError(e)); } });
  }
  private setSite(s: any) {
    this.site = s; this.theme = JSON.parse(JSON.stringify(s.theme)); this.settings = { language: 'it', cookieBanner: true, showPlatformBadge: true, ...(s.site_settings || {}) };
    this.ga = s.site_settings?.analytics?.ga4MeasurementId || ''; this.pick = s.template_code || '';
    const f = s.ftp || s.site_settings?.ftp || {};
    this.ftp = {
      host: f.host || '', port: f.port || (f.protocol === 'sftp' ? 22 : 21), username: f.username || '',
      password: '', root_path: f.root_path || '/', protocol: f.protocol || 'ftp',
      passive: f.passive !== false, password_set: !!f.password_set,
    };
  }
  reloadSite() { this.api.get<any>('/websites/' + this.site.id).subscribe(s => this.setSite(s)); }
  loadTab() {
    const id = this.site.id;
    if (this.tab === 'domini') {
      if (this.site.limits.custom_domain) { this.api.get<any[]>(`/websites/${id}/domains`).subscribe(d => this.domains = d); }
      this.api.get<any[]>(`/websites/${id}/redirects`).subscribe(r => this.redirects = r);
    }
    if (this.tab === 'versioni') { this.api.get<any[]>(`/websites/${id}/versions`).subscribe(v => this.versions = v); }
    if (this.tab === 'messaggi') { this.loadSubs(1); }
  }
  private run(o: any, msg: string, after?: (r: any) => void) {
    this.busy = true; this.err = {};
    o.subscribe({ next: (r: any) => { this.busy = false; if (msg) { this.toast.ok(msg); } after?.(r); }, error: (e: any) => { this.busy = false; this.err = fieldErrors(e); this.toast.error(apiError(e)); } });
  }
  create(code: string) { this.run(this.api.post<any>('/websites', { template_code: code, slug: this.newSlug || null }), 'Sito attivita\' creato', s => this.load()); }
  preview() {
    const w = window.open('', '_blank');
    this.api.post<any>(`/websites/${this.site.id}/preview`).subscribe({ next: r => { if (w) { w.location.href = r.url; } }, error: e => { w?.close(); this.toast.error(apiError(e)); } });
  }
  publish() { const note = prompt('Nota per questa pubblicazione del sito attivita\' (facoltativa)') ?? null; if (note === null) { return; } this.run(this.api.post<any>(`/websites/${this.site.id}/publish`, { note: note || null }), 'Sito attivita\' pubblicato', () => { this.reloadSite(); this.loadTab(); }); }
  unpublish() { if (confirm('Ritirare il sito della tua attivita\'? Non sara\' piu\' visibile al pubblico.')) { this.run(this.api.post(`/websites/${this.site.id}/unpublish`), 'Sito ritirato', () => this.reloadSite()); } }
  onFtpProtocol() { if (!this.ftp.port || this.ftp.port === 21 || this.ftp.port === 22) { this.ftp.port = this.ftp.protocol === 'sftp' ? 22 : 21; } }
  saveFtp() {
    const body: any = { host: this.ftp.host, port: +this.ftp.port || undefined, username: this.ftp.username, root_path: this.ftp.root_path || '/', protocol: this.ftp.protocol, passive: !!this.ftp.passive };
    if (this.ftp.password) { body.password = this.ftp.password; }
    this.run(this.api.put<any>(`/websites/${this.site.id}/ftp`, body), 'Credenziali FTP salvate', r => { this.ftp.password = ''; this.ftp.password_set = !!r?.password_set; Object.assign(this.ftp, { host: r.host, port: r.port, username: r.username, root_path: r.root_path, protocol: r.protocol, passive: r.passive }); this.reloadSite(); });
  }
  testFtp() { this.run(this.api.post<any>(`/websites/${this.site.id}/ftp-test`), '', r => this.toast.ok(r?.message || 'Connessione riuscita')); }
  publishFtp() {
    if (!this.ftpReady) { this.toast.error('Configura prima le credenziali FTP'); return; }
    if (!confirm('Caricare le pagine HTML del sito attivita\' sul tuo hosting via FTP?')) { return; }
    this.run(this.api.post<any>(`/websites/${this.site.id}/publish-ftp`), '', r => this.toast.ok(`Pubblicato su hosting: ${r?.uploaded || 0} file caricati`));
  }
  autoFillPageSeo() {
    if (!this.seoPage) { return; }
    const title = String(this.seoPage.title || 'Pagina').trim();
    const siteName = String(this.site?.name || '').trim();
    this.seoPage.seo_title = (siteName ? `${title} | ${siteName}` : title).slice(0, 70);
    this.seoPage.seo_description = `${title}${siteName ? ` — ${siteName}` : ''}: scopri servizi, contatti e informazioni utili.`.slice(0, 170);
    this.toast.ok('Campi SEO compilati: controlla e salva');
  }
  updatePage(p: any, body: any) { this.api.put(`/websites/${this.site.id}/pages/${p.id}`, body).subscribe({ next: () => this.toast.ok('Pagina aggiornata'), error: e => { this.toast.error(apiError(e)); this.reloadSite(); } }); }
  move(i: number, d: number) { const pages = this.site.pages; [pages[i], pages[i + d]] = [pages[i + d], pages[i]]; this.api.put(`/websites/${this.site.id}/pages/reorder`, { ids: pages.map((p: any) => p.id) }).subscribe({ error: e => { this.toast.error(apiError(e)); this.reloadSite(); } }); }
  addPage() { this.run(this.api.post(`/websites/${this.site.id}/pages`, { title: this.newPage }), 'Pagina creata', () => { this.newPage = ''; this.reloadSite(); }); }
  duplicate(p: any) { this.run(this.api.post(`/websites/${this.site.id}/pages/${p.id}/duplicate`), 'Pagina duplicata', () => this.reloadSite()); }
  removePage(p: any) { if (confirm('Eliminare la pagina "' + p.title + '"?')) { this.run(this.api.delete(`/websites/${this.site.id}/pages/${p.id}`), 'Pagina eliminata', () => this.reloadSite()); } }
  saveTheme() { this.run(this.api.put(`/websites/${this.site.id}/theme`, this.theme), 'Tema salvato', () => this.reloadSite()); }
  saveSettings() {
    const site_settings: any = { language: this.settings.language, cookieBanner: !!this.settings.cookieBanner, showPlatformBadge: !!this.settings.showPlatformBadge };
    if (this.ga) { site_settings.analytics = { ga4MeasurementId: this.ga.trim() }; } else { site_settings.analytics = {}; }
    this.run(this.api.put(`/websites/${this.site.id}`, { name: this.site.name, site_settings }), 'Impostazioni salvate', () => this.reloadSite());
  }
  applyTemplate() { if (confirm('Applicare il modello? Le pagine in bozza del sito attivita\' verranno sostituite.')) { this.run(this.api.post(`/websites/${this.site.id}/apply-template`, { template_code: this.pick }), 'Modello applicato', () => this.reloadSite()); } }
  destroy() { if (confirm('Eliminare definitivamente il sito della tua attivita\', le pagine e le versioni?')) { this.run(this.api.delete(`/websites/${this.site.id}`), 'Sito eliminato', () => { this.site = null; this.load(); }); } }
  addDomain() { this.run(this.api.post(`/websites/${this.site.id}/domains`, { hostname: this.hostname }), 'Dominio aggiunto: configura i record DNS', () => { this.hostname = ''; this.loadTab(); }); }
  verify(d: any) { this.run(this.api.post<any>(`/websites/${this.site.id}/domains/${d.id}/verify`), '', r => { this.toast.show(r.status === 'active' ? 'Dominio verificato' : 'Verifica non riuscita: controlla i DNS', r.status === 'active' ? 'success' : 'warning'); this.loadTab(); }); }
  primary(d: any) { this.run(this.api.post(`/websites/${this.site.id}/domains/${d.id}/primary`), 'Dominio principale impostato', () => { this.loadTab(); this.reloadSite(); }); }
  removeDomain(d: any) { if (confirm('Scollegare ' + d.hostname + '?')) { this.run(this.api.delete(`/websites/${this.site.id}/domains/${d.id}`), 'Dominio rimosso', () => this.loadTab()); } }
  addRedirect() { this.run(this.api.post(`/websites/${this.site.id}/redirects`, this.rd), 'Reindirizzamento creato', () => { this.rd = { from_path: '', to_path: '', status_code: 301 }; this.loadTab(); }); }
  removeRedirect(r: any) { this.run(this.api.delete(`/websites/${this.site.id}/redirects/${r.id}`), 'Eliminato', () => this.loadTab()); }
  restoreVersion(v: any) { if (confirm('Ripristinare la versione ' + v.version_number + ' e renderla online?')) { this.run(this.api.post(`/websites/${this.site.id}/versions/${v.id}/restore`), 'Versione ripristinata', () => { this.loadTab(); this.reloadSite(); }); } }
  subLabel(st: string) { return st === 'read' ? 'Segna letto' : st === 'archived' ? 'Archivia' : 'Spam'; }
  loadSubs(page: number) { this.api.page<any>(`/websites/${this.site.id}/form-submissions`, { page, status: this.subStatus }).subscribe(r => { this.subs = r.items.map((s: any) => ({ ...s, _entries: this.entries(s.data) })); this.subMeta = r.meta; }); }
  setSub(s: any, status: string) { this.api.put(`/websites/${this.site.id}/form-submissions/${s.id}`, { status }).subscribe({ next: () => { s.status = status; }, error: e => this.toast.error(apiError(e)) }); }
}
