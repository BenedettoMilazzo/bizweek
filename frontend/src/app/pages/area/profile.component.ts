import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError, fieldErrors } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';
import { SiteSettings } from '../../core/site-settings.service';

const NETWORKS = ['facebook', 'instagram', 'tiktok', 'linkedin', 'youtube', 'x', 'pinterest', 'tripadvisor', 'google_business', 'threads', 'telegram'];

@Component({
  selector: 'ins-area-profile', standalone: true, imports: [...COMMON, ...SHARED, FormsModule],
  template: `
  <h1 class="page-title mb-3">Scheda attivita'</h1>
  <ul class="nav nav-tabs mb-3">
    <li class="nav-item" *ngFor="let t of tabs"><button class="nav-link" [class.active]="tab === t.k" (click)="tab = t.k">{{ t.l }}</button></li>
  </ul>
  <ins-spinner *ngIf="!p"></ins-spinner>
  <div *ngIf="p" class="card"><div class="card-body">
    <!-- Generale -->
    <form *ngIf="tab === 'gen'" (ngSubmit)="saveProfile()" class="row g-3">
      <div class="col-md-8"><label class="form-label">Nome attivita' *</label><input class="form-control" name="name" [(ngModel)]="p.name" [class.is-invalid]="err['name']" required maxlength="191"><div class="invalid-feedback">{{ err['name'] }}</div></div>
      <div class="col-md-4"><label class="form-label">Anno di fondazione</label><input type="number" class="form-control" name="fy" [(ngModel)]="p.founded_year" [class.is-invalid]="err['founded_year']"><div class="invalid-feedback">{{ err['founded_year'] }}</div></div>
      <div class="col-12"><label class="form-label">Descrizione breve <span class="text-muted fs-7">({{ (p.short_description || '').length }}/300)</span><button type="button" class="btn btn-link btn-sm p-0 ms-2 align-baseline" *ngIf="ai" (click)="suggest('short_description', p)" [disabled]="aiBusy" data-ai="short_description"><lucide-icon name="sparkles" [size]="13"></lucide-icon> {{ aiBusy === 'short_description' ? 'Genero...' : 'Genera con AI' }}</button></label><input class="form-control" name="sd" [(ngModel)]="p.short_description" maxlength="300"></div>
      <div class="col-12"><label class="form-label">Descrizione completa<button type="button" class="btn btn-link btn-sm p-0 ms-2 align-baseline" *ngIf="ai" (click)="suggest('description', p)" [disabled]="aiBusy" data-ai="description"><lucide-icon name="sparkles" [size]="13"></lucide-icon> {{ aiBusy === 'description' ? 'Genero...' : 'Genera con AI' }}</button></label><textarea class="form-control" rows="7" name="d" [(ngModel)]="p.description" maxlength="10000"></textarea></div>
      <div class="col-12"><label class="form-label">Tag (separati da virgola, max 20)</label><input class="form-control" name="tags" [(ngModel)]="tagsText"></div>
      <div class="col-12"><button class="btn btn-primary" [disabled]="busy"><lucide-icon name="save" [size]="16"></lucide-icon> Salva</button></div>
    </form>
    <!-- Categorie e attributi -->
    <div *ngIf="tab === 'cat'">
      <div class="row g-3 mb-4">
        <div class="col-md-6"><label class="form-label">Categoria principale *</label>
          <select class="form-select" [(ngModel)]="primaryId"><option *ngFor="let c of flatCats" [ngValue]="c.id" [disabled]="c.depth === 0">{{ c.depth ? '— ' : '' }}{{ c.name }}</option></select></div>
        <div class="col-md-6"><label class="form-label">Categorie secondarie (max 4)</label>
          <select class="form-select" multiple size="6" [(ngModel)]="secondaryIds"><option *ngFor="let c of flatCats" [ngValue]="c.id" [disabled]="c.depth === 0 || c.id === primaryId">{{ c.depth ? '— ' : '' }}{{ c.name }}</option></select></div>
        <div class="col-12"><button class="btn btn-primary" (click)="saveCats()" [disabled]="busy || !primaryId">Salva categorie</button></div>
      </div>
      <h2 class="section-title">Caratteristiche</h2>
      <div class="row g-2">
        <div class="col-md-6" *ngFor="let a of available">
          <div class="form-check form-switch" *ngIf="a.type === 'boolean'"><input class="form-check-input" type="checkbox" [id]="'a'+a.id" [(ngModel)]="attr[a.id]"><label class="form-check-label" [for]="'a'+a.id">{{ a.label }}</label></div>
          <div *ngIf="a.type === 'number' || a.type === 'text'"><label class="form-label fs-7">{{ a.label }} <span *ngIf="a.unit">({{ a.unit }})</span></label><input class="form-control form-control-sm" [type]="a.type === 'number' ? 'number' : 'text'" [(ngModel)]="attr[a.id]"></div>
          <div *ngIf="a.type === 'select'"><label class="form-label fs-7">{{ a.label }}</label><select class="form-select form-select-sm" [(ngModel)]="attr[a.id]"><option [ngValue]="null">—</option><option *ngFor="let o of a.options" [ngValue]="o.value ?? o">{{ o.label ?? o }}</option></select></div>
          <div *ngIf="a.type === 'multiselect'"><label class="form-label fs-7">{{ a.label }}</label><select multiple class="form-select form-select-sm" [(ngModel)]="attr[a.id]"><option *ngFor="let o of a.options" [ngValue]="o.value ?? o">{{ o.label ?? o }}</option></select></div>
        </div>
      </div>
      <button class="btn btn-primary mt-3" (click)="saveAttrs()" [disabled]="busy">Salva caratteristiche</button>
    </div>
    <!-- Social -->
    <div *ngIf="tab === 'soc'">
      <div class="row g-2 align-items-end mb-2" *ngFor="let s of social; let i = index">
        <div class="col-md-3"><select class="form-select" [(ngModel)]="s.network"><option *ngFor="let n of networks" [value]="n">{{ n }}</option></select></div>
        <div class="col-md-8"><input class="form-control" placeholder="https://..." [(ngModel)]="s.url"></div>
        <div class="col-md-1"><button class="btn btn-outline-danger w-100" (click)="social.splice(i, 1)" title="Rimuovi"><lucide-icon name="trash-2" [size]="16"></lucide-icon></button></div>
      </div>
      <button class="btn btn-outline-secondary me-2" (click)="social.push({ network: 'instagram', url: 'https://' })" [disabled]="social.length >= 11"><lucide-icon name="plus" [size]="16"></lucide-icon> Aggiungi</button>
      <button class="btn btn-primary" (click)="saveSocial()" [disabled]="busy">Salva social</button>
    </div>
    <!-- SEO -->
    <form *ngIf="tab === 'seo' && seo" (ngSubmit)="saveSeo()" class="row g-3">
      <div class="col-12"><label class="form-label">Titolo SEO <span class="fs-7 text-muted">({{ (seo.seo_title || '').length }}/70)</span><button type="button" class="btn btn-link btn-sm p-0 ms-2 align-baseline" *ngIf="ai" (click)="suggest('seo_title', seo)" [disabled]="aiBusy" data-ai="seo_title"><lucide-icon name="sparkles" [size]="13"></lucide-icon> {{ aiBusy === 'seo_title' ? 'Genero...' : 'Genera con AI' }}</button></label><input class="form-control" name="st" [(ngModel)]="seo.seo_title" maxlength="70"></div>
      <div class="col-12"><label class="form-label">Meta description <span class="fs-7 text-muted">({{ (seo.seo_description || '').length }}/170)</span><button type="button" class="btn btn-link btn-sm p-0 ms-2 align-baseline" *ngIf="ai" (click)="suggest('seo_description', seo)" [disabled]="aiBusy" data-ai="seo_description"><lucide-icon name="sparkles" [size]="13"></lucide-icon> {{ aiBusy === 'seo_description' ? 'Genero...' : 'Genera con AI' }}</button></label><textarea class="form-control" rows="3" name="sdesc" [(ngModel)]="seo.seo_description" maxlength="170"></textarea></div>
      <div class="col-12 form-check form-switch ms-2"><input class="form-check-input" type="checkbox" id="ni" name="ni" [(ngModel)]="seo.seo_noindex"><label class="form-check-label" for="ni">Escludi dai motori di ricerca (noindex)</label></div>
      <div class="col-12"><button class="btn btn-primary" [disabled]="busy">Salva SEO</button></div>
    </form>
    <!-- Fiscale -->
    <form *ngIf="tab === 'fis' && fis" (ngSubmit)="saveFiscal()" class="row g-3">
      <div class="col-md-6"><label class="form-label">Ragione sociale</label><input class="form-control" name="ln" [(ngModel)]="fis.legal_name"></div>
      <div class="col-md-3"><label class="form-label">Partita IVA</label><input class="form-control" name="vat" [(ngModel)]="fis.vat_number" [class.is-invalid]="err['vat_number']"><div class="invalid-feedback">{{ err['vat_number'] }}</div></div>
      <div class="col-md-3"><label class="form-label">Codice fiscale</label><input class="form-control" name="tc" [(ngModel)]="fis.tax_code" [class.is-invalid]="err['tax_code']"><div class="invalid-feedback">{{ err['tax_code'] }}</div></div>
      <div class="col-md-4"><label class="form-label">REA</label><input class="form-control" name="rea" [(ngModel)]="fis.rea_number"></div>
      <div class="col-md-4"><label class="form-label">Codice SDI</label><input class="form-control" name="sdi" maxlength="7" [(ngModel)]="fis.sdi_code" [class.is-invalid]="err['sdi_code']"><div class="invalid-feedback">{{ err['sdi_code'] }}</div></div>
      <div class="col-md-4"><label class="form-label">PEC</label><input type="email" class="form-control" name="pec" [(ngModel)]="fis.pec_email" [class.is-invalid]="err['pec_email']"><div class="invalid-feedback">{{ err['pec_email'] }}</div></div>
      <div class="col-12"><button class="btn btn-primary" [disabled]="busy">Salva dati fiscali</button></div>
    </form>
  </div></div>`,
})
export class AreaProfileComponent implements OnInit {
  tabs = [{ k: 'gen', l: 'Generale' }, { k: 'cat', l: 'Categorie e caratteristiche' }, { k: 'soc', l: 'Social' }, { k: 'seo', l: 'SEO' }, { k: 'fis', l: 'Dati fiscali' }];
  tab = 'gen'; p: any; seo: any; fis: any; err: Record<string, string> = {}; busy = false; tagsText = '';
  flatCats: any[] = []; primaryId: number | null = null; secondaryIds: number[] = [];
  available: any[] = []; attr: Record<number, any> = {}; social: any[] = []; networks = NETWORKS;
  /** "Genera con AI" (Impostazioni > Intelligenza artificiale): propone un testo, che si salva solo con Salva. */
  ai = false; aiBusy = '';
  constructor(private api: ApiService, private toast: ToastService, settings: SiteSettings) { this.ai = settings.flag('openai.enabled'); }
  suggest(target: string, obj: any) {
    if (obj[target] && !confirm('Sostituire il testo attuale con una proposta generata?')) { return; }
    this.aiBusy = target;
    this.api.post<any>('/business/ai/suggest', { target }).subscribe({
      next: r => { this.aiBusy = ''; obj[target] = r.text; this.toast.ok('Proposta inserita: controllala e salva'); },
      error: e => { this.aiBusy = ''; this.toast.error(apiError(e)); },
    });
  }
  ngOnInit() {
    forkJoin({ p: this.api.get<any>('/business/profile'), seo: this.api.get<any>('/business/seo'), cats: this.api.get<any[]>('/public/categories'), av: this.api.get<any[]>('/business/attributes/available'), vals: this.api.get<any[]>('/business/attributes'), soc: this.api.get<any[]>('/business/social-links') })
      .subscribe({ next: r => {
        this.p = r.p; this.seo = r.seo; this.tagsText = (r.p.tags || []).map((t: any) => t.name ?? t).join(', ');
        const flat: any[] = []; const walk = (l: any[]) => l.forEach(c => { flat.push(c); walk(c.children || []); }); walk(r.cats); this.flatCats = flat;
        this.primaryId = r.p.categories.find((c: any) => c.is_primary)?.id ?? null;
        this.secondaryIds = r.p.categories.filter((c: any) => !c.is_primary).map((c: any) => c.id);
        this.available = r.av;
        r.vals.forEach(v => this.attr[v.attribute_id] = v.value_bool ?? v.value_number ?? v.value_text ?? v.value_json);
        this.social = r.soc.map(s => ({ network: s.network, url: s.url }));
      }, error: e => this.toast.error(apiError(e)) });
    this.api.get<any>('/business/fiscal').subscribe({ next: f => this.fis = f, error: () => this.tabs = this.tabs.filter(t => t.k !== 'fis') });
  }
  private run(obs: any, msg: string, after?: (r: any) => void) {
    this.busy = true; this.err = {};
    obs.subscribe({ next: (r: any) => { this.busy = false; this.toast.ok(msg); after?.(r); }, error: (e: any) => { this.busy = false; this.err = fieldErrors(e); this.toast.error(apiError(e)); } });
  }
  saveProfile() {
    const tags = this.tagsText.split(',').map(t => t.trim()).filter(Boolean).slice(0, 20);
    this.run(forkJoin([this.api.put('/business/profile', { name: this.p.name, short_description: this.p.short_description, description: this.p.description, founded_year: this.p.founded_year || null }), this.api.put('/business/tags', { tags })]), 'Scheda salvata');
  }
  saveCats() { this.run(this.api.put('/business/categories', { primary_id: this.primaryId, secondary_ids: this.secondaryIds.filter(i => i !== this.primaryId).slice(0, 4) }), 'Categorie salvate', () => this.api.get<any[]>('/business/attributes/available').subscribe(a => this.available = a)); }
  saveAttrs() {
    const values = this.available.filter(a => this.attr[a.id] !== undefined && this.attr[a.id] !== null && this.attr[a.id] !== '' && !(a.type === 'boolean' && !this.attr[a.id])).map(a => ({ attribute_id: a.id, value: this.attr[a.id] }));
    this.run(this.api.put('/business/attributes', { values }), 'Caratteristiche salvate');
  }
  saveSocial() { this.run(this.api.put('/business/social-links', { items: this.social }), 'Social salvati'); }
  saveSeo() { this.run(this.api.put('/business/seo', this.seo), 'SEO salvata'); }
  saveFiscal() { this.run(this.api.put('/business/fiscal', this.fis), 'Dati fiscali salvati'); }
}
