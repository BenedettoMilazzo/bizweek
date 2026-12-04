import { Component, HostListener, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError, fieldErrors } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { ToastService } from '../../core/toast.service';
import { ConfirmService } from '../../core/confirm.service';
import { downloadProductTemplate, exportProducts, parseCatalogFile } from '../../shared/catalog-import.util';
import { OWNER_PANEL_STYLES } from './owner-panel.styles';

type FormTab = 'generale' | 'prezzi' | 'seo';

@Component({
  selector: 'ins-area-catalog', standalone: true, imports: [...COMMON, ...SHARED, FormsModule, DragDropModule],
  styles: [OWNER_PANEL_STYLES, `
    .cat-table img.thumb {
      width: 48px; height: 48px; border-radius: .75rem; object-fit: cover;
      border: 1px solid #E2E8F0; background: #F8FAFC;
    }
    .thumb-ph {
      width: 48px; height: 48px; border-radius: .75rem; border: 1px dashed #CBD5E1;
      background: #F8FAFC; color: #94A3B8; display: grid; place-items: center;
    }
    .drawer-backdrop {
      position: fixed; inset: 0; z-index: 1040;
      background: rgba(15, 23, 42, .48);
      backdrop-filter: blur(2px);
      animation: fadeIn .18s ease;
    }
    .drawer {
      position: fixed; top: 0; right: 0; z-index: 1050;
      width: min(560px, 100vw); height: 100vh;
      background: #fff; display: flex; flex-direction: column;
      box-shadow: -24px 0 60px rgba(15, 23, 42, .22);
      animation: slideIn .22s ease;
    }
    @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
    @keyframes slideIn { from { transform: translateX(18px); opacity: .6; } to { transform: none; opacity: 1; } }
    .drawer-hd {
      padding: 1.15rem 1.35rem; border-bottom: 1px solid #E2E8F0;
      display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem;
      background: linear-gradient(180deg, #F8FAFC, #fff);
    }
    .drawer-hd .eyebrow {
      text-transform: uppercase; font-size: .68rem; font-weight: 800;
      letter-spacing: .08em; color: #64748B; margin-bottom: .2rem;
    }
    .drawer-hd h2 {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-size: 1.2rem; font-weight: 800; letter-spacing: -.02em;
      margin: 0; color: var(--brand-night, #0E1A33);
    }
    .drawer-tabs {
      display: flex; gap: .35rem; padding: .75rem 1.35rem 0;
      border-bottom: 1px solid #E2E8F0; background: #fff;
    }
    .drawer-tabs button {
      border: 0; background: transparent; font-weight: 700; font-size: .86rem;
      color: #64748B; padding: .65rem .85rem; border-bottom: 2px solid transparent;
      margin-bottom: -1px; cursor: pointer;
    }
    .drawer-tabs button.active {
      color: var(--brand-primary, #2D46E6); border-bottom-color: var(--brand-primary, #2D46E6);
    }
    .drawer-body {
      flex: 1; overflow: auto; padding: 1.25rem 1.35rem 1.5rem;
    }
    .drawer-ft {
      padding: .9rem 1.35rem; border-top: 1px solid #E2E8F0;
      display: flex; justify-content: flex-end; gap: .55rem;
      background: #F8FAFC;
    }
    .img-zone {
      border: 1.5px dashed #CBD5E1; border-radius: 1.1rem;
      background: #F8FAFC; padding: 1rem; text-align: center;
      transition: border-color .15s ease, background .15s ease;
    }
    .img-zone:hover, .img-zone.drag { border-color: #818CF8; background: #EEF2FF; }
    .img-preview {
      width: 100%; max-height: 220px; object-fit: contain;
      border-radius: .9rem; background: #0F172A08; margin-bottom: .75rem;
    }
    .img-actions { display: flex; flex-wrap: wrap; gap: .45rem; justify-content: center; }
    .section-label {
      font-size: .72rem; font-weight: 800; letter-spacing: .06em; text-transform: uppercase;
      color: #64748B; margin: 0 0 .75rem;
    }
    .seo-preview {
      border: 1px solid #E2E8F0; border-radius: .9rem; padding: .9rem 1rem;
      font-family: Arial, sans-serif; background: #fff; margin-bottom: 1rem;
    }
    .seo-preview .url { color: #202124; font-size: .78rem; }
    .seo-preview .title { color: #1a0dab; font-size: 1.05rem; margin: .15rem 0; line-height: 1.3; }
    .seo-preview .desc { color: #4d5156; font-size: .82rem; line-height: 1.45; }
    .char-meter { font-size: .75rem; color: #64748B; margin-top: .25rem; }
    .char-meter.bad { color: #DC2626; font-weight: 700; }
    .row-name { display: flex; align-items: center; gap: .75rem; }
    .empty-cta {
      border: 1px dashed #CBD5E1; border-radius: 1.2rem; padding: 2.5rem 1.5rem;
      text-align: center; background: #fff;
    }
    .cat-toolbar { display: flex; flex-wrap: wrap; gap: .45rem; align-items: center; }
    .export-menu { position: relative; }
    .export-menu .menu {
      position: absolute; right: 0; top: calc(100% + 4px); z-index: 20;
      background: #fff; border: 1px solid #E2E8F0; border-radius: .75rem;
      box-shadow: 0 12px 28px rgba(15,23,42,.12); min-width: 180px; padding: .35rem;
    }
    .export-menu .menu button {
      display: flex; align-items: center; gap: .45rem; width: 100%;
      border: 0; background: transparent; padding: .45rem .65rem; border-radius: .55rem;
      font-size: .85rem; color: #334155; text-align: left;
    }
    .export-menu .menu button:hover { background: #F1F5F9; }
  `],
  template: `
  <div class="hero d-flex flex-wrap justify-content-between align-items-end gap-2">
    <div>
      <div class="eyebrow">Area attivita'</div>
      <h1>{{ title }}</h1>
      <p class="sub">{{ kind === 'products' ? 'Carica prodotti con immagine, prezzi e SEO dedicata. Puoi anche importare ed esportare il catalogo.' : 'Gestisci i servizi offerti con prezzi, durata e SEO.' }}</p>
    </div>
    <div class="cat-toolbar">
      <ng-container *ngIf="kind === 'products'">
        <button type="button" class="btn btn-outline-primary" (click)="downloadTemplate()" [disabled]="importBusy" title="Scarica template Excel per l'import">
          <lucide-icon name="file-spreadsheet" [size]="15"></lucide-icon> Scarica template Excel
        </button>
        <label class="btn btn-outline-secondary mb-0" [class.disabled]="importBusy">
          <lucide-icon name="upload" [size]="15"></lucide-icon>
          {{ importBusy ? 'Import...' : 'Importa file' }}
          <input type="file" hidden accept=".csv,.xls,.xlsx,.pdf,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/pdf" (change)="onImportFile($event)" [disabled]="importBusy">
        </label>
        <div class="export-menu">
          <button type="button" class="btn btn-outline-secondary" (click)="exportOpen = !exportOpen" [disabled]="!items?.length">
            <lucide-icon name="download" [size]="15"></lucide-icon> Esporta
          </button>
          <div class="menu" *ngIf="exportOpen" (mouseleave)="exportOpen = false">
            <button type="button" (click)="doExport('csv')"><lucide-icon name="file-spreadsheet" [size]="14"></lucide-icon> CSV</button>
            <button type="button" (click)="doExport('xls')"><lucide-icon name="file-spreadsheet" [size]="14"></lucide-icon> Excel (.xls)</button>
            <button type="button" (click)="doExport('xlsx')"><lucide-icon name="file-spreadsheet" [size]="14"></lucide-icon> Excel (.xlsx)</button>
            <button type="button" (click)="doExport('pdf')"><lucide-icon name="file-text" [size]="14"></lucide-icon> PDF</button>
            <button type="button" (click)="doExport('print')"><lucide-icon name="printer" [size]="14"></lucide-icon> Stampa</button>
          </div>
        </div>
      </ng-container>
      <button class="btn btn-accent" type="button" (click)="openNew()">
        <lucide-icon name="plus" [size]="16"></lucide-icon>
        {{ kind === 'products' ? 'Nuovo prodotto' : 'Nuovo servizio' }}
      </button>
    </div>
  </div>

  <ins-spinner *ngIf="!items"></ins-spinner>

  <div class="empty-cta" *ngIf="items && !items.length">
    <div class="mb-2 text-muted"><lucide-icon name="package" [size]="36"></lucide-icon></div>
    <h2 class="h5 mb-1">Nessun elemento nel catalogo</h2>
    <p class="muted mb-3">Aggiungi il primo {{ kind === 'products' ? 'prodotto' : 'servizio' }} con immagine e dettagli.</p>
    <button class="btn btn-primary" type="button" (click)="openNew()">
      <lucide-icon name="plus" [size]="16"></lucide-icon> Aggiungi
    </button>
  </div>

  <div class="card ecard" *ngIf="items?.length">
    <div class="table-responsive">
      <table class="table table-owner align-middle mb-0 cat-table">
        <thead>
          <tr>
            <th style="width:36px"></th>
            <th style="width:64px"></th>
            <th>Nome</th>
            <th class="text-end">Prezzo</th>
            <th>Stato</th>
            <th class="text-end">Azioni</th>
          </tr>
        </thead>
        <tbody cdkDropList (cdkDropListDropped)="drop($event)">
          <tr *ngFor="let it of items" cdkDrag>
            <td>
              <lucide-icon name="grip-vertical" [size]="16" class="text-muted" cdkDragHandle style="cursor:grab"></lucide-icon>
            </td>
            <td>
              <img *ngIf="it.media_url" class="thumb" [src]="it.media_url" [alt]="it.name">
              <div *ngIf="!it.media_url" class="thumb-ph"><lucide-icon name="image" [size]="16"></lucide-icon></div>
            </td>
            <td>
              <div class="row-name">
                <div>
                  <div class="fw-semibold">{{ it.name }}</div>
                  <div class="muted fs-7 text-truncate" style="max-width:320px">{{ it.description || '—' }}</div>
                </div>
              </div>
            </td>
            <td class="text-end text-nowrap">
              <ng-container *ngIf="kind === 'services'">
                <span *ngIf="it.price_from != null">{{ it.price_to ? 'da ' : '' }}{{ it.price_from | euro }}<span *ngIf="it.price_to"> a {{ it.price_to | euro }}</span></span>
                <span *ngIf="it.price_from == null" class="muted">—</span>
                <span class="fs-7 muted" *ngIf="it.price_unit"> {{ it.price_unit }}</span>
              </ng-container>
              <ng-container *ngIf="kind === 'products'">
                <span *ngIf="it.sale_price != null" class="text-decoration-line-through muted me-1">{{ it.price | euro }}</span>
                <span *ngIf="it.price != null || it.sale_price != null">{{ (it.sale_price ?? it.price) | euro }}</span>
                <span *ngIf="it.price == null && it.sale_price == null" class="muted">—</span>
              </ng-container>
            </td>
            <td>
              <span class="badge" [class.text-bg-success]="it.is_active" [class.text-bg-secondary]="!it.is_active">
                {{ it.is_active ? 'Visibile' : 'Nascosto' }}
              </span>
            </td>
            <td class="text-end text-nowrap">
              <button class="btn btn-sm btn-outline-primary me-1" type="button" (click)="edit(it)" title="Modifica">
                <lucide-icon name="pencil" [size]="15"></lucide-icon>
              </button>
              <button class="btn btn-sm btn-outline-danger" type="button" (click)="remove(it)" title="Elimina">
                <lucide-icon name="trash-2" [size]="15"></lucide-icon>
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>

  <ng-container *ngIf="form">
    <div class="drawer-backdrop" (click)="close()"></div>
    <aside class="drawer" role="dialog" aria-modal="true" [attr.aria-label]="form.id ? 'Modifica' : 'Nuovo'">
      <div class="drawer-hd">
        <div>
          <div class="eyebrow">{{ kind === 'products' ? 'Catalogo prodotti' : 'Catalogo servizi' }}</div>
          <h2>{{ form.id ? 'Modifica' : 'Nuovo' }} {{ kind === 'products' ? 'prodotto' : 'servizio' }}</h2>
        </div>
        <button type="button" class="btn btn-sm btn-light" (click)="close()" aria-label="Chiudi">
          <lucide-icon name="x" [size]="18"></lucide-icon>
        </button>
      </div>

      <div class="drawer-tabs">
        <button type="button" [class.active]="tab === 'generale'" (click)="tab = 'generale'">Generale</button>
        <button type="button" [class.active]="tab === 'prezzi'" (click)="tab = 'prezzi'">{{ kind === 'products' ? 'Prezzi e stock' : 'Prezzi' }}</button>
        <button type="button" [class.active]="tab === 'seo'" (click)="tab = 'seo'">SEO</button>
      </div>

      <div class="drawer-body">
        <ng-container *ngIf="tab === 'generale'">
          <div class="mb-3">
            <div class="section-label">Immagine</div>
            <div class="img-zone" [class.drag]="dragging"
              (dragover)="onDragOver($event)" (dragleave)="dragging = false" (drop)="onDrop($event)">
              <img *ngIf="previewUrl" class="img-preview" [src]="previewUrl" [alt]="form.name || 'Anteprima'">
              <div *ngIf="!previewUrl" class="py-4 text-muted">
                <lucide-icon name="upload" [size]="28"></lucide-icon>
                <div class="fw-semibold mt-2">Trascina un'immagine qui</div>
                <div class="fs-7">oppure scegli un file JPG, PNG o WEBP</div>
              </div>
              <div class="img-actions">
                <label class="btn btn-sm btn-primary mb-0" [class.disabled]="uploading">
                  <lucide-icon name="upload" [size]="14"></lucide-icon>
                  {{ uploading ? 'Caricamento...' : (previewUrl ? 'Cambia immagine' : 'Carica immagine') }}
                  <input type="file" hidden accept="image/jpeg,image/png,image/webp" (change)="uploadImage($event)">
                </label>
                <button *ngIf="previewUrl" type="button" class="btn btn-sm btn-outline-danger" (click)="clearImage()" [disabled]="uploading">
                  Rimuovi
                </button>
              </div>
            </div>
          </div>

          <div class="row g-3">
            <div class="col-md-8">
              <label class="form-label">Nome *</label>
              <input class="form-control" [(ngModel)]="form.name" name="cname" maxlength="150" [class.is-invalid]="err['name']" placeholder="{{ kind === 'products' ? 'es. Menu degustazione' : 'es. Consulenza iniziale' }}">
              <div class="invalid-feedback">{{ err['name'] }}</div>
            </div>
            <div class="col-md-4">
              <label class="form-label d-block">Visibilita'</label>
              <div class="form-check form-switch mt-2">
                <input class="form-check-input" type="checkbox" id="cact" [(ngModel)]="form.is_active" name="cact">
                <label class="form-check-label" for="cact">{{ form.is_active ? 'Visibile' : 'Nascosto' }}</label>
              </div>
            </div>
            <div class="col-12">
              <label class="form-label">Descrizione</label>
              <textarea class="form-control" rows="5" [(ngModel)]="form.description" name="cdesc" maxlength="3000" placeholder="Descrivi caratteristiche, ingredienti, cosa include..."></textarea>
            </div>
            <ng-container *ngIf="kind === 'products'">
              <div class="col-md-6">
                <label class="form-label">SKU</label>
                <input class="form-control" [(ngModel)]="form.sku" name="csku" maxlength="64">
              </div>
              <div class="col-md-6">
                <label class="form-label">Marca</label>
                <input class="form-control" [(ngModel)]="form.brand" name="cbrand" maxlength="100">
              </div>
            </ng-container>
          </div>
        </ng-container>

        <ng-container *ngIf="tab === 'prezzi'">
          <div class="row g-3" *ngIf="kind === 'services'">
            <div class="col-md-6">
              <label class="form-label">Prezzo da (€)</label>
              <input type="number" step="0.01" min="0" class="form-control" [(ngModel)]="form.price_from" name="cpf">
            </div>
            <div class="col-md-6">
              <label class="form-label">Prezzo a (€)</label>
              <input type="number" step="0.01" min="0" class="form-control" [(ngModel)]="form.price_to" name="cpt" [class.is-invalid]="err['price_to']">
              <div class="invalid-feedback">{{ err['price_to'] }}</div>
            </div>
            <div class="col-md-6">
              <label class="form-label">Unita'</label>
              <input class="form-control" placeholder="a persona / a seduta" [(ngModel)]="form.price_unit" name="cpu">
            </div>
            <div class="col-md-6">
              <label class="form-label">Durata (minuti)</label>
              <input type="number" min="1" class="form-control" [(ngModel)]="form.duration_min" name="cdur">
            </div>
          </div>
          <div class="row g-3" *ngIf="kind === 'products'">
            <div class="col-md-6">
              <label class="form-label">Prezzo (€)</label>
              <input type="number" step="0.01" min="0" class="form-control" [(ngModel)]="form.price" name="cprice">
            </div>
            <div class="col-md-6">
              <label class="form-label">Prezzo scontato (€)</label>
              <input type="number" step="0.01" min="0" class="form-control" [(ngModel)]="form.sale_price" name="csale" [class.is-invalid]="err['sale_price']">
              <div class="invalid-feedback">{{ err['sale_price'] }}</div>
            </div>
            <div class="col-12">
              <label class="form-label">Disponibilita'</label>
              <select class="form-select" [(ngModel)]="form.availability" name="cav">
                <option [ngValue]="null">—</option>
                <option value="in_stock">Disponibile</option>
                <option value="out_of_stock">Esaurito</option>
                <option value="on_request">Su richiesta</option>
                <option value="preorder">Preordine</option>
              </select>
            </div>
          </div>
        </ng-container>

        <ng-container *ngIf="tab === 'seo'">
          <div class="section-label">Anteprima Google</div>
          <div class="seo-preview">
            <div class="url">{{ seoUrl }}</div>
            <div class="title">{{ seoTitlePreview }}</div>
            <div class="desc">{{ seoDescPreview }}</div>
          </div>
          <div class="row g-3">
            <div class="col-12">
              <label class="form-label">Titolo SEO <span class="text-muted fs-7">({{ (form.seo_title || '').length }}/70)</span></label>
              <input class="form-control" [(ngModel)]="form.seo_title" name="cseot" maxlength="70" placeholder="Titolo nei risultati di ricerca">
              <div class="char-meter" [class.bad]="(form.seo_title || '').length > 60">Consigliato entro 60 caratteri</div>
            </div>
            <div class="col-12">
              <label class="form-label">Meta description <span class="text-muted fs-7">({{ (form.seo_description || '').length }}/170)</span></label>
              <textarea class="form-control" rows="3" [(ngModel)]="form.seo_description" name="cseod" maxlength="170" placeholder="Breve descrizione per i motori di ricerca"></textarea>
              <div class="char-meter" [class.bad]="(form.seo_description || '').length > 155">Consigliato entro 155 caratteri</div>
            </div>
            <div class="col-12">
              <div class="form-check form-switch">
                <input class="form-check-input" type="checkbox" id="cseoni" [(ngModel)]="form.seo_noindex" name="cseoni">
                <label class="form-check-label" for="cseoni">Noindex (non mostrare nei motori di ricerca)</label>
              </div>
            </div>
          </div>
        </ng-container>
      </div>

      <div class="drawer-ft">
        <button type="button" class="btn btn-light" (click)="close()" [disabled]="busy || uploading">Annulla</button>
        <button type="button" class="btn btn-primary" (click)="save()" [disabled]="busy || uploading">
          <lucide-icon name="save" [size]="16"></lucide-icon>
          {{ busy ? 'Salvataggio...' : 'Salva' }}
        </button>
      </div>
    </aside>
  </ng-container>
  `,
})
export class AreaCatalogComponent implements OnInit {
  kind: 'services' | 'products' = 'services';
  title = 'Catalogo servizi';
  items: any[] | null = null;
  form: any = null;
  tab: FormTab = 'generale';
  err: Record<string, string> = {};
  busy = false;
  uploading = false;
  dragging = false;
  previewUrl = '';
  importBusy = false;
  exportOpen = false;
  private objectUrl = '';

