import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError, fieldErrors } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { ToastService } from '../../core/toast.service';
import { ConfirmService } from '../../core/confirm.service';
import { richFromText, richToText } from '../builder/schema.util';

type Ref = 'categories' | 'provinces' | 'plans';
type F = { k: string; l: string; t: 'text' | 'textarea' | 'number' | 'bool' | 'select' | 'date' | 'json' | 'rich' | 'ref' | 'business'; o?: string[]; list?: boolean; r?: Ref; none?: string; ph?: string };
interface Res { title: string; cols: string[]; fields: F[]; noCreate?: boolean; }

/** Definizione campi degli archivi amministrativi (specchio delle regole di validazione backend). */
const RES: Record<string, Res> = {
  categories: { title: 'Categorie', cols: ['name', 'slug', 'depth', 'is_active'], fields: [
    { k: 'name', l: 'Nome', t: 'text', ph: 'es. Ristoranti' },
    { k: 'slug', l: 'Slug', t: 'text', ph: 'es. ristoranti' },
    { k: 'parent_id', l: 'Categoria padre', t: 'ref', r: 'categories', none: 'Nessuna (categoria principale)' },
    { k: 'icon', l: 'Icona Lucide', t: 'text', ph: 'es. utensils' },
    { k: 'image_path', l: 'Foto', t: 'text', ph: 'categories/1/cover.jpg' },
    { k: 'description', l: 'Descrizione', t: 'textarea', ph: 'Breve descrizione della categoria...' },
    { k: 'seo_title', l: 'Titolo SEO', t: 'text', ph: 'Titolo nei risultati di ricerca' },
    { k: 'seo_description', l: 'Meta description', t: 'text', ph: 'Descrizione per i motori di ricerca' },
    { k: 'sort_order', l: 'Ordine', t: 'number', ph: '0' },
    { k: 'is_active', l: 'Attiva', t: 'bool' },
  ] },
  'cms-pages': { title: 'Pagine CMS', cols: ['title', 'slug', 'status', 'published_at', 'updated_at'], fields: [
    { k: 'title', l: 'Titolo', t: 'text', ph: 'es. Chi siamo' }, { k: 'slug', l: 'Slug', t: 'text', ph: 'es. chi-siamo' },
    { k: 'cover_path', l: 'Copertina', t: 'text' }, { k: 'content', l: 'Contenuto', t: 'rich' },
    { k: 'seo_title', l: 'Titolo SEO', t: 'text' }, { k: 'seo_description', l: 'Meta description', t: 'textarea' },
    { k: 'seo_keywords', l: 'Keywords', t: 'text' }, { k: 'seo_author', l: 'Autore', t: 'text' },
    { k: 'seo_noindex', l: 'Noindex', t: 'bool' }, { k: 'seo_nofollow', l: 'Nofollow', t: 'bool' },
    { k: 'canonical_path', l: 'Canonical', t: 'text' },
    { k: 'schema_org_type', l: 'Schema.org tipo', t: 'select', o: ['', 'WebPage', 'AboutPage', 'ContactPage', 'FAQPage', 'Article', 'BlogPosting', 'NewsArticle', 'CollectionPage', 'ItemPage'] },
    { k: 'schema_org_json', l: 'Schema.org JSON extra', t: 'textarea' },
    { k: 'og_title', l: 'OG titolo', t: 'text' }, { k: 'og_description', l: 'OG description', t: 'textarea' },
    { k: 'twitter_title', l: 'Twitter titolo', t: 'text' }, { k: 'twitter_description', l: 'Twitter description', t: 'textarea' },
    { k: 'status', l: 'Stato', t: 'select', o: ['draft', 'published'] }, { k: 'published_at', l: 'Pubblicata il', t: 'date' },
  ] },
  banners: { title: 'Banner', cols: ['title', 'placement', 'is_active', 'ends_at'], fields: [
    { k: 'title', l: 'Titolo', t: 'text', ph: 'es. Promo estate' },
    { k: 'placement', l: 'Posizione', t: 'select', o: ['home_hero', 'home_middle', 'search_sidebar', 'category_top', 'business_sidebar'] },
    { k: 'image_path', l: 'Percorso immagine', t: 'text', ph: 'banners/promo.jpg' },
    { k: 'link_url', l: 'Link', t: 'text', ph: 'https://...' },
    { k: 'category_id', l: 'Categoria', t: 'ref', r: 'categories', none: 'Tutte' },
    { k: 'province_id', l: 'Provincia', t: 'ref', r: 'provinces', none: 'Tutte' },
    { k: 'starts_at', l: 'Inizio', t: 'date' }, { k: 'ends_at', l: 'Fine', t: 'date' },
    { k: 'is_active', l: 'Attivo', t: 'bool' }, { k: 'sort_order', l: 'Ordine', t: 'number', ph: '0' },
  ] },
  promotions: { title: 'Promozioni', cols: ['code', 'discount_type', 'discount_value', 'is_active'], fields: [
    { k: 'code', l: 'Codice', t: 'text', ph: 'es. WELCOME20' },
    { k: 'description', l: 'Descrizione', t: 'text', ph: 'Sconto di benvenuto...' },
    { k: 'discount_type', l: 'Tipo sconto', t: 'select', o: ['percent', 'fixed', 'trial_days'] },
    { k: 'discount_value', l: 'Valore', t: 'number', ph: '20' },
    { k: 'plan_id', l: 'Piano', t: 'ref', r: 'plans', none: 'Tutti i piani' },
    { k: 'starts_at', l: 'Inizio', t: 'date' }, { k: 'ends_at', l: 'Fine', t: 'date' },
    { k: 'max_redemptions', l: 'Utilizzi massimi', t: 'number', ph: '100' },
    { k: 'gateway_coupon_id', l: 'ID coupon Stripe', t: 'text', ph: 'coupon_...' },
    { k: 'is_active', l: 'Attiva', t: 'bool' },
  ] },
  redirects: { title: 'Redirect portale', cols: ['from_path', 'to_path', 'status_code'], fields: [
    { k: 'from_path', l: 'Da', t: 'text', ph: '/vecchia-pagina' },
    { k: 'to_path', l: 'A', t: 'text', ph: '/nuova-pagina o https://...' },
    { k: 'status_code', l: 'Codice', t: 'select', o: ['301', '302', '307', '308', '410'] },
  ] },
};

