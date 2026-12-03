import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin } from 'rxjs';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError, fieldErrors } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';

const FONTS = ['Inter', 'Plus Jakarta Sans', 'Manrope', 'DM Sans', 'Poppins', 'Lora', 'Playfair Display', 'Merriweather', 'Montserrat', 'Nunito', 'Cormorant Garamond', 'Space Grotesk'];
const COLOR_KEYS: [string, string][] = [['primary', 'Primario'], ['secondary', 'Secondario'], ['accent', 'Accento'], ['background', 'Sfondo'], ['surface', 'Superfici'], ['text', 'Testo'], ['muted', 'Testo secondario']];

/** Gestione del sito web: creazione da template, pagine, tema, domini, versioni, messaggi, redirect. */
@Component({
  selector: 'ins-site', standalone: true, imports: [...COMMON, ...SHARED, FormsModule],
  template: `
  <ins-spinner *ngIf="loading"></ins-spinner>
  <!-- Nessun sito: scelta template -->
  <ng-container *ngIf="!loading && !site">
    <h1 class="page-title mb-1">Crea il sito della tua attivita'</h1>
    <p class="text-muted">Scegli un modello: i contenuti (contatti, orari, servizi, recensioni) arrivano automaticamente dalla tua scheda.</p>
    <div class="row g-3 mb-3"><div class="col-md-6"><label class="form-label">Indirizzo del sito</label><div class="input-group"><input class="form-control" [(ngModel)]="newSlug" placeholder="nome-attivita" [class.is-invalid]="err['slug']"><span class="input-group-text">.{{ baseDomain }}</span><div class="invalid-feedback">{{ err['slug'] }}</div></div><div class="form-text">Lascia vuoto per generarlo dal nome.</div></div></div>
    <div class="row g-3">
      <div class="col-md-6 col-xl-4" *ngFor="let t of templates"><div class="card h-100 template-card" [class.border-primary]="pick === t.code">
        <div class="d-flex" style="height:60px"><div class="flex-fill" *ngFor="let c of t._sw" [style.background]="c"></div></div>
        <div class="card-body"><h3 class="h6">{{ t.name }} <span class="badge text-bg-warning" *ngIf="t.premium">Premium</span></h3><p class="fs-7 text-muted">{{ t.description }}</p>
          <div class="fs-7 mb-2">{{ t.pages?.length }} pagine: {{ pageNames(t) }}</div>
          <button class="btn btn-sm" [class.btn-primary]="t.available" [class.btn-outline-secondary]="!t.available" [disabled]="!t.available || busy" (click)="create(t.code)">{{ t.available ? 'Usa questo modello' : 'Richiede piano superiore' }}</button></div>
      </div></div>
    </div>
  </ng-container>

  <ng-container *ngIf="!loading && site">
    <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
      <div><h1 class="page-title mb-1">{{ site.name }}</h1>
        <div class="fs-7"><span class="badge me-1" [ngClass]="site.status === 'published' ? 'text-bg-success' : 'text-bg-secondary'">{{ site.status === 'published' ? 'Pubblicato' : 'Non pubblicato' }}</span>
          <span class="badge text-bg-warning me-1" *ngIf="site.has_unpublished_changes">Modifiche non pubblicate</span>
          <a [href]="site.local_url" target="_blank" rel="noopener" class="me-2">{{ site.public_url }}</a></div></div>
      <div class="d-flex flex-wrap gap-2">
        <a class="btn btn-primary" [routerLink]="['/builder', site.id, homeId]"><lucide-icon name="layout-template" [size]="16"></lucide-icon> Apri editor</a>
        <button class="btn btn-outline-secondary" (click)="preview()"><lucide-icon name="eye" [size]="16"></lucide-icon> Anteprima</button>
        <button class="btn btn-accent" (click)="publish()" [disabled]="busy"><lucide-icon name="send" [size]="16"></lucide-icon> Pubblica</button>
        <button class="btn btn-outline-primary" (click)="publishFtp()" [disabled]="busy || !ftpReady" title="Carica le pagine HTML sul tuo hosting via FTP"><lucide-icon name="cloud-upload" [size]="16"></lucide-icon> Pubblica su hosting</button>
        <button class="btn btn-outline-danger" *ngIf="site.status === 'published'" (click)="unpublish()" [disabled]="busy">Ritira</button>
      </div>
    </div>
    <ul class="nav nav-tabs mb-3">
      <li class="nav-item" *ngFor="let t of tabs"><a class="nav-link" [class.active]="tab === t.k" [routerLink]="t.k === 'pagine' ? ['/area/sito'] : ['/area/sito', t.k]">{{ t.l }}</a></li>
    </ul>

    <!-- Pagine -->
    <div *ngIf="tab === 'pagine'">
      <div class="card mb-3"><div class="table-responsive"><table class="table align-middle mb-0">
        <thead><tr><th>Titolo</th><th>Percorso</th><th>Menu</th><th>Stato</th><th class="text-end">Azioni</th></tr></thead>
        <tbody><tr *ngFor="let p of site.pages; let i = index">
          <td><input class="form-control form-control-sm" [(ngModel)]="p.title" (change)="updatePage(p, { title: p.title })"></td>
          <td><input class="form-control form-control-sm" [(ngModel)]="p.slug" (change)="updatePage(p, { slug: p.slug })" [disabled]="p.page_type === 'home'"></td>
          <td><input type="checkbox" class="form-check-input" [(ngModel)]="p.in_menu" (change)="updatePage(p, { in_menu: p.in_menu })"></td>
          <td><select class="form-select form-select-sm" [(ngModel)]="p.status" (change)="updatePage(p, { status: p.status })"><option value="published">Visibile</option><option value="draft">Bozza</option><option value="hidden">Nascosta</option></select></td>
          <td class="text-end text-nowrap">
            <button class="btn btn-sm btn-link" (click)="move(i, -1)" [disabled]="i === 0" title="Su"><lucide-icon name="arrow-up" [size]="15"></lucide-icon></button>
            <button class="btn btn-sm btn-link" (click)="move(i, 1)" [disabled]="i === site.pages.length - 1" title="Giu"><lucide-icon name="arrow-down" [size]="15"></lucide-icon></button>
            <a class="btn btn-sm btn-outline-primary" [routerLink]="['/builder', site.id, p.id]">Modifica</a>
            <button class="btn btn-sm btn-link" (click)="seoPage = p" title="SEO"><lucide-icon name="search" [size]="15"></lucide-icon></button>
            <button class="btn btn-sm btn-link" (click)="duplicate(p)" title="Duplica"><lucide-icon name="copy" [size]="15"></lucide-icon></button>
            <button class="btn btn-sm btn-link text-danger" (click)="removePage(p)" [disabled]="p.page_type === 'home'" title="Elimina"><lucide-icon name="trash-2" [size]="15"></lucide-icon></button>
          </td></tr></tbody></table></div></div>
      <form class="row g-2 align-items-end" (ngSubmit)="addPage()"><div class="col-md-5"><label class="form-label">Nuova pagina</label><input class="form-control" name="np" [(ngModel)]="newPage" placeholder="Titolo pagina"></div><div class="col-md-3"><button class="btn btn-outline-primary" [disabled]="!newPage || busy"><lucide-icon name="plus" [size]="16"></lucide-icon> Aggiungi</button></div>
        <div class="col-md-4 fs-7 text-muted">{{ site.pages.length }} / {{ (site.limits.pages_max === -1 || site.limits.pages_max === 0) ? 'illimitate' : site.limits.pages_max }} pagine del piano</div></form>
      <div class="card mt-3" *ngIf="seoPage"><div class="card-body row g-2">
        <h2 class="section-title">SEO: {{ seoPage.title }}</h2>
        <div class="col-md-6"><label class="form-label">Titolo SEO</label><input class="form-control" maxlength="70" [(ngModel)]="seoPage.seo_title"></div>
        <div class="col-md-6"><label class="form-label">Meta description</label><input class="form-control" maxlength="170" [(ngModel)]="seoPage.seo_description"></div>
        <div class="col-12 form-check ms-2"><input type="checkbox" class="form-check-input" id="nix" [(ngModel)]="seoPage.noindex"><label for="nix" class="form-check-label">noindex</label></div>
        <div class="col-12"><button class="btn btn-primary btn-sm me-2" (click)="updatePage(seoPage, { seo_title: seoPage.seo_title || null, seo_description: seoPage.seo_description || null, noindex: !!seoPage.noindex }); seoPage = null">Salva</button><button class="btn btn-light btn-sm" (click)="seoPage = null">Chiudi</button></div>
      </div></div>
    </div>

    <!-- Tema e impostazioni -->
    <div *ngIf="tab === 'tema' && theme" class="row g-3">
      <div class="col-lg-7"><div class="card"><div class="card-body">
        <h2 class="section-title">Colori</h2>
        <div class="row g-2 mb-3"><div class="col-6 col-md-4" *ngFor="let c of colorKeys"><label class="form-label fs-7">{{ c[1] }}</label><div class="input-group input-group-sm"><input type="color" class="form-control form-control-color" [(ngModel)]="theme.colors[c[0]]"><input class="form-control" [(ngModel)]="theme.colors[c[0]]" maxlength="7"></div></div></div>
        <h2 class="section-title">Tipografia e stile</h2>
        <div class="row g-2">
          <div class="col-md-6"><label class="form-label fs-7">Font titoli</label><select class="form-select form-select-sm" [(ngModel)]="theme.typography.headingFont"><option *ngFor="let f of fonts">{{ f }}</option></select></div>
          <div class="col-md-6"><label class="form-label fs-7">Font testo</label><select class="form-select form-select-sm" [(ngModel)]="theme.typography.bodyFont"><option *ngFor="let f of fonts">{{ f }}</option></select></div>
          <div class="col-md-3"><label class="form-label fs-7">Dimensione base</label><input type="number" min="14" max="20" class="form-control form-control-sm" [(ngModel)]="theme.typography.baseSize"></div>
          <div class="col-md-3"><label class="form-label fs-7">Arrotondamento</label><select class="form-select form-select-sm" [(ngModel)]="theme.radius"><option *ngFor="let r of ['none','sm','md','lg','xl','full']">{{ r }}</option></select></div>
          <div class="col-md-3"><label class="form-label fs-7">Spaziatura</label><select class="form-select form-select-sm" [(ngModel)]="theme.spacing"><option value="compact">Compatta</option><option value="normal">Normale</option><option value="relaxed">Ariosa</option></select></div>
          <div class="col-md-3"><label class="form-label fs-7">Pulsanti</label><select class="form-select form-select-sm" [(ngModel)]="theme.buttonStyle"><option value="solid">Pieni</option><option value="outline">Bordo</option><option value="soft">Tenui</option></select></div>
          <div class="col-md-3"><label class="form-label fs-7">Modalita'</label><select class="form-select form-select-sm" [(ngModel)]="theme.mode"><option value="light">Chiara</option><option value="dark">Scura</option></select></div>
        </div>
        <button class="btn btn-primary mt-3" (click)="saveTheme()" [disabled]="busy">Salva tema</button>
      </div></div></div>
      <div class="col-lg-5"><div class="card"><div class="card-body">
        <h2 class="section-title">Impostazioni sito</h2>
        <label class="form-label fs-7">Nome del sito</label><input class="form-control form-control-sm mb-2" [(ngModel)]="site.name">
        <label class="form-label fs-7">Lingua</label><select class="form-select form-select-sm mb-2" [(ngModel)]="settings.language"><option value="it">Italiano</option><option value="en">English</option><option value="de">Deutsch</option><option value="fr">Francais</option><option value="es">Espanol</option></select>
        <label class="form-label fs-7">Google Analytics 4 (G-XXXX)</label><input class="form-control form-control-sm mb-2" [(ngModel)]="ga" [class.is-invalid]="err['site_settings.analytics.ga4MeasurementId']">
        <div class="form-check form-switch"><input type="checkbox" class="form-check-input" id="cb" [(ngModel)]="settings.cookieBanner"><label class="form-check-label" for="cb">Banner cookie</label></div>
        <div class="form-check form-switch"><input type="checkbox" class="form-check-input" id="pb" [(ngModel)]="settings.showPlatformBadge" [disabled]="!site.limits.branding_remove"><label class="form-check-label" for="pb">Mostra "Realizzato da BizWeek"</label></div>
        <div class="fs-7 text-muted" *ngIf="!site.limits.branding_remove">La rimozione del badge e' inclusa nel piano Pro.</div>
        <button class="btn btn-primary mt-3 me-2" (click)="saveSettings()" [disabled]="busy">Salva impostazioni</button>
        <hr><h2 class="section-title">Cambia modello</h2>
        <div class="fs-7 text-muted mb-2">Sostituisce pagine e contenuti della bozza (il sito pubblicato resta invariato finche' non pubblichi).</div>
        <div class="input-group input-group-sm"><select class="form-select" [(ngModel)]="pick"><option *ngFor="let t of templates" [value]="t.code" [disabled]="!t.available">{{ t.name }}</option></select><button class="btn btn-outline-danger" (click)="applyTemplate()" [disabled]="!pick || busy">Applica</button></div>
        <hr><button class="btn btn-sm btn-outline-danger" (click)="destroy()">Elimina sito</button>
      </div></div></div>
    </div>

    <!-- Domini -->
    <div *ngIf="tab === 'domini'">
      <div class="card mb-3"><div class="card-body">
        <h2 class="section-title">Sottodominio incluso</h2><a [href]="site.subdomain_url" target="_blank" rel="noopener">{{ site.subdomain_url }}</a>
        <div class="fs-7 text-muted">Ambiente locale: <a [href]="site.local_url" target="_blank">{{ site.local_url }}</a></div>
      </div></div>
      <div class="alert alert-info" *ngIf="!site.limits.custom_domain">Il dominio personalizzato e' incluso dal piano Premium. <a routerLink="/area/abbonamento">Vedi piani</a></div>
      <div class="card" *ngIf="site.limits.custom_domain"><div class="card-body">
        <h2 class="section-title">Dominio personalizzato</h2>
        <form class="row g-2 mb-3" (ngSubmit)="addDomain()"><div class="col-md-6"><input class="form-control" name="h" [(ngModel)]="hostname" placeholder="www.miaattivita.it"></div><div class="col-md-3"><button class="btn btn-primary" [disabled]="!hostname || busy">Collega dominio</button></div></form>
        <div class="border rounded p-3 mb-2" *ngFor="let d of domains">
          <div class="d-flex justify-content-between flex-wrap gap-2"><div><strong>{{ d.hostname }}</strong> <span class="badge" [ngClass]="d.status === 'active' ? 'text-bg-success' : (d.status === 'failed' ? 'text-bg-danger' : 'text-bg-warning')">{{ d.status }}</span> <span class="badge text-bg-primary" *ngIf="d.is_primary">Principale</span> <span class="fs-7 text-muted">SSL: {{ d.ssl_status }}</span></div>
            <div class="d-flex gap-1"><button class="btn btn-sm btn-outline-primary" (click)="verify(d)"><lucide-icon name="refresh-cw" [size]="14"></lucide-icon> Verifica</button><button class="btn btn-sm btn-outline-secondary" *ngIf="d.status === 'active' && !d.is_primary" (click)="primary(d)">Rendi principale</button><button class="btn btn-sm btn-outline-danger" (click)="removeDomain(d)"><lucide-icon name="trash-2" [size]="14"></lucide-icon></button></div></div>
          <div class="text-danger fs-7" *ngIf="d.failure_reason">{{ d.failure_reason }}</div>
          <div class="fs-7 mt-2" *ngIf="d.status !== 'active'"><div class="mb-1">Configura questi record DNS presso il tuo provider:</div>
            <table class="table table-sm fs-7 mb-0"><tr><th>Tipo</th><th>Nome</th><th>Valore</th></tr><tr><td>TXT</td><td><code>{{ d.instructions.txt.name }}</code></td><td><code>{{ d.instructions.txt.value }}</code></td></tr><tr><td>CNAME</td><td><code>{{ d.instructions.cname.name }}</code></td><td><code>{{ d.instructions.cname.value }}</code></td></tr></table></div>
        </div>
      </div></div>
      <div class="card mt-3"><div class="card-body">
        <h2 class="section-title">Reindirizzamenti</h2>
        <form class="row g-2 mb-2" (ngSubmit)="addRedirect()"><div class="col-md-4"><input class="form-control form-control-sm" name="rf" [(ngModel)]="rd.from_path" placeholder="/vecchia-pagina"></div><div class="col-md-4"><input class="form-control form-control-sm" name="rt" [(ngModel)]="rd.to_path" placeholder="/nuova-pagina o https://..."></div><div class="col-md-2"><select class="form-select form-select-sm" name="rs" [(ngModel)]="rd.status_code"><option [ngValue]="301">301</option><option [ngValue]="302">302</option><option [ngValue]="410">410</option></select></div><div class="col-md-2"><button class="btn btn-sm btn-outline-primary w-100" [disabled]="!rd.from_path || !rd.to_path">Aggiungi</button></div></form>
        <div class="d-flex justify-content-between border-bottom py-1 fs-7" *ngFor="let r of redirects"><span><code>{{ r.from_path }}</code> → <code>{{ r.to_path }}</code> ({{ r.status_code }})</span><button class="btn btn-sm btn-link text-danger p-0" (click)="removeRedirect(r)">Elimina</button></div>
      </div></div>
    </div>

    <!-- Versioni -->
    <div *ngIf="tab === 'versioni'" class="card"><div class="table-responsive"><table class="table align-middle mb-0">
      <thead><tr><th>Versione</th><th>Pubblicata il</th><th>Nota</th><th></th></tr></thead>
      <tbody><tr *ngFor="let v of versions"><td>v{{ v.version_number }} <span class="badge text-bg-success" *ngIf="v.is_live">Online</span></td><td>{{ v.published_at | date:'d MMM y, HH:mm':'':'it' }}</td><td>{{ v.note }}</td>
        <td class="text-end"><button class="btn btn-sm btn-outline-primary" *ngIf="!v.is_live" (click)="restoreVersion(v)">Ripristina e pubblica</button></td></tr></tbody></table>
      <ins-empty *ngIf="!versions.length" icon="history" title="Nessuna versione pubblicata"></ins-empty></div></div>

    <!-- Messaggi -->
    <div *ngIf="tab === 'messaggi'">
      <div class="d-flex gap-2 mb-2"><select class="form-select w-auto" [(ngModel)]="subStatus" (change)="loadSubs(1)"><option value="">Tutti</option><option value="new">Nuovi</option><option value="read">Letti</option><option value="archived">Archiviati</option><option value="spam">Spam</option></select></div>
      <ins-empty *ngIf="!subs.length" icon="inbox" title="Nessun messaggio" text="I messaggi inviati dal modulo contatti del sito appariranno qui."></ins-empty>
      <div class="card mb-2" *ngFor="let s of subs"><div class="card-body">
        <div class="d-flex justify-content-between"><div class="fs-7 text-muted">{{ s.created_at | date:'d MMM y, HH:mm':'':'it' }}<span *ngIf="s.sender_email"> &middot; {{ s.sender_email }}</span></div><span class="badge" [ngClass]="s.status === 'new' ? 'text-bg-primary' : 'text-bg-light'">{{ s.status }}</span></div>
        <dl class="row mb-2 mt-2 fs-7"><ng-container *ngFor="let f of s._entries"><dt class="col-sm-3">{{ f[0] }}</dt><dd class="col-sm-9">{{ f[1] }}</dd></ng-container></dl>
        <div class="d-flex gap-1"><button class="btn btn-sm btn-outline-secondary" *ngFor="let st of ['read','archived','spam']" (click)="setSub(s, st)" [disabled]="s.status === st">{{ subLabel(st) }}</button></div>
      </div></div>
      <ins-pager [meta]="subMeta" (go)="loadSubs($event)"></ins-pager>
    </div>

    <!-- Hosting FTP -->
    <div *ngIf="tab === 'hosting'" class="row g-3">
      <div class="col-lg-8"><div class="card"><div class="card-body">
        <h2 class="section-title">Credenziali hosting FTP</h2>
        <p class="fs-7 text-muted mb-3">Pubblica una copia statica HTML del sito sul tuo spazio web (FTP, FTPS o SFTP). La pubblicazione sulla piattaforma BizWeek resta indipendente.</p>
        <div class="row g-2">
          <div class="col-md-8"><label class="form-label fs-7">Host</label><div class="ins-input-icon"><span class="ico"><lucide-icon name="server" [size]="16"></lucide-icon></span><input class="form-control" [(ngModel)]="ftp.host" placeholder="ftp.tuodominio.it" [class.is-invalid]="err['host']"></div><div class="invalid-feedback d-block" *ngIf="err['host']">{{ err['host'] }}</div></div>
          <div class="col-md-4"><label class="form-label fs-7">Porta</label><div class="ins-input-icon"><span class="ico"><lucide-icon name="hash" [size]="16"></lucide-icon></span><input type="number" class="form-control" [(ngModel)]="ftp.port" min="1" max="65535"></div></div>
          <div class="col-md-6"><label class="form-label fs-7">Protocollo</label><div class="ins-input-icon"><span class="ico"><lucide-icon name="shield" [size]="16"></lucide-icon></span><select class="form-select" [(ngModel)]="ftp.protocol" (ngModelChange)="onFtpProtocol()"><option value="ftp">FTP</option><option value="ftps">FTPS</option><option value="sftp">SFTP</option></select></div></div>
          <div class="col-md-6"><label class="form-label fs-7">Cartella remota</label><div class="ins-input-icon"><span class="ico"><lucide-icon name="folder" [size]="16"></lucide-icon></span><input class="form-control" [(ngModel)]="ftp.root_path" placeholder="/public_html"></div></div>
          <div class="col-md-6"><label class="form-label fs-7">Username</label><div class="ins-input-icon"><span class="ico"><lucide-icon name="user" [size]="16"></lucide-icon></span><input class="form-control" [(ngModel)]="ftp.username" autocomplete="off" [class.is-invalid]="err['username']"></div><div class="invalid-feedback d-block" *ngIf="err['username']">{{ err['username'] }}</div></div>
          <div class="col-md-6"><label class="form-label fs-7">Password <span class="text-muted fw-normal" *ngIf="ftp.password_set">(lascia vuoto per non cambiarla)</span></label><div class="ins-input-icon"><span class="ico"><lucide-icon name="key-round" [size]="16"></lucide-icon></span><input type="password" class="form-control" [(ngModel)]="ftp.password" autocomplete="new-password" placeholder="{{ ftp.password_set ? '••••••••' : '' }}" [class.is-invalid]="err['password']"></div><div class="invalid-feedback d-block" *ngIf="err['password']">{{ err['password'] }}</div></div>
          <div class="col-12 form-check ms-2 mt-1" *ngIf="ftp.protocol !== 'sftp'"><input type="checkbox" class="form-check-input" id="ftpPassive" [(ngModel)]="ftp.passive"><label class="form-check-label" for="ftpPassive">Modalita' passiva (consigliata)</label></div>
        </div>
        <div class="d-flex flex-wrap gap-2 mt-3">
          <button class="btn btn-primary" (click)="saveFtp()" [disabled]="busy"><lucide-icon name="save" [size]="16"></lucide-icon> Salva</button>
          <button class="btn btn-outline-secondary" (click)="testFtp()" [disabled]="busy || !ftp.host"><lucide-icon name="plug" [size]="16"></lucide-icon> Test connessione</button>
          <button class="btn btn-accent" (click)="publishFtp()" [disabled]="busy || !ftpReady"><lucide-icon name="cloud-upload" [size]="16"></lucide-icon> Pubblica su hosting</button>
        </div>
      </div></div></div>
      <div class="col-lg-4"><div class="card"><div class="card-body">
        <h2 class="section-title">Come funziona</h2>
        <ol class="fs-7 ps-3 mb-0">
          <li class="mb-2">Inserisci le credenziali del tuo hosting (le trovi nel pannello del provider).</li>
          <li class="mb-2">Salva e prova la connessione.</li>
          <li class="mb-2">"Pubblica su hosting" genera le pagine HTML e le carica nella cartella remota.</li>
          <li>La pubblicazione BizWeek (sottodominio/dominio) non viene modificata.</li>
        </ol>
        <div class="alert alert-info fs-7 mt-3 mb-0" *ngIf="!ftpReady">Configura e salva le credenziali per abilitare la pubblicazione su hosting.</div>
        <div class="alert alert-success fs-7 mt-3 mb-0" *ngIf="ftpReady">Credenziali salvate: puoi pubblicare su hosting.</div>
      </div></div></div>
    </div>
  </ng-container>`,
})
export class SiteComponent implements OnInit {
  loading = true; site: any = null; templates: any[] = []; pick = ''; newSlug = ''; err: Record<string, string> = {}; busy = false; tab = 'pagine';
  tabs = [{ k: 'pagine', l: 'Pagine' }, { k: 'tema', l: 'Tema e impostazioni' }, { k: 'domini', l: 'Domini' }, { k: 'hosting', l: 'Hosting FTP' }, { k: 'versioni', l: 'Versioni' }, { k: 'messaggi', l: 'Messaggi' }];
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
  create(code: string) { this.run(this.api.post<any>('/websites', { template_code: code, slug: this.newSlug || null }), 'Sito creato', s => this.load()); }
  preview() {
    const w = window.open('', '_blank');
    this.api.post<any>(`/websites/${this.site.id}/preview`).subscribe({ next: r => { if (w) { w.location.href = r.url; } }, error: e => { w?.close(); this.toast.error(apiError(e)); } });
  }
  publish() { const note = prompt('Nota per questa pubblicazione (facoltativa)') ?? null; if (note === null) { return; } this.run(this.api.post<any>(`/websites/${this.site.id}/publish`, { note: note || null }), 'Sito pubblicato', () => { this.reloadSite(); this.loadTab(); }); }
  unpublish() { if (confirm('Ritirare il sito? Non sara\' piu\' visibile al pubblico.')) { this.run(this.api.post(`/websites/${this.site.id}/unpublish`), 'Sito ritirato', () => this.reloadSite()); } }
  onFtpProtocol() { if (!this.ftp.port || this.ftp.port === 21 || this.ftp.port === 22) { this.ftp.port = this.ftp.protocol === 'sftp' ? 22 : 21; } }
  saveFtp() {
    const body: any = { host: this.ftp.host, port: +this.ftp.port || undefined, username: this.ftp.username, root_path: this.ftp.root_path || '/', protocol: this.ftp.protocol, passive: !!this.ftp.passive };
    if (this.ftp.password) { body.password = this.ftp.password; }
    this.run(this.api.put<any>(`/websites/${this.site.id}/ftp`, body), 'Credenziali FTP salvate', r => { this.ftp.password = ''; this.ftp.password_set = !!r?.password_set; Object.assign(this.ftp, { host: r.host, port: r.port, username: r.username, root_path: r.root_path, protocol: r.protocol, passive: r.passive }); this.reloadSite(); });
  }
  testFtp() { this.run(this.api.post<any>(`/websites/${this.site.id}/ftp-test`), '', r => this.toast.ok(r?.message || 'Connessione riuscita')); }
  publishFtp() {
    if (!this.ftpReady) { this.toast.error('Configura prima le credenziali FTP'); return; }
    if (!confirm('Caricare le pagine HTML sul tuo hosting via FTP?')) { return; }
    this.run(this.api.post<any>(`/websites/${this.site.id}/publish-ftp`), '', r => this.toast.ok(`Pubblicato su hosting: ${r?.uploaded || 0} file caricati`));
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
  applyTemplate() { if (confirm('Applicare il modello? Le pagine in bozza verranno sostituite.')) { this.run(this.api.post(`/websites/${this.site.id}/apply-template`, { template_code: this.pick }), 'Modello applicato', () => this.reloadSite()); } }
  destroy() { if (confirm('Eliminare definitivamente il sito, le pagine e le versioni?')) { this.run(this.api.delete(`/websites/${this.site.id}`), 'Sito eliminato', () => { this.site = null; this.load(); }); } }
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