  constructor(
    private api: ApiService,
    private toast: ToastService,
    private auth: AuthService,
    private confirm: ConfirmService,
  ) {}

  @HostListener('document:keydown.escape')
  onEsc() { if (this.form && !this.busy && !this.uploading) { this.close(); } }

  get seoTitlePreview(): string {
    return (this.form?.seo_title || this.form?.name || 'Titolo prodotto').slice(0, 70);
  }
  get seoDescPreview(): string {
    return (this.form?.seo_description || this.form?.description || 'Descrizione breve per i risultati di ricerca.').slice(0, 170);
  }
  get seoUrl(): string {
    const slug = this.auth.business$.value?.slug || 'attivita';
    const item = this.form?.slug || 'elemento';
    return `www.bizweek.it/attivita/${slug}/${this.kind === 'products' ? 'prodotti' : 'servizi'}/${item}`;
  }

  ngOnInit() {
    const k = this.auth.business$.value?.catalog_kind;
    this.kind = k === 'products' ? 'products' : 'services';
    this.title = this.kind === 'products' ? 'Catalogo prodotti' : 'Catalogo servizi';
    this.load();
  }

  load() {
    this.api.get<any[]>('/business/' + this.kind).subscribe({
      next: r => this.items = r,
      error: e => this.toast.error(apiError(e)),
    });
  }