/** Archivio generico (categorie, tag, banner, promozioni, ...). */
@Component({
  selector: 'ins-admin-archive', standalone: true, imports: [...COMMON, ...SHARED, FormsModule],
  template: `
  <div *ngIf="!res" class="text-center py-5">
    <h1 class="page-title">Risorsa rimossa</h1>
    <p class="text-muted mb-0">Questa archivio non e' piu' disponibile.</p>
  </div>
  <ng-container *ngIf="res">
  <div class="page-hero d-flex flex-wrap justify-content-between align-items-end gap-2">
    <div>
      <div class="text-uppercase fw-bold opacity-75 fs-8 mb-1" style="letter-spacing:.08em">Archivi</div>
      <h1 class="h3 mb-1">{{ res.title }}</h1>
      <p class="mb-0 opacity-75 fs-7">Gestione archivio con ricerca, export e azioni multiple.</p>
    </div>
  </div>
  <ins-datatable
    [columns]="dtCols"
    [rows]="items"
    [title]="res.title"
    [filename]="key"
    [serverMeta]="meta"
    [loading]="loading"
    [deletable]="!res.noCreate"
    [selectable]="!res.noCreate"
    searchPlaceholder="Cerca in questa pagina..."
    (pageChange)="load($event)"
    (searchChange)="q=$event; load(1)"
    (deleteMany)="bulkRemove($event)">
    <button dtActions class="btn btn-sm btn-primary" *ngIf="!res.noCreate" type="button" (click)="edit(null)"><lucide-icon name="plus" [size]="14"></lucide-icon> Nuovo</button>
    <ng-template #rowActions let-it>
      <button type="button" class="btn-icon info" (click)="edit(it)" title="Modifica" aria-label="Modifica"><lucide-icon name="pencil" [size]="15"></lucide-icon></button>
      <ng-container *ngIf="key === 'cms-pages'">
        <button type="button" class="btn-icon success" *ngIf="it.status === 'draft'" (click)="setCmsStatus(it, 'published')" title="Pubblica" aria-label="Pubblica"><lucide-icon name="send" [size]="15"></lucide-icon></button>
        <button type="button" class="btn-icon warning" *ngIf="it.status === 'published'" (click)="setCmsStatus(it, 'draft')" title="Metti in bozza" aria-label="Metti in bozza"><lucide-icon name="eye-off" [size]="15"></lucide-icon></button>
        <a class="btn-icon neutral" [href]="'/pagine/' + it.slug" target="_blank" rel="noopener" title="Anteprima" aria-label="Anteprima"><lucide-icon name="external-link" [size]="15"></lucide-icon></a>
        <button type="button" class="btn-icon primary" (click)="duplicateCms(it)" title="Duplica" aria-label="Duplica"><lucide-icon name="copy" [size]="15"></lucide-icon></button>
      </ng-container>
      <button type="button" class="btn-icon danger" *ngIf="!res.noCreate" (click)="remove(it)" title="Elimina" aria-label="Elimina"><lucide-icon name="trash-2" [size]="15"></lucide-icon></button>
    </ng-template>
  </ins-datatable>
  <div class="modal d-block ins-modal-backdrop" *ngIf="form"><div class="modal-dialog modal-dialog-centered modal-dialog-scrollable ins-modal" [class.modal-xl]="key === 'cms-pages'" [class.modal-lg]="key !== 'cms-pages'"><div class="modal-content">
    <div class="modal-header"><h5 class="modal-title">{{ form.id ? 'Modifica' : 'Nuovo' }} — {{ res.title }}</h5><button class="btn-close" (click)="form = null"></button></div>
    <div class="modal-body row g-2">
      <ng-container *ngIf="key === 'cms-pages'">
        <div class="col-12"><div class="fs-8 text-uppercase text-muted fw-bold" style="letter-spacing:.06em">Contenuto</div></div>
        <div class="col-md-8"><label class="form-label fs-7 mb-0">Titolo</label><div class="ins-input-icon"><span class="ico"><lucide-icon name="type" [size]="16"></lucide-icon></span><input class="form-control" [(ngModel)]="form.title" [class.is-invalid]="err['title']" placeholder="es. Chi siamo"></div><div class="invalid-feedback d-block" *ngIf="err['title']">{{ err['title'] }}</div></div>
        <div class="col-md-4"><label class="form-label fs-7 mb-0">Stato</label><select class="form-select" [(ngModel)]="form.status"><option value="draft">Bozza</option><option value="published">Pubblicata</option></select></div>
        <div class="col-md-8"><label class="form-label fs-7 mb-0">Slug</label><div class="ins-input-icon"><span class="ico"><lucide-icon name="link" [size]="16"></lucide-icon></span><input class="form-control font-monospace" [(ngModel)]="form.slug" [class.is-invalid]="err['slug']" placeholder="es. chi-siamo"></div><div class="invalid-feedback d-block" *ngIf="err['slug']">{{ err['slug'] }}</div></div>
        <div class="col-md-4"><label class="form-label fs-7 mb-0">Pubblicata il</label><div class="ins-input-icon"><span class="ico"><lucide-icon name="calendar" [size]="16"></lucide-icon></span><input type="datetime-local" class="form-control" [(ngModel)]="form.published_at"></div></div>
        <div class="col-12">
          <label class="form-label fs-7 mb-1">Copertina</label>
          <div class="d-flex flex-wrap align-items-start gap-3 p-3 rounded-3 border bg-light">
            <div class="cms-cover-prev" [style.background-image]="coverPreview ? 'url(' + coverPreview + ')' : null">
              <span *ngIf="!coverPreview" class="text-muted fs-8">Nessuna</span>
            </div>
            <div class="flex-grow-1">
              <div class="d-flex flex-wrap gap-2 mb-1">
                <label class="btn btn-sm btn-outline-primary mb-0" [class.disabled]="!form.id || coverBusy">
                  <lucide-icon name="upload" [size]="14"></lucide-icon> Carica
                  <input type="file" hidden accept="image/png,image/jpeg,image/webp" (change)="uploadCover($event)" [disabled]="!form.id || coverBusy">
                </label>
                <button type="button" class="btn btn-sm btn-outline-danger" *ngIf="form.cover_path || coverPreview" (click)="clearCover()" [disabled]="coverBusy">Rimuovi</button>
              </div>
              <div class="fs-8 text-muted" *ngIf="!form.id">Salva prima la pagina, poi carica la copertina.</div>
              <div class="fs-8 text-muted" *ngIf="form.id">JPG/PNG/WebP, max 5 MB. Usata come Open Graph e hero della pagina.</div>
            </div>
          </div>
        </div>
        <div class="col-12"><label class="form-label fs-7 mb-0">Contenuto</label>
          <ins-rich-editor [(ngModel)]="form.content" output="plain" size="lg" [invalid]="!!err['content']" placeholder="Testo della pagina..."></ins-rich-editor>
          <div class="fs-8 text-muted">Usa la toolbar per grassetto, elenchi e link.</div>
        </div>
        <div class="col-12 pt-2">
          <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 p-3 rounded-3 border mb-1" style="background:#EEF2FF">
            <div>
              <div class="fs-8 text-uppercase text-muted fw-bold mb-1" style="letter-spacing:.06em">SEO</div>
              <div class="fs-7 text-muted mb-0">Genera titolo, meta, Open Graph e Twitter dal titolo e dal contenuto della pagina.</div>
            </div>
            <button type="button" class="btn btn-sm btn-primary" (click)="autoFillSeo()">
              <lucide-icon name="wand-sparkles" [size]="14"></lucide-icon> Compila automaticamente
            </button>
          </div>
        </div>
        <div class="col-12"><label class="form-label fs-7 mb-0">Titolo SEO</label>
          <div class="ins-input-icon"><span class="ico"><lucide-icon name="search" [size]="16"></lucide-icon></span>
          <input class="form-control" [(ngModel)]="form.seo_title" maxlength="70" [class.is-invalid]="err['seo_title']" placeholder="Titolo nei risultati di ricerca (max 70)"></div>
          <div class="d-flex justify-content-between fs-8 text-muted"><span>Compare su Google come titolo del risultato.</span><span>{{ (form.seo_title || '').length }}/70</span></div>
        </div>
        <div class="col-12"><label class="form-label fs-7 mb-0">Meta description</label>
          <div class="ins-input-icon tall"><span class="ico"><lucide-icon name="align-left" [size]="16"></lucide-icon></span>
          <textarea class="form-control" rows="3" [(ngModel)]="form.seo_description" maxlength="170" [class.is-invalid]="err['seo_description']" placeholder="Breve descrizione per i motori di ricerca (max 170)"></textarea></div>
          <div class="d-flex justify-content-between fs-8 text-muted"><span>Snippet sotto il titolo nei risultati.</span><span>{{ (form.seo_description || '').length }}/170</span></div>
        </div>
        <div class="col-md-6"><label class="form-label fs-7 mb-0">Keywords</label>
          <div class="ins-input-icon"><span class="ico"><lucide-icon name="tag" [size]="16"></lucide-icon></span>
          <input class="form-control" [(ngModel)]="form.seo_keywords" maxlength="500" [class.is-invalid]="err['seo_keywords']" placeholder="es. chi siamo, azienda, portale locale"></div>
          <div class="fs-8 text-muted">Elenco separato da virgole.</div>
        </div>
        <div class="col-md-6"><label class="form-label fs-7 mb-0">Autore</label>
          <div class="ins-input-icon"><span class="ico"><lucide-icon name="user" [size]="16"></lucide-icon></span>
          <input class="form-control" [(ngModel)]="form.seo_author" maxlength="120" [class.is-invalid]="err['seo_author']" placeholder="es. Redazione Insegna"></div>
          <div class="fs-8 text-muted">Meta author e Person in Schema.org.</div>
        </div>
        <div class="col-md-6"><label class="form-label fs-7 mb-0">Canonical</label>
          <div class="ins-input-icon"><span class="ico"><lucide-icon name="link" [size]="16"></lucide-icon></span>
          <input class="form-control font-monospace" [(ngModel)]="form.canonical_path" maxlength="255" [class.is-invalid]="err['canonical_path']" placeholder="/pagine/chi-siamo"></div>
          <div class="fs-8 text-muted">Percorso relativo (opzionale).</div>
        </div>
        <div class="col-md-6"><label class="form-label fs-7 mb-0">Schema.org tipo</label>
          <select class="form-select" [(ngModel)]="form.schema_org_type" [class.is-invalid]="err['schema_org_type']">
            <option value="">Automatico (WebPage)</option>
            <option value="WebPage">WebPage</option>
            <option value="AboutPage">AboutPage</option>
            <option value="ContactPage">ContactPage</option>
            <option value="FAQPage">FAQPage</option>
            <option value="Article">Article</option>
            <option value="BlogPosting">BlogPosting</option>
            <option value="NewsArticle">NewsArticle</option>
            <option value="CollectionPage">CollectionPage</option>
            <option value="ItemPage">ItemPage</option>
          </select>
          <div class="fs-8 text-muted">Tipo JSON-LD per questa pagina.</div>
        </div>
        <div class="col-12"><label class="form-label fs-7 mb-0">Schema.org JSON extra</label>
          <textarea class="form-control font-monospace" rows="3" [(ngModel)]="form.schema_org_json" maxlength="8000" [class.is-invalid]="err['schema_org_json']" placeholder='{"mainEntity":"..."}'></textarea>
          <div class="fs-8 text-muted">Oggetto JSON opzionale unito allo schema generato.</div>
        </div>
        <div class="col-12 d-flex flex-wrap gap-4">
          <div class="form-check form-switch">
            <input id="cms-noindex" type="checkbox" class="form-check-input" [(ngModel)]="form.seo_noindex">
            <label class="form-check-label fs-7" for="cms-noindex">Noindex (non indicizzare)</label>
          </div>
          <div class="form-check form-switch">
            <input id="cms-nofollow" type="checkbox" class="form-check-input" [(ngModel)]="form.seo_nofollow">
            <label class="form-check-label fs-7" for="cms-nofollow">Nofollow (non seguire i link)</label>
          </div>
        </div>
        <div class="col-12">
          <div class="p-3 rounded-3 border" style="background:#F8FAFC">
            <div class="fs-8 text-uppercase text-muted fw-bold mb-2" style="letter-spacing:.06em">Anteprima Google</div>
            <div class="text-primary fw-semibold text-truncate" style="font-size:1.05rem">{{ form.seo_title || form.title || 'Titolo pagina' }}</div>
            <div class="fs-8 text-success">{{ form.canonical_path || ('/pagine/' + (form.slug || 'slug')) }}</div>
            <div class="fs-7 text-muted">{{ form.seo_description || 'La meta description comparira qui.' }}</div>
          </div>
        </div>

        <div class="col-12 pt-2"><div class="fs-8 text-uppercase text-muted fw-bold" style="letter-spacing:.06em">Open Graph</div></div>
        <div class="col-md-6"><label class="form-label fs-7 mb-0">OG titolo</label>
          <div class="ins-input-icon"><span class="ico"><lucide-icon name="share-2" [size]="16"></lucide-icon></span>
          <input class="form-control" [(ngModel)]="form.og_title" maxlength="120" [class.is-invalid]="err['og_title']" placeholder="Vuoto = titolo SEO"></div>
          <div class="d-flex justify-content-end fs-8 text-muted"><span>{{ (form.og_title || '').length }}/120</span></div>
        </div>
        <div class="col-md-6"><label class="form-label fs-7 mb-0">OG description</label>
          <div class="ins-input-icon tall"><span class="ico"><lucide-icon name="align-left" [size]="16"></lucide-icon></span>
          <textarea class="form-control" rows="2" [(ngModel)]="form.og_description" maxlength="300" [class.is-invalid]="err['og_description']" placeholder="Vuoto = meta description"></textarea></div>
          <div class="d-flex justify-content-end fs-8 text-muted"><span>{{ (form.og_description || '').length }}/300</span></div>
        </div>
        <div class="col-12">
          <div class="p-3 rounded-3 border d-flex gap-3 align-items-start" style="background:#F8FAFC">
            <div class="cms-cover-prev flex-shrink-0" [style.background-image]="coverPreview ? 'url(' + coverPreview + ')' : null" style="width:96px;height:64px">
              <span *ngIf="!coverPreview" class="text-muted fs-8">No img</span>
            </div>
            <div class="min-w-0">
              <div class="fs-8 text-uppercase text-muted fw-bold mb-1" style="letter-spacing:.06em">Anteprima social</div>
              <div class="fw-semibold text-truncate">{{ form.og_title || form.seo_title || form.title || 'Titolo' }}</div>
              <div class="fs-7 text-muted text-truncate">{{ form.og_description || form.seo_description || 'Descrizione Open Graph' }}</div>
            </div>
          </div>
        </div>

        <div class="col-12 pt-2"><div class="fs-8 text-uppercase text-muted fw-bold" style="letter-spacing:.06em">Twitter / X</div></div>
        <div class="col-md-6"><label class="form-label fs-7 mb-0">Twitter titolo</label>
          <div class="ins-input-icon"><span class="ico"><lucide-icon name="message-circle" [size]="16"></lucide-icon></span>
          <input class="form-control" [(ngModel)]="form.twitter_title" maxlength="120" [class.is-invalid]="err['twitter_title']" placeholder="Vuoto = OG / SEO"></div>
        </div>
        <div class="col-md-6"><label class="form-label fs-7 mb-0">Twitter description</label>
          <div class="ins-input-icon tall"><span class="ico"><lucide-icon name="align-left" [size]="16"></lucide-icon></span>
          <textarea class="form-control" rows="2" [(ngModel)]="form.twitter_description" maxlength="300" [class.is-invalid]="err['twitter_description']" placeholder="Vuoto = OG / meta description"></textarea></div>
        </div>
      </ng-container>
      <ng-container *ngIf="key !== 'cms-pages'">
      <div class="col-12 d-flex flex-wrap justify-content-between align-items-center gap-2" *ngIf="key === 'categories'">
        <div class="fs-8 text-muted mb-0">Compila titolo e meta description dal nome categoria.</div>
        <button type="button" class="btn btn-sm btn-outline-primary" (click)="autoFillSeo()">
          <lucide-icon name="wand-sparkles" [size]="14"></lucide-icon> Compila automaticamente
        </button>
      </div>
      <div class="col-12" *ngIf="key === 'categories'">
        <label class="form-label fs-7 mb-1">Foto categoria</label>
        <div class="d-flex flex-wrap align-items-start gap-3 p-3 rounded-3 border bg-light">
          <div class="cms-cover-prev" [style.background-image]="coverPreview ? 'url(' + coverPreview + ')' : null">
            <span *ngIf="!coverPreview" class="text-muted fs-8">Nessuna</span>
          </div>
          <div class="flex-grow-1">
            <div class="d-flex flex-wrap gap-2 mb-1">
              <label class="btn btn-sm btn-outline-primary mb-0" [class.disabled]="!form.id || coverBusy">
                <lucide-icon name="upload" [size]="14"></lucide-icon> Carica
                <input type="file" hidden accept="image/png,image/jpeg,image/webp" (change)="uploadCategoryImage($event)" [disabled]="!form.id || coverBusy">
              </label>
              <button type="button" class="btn btn-sm btn-outline-danger" *ngIf="form.image_path || coverPreview" (click)="clearCategoryImage()" [disabled]="coverBusy">Rimuovi</button>
            </div>
            <div class="fs-8 text-muted" *ngIf="!form.id">Salva prima la categoria, poi carica la foto.</div>
            <div class="fs-8 text-muted" *ngIf="form.id">JPG/PNG/WebP, max 5 MB. Mostrata in home e nell'elenco categorie.</div>
          </div>
        </div>
      </div>
      <div class="col-12" *ngIf="key === 'banners'">
        <label class="form-label fs-7 mb-1">Immagine banner</label>
        <div class="d-flex flex-wrap align-items-start gap-3 p-3 rounded-3 border bg-light">
          <div class="cms-cover-prev" [style.background-image]="coverPreview ? 'url(' + coverPreview + ')' : null">
            <span *ngIf="!coverPreview" class="text-muted fs-8">Nessuna</span>
          </div>
          <div class="flex-grow-1">
            <label class="btn btn-sm btn-outline-primary mb-1" [class.disabled]="!form.id || coverBusy">
              <lucide-icon name="upload" [size]="14"></lucide-icon> Importa immagine
              <input type="file" hidden accept="image/png,image/jpeg,image/webp" (change)="uploadBannerImage($event)" [disabled]="!form.id || coverBusy">
            </label>
            <div class="fs-8 text-muted" *ngIf="!form.id">Salva prima il banner, poi importa l'immagine.</div>
            <div class="fs-8 text-muted" *ngIf="form.id">JPG/PNG/WebP, massimo 5 MB.</div>
          </div>
        </div>
      </div>
      <ng-container *ngFor="let f of res.fields">
        <div *ngIf="!((key === 'categories' || key === 'banners') && f.k === 'image_path')" [class]="f.t === 'textarea' || f.t === 'json' || f.t === 'rich' ? 'col-12' : 'col-md-6'">
          <label class="form-label fs-7 mb-0">{{ f.l }}</label>
          <div *ngIf="f.t === 'text'" class="ins-input-icon"><span class="ico"><lucide-icon [name]="fieldIcon(f.k)" [size]="15"></lucide-icon></span>
            <input class="form-control form-control-sm" [(ngModel)]="form[f.k]" [name]="f.k" [ngModelOptions]="{standalone: true}" [placeholder]="f.ph || ''" [class.is-invalid]="err[f.k]"></div>
          <div *ngIf="f.t === 'number'" class="ins-input-icon"><span class="ico"><lucide-icon name="euro" [size]="15"></lucide-icon></span>
            <input type="number" class="form-control form-control-sm" [(ngModel)]="form[f.k]" [name]="f.k" [ngModelOptions]="{standalone: true}" [placeholder]="f.ph || ''" [class.is-invalid]="err[f.k]"></div>
          <div *ngIf="f.t === 'date'" class="ins-input-icon"><span class="ico"><lucide-icon name="calendar" [size]="15"></lucide-icon></span>
            <input type="datetime-local" class="form-control form-control-sm" [(ngModel)]="form[f.k]" [name]="f.k" [ngModelOptions]="{standalone: true}" [class.is-invalid]="err[f.k]"></div>
          <div *ngIf="f.t === 'textarea'" class="ins-input-icon tall"><span class="ico"><lucide-icon name="align-left" [size]="15"></lucide-icon></span>
            <textarea class="form-control form-control-sm" rows="3" [(ngModel)]="form[f.k]" [name]="f.k" [ngModelOptions]="{standalone: true}" [placeholder]="f.ph || ''"></textarea></div>
          <div *ngIf="f.t === 'json'" class="ins-input-icon tall"><span class="ico"><lucide-icon name="file-text" [size]="15"></lucide-icon></span>
            <textarea class="form-control form-control-sm font-monospace" rows="6" [(ngModel)]="form[f.k]" [name]="f.k" [ngModelOptions]="{standalone: true}" [placeholder]="f.ph || ''" [class.is-invalid]="err[f.k]"></textarea></div>
          <ins-rich-editor *ngIf="f.t === 'rich'" [(ngModel)]="form[f.k]" [name]="f.k" [ngModelOptions]="{standalone: true}" output="plain" size="md" [invalid]="!!err[f.k]" [placeholder]="f.ph || 'Contenuto...'"></ins-rich-editor>
          <div class="fs-8 text-muted" *ngIf="f.t === 'rich'">Riga vuota = nuovo paragrafo; "- " elenco; **grassetto**.</div>
          <select *ngIf="f.t === 'select'" class="form-select form-select-sm" [(ngModel)]="form[f.k]" [name]="f.k" [ngModelOptions]="{standalone: true}" [class.is-invalid]="err[f.k]"><option *ngFor="let o of f.o" [value]="o">{{ o || '—' }}</option></select>
          <div *ngIf="f.t === 'bool'" class="form-check form-switch"><input type="checkbox" class="form-check-input" [(ngModel)]="form[f.k]" [name]="f.k" [ngModelOptions]="{standalone: true}"></div>
          <select *ngIf="f.t === 'ref'" class="form-select form-select-sm" [attr.data-field]="f.k" [(ngModel)]="form[f.k]" [name]="f.k" [ngModelOptions]="{standalone: true}" [class.is-invalid]="err[f.k]">
            <option [ngValue]="null">{{ f.none || '—' }}</option>
            <option *ngFor="let o of opts[f.k] || []" [ngValue]="o.value">{{ o.label }}</option>
          </select>
          <div *ngIf="f.t === 'business'" class="position-relative">
            <div class="ins-input-icon"><span class="ico"><lucide-icon name="building-2" [size]="15"></lucide-icon></span>
            <input class="form-control form-control-sm" [attr.data-field]="f.k" placeholder="Cerca per nome attivita'..." [(ngModel)]="bizQ" (ngModelChange)="searchBiz($event)" [class.is-invalid]="err[f.k]" autocomplete="off"></div>
            <div class="fs-8 text-muted" *ngIf="form[f.k]">Selezionata: {{ bizLabel }} (#{{ form[f.k] }})</div>
            <div class="list-group position-absolute w-100 shadow-sm" style="z-index:5" *ngIf="bizResults.length">
              <button type="button" class="list-group-item list-group-item-action fs-7" *ngFor="let b of bizResults" (click)="pickBiz(f.k, b)">{{ b.name }} <span class="text-muted">— {{ b.city || b.primary_location?.city || '' }}</span></button>
            </div>
          </div>
          <div class="invalid-feedback d-block" *ngIf="err[f.k]">{{ err[f.k] }}</div>
        </div>
      </ng-container>
      </ng-container>
    </div>
    <div class="modal-footer"><button class="btn btn-light" (click)="form = null">Annulla</button><button class="btn btn-primary" (click)="save()" [disabled]="busy">Salva</button></div>
  </div></div></div>
  </ng-container>`,
})
export class AdminArchiveComponent implements OnInit {
  key = ''; res: Res | null = null; items: any[] = []; meta: any; q = ''; form: any = null; err: Record<string, string> = {}; busy = false; loading = false;
  coverPreview = ''; coverBusy = false;
  dtCols: { key: string; label: string; format?: (r: any) => string; html?: boolean }[] = [];
  /** Opzioni dei selettori (categoria padre, categoria, provincia, piano) al posto degli ID numerici. */
  opts: Record<string, { value: number; label: string }[]> = {};
  private refData: Partial<Record<Ref, any[]>> = {};
  bizQ = ''; bizLabel = ''; bizResults: any[] = []; private bizTimer: any;
  constructor(private api: ApiService, private toast: ToastService, private confirm: ConfirmService, private route: ActivatedRoute) {}
  ngOnInit() {
    this.route.paramMap.subscribe(pm => {
      this.key = pm.get('resource') || this.route.snapshot.data['resource'] || 'categories';
      this.res = RES[this.key] || null;
      this.q = '';
      this.items = [];
      this.meta = null;
      this.form = null;
      if (!this.res) { this.dtCols = []; return; }
      this.buildCols();
      this.load(1);
    });
  }
  lbl(c: string) {
    if (c === 'published_at') { return 'Pubblicata'; }
    if (c === 'updated_at') { return 'Aggiornata'; }
    return this.res!.fields.find(f => f.k === c)?.l || (c === 'depth' ? 'Livello' : c);
  }
  fieldIcon(k: string): string {
    const map: Record<string, string> = {
      name: 'type', title: 'type', slug: 'link', email: 'mail', phone: 'phone', website: 'globe',
      url: 'link', link: 'link', city: 'map-pin', address: 'map-pin', code: 'tag', sku: 'tag',
      price: 'euro', amount: 'euro', description: 'align-left', notes: 'align-left',
      subject: 'tag', message: 'message-circle', icon: 'sparkles', color: 'palette',
    };
    if (map[k]) { return map[k]; }
    if (k.includes('email')) { return 'mail'; }
    if (k.includes('phone') || k.includes('tel')) { return 'phone'; }
    if (k.includes('url') || k.includes('link') || k.includes('slug')) { return 'link'; }
    if (k.includes('date') || k.endsWith('_at')) { return 'calendar'; }
    if (k.includes('city') || k.includes('address') || k.includes('geo')) { return 'map-pin'; }
    return 'pencil';
  }
  show(v: any) { return v === true ? 'Si' : v === false ? 'No' : v ?? '—'; }
  private fmtDate(v: any) { return v ? new Date(v).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) : '—'; }
  private buildCols() {
    const esc = (v: string) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const boolKeys = new Set(['is_active', 'is_approved']);
    this.dtCols = [
      { key: 'id', label: 'ID' },
      ...this.res!.cols.map(c => ({
        key: c,
        label: this.lbl(c),
        html: c === 'status' || boolKeys.has(c),
        format: (r: any) => {
          if (c === 'published_at' || c === 'updated_at' || c.endsWith('_at')) { return this.fmtDate(r[c]); }
          if (c === 'status') {
            const s = r.status || '';
            const label = this.key === 'cms-pages'
              ? (s === 'published' ? 'Pubblicata' : 'Bozza')
              : s;
            return `<span class="badge-status ${esc(s)}">${esc(label)}</span>`;
          }
          if (boolKeys.has(c)) {
            const on = !!r[c];
            return `<span class="badge-status ${on ? 'active' : 'inactive'}">${on ? 'Si' : 'No'}</span>`;
          }
          const pad = c === 'name' && r.depth ? '\u2003'.repeat(r.depth) + '\u2514 ' : '';
          return pad + this.show(r[c]);
        },
      })),
    ];
  }
  load(page: number) {
    this.loading = true;
    this.api.page<any>('/admin/' + this.key, { page, q: this.q, per_page: 50 }).subscribe({
      next: r => { this.items = r.items; this.meta = r.meta; this.loading = false; },
      error: e => { this.loading = false; this.toast.error(apiError(e)); },
    });
  }
  private loadRef(r: Ref): Promise<any[]> {
    if (this.refData[r]) { return Promise.resolve(this.refData[r]!); }
    const src = r === 'categories' ? this.api.page<any>('/admin/categories', { per_page: 200 }).pipe(map(x => x.items))
      : r === 'provinces' ? this.api.get<any[]>('/admin/locations/provinces') : this.api.get<any[]>('/admin/plans');
    return firstValueFrom(src).then(list => this.refData[r] = list);
  }
  private async buildOptions(it: any) {
    for (const f of this.res!.fields.filter(x => x.t === 'ref')) {
      const list = await this.loadRef(f.r!);
      if (f.r === 'categories') {
        // albero per profondita'; per la categoria padre si escludono la categoria stessa e le sue discendenti
        const self = this.key === 'categories' && it?.path ? String(it.path) : null;
        this.opts[f.k] = list.filter(c => !self || (c.path !== self && !String(c.path).startsWith(self + '/')))
          .map(c => ({ value: c.id, label: '\u2003'.repeat(c.depth || 0) + (c.depth ? '\u2514 ' : '') + c.name + (c.is_active ? '' : ' (disattiva)') }));
      } else if (f.r === 'provinces') {
        this.opts[f.k] = list.map(p => ({ value: p.id, label: `${p.name} (${p.code || p.abbreviation || p.sigla || ''})`.replace(' ()', '') }));
      } else {
        this.opts[f.k] = list.map(p => ({ value: p.id, label: `${p.name} (${p.code})` }));
      }
    }
  }
  searchBiz(q: string) {
    clearTimeout(this.bizTimer);
    if (!q || q.length < 2) { this.bizResults = []; return; }
    this.bizTimer = setTimeout(() => this.api.page<any>('/admin/businesses', { q, per_page: 8 }).subscribe(r => this.bizResults = r.items), 250);
  }
  pickBiz(k: string, b: any) { this.form[k] = b.id; this.bizLabel = b.name; this.bizQ = b.name; this.bizResults = []; }
  edit(it: any) {
    this.buildOptions(it).catch(e => this.toast.error(apiError(e)));
    this.bizQ = ''; this.bizLabel = ''; this.bizResults = [];
    this.coverPreview = '';
    if (it?.business_id && this.res!.fields.some(x => x.t === 'business')) {
      this.api.get<any>('/admin/businesses/' + it.business_id).subscribe({ next: b => { this.bizLabel = (b.business || b).name; this.bizQ = this.bizLabel; } });
    }
    this.err = {}; const f: any = { id: it?.id };
    this.res!.fields.forEach(x => {
      let v = it ? it[x.k] : (x.t === 'bool' ? (x.k === 'seo_noindex' || x.k === 'seo_nofollow' ? false : true) : (x.k === 'status' && this.key === 'cms-pages' ? 'draft' : (x.k === 'schema_org_type' ? '' : (x.k === 'sort_order' ? 0 : null))));
      if (x.t === 'json') { v = v ? JSON.stringify(v, null, 2) : ''; }
      if (x.t === 'rich') { v = v ? richToText(v) : ''; }
      if (x.t === 'date' && v) { v = String(v).slice(0, 16); }
      if (x.t === 'select' && v != null) { v = String(v); }
      if (x.t === 'bool') { v = !!v; }
      if (x.t === 'number' && x.k === 'sort_order' && (v === null || v === undefined || v === '')) { v = 0; }
      f[x.k] = v;
    });
    if (this.key === 'cms-pages') {
      this.coverPreview = it?.cover_url || '';
      f.cover_path = it?.cover_path || null;
    }
    if (this.key === 'categories') {
      this.coverPreview = it?.image_url || '';
      f.image_path = it?.image_path || null;
    }
    if (this.key === 'banners') {
      this.coverPreview = it?.image_url || '';
      f.image_path = it?.image_path || null;
    }
    this.form = f;
  }
  uploadBannerImage(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !this.form?.id) { return; }
    this.coverBusy = true;
    const fd = new FormData();
    fd.append('file', file);
    this.api.upload<any>(`/admin/banners/${this.form.id}/image`, fd).subscribe({
      next: r => { this.coverBusy = false; this.form.image_path = r.image_path; this.coverPreview = r.image_url || ''; this.toast.ok('Immagine banner importata'); this.load(this.meta?.pagination?.page || 1); },
      error: e => { this.coverBusy = false; this.toast.error(apiError(e)); },
    });
  }
  uploadCategoryImage(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !this.form?.id) { return; }
    this.coverBusy = true;
    const fd = new FormData();
    fd.append('file', file);
    this.api.upload<any>(`/admin/categories/${this.form.id}/image`, fd).subscribe({
      next: r => {
        this.coverBusy = false;
        this.form.image_path = r.image_path;
        this.coverPreview = r.image_url || '';
        this.toast.ok('Foto categoria aggiornata');
        this.load(this.meta?.pagination?.page || 1);
      },
      error: e => { this.coverBusy = false; this.toast.error(apiError(e)); },
    });
  }
  clearCategoryImage() {
    if (!this.form?.id) { this.form.image_path = null; this.coverPreview = ''; return; }
    this.coverBusy = true;
    this.api.delete<any>(`/admin/categories/${this.form.id}/image`).subscribe({
      next: () => {
        this.coverBusy = false;
        this.form.image_path = null;
        this.coverPreview = '';
        this.toast.ok('Foto rimossa');
        this.load(this.meta?.pagination?.page || 1);
      },
      error: e => { this.coverBusy = false; this.toast.error(apiError(e)); },
    });
  }
  uploadCover(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !this.form?.id) { return; }
    this.coverBusy = true;
    const fd = new FormData();
    fd.append('file', file);
    this.api.upload<any>(`/admin/cms-pages/${this.form.id}/cover`, fd).subscribe({
      next: r => {
        this.coverBusy = false;
        this.form.cover_path = r.cover_path;
        this.coverPreview = r.cover_url || '';
        this.toast.ok('Copertina aggiornata');
      },
      error: e => { this.coverBusy = false; this.toast.error(apiError(e)); },
    });
  }
  clearCover() {
    if (!this.form?.id) { this.form.cover_path = null; this.coverPreview = ''; return; }
    this.coverBusy = true;
    this.api.delete<any>(`/admin/cms-pages/${this.form.id}/cover`).subscribe({
      next: () => { this.coverBusy = false; this.form.cover_path = null; this.coverPreview = ''; this.toast.ok('Copertina rimossa'); },
      error: e => {
        this.api.put(`/admin/cms-pages/${this.form.id}`, this.cmsBody({ cover_path: null })).subscribe({
          next: () => { this.coverBusy = false; this.form.cover_path = null; this.coverPreview = ''; this.toast.ok('Copertina rimossa'); },
          error: e2 => { this.coverBusy = false; this.toast.error(apiError(e2 || e)); },
        });
      },
    });
  }
  save() {
    if (this.key === 'cms-pages') {
      const body = this.cmsBody({
        published_at: this.form.published_at || null,
      });
      this.busy = true;
      (this.form.id ? this.api.put(`/admin/cms-pages/${this.form.id}`, body) : this.api.post('/admin/cms-pages', body)).subscribe({
        next: () => { this.busy = false; this.form = null; this.toast.ok('Salvato'); this.load(this.meta?.pagination?.page || 1); },
        error: e => { this.busy = false; this.err = fieldErrors(e); this.toast.error(apiError(e)); },
      });
      return;
    }
    const body: any = {};
    try {
      this.res!.fields.forEach(x => {
        let v = this.form[x.k];
        if (v === '' || v === undefined) { v = null; }
        if (x.t === 'json' && v) { v = JSON.parse(v); }
        if (x.t === 'rich') { v = richFromText(v || ''); }
        if (x.t === 'bool') { v = !!v; }
        if (x.t === 'number') {
          // categories/banners sort_order e' NOT NULL: non inviare null
          if (v === null || v === '') {
            v = x.k === 'sort_order' ? 0 : null;
          } else {
            v = Number(v);
            if (!Number.isFinite(v)) { v = x.k === 'sort_order' ? 0 : null; }
          }
        }
        if (x.k === 'status_code' && v) { v = +v; }
        body[x.k] = v;
      });
    } catch { this.err = { options: 'JSON non valido' }; return; }
    this.busy = true;
    (this.form.id ? this.api.put(`/admin/${this.key}/${this.form.id}`, body) : this.api.post(`/admin/${this.key}`, body)).subscribe({
      next: () => { this.busy = false; this.form = null; this.toast.ok('Salvato'); this.load(this.meta?.pagination?.page || 1); },
      error: e => { this.busy = false; this.err = fieldErrors(e); this.toast.error(apiError(e)); },
    });
  }
  async remove(it: any) {
    const ok = await this.confirm.confirm({
      title: 'Eliminare elemento?',
      text: `Eliminare l'elemento #${it.id}?`,
      confirmText: 'Elimina',
      danger: true,
    });
    if (!ok) { return; }
    this.api.delete(`/admin/${this.key}/${it.id}`).subscribe({ next: () => { this.toast.ok('Eliminato'); this.load(1); }, error: e => this.toast.error(apiError(e)) });
  }
  autoFillSeo() {
    if (!this.form) { return; }
    if (this.key === 'cms-pages') {
      const title = String(this.form.title || 'Pagina').trim();
      const plain = String(this.form.content || '').replace(/\s+/g, ' ').trim();
      const seoTitle = title.slice(0, 70);
      const seoDesc = (plain || `${title}: informazioni e dettagli su BizWeek.`).slice(0, 170);
      this.form.seo_title = seoTitle;
      this.form.seo_description = seoDesc;
      this.form.seo_keywords = [title, 'BizWeek', 'pagina'].filter(Boolean).join(', ').slice(0, 500);
      this.form.canonical_path = this.form.canonical_path || ('/pagine/' + String(this.form.slug || '').trim());
      this.form.og_title = seoTitle;
      this.form.og_description = seoDesc;
      this.form.twitter_title = seoTitle;
      this.form.twitter_description = seoDesc;
      if (!this.form.schema_org_type) { this.form.schema_org_type = 'WebPage'; }
      this.toast.ok('Campi SEO compilati: controlla e salva');
      return;
    }
    if (this.key === 'categories') {
      const name = String(this.form.name || 'Categoria').trim();
      const desc = String(this.form.description || '').replace(/\s+/g, ' ').trim();
      this.form.seo_title = `${name} in Italia | BizWeek`.slice(0, 70);
      this.form.seo_description = (desc || `Scopri le attivita' della categoria ${name} su BizWeek: contatti, orari e recensioni.`).slice(0, 170);
      this.toast.ok('Campi SEO compilati: controlla e salva');
    }
  }
  private cmsSeoFrom(src: any): Record<string, any> {
    return {
      seo_title: src.seo_title ?? null,
      seo_description: src.seo_description ?? null,
      seo_keywords: src.seo_keywords ?? null,
      seo_author: src.seo_author ?? null,
      og_title: src.og_title ?? null,
      og_description: src.og_description ?? null,
      twitter_title: src.twitter_title ?? null,
      twitter_description: src.twitter_description ?? null,
      seo_noindex: !!src.seo_noindex,
      seo_nofollow: !!src.seo_nofollow,
      canonical_path: src.canonical_path || null,
      schema_org_type: src.schema_org_type || null,
      schema_org_json: src.schema_org_json || null,
    };
  }
  private cmsBody(extra: Record<string, any> = {}): any {
    return {
      title: this.form.title,
      slug: this.form.slug,
      content: this.form.content ? richFromText(this.form.content) : { type: 'doc', content: [] },
      status: this.form.status || 'draft',
      cover_path: this.form.cover_path ?? null,
      ...this.cmsSeoFrom(this.form),
      ...extra,
    };
  }
  setCmsStatus(it: any, status: 'draft' | 'published') {
    const body: any = {
      title: it.title, slug: it.slug, content: it.content,
      ...this.cmsSeoFrom(it), status,
    };
    if (status === 'published') { body.published_at = it.published_at || new Date().toISOString().slice(0, 19).replace('T', ' '); }
    this.api.put(`/admin/cms-pages/${it.id}`, body).subscribe({
      next: () => { this.toast.ok(status === 'published' ? 'Pagina pubblicata' : 'Pagina in bozza'); this.load(this.meta?.pagination?.page || 1); },
      error: e => this.toast.error(apiError(e)),
    });
  }
  duplicateCms(it: any) {
    const slugBase = (it.slug || 'pagina') + '-copia';
    const body = {
      title: (it.title || 'Pagina') + ' (copia)',
      slug: slugBase + '-' + Date.now().toString(36).slice(-4),
      content: it.content || { type: 'doc', content: [] },
      ...this.cmsSeoFrom(it),
      status: 'draft',
      published_at: null,
    };
    this.api.post('/admin/cms-pages', body).subscribe({
      next: () => { this.toast.ok('Copia creata'); this.load(1); },
      error: e => this.toast.error(apiError(e)),
    });
  }
  bulkRemove(ids: (string | number)[]) {
    this.api.post<any>(`/admin/${this.key}/bulk-delete`, { ids }).subscribe({
      next: r => {
        const msg = r.deleted + ' eliminati' + (r.skipped ? `, ${r.skipped} saltati` : '');
        this.toast.ok(msg);
        this.load(1);
      },
      error: e => this.toast.error(apiError(e)),
    });
  }
}

/** Abbonamenti e pagamenti (una vista per route via data.mode). Fatture via action sugli abbonamenti. */
@Component({
  selector: 'ins-admin-billing', standalone: true, imports: [...COMMON, ...SHARED, FormsModule],
  template: `
  <div class="page-hero d-flex flex-wrap justify-content-between align-items-end gap-2">
    <div>
      <div class="text-uppercase fw-bold opacity-75 fs-8 mb-1" style="letter-spacing:.08em">Ricavi</div>
      <h1 class="h3 mb-1">{{ pageTitle }}</h1>
      <p class="mb-0 opacity-75 fs-7">{{ pageSubtitle }}</p>
    </div>
  </div>
  <div class="card border-0 shadow-sm mb-3" *ngIf="mode === 'sub' && canManage" style="border-radius:1.1rem"><div class="card-body row g-2 align-items-end">
    <div class="col-12 fw-semibold fs-7 text-muted text-uppercase" style="letter-spacing:.06em">Assegna piano manualmente</div>
    <div class="col-md-3 position-relative">
      <label class="form-label fs-8 mb-0">Attivita' *</label>
      <input class="form-control form-control-sm" placeholder="Cerca per nome attivita'..." [(ngModel)]="assignBizQ" (ngModelChange)="searchAssignBiz($event)" autocomplete="off">
      <div class="fs-8 text-muted" *ngIf="assign.business_id">Selezionata: {{ assign.business_name }} (#{{ assign.business_id }})</div>
      <div class="list-group position-absolute w-100 shadow-sm" style="z-index:5" *ngIf="assignBizResults.length">
        <button type="button" class="list-group-item list-group-item-action fs-7" *ngFor="let b of assignBizResults" (click)="pickAssignBiz(b)">{{ b.name }} <span class="text-muted">— {{ b.city || b.primary_location?.city || '' }}</span></button>
      </div>
    </div>
    <div class="col-md-3 position-relative">
      <label class="form-label fs-8 mb-0">Utente *</label>
      <input class="form-control form-control-sm" placeholder="Cerca utente (solo ruolo user)..." [(ngModel)]="assignUserQ" (ngModelChange)="searchAssignUser($event)" autocomplete="off">
      <div class="fs-8 text-muted" *ngIf="assign.user_id">{{ assign.user_name }} <span *ngIf="assign.user_email">&lt;{{ assign.user_email }}&gt;</span></div>
      <div class="list-group position-absolute w-100 shadow-sm" style="z-index:5" *ngIf="assignUserResults.length">
        <button type="button" class="list-group-item list-group-item-action fs-7" *ngFor="let u of assignUserResults" (click)="pickAssignUser(u)">{{ u.first_name }} {{ u.last_name }} <span class="text-muted">{{ u.email }}</span></button>
      </div>
    </div>
    <div class="col-md-2"><label class="form-label fs-8 mb-0">Piano</label>
      <select class="form-select form-select-sm" [(ngModel)]="assign.plan_code"><option *ngFor="let p of plans" [value]="p.code">{{ p.label }}</option></select>
    </div>
    <div class="col-md-2"><label class="form-label fs-8 mb-0">Metodi di pagamento</label>
      <select class="form-select form-select-sm" [(ngModel)]="assign.payment_method">
        <option *ngFor="let m of payMethods" [value]="m.value">{{ m.label }}</option>
      </select>
    </div>
    <div class="col-md-1"><label class="form-label fs-8 mb-0">Periodicita'</label>
      <select class="form-select form-select-sm" [(ngModel)]="assign.interval" (ngModelChange)="recalcAssignUntil()">
        <option value="month">Mensile</option>
        <option value="year">Annuale</option>
      </select>
    </div>
    <div class="col-md-2"><label class="form-label fs-8 mb-0">Valido fino al</label>
      <input type="date" class="form-control form-control-sm" [(ngModel)]="assign.until" title="Fino al">
    </div>
    <div class="col-md-1"><button class="btn btn-sm btn-primary" type="button" (click)="assignPlan()" [disabled]="!assign.business_id || !assign.user_id">Assegna</button></div>
  </div></div>
  <ins-datatable
    [columns]="dtCols"
    [rows]="items"
    [title]="pageTitle"
    [filename]="mode"
    [serverMeta]="meta"
    [loading]="loading"
    [deletable]="mode === 'sub' && canManage"
    [selectable]="mode === 'sub' && canManage"
    (pageChange)="load($event)"
    (searchChange)="q=$event; load(1)"
    (deleteMany)="bulkDeleteSubs($event)">
    <ng-template #rowActions let-row>
      <ng-container *ngIf="mode === 'sub' && canManage">
        <button type="button" class="btn-icon info" (click)="openPlanModal(row)" title="Modifica / assegna piano" aria-label="Modifica piano"><lucide-icon name="pencil" [size]="15"></lucide-icon></button>
        <button type="button" class="btn-icon primary" *ngIf="row.latest_invoice_id" (click)="downloadInvoice(row)" title="Scarica fattura" aria-label="Scarica fattura"><lucide-icon name="file-text" [size]="15"></lucide-icon></button>
        <button type="button" class="btn-icon warning" *ngIf="isLive(row) && !row.cancel_at_period_end" (click)="setCancelAtEnd(row, true)" title="Disdici a fine periodo" aria-label="Disdici a fine periodo"><lucide-icon name="calendar-clock" [size]="15"></lucide-icon></button>
        <button type="button" class="btn-icon success" *ngIf="isLive(row) && row.cancel_at_period_end" (click)="setCancelAtEnd(row, false)" title="Annulla disdetta" aria-label="Annulla disdetta"><lucide-icon name="undo-2" [size]="15"></lucide-icon></button>
        <button type="button" class="btn-icon danger" *ngIf="row.status !== 'canceled' && row.status !== 'expired'" (click)="cancelNow(row)" title="Disattiva subito" aria-label="Disattiva subito"><lucide-icon name="ban" [size]="15"></lucide-icon></button>
        <button type="button" class="btn-icon danger" (click)="deleteSub(row)" title="Elimina abbonamento" aria-label="Elimina abbonamento"><lucide-icon name="trash-2" [size]="15"></lucide-icon></button>
        <a class="btn-icon neutral" *ngIf="row.business_id" routerLink="/admin/attivita" [queryParams]="{q: row.business?.name || row.business_id}" title="Apri attivita'" aria-label="Apri attivita'"><lucide-icon name="building-2" [size]="15"></lucide-icon></a>
      </ng-container>
      <button type="button" class="btn-icon danger" *ngIf="mode === 'pay' && canManage && (row.status === 'succeeded' || row.status === 'partially_refunded')" (click)="refund(row)" title="Rimborsa" aria-label="Rimborsa"><lucide-icon name="ban" [size]="15"></lucide-icon></button>
    </ng-template>
  </ins-datatable>

  <div class="modal d-block ins-modal-backdrop" *ngIf="planForm"><div class="modal-dialog modal-dialog-centered modal-lg ins-modal"><div class="modal-content">
    <div class="modal-header">
      <div>
        <div class="fs-8 text-uppercase text-muted fw-bold" style="letter-spacing:.08em">Abbonamento</div>
        <h5 class="modal-title mb-1">Modifica piano — {{ planForm.business_name || ("Attivita' #" + planForm.business_id) }}</h5>
        <div class="d-flex flex-wrap gap-2 align-items-center">
          <span class="badge badge-plan" [ngClass]="planForm.current_plan_code">{{ planLabel(planForm.current_plan_code) }}</span>
          <span class="badge-status" [ngClass]="planForm.status">{{ subStatusLabel(planForm.status) }}</span>
          <span class="fs-8 text-muted" *ngIf="planForm.gateway">Gateway: {{ planForm.gateway }}</span>
        </div>
      </div>
      <button class="btn-close" type="button" (click)="planForm = null"></button>
    </div>
    <div class="modal-body row g-3">
      <div class="col-12">
        <div class="p-3 rounded-3 border bg-light row g-2 mb-0">
          <div class="col-md-6"><div class="fs-8 text-muted mb-0">Attivita'</div><div class="fw-semibold">{{ planForm.business_name || ('#' + planForm.business_id) }}</div></div>
          <div class="col-md-3"><div class="fs-8 text-muted mb-0">Inizio periodo</div><div>{{ planForm.period_start || '—' }}</div></div>
          <div class="col-md-3"><div class="fs-8 text-muted mb-0">Fine periodo</div><div>{{ planForm.period_end || '—' }}</div></div>
        </div>
      </div>
      <div class="col-md-6 position-relative">
        <label class="form-label fs-7 mb-0">Utente *</label>
        <input class="form-control" placeholder="Cerca utente (solo ruolo user)..." [(ngModel)]="planUserQ" (ngModelChange)="searchPlanUser($event)" autocomplete="off">
        <div class="fs-8 text-muted" *ngIf="planForm.user_id">{{ planForm.user_name }} <span *ngIf="planForm.user_email">&lt;{{ planForm.user_email }}&gt;</span></div>
        <div class="list-group position-absolute w-100 shadow-sm" style="z-index:5" *ngIf="planUserResults.length">
          <button type="button" class="list-group-item list-group-item-action fs-7" *ngFor="let u of planUserResults" (click)="pickPlanUser(u)">{{ u.first_name }} {{ u.last_name }} <span class="text-muted">{{ u.email }}</span></button>
        </div>
      </div>
      <div class="col-md-6"><label class="form-label fs-7 mb-0">Piano</label>
        <select class="form-select" [(ngModel)]="planForm.plan_code"><option *ngFor="let p of plans" [value]="p.code">{{ p.label }}</option></select>
      </div>
      <div class="col-md-6"><label class="form-label fs-7 mb-0">Stato abbonamento</label>
        <select class="form-select" [(ngModel)]="planForm.status">
          <option *ngFor="let st of subStatuses" [value]="st.value">{{ st.label }}</option>
        </select>
        <div class="fs-8 text-muted">Cambia lo stato senza dover cancellare e riassegnare il piano.</div>
      </div>
      <div class="col-md-6"><label class="form-label fs-7 mb-0">Metodi di pagamento</label>
        <select class="form-select" [(ngModel)]="planForm.payment_method">
          <option *ngFor="let m of payMethods" [value]="m.value">{{ m.label }}</option>
        </select>
        <div class="fs-8 text-muted">Metodo registrato sul pagamento dell'abbonamento.</div>
      </div>
      <div class="col-md-4"><label class="form-label fs-7 mb-0">Periodicita'</label>
        <select class="form-select" [(ngModel)]="planForm.interval" (ngModelChange)="recalcPlanUntil()">
          <option value="month">Mensile</option>
          <option value="year">Annuale</option>
        </select>
        <div class="fs-8 text-muted">La scadenza si calcola dalla data di attivazione.</div>
      </div>
      <div class="col-md-4"><label class="form-label fs-7 mb-0">Data di attivazione</label>
        <div class="ins-input-icon"><span class="ico"><lucide-icon name="calendar" [size]="16"></lucide-icon></span>
        <input type="date" class="form-control" [(ngModel)]="planForm.activated_at" (ngModelChange)="recalcPlanUntil()"></div>
      </div>
      <div class="col-md-4"><label class="form-label fs-7 mb-0">Valido fino al</label>
        <div class="ins-input-icon"><span class="ico"><lucide-icon name="calendar" [size]="16"></lucide-icon></span>
        <input type="date" class="form-control" [(ngModel)]="planForm.until"></div>
        <div class="fs-8 text-muted">Calcolata automaticamente; puoi correggerla.</div>
      </div>
      <div class="col-12">
        <div class="form-check">
          <input class="form-check-input" type="checkbox" id="sub-cap" [(ngModel)]="planForm.cancel_at_period_end" [disabled]="planForm.status === 'canceled' || planForm.status === 'expired'">
          <label class="form-check-label fs-7" for="sub-cap">Disdici a fine periodo</label>
        </div>
      </div>
      <div class="col-12 fs-8 text-muted">Se cambi piano, l'abbonamento precedente viene chiuso e ne viene creato uno nuovo. Se cambi solo stato o scadenza, il record resta lo stesso.</div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-light" type="button" (click)="planForm = null">Annulla</button>
      <button class="btn btn-outline-primary" type="button" *ngIf="planForm.latest_invoice_id" (click)="downloadInvoice(planForm)" [disabled]="planBusy">
        <lucide-icon name="file-text" [size]="14"></lucide-icon> Scarica fattura
      </button>
      <button class="btn btn-primary" type="button" (click)="savePlanModal()" [disabled]="planBusy">Salva abbonamento</button>
    </div>
  </div></div></div>`,
})
export class AdminBillingComponent implements OnInit {
  mode: 'sub' | 'pay' = 'sub';
  items: any[] = []; meta: any; q = ''; loading = false;
  canManage = false;
  assign: any = { business_id: null, business_name: '', user_id: null, user_name: '', user_email: '', plan_code: 'BUSINESS', until: '', payment_method: 'bank_transfer', interval: 'month' };
  assignBizQ = ''; assignBizResults: any[] = []; private assignBizTimer: any;
  assignUserQ = ''; assignUserResults: any[] = []; private assignUserTimer: any;
  planUserQ = ''; planUserResults: any[] = []; private planUserTimer: any;
  plans: { code: string; label: string }[] = [];
  payMethods = [
    { value: 'card', label: 'Carta / Stripe' },
    { value: 'paypal', label: 'PayPal' },
    { value: 'nexi', label: 'Nexi' },
    { value: 'bank_transfer', label: 'Bonifico' },
    { value: 'cash', label: 'Contante' },
  ];
  subStatuses = [
    { value: 'active', label: 'Attivo' },
    { value: 'trialing', label: 'In prova' },
    { value: 'past_due', label: 'Pagamento in ritardo' },
    { value: 'canceled', label: 'Cancellato' },
    { value: 'expired', label: 'Scaduto' },
    { value: 'incomplete', label: 'Incompleto' },
  ];
  planForm: any = null; planBusy = false;
  dtCols: any[] = [];
  get pageTitle() {
    return ({ sub: 'Abbonamenti', pay: 'Pagamenti' } as const)[this.mode];
  }
  get pageSubtitle() {
    return ({
      sub: 'Assegnazioni manuali, fatture PDF, disdette ed export.',
      pay: 'Pagamenti ricevuti, rimborsi ed export contabile.',
    } as const)[this.mode];
  }
  constructor(private api: ApiService, private toast: ToastService, private confirm: ConfirmService, private route: ActivatedRoute, auth: AuthService) {
    this.canManage = auth.can('admin.billing.manage') || auth.isSuperAdmin;
  }
  ngOnInit() {
    this.api.get<any[]>('/admin/plans').subscribe({
      next: p => {
        this.plans = (p || []).map(x => ({ code: x.code, label: `${x.code} — ${x.name}` }));
        if (!this.plans.length) {
          this.plans = [
            { code: 'FREE', label: 'FREE — Gratuito' },
            { code: 'BUSINESS', label: 'BUSINESS — Business' },
            { code: 'PREMIUM', label: 'PREMIUM — Premium' },
            { code: 'PRO', label: 'PRO — Pro' },
          ];
        }
      },
      error: () => {
        this.plans = [
          { code: 'FREE', label: 'FREE — Gratuito' },
          { code: 'BUSINESS', label: 'BUSINESS — Business' },
          { code: 'PREMIUM', label: 'PREMIUM — Premium' },
          { code: 'PRO', label: 'PRO — Pro' },
        ];
      },
    });
    this.route.data.subscribe(d => {
      const m = d['mode'];
      this.mode = m === 'pay' ? 'pay' : 'sub';
      this.q = '';
      this.planForm = null;
      this.setCols();
      this.load(1);
    });
  }
  isLive(s: any) { return s.status === 'active' || s.status === 'trialing'; }
  planLabel(code: string) { return this.plans.find(p => p.code === code)?.label || code || '—'; }
  subStatusLabel(s: string) {
    return ({ active: 'Attivo', trialing: 'Prova', past_due: 'Scaduto', canceled: 'Cancellato', cancelled: 'Cancellato' } as Record<string, string>)[s] || s || '—';
  }
  private esc(v: string) { return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  private bizNameCell(row: any): string {
    const b = row?.business;
    const name = b?.name || (row?.business_id != null ? `#${row.business_id}` : '—');
    const deleted = !!b?.deleted_at;
    const badge = deleted ? ' <span class="badge bg-secondary" title="Attivita\' eliminata">Eliminata</span>' : '';
    return `${this.esc(String(name))}${badge}`;
  }
  private userNameCell(row: any): string {
    const u = row?.user;
    if (!u && !row?.user_id) { return '<span class="text-muted">—</span>'; }
    const name = `${u?.first_name || ''} ${u?.last_name || ''}`.trim() || (row?.user_id != null ? `#${row.user_id}` : '—');
    const email = u?.email ? `<div class="fs-8 text-muted">${this.esc(u.email)}</div>` : '';
    return `<div class="fw-semibold">${this.esc(String(name))}</div>${email}`;
  }
  private statusBadge(s: string, labels?: Record<string, string>) {
    const v = s || '';
    return `<span class="badge-status ${this.esc(v)}">${this.esc(labels?.[v] || v)}</span>`;
  }
  private payMethodBadge(p: any) {
    const raw = String(p?.method || p?.gateway || '').toLowerCase();
    const labels: Record<string, string> = {
      card: 'Carta', credit_card: 'Carta', stripe: 'Carta',
      paypal: 'PayPal',
      nexi: 'Nexi', xpay: 'Nexi',
      bank_transfer: 'Bonifico', bonifico: 'Bonifico', sepa_debit: 'Bonifico', sepa: 'Bonifico', bank: 'Bonifico',
      cash: 'Contante', contante: 'Contante', contanti: 'Contante',
      manual: 'Manuale', demo: 'Demo',
    };
    const label = labels[raw] || (raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : '—');
    return `<span class="badge-status ${raw === 'pending' ? 'pending' : 'draft'}">${this.esc(label)}</span>`;
  }
  private setCols() {
    const subLabels: Record<string, string> = {
      active: 'Attivo', trialing: 'Prova', past_due: 'Scaduto', canceled: 'Cancellato', cancelled: 'Cancellato',
    };
    const payLabels: Record<string, string> = {
      succeeded: 'Approvato', paid: 'Approvato', failed: 'Rifiutato', canceled: 'Rifiutato', cancelled: 'Rifiutato',
      pending: 'In attesa', refunded: 'Rimborsato', partially_refunded: 'Rimborso parziale', disputed: 'Contestato',
    };
    if (this.mode === 'sub') {
      this.dtCols = [
        { key: 'id', label: 'ID', width: '70px' },
        { key: '_biz', label: "Attivita'", html: true, format: (s: any) => this.bizNameCell(s) },
        { key: '_user', label: 'Utente', html: true, format: (s: any) => this.userNameCell(s) },
        {
          key: '_plan', label: 'Piano', html: true,
          format: (s: any) => {
            const code = s.plan?.code || '';
            return code ? `<span class="badge badge-plan ${this.esc(code)}">${this.esc(code)}</span>` : this.esc(String(s.plan_id || '—'));
          },
        },
        { key: 'status', label: 'Stato', html: true, format: (s: any) => this.statusBadge(s.status, subLabels) },
        { key: '_cancel', label: 'Disdetta', format: (s: any) => s.cancel_at_period_end ? 'A fine periodo' : '—' },
        { key: 'gateway', label: 'Gateway' },
        { key: 'current_period_start', label: 'Inizio', format: (s: any) => s.current_period_start ? new Date(s.current_period_start).toLocaleDateString('it-IT') : '—' },
        { key: 'current_period_end', label: 'Scadenza', format: (s: any) => s.current_period_end ? new Date(s.current_period_end).toLocaleDateString('it-IT') : '—' },
      ];
    } else {
      this.dtCols = [
        { key: 'id', label: 'ID', width: '70px' },
        { key: '_biz', label: "Attivita'", html: true, format: (p: any) => this.bizNameCell(p) },
        { key: 'amount_cents', label: 'Importo', format: (p: any) => ((p.amount_cents || 0) / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' }) + (p.refunded_cents ? ` (rimb. ${(p.refunded_cents / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })})` : '') },
        { key: 'method', label: 'Metodo', html: true, format: (p: any) => this.payMethodBadge(p) },
        { key: 'status', label: 'Stato', html: true, format: (p: any) => this.statusBadge(p.status, payLabels) },
        { key: 'gateway', label: 'Gateway', format: (p: any) => p.gateway || '—' },
        { key: '_date', label: 'Data', format: (p: any) => new Date(p.paid_at || p.created_at).toLocaleDateString('it-IT') },
      ];
    }
  }
  load(page: number) {
    this.loading = true;
    const path = this.mode === 'pay' ? '/admin/payments' : '/admin/subscriptions';
    this.api.page<any>(path, { page, q: this.q || undefined }).subscribe({
      next: r => { this.items = r.items; this.meta = r.meta; this.loading = false; },
      error: e => { this.loading = false; this.toast.error(apiError(e)); },
    });
  }
  searchAssignBiz(q: string) {
    clearTimeout(this.assignBizTimer);
    if (!q || q.length < 2) { this.assignBizResults = []; return; }
    this.assignBizTimer = setTimeout(() => this.api.page<any>('/admin/businesses', { q, per_page: 8 }).subscribe(r => this.assignBizResults = r.items), 250);
  }
  pickAssignBiz(b: any) {
    this.assign.business_id = b.id;
    this.assign.business_name = b.name;
    this.assignBizQ = b.name;
    this.assignBizResults = [];
    // Precompila utente con il titolare dell'attivita' se disponibile
    this.api.get<any>('/admin/businesses/' + b.id).subscribe({
      next: d => {
        const owner = d.owner || (d.members || []).find((m: any) => m.role === 'business_owner');
        if (owner?.id) {
          this.assign.user_id = owner.id;
          this.assign.user_name = `${owner.first_name || ''} ${owner.last_name || ''}`.trim() || owner.email;
          this.assign.user_email = owner.email || '';
          this.assignUserQ = this.assign.user_name;
        }
      },
      error: () => {},
    });
  }
  searchAssignUser(q: string) {
    clearTimeout(this.assignUserTimer);
    if (!q || q.length < 2) { this.assignUserResults = []; return; }
    this.assignUserTimer = setTimeout(() => this.api.page<any>('/admin/users', { q, per_page: 8, status: 'active', role: 'user' }).subscribe(r => this.assignUserResults = r.items), 250);
  }
  pickAssignUser(u: any) {
    this.assign.user_id = u.id;
    this.assign.user_name = `${u.first_name || ''} ${u.last_name || ''}`.trim() || u.email;
    this.assign.user_email = u.email || '';
    this.assignUserQ = this.assign.user_name;
    this.assignUserResults = [];
  }
  searchPlanUser(q: string) {
    clearTimeout(this.planUserTimer);
    if (!q || q.length < 2) { this.planUserResults = []; return; }
    this.planUserTimer = setTimeout(() => this.api.page<any>('/admin/users', { q, per_page: 8, status: 'active', role: 'user' }).subscribe(r => this.planUserResults = r.items), 250);
  }
  pickPlanUser(u: any) {
    if (!this.planForm) { return; }
    this.planForm.user_id = u.id;
    this.planForm.user_name = `${u.first_name || ''} ${u.last_name || ''}`.trim() || u.email;
    this.planForm.user_email = u.email || '';
    this.planUserQ = this.planForm.user_name;
    this.planUserResults = [];
  }
  private addPeriod(isoDate: string, interval: 'month' | 'year'): string {
    const d = new Date(isoDate + 'T12:00:00');
    if (interval === 'year') { d.setFullYear(d.getFullYear() + 1); }
    else { d.setMonth(d.getMonth() + 1); }
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  private todayIso(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  recalcAssignUntil() {
    const start = this.todayIso();
    const interval = (this.assign.interval === 'year' ? 'year' : 'month') as 'month' | 'year';
    this.assign.until = this.addPeriod(start, interval);
  }
  recalcPlanUntil() {
    if (!this.planForm) { return; }
    const start = this.planForm.activated_at || this.todayIso();
    const interval = (this.planForm.interval === 'year' ? 'year' : 'month') as 'month' | 'year';
    this.planForm.until = this.addPeriod(start, interval);
  }
  assignPlan() {
    if (!this.assign.business_id) { return; }
    if (!this.assign.user_id) { this.toast.warn('Seleziona l\'utente a cui associare l\'abbonamento'); return; }
    if (!this.assign.until) { this.recalcAssignUntil(); }
    this.api.put('/admin/subscriptions/0', {
      business_id: +this.assign.business_id,
      user_id: +this.assign.user_id,
      plan_code: this.assign.plan_code,
      until: this.assign.until || null,
      interval: this.assign.interval || 'month',
      payment_method: this.assign.payment_method || 'bank_transfer',
    }).subscribe({
      next: () => {
        this.toast.ok('Piano assegnato');
        this.assign = { business_id: null, business_name: '', user_id: null, user_name: '', user_email: '', plan_code: 'BUSINESS', until: '', payment_method: 'bank_transfer', interval: 'month' };
        this.assignBizQ = '';
        this.assignUserQ = '';
        this.load(1);
      },
      error: e => this.toast.error(apiError(e)),
    });
  }
  openPlanModal(s: any) {
    const raw = String(s.payment_method || s.gateway || '').toLowerCase();
    const method = ['card', 'paypal', 'nexi', 'bank_transfer', 'cash'].includes(raw) ? raw
      : raw === 'stripe' || raw === 'credit_card' ? 'card'
        : raw === 'xpay' ? 'nexi'
          : raw === 'bank' || raw === 'bonifico' || raw === 'sepa' || raw === 'sepa_debit' ? 'bank_transfer'
            : raw === 'contante' || raw === 'contanti' ? 'cash'
              : 'bank_transfer';
    const interval = (s.price?.billing_interval === 'year' || s.billing_interval === 'year') ? 'year' : 'month';
    const activated = s.current_period_start ? String(s.current_period_start).slice(0, 10) : this.todayIso();
    const u = s.user || null;
    this.planUserQ = u ? (`${u.first_name || ''} ${u.last_name || ''}`.trim() || u.email || '') : '';
    this.planUserResults = [];
    this.planForm = {
      id: s.id,
      business_id: s.business_id,
      business_name: s.business?.name,
      user_id: s.user_id || u?.id || null,
      user_name: u ? (`${u.first_name || ''} ${u.last_name || ''}`.trim() || u.email) : '',
      user_email: u?.email || '',
      current_plan_code: s.plan?.code || '',
      plan_code: s.plan?.code || 'BUSINESS',
      status: s.status || 'active',
      cancel_at_period_end: !!s.cancel_at_period_end,
      gateway: s.gateway || '',
      payment_method: method,
      latest_invoice_id: s.latest_invoice_id || null,
      period_start: s.current_period_start ? new Date(s.current_period_start).toLocaleDateString('it-IT') : '',
      period_end: s.current_period_end ? new Date(s.current_period_end).toLocaleDateString('it-IT') : '',
      interval,
      activated_at: activated,
      until: s.current_period_end ? String(s.current_period_end).slice(0, 10) : this.addPeriod(activated, interval),
    };
  }
  savePlanModal() {
    if (!this.planForm?.business_id) { return; }
    if (!this.planForm?.user_id) { this.toast.warn('Seleziona l\'utente a cui associare l\'abbonamento'); return; }
    this.planBusy = true;
    this.api.put(`/admin/subscriptions/${this.planForm.id}`, {
      business_id: +this.planForm.business_id,
      user_id: +this.planForm.user_id,
      plan_code: this.planForm.plan_code,
      status: this.planForm.status || 'active',
      until: this.planForm.until || null,
      interval: this.planForm.interval || 'month',
      activated_at: this.planForm.activated_at || null,
      payment_method: this.planForm.payment_method || 'bank_transfer',
      cancel_at_period_end: !!this.planForm.cancel_at_period_end,
    }).subscribe({
      next: () => { this.planBusy = false; this.planForm = null; this.toast.ok('Abbonamento aggiornato'); this.load(this.meta?.pagination?.page || 1); },
      error: e => { this.planBusy = false; this.toast.error(apiError(e)); },
    });
  }
  downloadInvoice(row: any) {
    const id = row?.id;
    if (!id) { return; }
    this.api.blob(`/admin/subscriptions/${id}/invoice/pdf`).subscribe({
      next: b => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = `fattura-abbonamento-${id}.pdf`;
        a.click();
        URL.revokeObjectURL(a.href);
      },
      error: () => this.toast.error('Fattura non disponibile per questo abbonamento'),
    });
  }
  setCancelAtEnd(s: any, flag: boolean) {
    this.api.post(`/admin/subscriptions/${s.id}/cancel-at-period-end`, { cancel_at_period_end: flag }).subscribe({
      next: () => { this.toast.ok(flag ? 'Disdetta a fine periodo impostata' : 'Disdetta annullata'); this.load(this.meta?.pagination?.page || 1); },
      error: e => this.toast.error(apiError(e)),
    });
  }
  async cancelNow(s: any) {
    const ok = await this.confirm.confirm({
      title: 'Disattivare abbonamento?',
      text: `Disattivare subito l'abbonamento #${s.id} per ${s.business?.name || s.business_id}? Lo stato diventera' cancellato.`,
      confirmText: 'Disattiva',
      danger: true,
    });
    if (!ok) { return; }
    const reason = await this.confirm.prompt({
      title: 'Motivazione',
      text: 'Motivazione della disattivazione (facoltativa).',
      placeholder: 'Motivazione',
      required: false,
      confirmText: 'Continua',
    });
    this.api.post(`/admin/subscriptions/${s.id}/cancel`, { reason: reason?.trim() || null }).subscribe({
      next: () => { this.toast.ok('Abbonamento disattivato'); this.load(this.meta?.pagination?.page || 1); },
      error: e => this.toast.error(apiError(e)),
    });
  }
  async deleteSub(s: any) {
    const ok = await this.confirm.confirm({
      title: 'Eliminare abbonamento?',
      text: `Eliminare definitivamente l'abbonamento #${s.id} (${s.plan?.code || 'piano'} — ${s.business?.name || s.business_id})? Fatture e pagamenti restano collegati all'attivita'.`,
      confirmText: 'Elimina',
      danger: true,
    });
    if (!ok) { return; }
    this.api.delete(`/admin/subscriptions/${s.id}`).subscribe({
      next: () => { this.toast.ok('Abbonamento eliminato'); this.load(this.meta?.pagination?.page || 1); },
      error: e => this.toast.error(apiError(e)),
    });
  }
  bulkDeleteSubs(ids: (string | number)[]) {
    const list = (ids || []).map(id => +id).filter(id => id > 0);
    if (!list.length) { return; }
    // Conferma gia' chiesta da ins-datatable
    this.api.post<any>('/admin/subscriptions/bulk-delete', { ids: list }).subscribe({
      next: r => { this.toast.ok(`${r.deleted || list.length} abbonamenti eliminati`); this.load(1); },
      error: e => this.toast.error(apiError(e)),
    });
  }
  async refund(p: any) {
    const ok = await this.confirm.confirm({
      title: 'Rimborsare pagamento?',
      text: `Rimborsare interamente il pagamento #${p.id}?`,
      confirmText: 'Rimborsa',
      danger: true,
    });
    if (!ok) { return; }
    this.api.post(`/admin/payments/${p.id}/refund`, {}).subscribe({ next: () => { this.toast.ok('Rimborso richiesto'); this.load(1); }, error: e => this.toast.error(apiError(e)) });
  }
}

/** Utenti della piattaforma: elenco, invito di nuovi utenti, ruoli di backoffice, sospensione ed eliminazione. */
@Component({
  selector: 'ins-admin-users', standalone: true, imports: [...COMMON, ...SHARED, FormsModule],
  styles: [`
    .page-hero .form-select {
      background-color: rgba(255,255,255,.12); border-color: rgba(255,255,255,.28); color: #fff;
      min-width: 10.5rem; font-weight: 600;
    }
    .page-hero .form-select option { color: #0F172A; }
    .page-hero .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: .45rem;
      white-space: nowrap; font-weight: 600;
    }
    .user-avatar {
      width: 88px; height: 88px; border-radius: 1.1rem; object-fit: cover;
      border: 3px solid #fff; box-shadow: 0 8px 20px rgba(15,23,42,.12); background: #EEF2FF;
    }
    .user-avatar-ph {
      width: 88px; height: 88px; border-radius: 1.1rem; display: grid; place-items: center;
      background: linear-gradient(145deg, #6366F1, #4F46E5); color: #fff; font-weight: 800; font-size: 1.4rem;
      box-shadow: 0 8px 20px rgba(15,23,42,.12);
    }
    .user-card {
      display: flex; flex-wrap: wrap; gap: 1rem; align-items: flex-start;
      padding: 1rem 1.1rem; border-radius: 1rem; border: 1px solid #E2E8F0;
      background: linear-gradient(180deg, #F8FAFC, #fff);
    }
    .user-form .form-label {
      font-size: .78rem; font-weight: 650; color: #475569; margin-bottom: .3rem;
    }
    .user-form .form-control,
    .user-form .form-select {
      border-radius: .75rem; min-height: 2.45rem;
      border-color: #E2E8F0;
    }
    .user-form .form-control:focus,
    .user-form .form-select:focus {
      border-color: rgba(79,70,229,.45);
      box-shadow: 0 0 0 .2rem rgba(79,70,229,.12);
    }
    .user-form .sec-label {
      font-size: .72rem; text-transform: uppercase; letter-spacing: .07em;
      font-weight: 800; color: #64748B; margin: .15rem 0 0;
    }
    .modal-footer .btn {
      display: inline-flex; align-items: center; gap: .4rem; font-weight: 600;
      border-radius: .75rem; min-height: 2.4rem; padding: .45rem 1rem;
    }
    .meta-chip {
      display: inline-flex; align-items: center; gap: .35rem; border-radius: 999px;
      padding: .25rem .65rem; font-size: .75rem; font-weight: 650; background: #F1F5F9; color: #475569;
    }
  `],
  template: `
  <div class="page-hero d-flex flex-wrap justify-content-between align-items-end gap-2">
    <div>
      <div class="text-uppercase fw-bold opacity-75 fs-8 mb-1" style="letter-spacing:.08em">Sistema</div>
      <h1 class="h3 mb-1">Utenti</h1>
      <p class="mb-0 opacity-75 fs-7">Account, ruoli di backoffice ed eliminazione multipla.</p>
    </div>
    <select class="form-select form-select-sm w-auto" [(ngModel)]="status" (change)="load(1)" aria-label="Filtra per stato">
      <option value="">Tutti gli stati</option>
      <option value="active">Attivi</option>
      <option value="suspended">Sospesi</option>
      <option value="pending">In attesa</option>
    </select>
  </div>
  <ins-datatable
    [columns]="dtCols"
    [rows]="items"
    title="Utenti"
    filename="utenti"
    [serverMeta]="meta"
    [loading]="loading"
    [selectable]="true"
    [deletable]="true"
    (pageChange)="load($event)"
    (searchChange)="q=$event; load(1)"
    (deleteMany)="bulkRemove($event)">
    <button dtActions type="button" class="btn btn-sm btn-primary" (click)="newUser()">
      <lucide-icon name="user-plus" [size]="14"></lucide-icon> Nuovo utente
    </button>
    <ng-template #rowActions let-u>
      <button type="button" class="btn-icon info" (click)="editUser(u)" title="Modifica" aria-label="Modifica"><lucide-icon name="pencil" [size]="15"></lucide-icon></button>
      <button type="button" class="btn-icon warning" *ngIf="u.status === 'active' && u.id !== myId" (click)="setStatus(u, 'suspended')" title="Sospendi" aria-label="Sospendi"><lucide-icon name="ban" [size]="15"></lucide-icon></button>
      <button type="button" class="btn-icon success" *ngIf="u.status !== 'active' && u.id !== myId" (click)="setStatus(u, 'active')" title="Riattiva" aria-label="Riattiva"><lucide-icon name="refresh-cw" [size]="15"></lucide-icon></button>
      <button type="button" class="btn-icon danger" *ngIf="u.id !== myId" (click)="remove(u)" title="Elimina" aria-label="Elimina"><lucide-icon name="trash-2" [size]="15"></lucide-icon></button>
    </ng-template>
  </ins-datatable>

  <div class="modal d-block ins-modal-backdrop" *ngIf="form"><div class="modal-dialog modal-dialog-centered modal-lg modal-dialog-scrollable ins-modal"><div class="modal-content">
    <div class="modal-header">
      <div>
        <div class="fs-8 text-uppercase text-muted fw-bold" style="letter-spacing:.08em">{{ form.id ? 'Modifica utente' : 'Nuovo utente' }}</div>
        <h5 class="modal-title mb-0">{{ form.id ? (form.first_name + ' ' + form.last_name) : 'Crea account' }}</h5>
      </div>
      <button type="button" class="btn-close" (click)="form = null" aria-label="Chiudi"></button>
    </div>
    <div class="modal-body user-form">
      <div class="user-card mb-3">
        <img *ngIf="form.avatar_url" class="user-avatar" [src]="form.avatar_url" alt="">
        <div *ngIf="!form.avatar_url" class="user-avatar-ph">{{ initials(form) }}</div>
        <div class="flex-grow-1">
          <div class="fw-semibold mb-1">Foto profilo</div>
          <div class="d-flex flex-wrap gap-2" *ngIf="form.id">
            <label class="btn btn-sm btn-outline-primary mb-0" [class.disabled]="avatarBusy">
              <lucide-icon name="upload" [size]="14"></lucide-icon> Carica foto
              <input type="file" hidden accept="image/png,image/jpeg,image/webp" (change)="uploadAvatar($event)" [disabled]="avatarBusy">
            </label>
            <button type="button" class="btn btn-sm btn-outline-danger" *ngIf="form.avatar_url" (click)="clearAvatar()" [disabled]="avatarBusy">
              <lucide-icon name="trash-2" [size]="14"></lucide-icon> Rimuovi
            </button>
          </div>
          <div class="fs-8 text-muted" *ngIf="!form.id">La foto si puo caricare dopo la creazione.</div>
        </div>
      </div>

      <div class="row g-3">
        <div class="col-12"><div class="sec-label">Nominativo</div></div>
        <div class="col-md-6">
          <label class="form-label" for="u-fn">Nome</label>
          <div class="ins-input-icon"><span class="ico"><lucide-icon name="user" [size]="16"></lucide-icon></span>
          <input id="u-fn" class="form-control" [(ngModel)]="form.first_name" [class.is-invalid]="err['first_name']" placeholder="Mario" autocomplete="given-name"></div>
          <div class="invalid-feedback d-block" *ngIf="err['first_name']">{{ err['first_name'] }}</div>
        </div>
        <div class="col-md-6">
          <label class="form-label" for="u-ln">Cognome</label>
          <div class="ins-input-icon"><span class="ico"><lucide-icon name="user" [size]="16"></lucide-icon></span>
          <input id="u-ln" class="form-control" [(ngModel)]="form.last_name" [class.is-invalid]="err['last_name']" placeholder="Rossi" autocomplete="family-name"></div>
          <div class="invalid-feedback d-block" *ngIf="err['last_name']">{{ err['last_name'] }}</div>
        </div>

        <div class="col-12"><div class="sec-label">Contatti</div></div>
        <div class="col-md-6">
          <label class="form-label" for="u-em">Email</label>
          <div class="ins-input-icon"><span class="ico"><lucide-icon name="mail" [size]="16"></lucide-icon></span>
          <input id="u-em" type="email" class="form-control" [(ngModel)]="form.email" [class.is-invalid]="err['email']" placeholder="nome@email.it" autocomplete="email"></div>
          <div class="invalid-feedback d-block" *ngIf="err['email']">{{ err['email'] }}</div>
        </div>
        <div class="col-md-6">
          <label class="form-label" for="u-pec">PEC</label>
          <div class="ins-input-icon"><span class="ico"><lucide-icon name="mails" [size]="16"></lucide-icon></span>
          <input id="u-pec" type="email" class="form-control" [(ngModel)]="form.pec" [class.is-invalid]="err['pec']" placeholder="nome@pec.it"></div>
          <div class="invalid-feedback d-block" *ngIf="err['pec']">{{ err['pec'] }}</div>
        </div>
        <div class="col-md-6">
          <label class="form-label" for="u-ph">Telefono</label>
          <div class="ins-input-icon"><span class="ico"><lucide-icon name="phone" [size]="16"></lucide-icon></span>
          <input id="u-ph" class="form-control" [(ngModel)]="form.phone" placeholder="+39 ..."></div>
        </div>
        <div class="col-md-6">
          <label class="form-label" for="u-mob">Mobile</label>
          <div class="ins-input-icon"><span class="ico"><lucide-icon name="smartphone" [size]="16"></lucide-icon></span>
          <input id="u-mob" class="form-control" [(ngModel)]="form.mobile" placeholder="+39 ..."></div>
        </div>

        <div class="col-12"><div class="sec-label">Accesso</div></div>
        <div class="col-md-6">
          <label class="form-label" for="u-pw">Password <span class="text-muted fw-normal" *ngIf="form.id">(opzionale)</span></label>
          <div class="ins-input-icon"><span class="ico"><lucide-icon name="lock" [size]="16"></lucide-icon></span>
          <input id="u-pw" type="password" class="form-control" [(ngModel)]="form.password" [class.is-invalid]="err['password']" [placeholder]="form.id ? 'Lascia vuoto per non cambiare' : 'Min. 8 caratteri'" autocomplete="new-password"></div>
          <div class="invalid-feedback d-block" *ngIf="err['password']">{{ err['password'] }}</div>
        </div>
        <div class="col-md-6">
          <label class="form-label" for="u-st">Stato</label>
          <select id="u-st" class="form-select" [(ngModel)]="form.status" [disabled]="form.id === myId">
            <option value="active">Attivo</option>
            <option value="suspended">Sospeso</option>
            <option value="pending">In attesa</option>
          </select>
          <div class="fs-8 text-muted mt-1" *ngIf="form.id === myId">Non puoi sospendere il tuo account.</div>
        </div>
        <div class="col-md-6" *ngIf="canRoles">
          <label class="form-label" for="u-role">Ruolo</label>
          <select id="u-role" class="form-select" [(ngModel)]="form.role" [disabled]="form.id === myId" [class.is-invalid]="err['platform_roles']">
            <option value="">Nessuno (solo area attivita)</option>
            <option *ngFor="let r of platformRoles" [value]="r.name" [disabled]="r.name === 'admin' && !superAdmin">{{ r.label }}</option>
          </select>
          <div class="fs-8 text-muted mt-1" *ngIf="form.id === myId">Il tuo ruolo non si modifica da qui.</div>
          <div class="invalid-feedback d-block" *ngIf="err['platform_roles']">{{ err['platform_roles'] }}</div>
        </div>
        <div class="col-12" *ngIf="!form.id">
          <div class="form-check">
            <input id="u-inv" type="checkbox" class="form-check-input" [(ngModel)]="form.send_invite" [disabled]="!!form.password">
            <label class="form-check-label fs-7" for="u-inv">Invia email di invito (se non imposti una password)</label>
          </div>
        </div>
      </div>

      <div class="mt-3" *ngIf="form.id">
        <div class="sec-label mb-2">Attivita collegate</div>
        <div class="d-flex flex-column gap-2" *ngIf="form.businesses?.length; else noBiz">
          <div class="d-flex align-items-center gap-2 border rounded-3 px-3 py-2" *ngFor="let b of form.businesses">
            <div class="flex-grow-1 min-w-0">
              <a class="fw-semibold text-decoration-none text-truncate d-inline-block" style="max-width:100%" routerLink="/admin/attivita" [queryParams]="{q: b.name}">{{ b.name }}</a>
              <div class="fs-8 text-muted">{{ bizRoleLabel(b.role) }} · {{ b.status || '—' }}</div>
            </div>
            <button type="button" class="btn btn-sm btn-outline-danger flex-shrink-0" (click)="detachBusiness(b)" [disabled]="detachBusy === b.id" title="Sgancia attivita'" aria-label="Sgancia attivita'">
              <lucide-icon name="unlink" [size]="14"></lucide-icon> Sgancia
            </button>
          </div>
        </div>
        <ng-template #noBiz><div class="fs-8 text-muted">Nessuna attivita collegata.</div></ng-template>
      </div>
    </div>
    <div class="modal-footer">
      <button type="button" class="btn btn-light" (click)="form = null">Annulla</button>
      <button type="button" class="btn btn-primary" (click)="save()" [disabled]="busy">
        <lucide-icon name="save" [size]="15"></lucide-icon>
        {{ form.id ? 'Salva modifiche' : 'Crea utente' }}
      </button>
    </div>
  </div></div></div>`,
})
export class AdminUsersComponent implements OnInit {
  items: any[] = []; meta: any; q = ''; status = ''; form: any = null; err: Record<string, string> = {}; busy = false; loading = false; avatarBusy = false;
  detachBusy: number | null = null;
  platformRoles: any[] = []; canRoles = false; superAdmin = false; myId = 0;
  private readonly allowedRoles = ['admin', 'user', 'editor', 'customer'];
  private readonly bizRoleLabels: Record<string, string> = {
    business_owner: 'Titolare',
    business_editor: 'Editor',
    business_manager: 'Manager',
    business_staff: 'Staff',
  };
  bizRoleLabel(role: string | null | undefined): string {
    if (!role) { return 'Membro'; }
    return this.bizRoleLabels[role] || role;
  }
  get dtCols() {
    const esc = (v: string) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const labels: Record<string, string> = { active: 'Attivo', suspended: 'Sospeso', pending: 'In attesa' };
    return [
      {
        key: 'full_name', label: 'Nome', html: true,
        format: (u: any) => {
          const name = esc(`${u.first_name || ''} ${u.last_name || ''}`.trim() || '—');
          const av = u.avatar_url
            ? `<img class="biz-avatar" src="${esc(u.avatar_url)}" alt="">`
            : `<span class="biz-avatar-ph">${esc(((u.first_name?.[0] || '') + (u.last_name?.[0] || '')).toUpperCase() || '?')}</span>`;
          return `<div class="biz-name-cell">${av}<div class="meta"><div class="title">${name}</div><div class="sub">${esc(u.email || '')}</div></div></div>`;
        },
      },
      {
        key: '_roles', label: 'Ruoli', html: true,
        format: (u: any) => this.roleBadges(u.roles),
      },
      { key: 'businesses_count', label: "Attivita'", align: 'center' as const },
      {
        key: 'status', label: 'Stato', html: true,
        format: (u: any) => `<span class="badge-status ${esc(u.status || '')}">${esc(labels[u.status] || u.status || '—')}</span>`,
      },
    ];
  }
  private roleBadges(roles: any[] | undefined): string {
    const list = Array.isArray(roles) ? roles : [];
    if (!list.length) { return '—'; }
    const labels: Record<string, string> = {
      admin: 'Admin', superadmin: 'Super Admin', super_admin: 'Super Admin', moderator: 'Moderatore', staff: 'Staff',
      editor: 'Editor', user: 'Utente', customer: 'Cliente',
    };
    const esc = (v: string) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const pills = list.map((r: any) => {
      const name = String(r?.name || r || '').toLowerCase();
      const label = esc(r?.label || labels[name] || (name ? name.charAt(0).toUpperCase() + name.slice(1) : '—'));
      const tone = (name === 'admin' || name === 'superadmin' || name === 'super_admin') ? 'admin'
        : (name === 'editor') ? 'editor'
        : (name === 'user') ? 'user'
        : (name === 'customer') ? 'customer'
        : (name === 'moderator') ? 'moderator'
        : (name === 'staff') ? 'staff'
        : 'other';
      return `<span class="badge-role badge-role-${tone}">${label}</span>`;
    }).join('');
    return `<span class="badge-roles">${pills}</span>`;
  }
  constructor(private api: ApiService, private toast: ToastService, private confirm: ConfirmService, auth: AuthService) {
    this.canRoles = auth.can('admin.roles.manage'); this.superAdmin = auth.isSuperAdmin; this.myId = auth.user?.id || 0;
  }
  ngOnInit() {
    this.load(1);
    if (this.canRoles) {
      this.api.get<any[]>('/admin/roles').subscribe(r => {
        this.platformRoles = r.filter(x => x.scope === 'platform' && this.allowedRoles.includes(x.name));
      });
    }
  }
  initials(u: any): string {
    return ((u?.first_name?.[0] || '') + (u?.last_name?.[0] || '')).toUpperCase() || '?';
  }
  load(page: number) {
    this.loading = true;
    this.api.page<any>('/admin/users', { page, q: this.q, status: this.status }).subscribe({
      next: r => {
        this.items = r.items.map((u: any) => ({
          ...u,
          _roles: (u.roles || []).map((x: any) => x.label || x.name).join(', ') || '—',
        }));
        this.meta = r.meta;
        this.loading = false;
      },
      error: e => { this.loading = false; this.toast.error(apiError(e)); },
    });
  }
  newUser() {
    this.err = {};
    this.form = {
      first_name: '', last_name: '', email: '', phone: '', mobile: '', pec: '', password: '',
      status: 'active', role: '', send_invite: true, avatar_url: null,
    };
  }
  editUser(u: any) {
    this.err = {};
    const role = (u.roles || []).map((x: any) => x.name).find((n: string) => this.allowedRoles.includes(n)) || '';
    this.form = {
      id: u.id, email: u.email, first_name: u.first_name || '', last_name: u.last_name || '',
      phone: u.phone || '', mobile: u.mobile || '', pec: u.pec || '', password: '',
      status: u.status || 'active', role,
      avatar_url: u.avatar_url || null, businesses: [], businesses_count: u.businesses_count,
    };
    this.api.get<any>(`/admin/users/${u.id}`).subscribe({
      next: d => {
        const r = (d.roles || []).map((x: any) => x.name).find((n: string) => this.allowedRoles.includes(n)) || '';
        const businesses = Array.isArray(d.businesses) ? d.businesses : [];
        this.form = {
          ...this.form, ...d, password: '',
          role: r, phone: d.phone || '', mobile: d.mobile || '', pec: d.pec || '',
          businesses,
          businesses_count: typeof d.businesses_count === 'number' ? d.businesses_count : businesses.length,
        };
      },
      error: () => {},
    });
  }
  uploadAvatar(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !this.form?.id) { return; }
    this.avatarBusy = true;
    const fd = new FormData();
    fd.append('file', file);
    this.api.upload<any>(`/admin/users/${this.form.id}/avatar`, fd).subscribe({
      next: r => { this.avatarBusy = false; this.form.avatar_url = r.avatar_url; this.toast.ok('Foto aggiornata'); this.load(this.meta?.pagination?.page || 1); },
      error: e => { this.avatarBusy = false; this.toast.error(apiError(e)); },
    });
  }
  clearAvatar() {
    if (!this.form?.id) { return; }
    this.avatarBusy = true;
    this.api.delete<any>(`/admin/users/${this.form.id}/avatar`).subscribe({
      next: () => { this.avatarBusy = false; this.form.avatar_url = null; this.toast.ok('Foto rimossa'); this.load(this.meta?.pagination?.page || 1); },
      error: e => { this.avatarBusy = false; this.toast.error(apiError(e)); },
    });
  }
  async detachBusiness(b: any) {
    if (!this.form?.id || !b?.id || this.detachBusy) { return; }
    const role = this.bizRoleLabel(b.role);
    const ok = await this.confirm.confirm({
      title: 'Sganciare attivita\'?',
      text: `Rimuovere «${b.name}» da questo utente (${role})? L'attivita' resta in piattaforma; l'utente non potra' piu' gestirla.`,
      confirmText: 'Sgancia',
      danger: true,
    });
    if (!ok) { return; }
    this.detachBusy = b.id;
    this.api.delete<any>(`/admin/users/${this.form.id}/businesses/${b.id}`).subscribe({
      next: d => {
        this.detachBusy = null;
        const businesses = Array.isArray(d.businesses) ? d.businesses : [];
        this.form.businesses = businesses;
        this.form.businesses_count = typeof d.businesses_count === 'number' ? d.businesses_count : businesses.length;
        this.toast.ok('Attivita\' sganciata');
        this.load(this.meta?.pagination?.page || 1);
      },
      error: e => { this.detachBusy = null; this.toast.error(apiError(e)); },
    });
  }
  save() {
    this.busy = true; this.err = {};
    const editingSelf = !!this.form.id && this.form.id === this.myId;
    // Su se stessi non inviare status/ruoli: il backend li rifiuta (SELF_CHANGE).
    const roles = editingSelf
      ? undefined
      : (this.canRoles && this.form.role ? [this.form.role] : (this.canRoles ? [] : undefined));
    const payload: any = {
      first_name: this.form.first_name,
      last_name: this.form.last_name,
      email: (this.form.email || '').trim(),
      phone: this.form.phone || null,
      mobile: this.form.mobile || null,
      pec: this.form.pec || null,
      ...(editingSelf ? {} : { status: this.form.status || 'active' }),
      ...(roles !== undefined ? { platform_roles: roles } : {}),
      ...(this.form.password ? { password: this.form.password } : {}),
    };
    const req = this.form.id
      ? this.api.put(`/admin/users/${this.form.id}`, payload)
      : this.api.post('/admin/users', {
          ...payload,
          status: this.form.status || 'active',
          send_invite: !this.form.password && !!this.form.send_invite,
        });
    req.subscribe({
      next: () => {
        this.busy = false;
        this.toast.ok(this.form.id ? 'Utente aggiornato' : (payload.password ? 'Utente creato' : (this.form.send_invite ? 'Utente creato, invito inviato' : 'Utente creato')));
        this.form = null;
        this.load(1);
      },
      error: e => { this.busy = false; this.err = fieldErrors(e); this.toast.error(apiError(e)); },
    });
  }
  async setStatus(u: any, status: string) {
    const ok = await this.confirm.confirm({
      title: status === 'active' ? 'Riattivare utente?' : 'Sospendere utente?',
      text: (status === 'active' ? 'Riattivare ' : 'Sospendere ') + u.email + '?',
      confirmText: status === 'active' ? 'Riattiva' : 'Sospendi',
      danger: status !== 'active',
    });
    if (!ok) { return; }
    this.api.put(`/admin/users/${u.id}`, { status }).subscribe({ next: () => { u.status = status; this.toast.ok('Utente aggiornato'); }, error: e => this.toast.error(apiError(e)) });
  }
  async remove(u: any) {
    const ok = await this.confirm.confirm({
      title: 'Eliminare utente?',
      text: `Eliminare l'utente ${u.email}? L'account viene disattivato e anonimizzato dopo il periodo impostato in Privacy.`,
      confirmText: 'Elimina',
      danger: true,
    });
    if (!ok) { return; }
    this.api.delete(`/admin/users/${u.id}`).subscribe({ next: () => { this.toast.ok('Utente eliminato'); this.load(1); }, error: e => this.toast.error(apiError(e)) });
  }
  async bulkRemove(ids: (string | number)[]) {
    const list = (ids || []).filter(id => Number(id) !== this.myId);
    if (!list.length) {
      this.toast.error('Non puoi eliminare il tuo account da qui');
      return;
    }
    const ok = await this.confirm.confirm({
      title: 'Eliminare gli utenti selezionati?',
      text: `Stai per eliminare ${list.length} account. Operazione irreversibile dal pannello.`,
      confirmText: 'Elimina',
      danger: true,
    });
    if (!ok) { return; }
    this.api.post<any>('/admin/users/bulk-delete', { ids: list }).subscribe({
      next: r => {
        this.toast.ok(`${r.deleted} eliminati` + (r.skipped ? `, ${r.skipped} saltati` : ''));
        this.load(1);
      },
      error: e => this.toast.error(apiError(e)),
    });
  }
}

/** Registro attivita' (audit log). */
@Component({
  selector: 'ins-admin-audit', standalone: true, imports: [...COMMON, ...SHARED],
  template: `
  <div class="page-hero d-flex flex-wrap justify-content-between align-items-end gap-2">
    <div>
      <div class="text-uppercase fw-bold opacity-75 fs-8 mb-1" style="letter-spacing:.08em">Sistema</div>
      <h1 class="h3 mb-1">Registro attivita'</h1>
      <p class="mb-0 opacity-75 fs-7">Traccia operazioni di backoffice con ricerca ed export.</p>
    </div>
  </div>
  <ins-datatable
    [columns]="dtCols"
    [rows]="items"
    title="Audit"
    filename="audit"
    [serverMeta]="meta"
    [loading]="loading"
    [deletable]="false"
    [selectable]="false"
    (pageChange)="load($event)"
    (searchChange)="q=$event; load(1)">
  </ins-datatable>`,
})
export class AdminAuditComponent implements OnInit {
  items: any[] = []; meta: any; q = ''; loading = false;
  dtCols = [
    { key: 'created_at', label: 'Data', format: (a: any) => a.created_at ? new Date(a.created_at).toLocaleString('it-IT') : '—' },
    { key: 'action', label: 'Azione' },
    { key: '_obj', label: 'Oggetto', format: (a: any) => `${a.auditable_type || ''} #${a.auditable_id || ''}`.trim() },
    { key: 'user_id', label: 'Utente', format: (a: any) => a.user_id || 'sistema' },
    { key: 'business_id', label: "Attivita'", format: (a: any) => a.business_id || '—' },
    { key: '_details', label: 'Dettagli', format: (a: any) => { try { return JSON.stringify(a.new_values || {}); } catch { return '—'; } } },
  ];
  constructor(private api: ApiService, private toast: ToastService) {}
  ngOnInit() { this.load(1); }
  load(page: number) {
    this.loading = true;
    this.api.page<any>('/admin/audit-logs', { page, q: this.q || undefined }).subscribe({
      next: r => { this.items = r.items; this.meta = r.meta; this.loading = false; },
      error: e => { this.loading = false; this.toast.error(apiError(e)); },
    });
  }
}