  async downloadTemplate() {
    try { await downloadProductTemplate(); }
    catch (e: any) { this.toast.error(e?.message || 'Impossibile scaricare il modello'); }
  }

  async doExport(format: 'csv' | 'xls' | 'xlsx' | 'pdf' | 'print') {
    this.exportOpen = false;
    try {
      await exportProducts(format, this.items || [], this.title);
    } catch (e: any) {
      this.toast.error(e?.message || 'Esportazione non riuscita');
    }
  }

  async onImportFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.kind !== 'products') { return; }
    this.importBusy = true;
    try {
      const rows = await parseCatalogFile(file);
      const withSku = rows.filter(r => !!r.sku).length;
      const ok = await this.confirm.confirm({
        title: 'Importare catalogo?',
        text: `Trovate ${rows.length} righe (${withSku} con SKU: verranno aggiornate se lo SKU esiste gia'). Continuare?`,
        confirmText: 'Importa',
      });
      if (!ok) { this.importBusy = false; return; }
      this.api.post<any>('/business/products/import', { items: rows }).subscribe({
        next: r => {
          this.importBusy = false;
          const errN = (r.errors || []).length;
          this.toast.ok(`Import completato: ${r.created || 0} creati, ${r.updated || 0} aggiornati` + (errN ? `, ${errN} errori` : ''));
          this.load();
        },
        error: e => { this.importBusy = false; this.toast.error(apiError(e)); },
      });
    } catch (e: any) {
      this.importBusy = false;
      this.toast.error(e?.message || 'File non valido');
    }
  }

  openNew() {
    this.edit({
      is_active: true,
      availability: this.kind === 'products' ? 'in_stock' : null,
      seo_title: '',
      seo_description: '',
      seo_noindex: false,
      media_id: null,
      media_url: null,
    });
  }

  edit(it: any) {
    this.err = {};
    this.tab = 'generale';
    this.revokeObjectUrl();
    this.form = {
      ...it,
      media_id: it.media_id ?? null,
      seo_title: it.seo_title || '',
      seo_description: it.seo_description || '',
      seo_noindex: !!it.seo_noindex,
    };
    this.previewUrl = it.media_url || '';
  }

  close() {
    this.form = null;
    this.err = {};
    this.revokeObjectUrl();
    this.previewUrl = '';
    this.dragging = false;
  }

  onDragOver(ev: DragEvent) {
    ev.preventDefault();
    this.dragging = true;
  }

  onDrop(ev: DragEvent) {
    ev.preventDefault();
    this.dragging = false;
    const file = ev.dataTransfer?.files?.[0];
    if (file) { this.handleFile(file); }
  }

  uploadImage(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) { this.handleFile(file); }
  }

  private handleFile(file: File) {
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      this.toast.error('Formato non supportato. Usa JPG, PNG o WEBP.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      this.toast.error('Immagine troppo grande (max 8 MB).');
      return;
    }
    this.revokeObjectUrl();
    this.objectUrl = URL.createObjectURL(file);
    this.previewUrl = this.objectUrl;

    const fd = new FormData();
    fd.append('file', file);
    fd.append('collection', this.kind === 'products' ? 'product' : 'service');
    if (this.form?.name) { fd.append('alt_text', this.form.name); }
    this.uploading = true;
    this.api.upload<any>('/business/media', fd).subscribe({
      next: m => {
        this.uploading = false;
        this.form.media_id = m.id;
        this.previewUrl = m.url || this.objectUrl;
        this.toast.ok('Immagine caricata');
      },
      error: e => {
        this.uploading = false;
        this.toast.error(apiError(e));
      },
    });
  }

  clearImage() {
    this.form.media_id = null;
    this.revokeObjectUrl();
    this.previewUrl = '';
  }

  private revokeObjectUrl() {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = '';
    }
  }

  save() {
    const keys = this.kind === 'services'
      ? ['name', 'description', 'is_active', 'media_id', 'price_from', 'price_to', 'price_unit', 'duration_min', 'seo_title', 'seo_description', 'seo_noindex']
      : ['name', 'description', 'is_active', 'media_id', 'sku', 'price', 'sale_price', 'availability', 'brand', 'seo_title', 'seo_description', 'seo_noindex'];
    const body: any = {};
    keys.forEach(k => {
      let v = this.form[k];
      if (v === '') { v = null; }
      body[k] = v ?? null;
    });
    body.is_active = !!this.form.is_active;
    body.seo_noindex = !!this.form.seo_noindex;
    this.busy = true;
    this.err = {};
    const req = this.form.id
      ? this.api.put(`/business/${this.kind}/${this.form.id}`, body)
      : this.api.post(`/business/${this.kind}`, body);
    req.subscribe({
      next: () => {
        this.busy = false;
        this.close();
        this.toast.ok('Salvato');
        this.load();
      },
      error: e => {
        this.busy = false;
        this.err = fieldErrors(e);
        this.toast.error(apiError(e));
        if (this.err['name'] || this.err['description']) { this.tab = 'generale'; }
        else if (this.err['price_to'] || this.err['sale_price'] || this.err['price']) { this.tab = 'prezzi'; }
        else if (this.err['seo_title'] || this.err['seo_description']) { this.tab = 'seo'; }
      },
    });
  }

  async remove(it: any) {
    const ok = await this.confirm.confirm({
      title: 'Eliminare?',
      text: it.name,
      confirmText: 'Elimina',
    });
    if (!ok) { return; }
    this.api.delete(`/business/${this.kind}/${it.id}`).subscribe({
      next: () => { this.toast.ok('Eliminato'); this.load(); },
      error: e => this.toast.error(apiError(e)),
    });
  }

  drop(e: CdkDragDrop<any[]>) {
    if (!this.items) { return; }
    moveItemInArray(this.items, e.previousIndex, e.currentIndex);
    this.api.put(`/business/${this.kind}/reorder`, { ids: this.items.map(i => i.id) }).subscribe({
      error: er => { this.toast.error(apiError(er)); this.load(); },
    });
  }
}
