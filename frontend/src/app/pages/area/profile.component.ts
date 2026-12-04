import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged, forkJoin, of, switchMap } from 'rxjs';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError, fieldErrors } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';
import { AuthService } from '../../core/auth.service';
import { SiteSettings } from '../../core/site-settings.service';
import { OWNER_PANEL_STYLES } from './owner-panel.styles';
import { AreaMediaComponent } from './media.component';

const NETWORKS = ['facebook', 'instagram', 'tiktok', 'linkedin', 'youtube', 'x', 'pinterest', 'tripadvisor', 'google_business', 'threads', 'telegram'];
const DAYS = ['Lunedi', 'Martedi', 'Mercoledi', 'Giovedi', 'Venerdi', 'Sabato', 'Domenica'];
const CONTACT_TYPES: Record<string, string> = {
  phone: 'Telefono', mobile: 'Cellulare', whatsapp: 'WhatsApp', email: 'Email',
  website: 'Sito web', fax: 'Fax', pec: 'PEC',
};

@Component({
  selector: 'ins-area-profile',
  standalone: true,
  imports: [...COMMON, ...SHARED, FormsModule, RouterLink, AreaMediaComponent],
  styles: [OWNER_PANEL_STYLES, `
    .preview-shell { border: 1px solid #E2E8F0; border-radius: .9rem; overflow: hidden; background: #fff; }
    .preview-google { padding: .9rem 1rem; font-family: Arial, sans-serif; }
    .preview-google .url { color: #202124; font-size: .78rem; }
    .preview-google .title { color: #1a0dab; font-size: 1.05rem; margin: .15rem 0; line-height: 1.3; }
    .preview-google .desc { color: #4d5156; font-size: .82rem; line-height: 1.45; }
    .preview-og .cover, .preview-tw .cover { height: 120px; background: #E2E8F0 center/cover no-repeat; }
    .preview-og .body, .preview-tw .body { padding: .75rem .9rem; }
    .preview-og .domain { font-size: .7rem; text-transform: uppercase; color: #64748B; letter-spacing: .04em; }
    .preview-og .t, .preview-tw .fw-semibold { font-weight: 750; color: #0F172A; margin: .15rem 0; }
    .schema-box {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: .72rem; background: #0F172A; color: #E2E8F0;
      border-radius: .9rem; padding: .85rem; white-space: pre-wrap; min-height: 140px;
    }
    .identity-row { display: flex; gap: 1rem; flex-wrap: wrap; align-items: center; }
    .status-pill {
      display: inline-flex; align-items: center; gap: .3rem; border-radius: 999px;
      padding: .25rem .65rem; font-size: .75rem; font-weight: 700;
    }
    .char-meter { font-size: .75rem; color: #64748B; margin-top: .25rem; }
    .char-meter.bad { color: #DC2626; font-weight: 700; }
    .cover-thumb {
      width: 100%; max-width: 280px; height: 100px; border-radius: 1rem; object-fit: cover;
      border: 1px solid #E2E8F0; background: #F8FAFC;
    }
    .hours-row { border-bottom: 1px solid #F1F5F9; padding: .75rem 0; }
    .hours-row:last-child { border-bottom: 0; }
    .side-sticky { position: sticky; top: 1rem; }
  `],
  template: `
  <div class="hero d-flex flex-wrap justify-content-between align-items-end gap-2">
    <div>
      <div class="eyebrow">Area attivita'</div>
      <h1>Scheda attivita'</h1>
      <p class="sub">Profilo, gallery, orari, sedi e SEO della scheda pubblica.</p>
    </div>
    <div class="d-flex flex-wrap gap-2" *ngIf="p">
      <a class="btn btn-light btn-sm" *ngIf="publicUrl" [href]="publicUrl" target="_blank" rel="noopener">
        <lucide-icon name="external-link" [size]="14"></lucide-icon> Anteprima pubblica
      </a>
    </div>
  </div>

  <div class="tabs-bar">
    <ul class="nav nav-pills nav-pills-soft">
      <li class="nav-item" *ngFor="let t of visibleTabs">
        <button type="button" class="nav-link" [class.active]="tab === t.k" (click)="setTab(t.k)">{{ t.l }}</button>
      </li>
    </ul>
  </div>

  <ins-spinner *ngIf="!p"></ins-spinner>

  <ng-container *ngIf="p">
    <!-- PROFILO -->
    <div *ngIf="tab === 'prof'" class="row g-3 align-items-start">
      <div class="col-lg-8">
        <div class="stack">
          <div class="card ecard"><div class="card-body">
            <h2 class="section-title">Profilo</h2>
            <form (ngSubmit)="saveProfile()" class="row g-3">
              <div class="col-md-8">
                <label class="form-label">Nome attivita' *</label>
                <input class="form-control" name="name" [(ngModel)]="p.name" [class.is-invalid]="err['name']" required maxlength="191">
                <div class="invalid-feedback">{{ err['name'] }}</div>
              </div>
              <div class="col-md-4">
                <label class="form-label">Anno di fondazione</label>
                <input type="number" class="form-control" name="fy" [(ngModel)]="p.founded_year" [class.is-invalid]="err['founded_year']">
                <div class="invalid-feedback">{{ err['founded_year'] }}</div>
              </div>
              <div class="col-12">
                <label class="form-label">Descrizione breve <span class="text-muted fs-7">({{ (p.short_description || '').length }}/300)</span>
                  <button type="button" class="btn btn-link btn-sm p-0 ms-2 align-baseline" *ngIf="ai" (click)="suggest('short_description', p)" [disabled]="!!aiBusy">
                    <lucide-icon name="sparkles" [size]="13"></lucide-icon> {{ aiBusy === 'short_description' ? 'Genero...' : 'Genera con AI' }}
                  </button>
                </label>
                <input class="form-control" name="sd" [(ngModel)]="p.short_description" maxlength="300">
                <div class="form-text">Compare sotto il titolo nella scheda pubblica e nelle card di ricerca.</div>
              </div>
              <div class="col-12">
                <label class="form-label">Descrizione completa
                  <button type="button" class="btn btn-link btn-sm p-0 ms-2 align-baseline" *ngIf="ai" (click)="suggest('description', p)" [disabled]="!!aiBusy">
                    <lucide-icon name="sparkles" [size]="13"></lucide-icon> {{ aiBusy === 'description' ? 'Genero...' : 'Genera con AI' }}
                  </button>
                </label>
                <textarea class="form-control" rows="8" name="d" [(ngModel)]="p.description" maxlength="10000"></textarea>
              </div>
              <div class="col-12">
                <label class="form-label">Tag (separati da virgola, max 20)</label>
                <input class="form-control" name="tags" [(ngModel)]="tagsText" placeholder="es. assistenza stradale, carroattrezzi, H24">
              </div>
              <div class="col-12">
                <button class="btn btn-primary" [disabled]="busy"><lucide-icon name="save" [size]="16"></lucide-icon> Salva profilo</button>
              </div>
            </form>
          </div></div>

          <div class="card ecard"><div class="card-body">
            <h2 class="section-title">Categoria</h2>
            <p class="text-muted fs-7 mb-3">La categoria principale determina dove compare la scheda nell'elenco e nell'URL pubblico.</p>
            <div class="row g-3">
              <div class="col-md-6">
                <label class="form-label">Categoria principale *</label>
                <select class="form-select" [(ngModel)]="primaryRootId" name="proot" (ngModelChange)="onPrimaryRootChange()" [class.is-invalid]="!!err['primary_id']">
                  <option [ngValue]="null">— Seleziona —</option>
                  <option *ngFor="let c of rootCats" [ngValue]="c.id">{{ c.name }}</option>
                </select>
                <div class="invalid-feedback">{{ err['primary_id'] }}</div>
              </div>
              <div class="col-md-6">
                <label class="form-label">Sottocategoria <span class="text-muted fs-7">(opzionale)</span></label>
                <select class="form-select" [(ngModel)]="primaryChildId" name="pchild" [disabled]="!primaryRootId || !primaryChildren.length">
                  <option [ngValue]="null">— Nessuna / usa categoria padre —</option>
                  <option *ngFor="let c of primaryChildren" [ngValue]="c.id">{{ c.name }}</option>
                </select>
              </div>
              <div class="col-12">
                <button type="button" class="btn btn-primary" (click)="saveCategories()" [disabled]="busy || !effectivePrimaryId">
                  <lucide-icon name="save" [size]="16"></lucide-icon> Salva categoria
                </button>
              </div>
            </div>
          </div></div>

          <div class="card ecard"><div class="card-body">
            <h2 class="section-title">Logo e copertina</h2>
            <div class="row g-3 align-items-start">
              <div class="col-md-5">
                <label class="form-label">Logo</label>
                <div class="mb-2">
                  <img *ngIf="logoUrl" class="thumb" [src]="logoUrl" alt="Logo">
                  <div *ngIf="!logoUrl" class="thumb d-grid text-muted fs-7" style="place-items:center">Nessun logo</div>
                </div>
                <label class="btn btn-sm btn-outline-primary mb-0" [class.disabled]="busy">
                  <lucide-icon name="upload" [size]="14"></lucide-icon> Carica logo
                  <input type="file" hidden accept="image/jpeg,image/png,image/webp" (change)="uploadMedia($event, 'logo')">
                </label>
              </div>
              <div class="col-md-7">
                <label class="form-label">Copertina</label>
                <div class="mb-2">
                  <img *ngIf="coverUrl" class="cover-thumb" [src]="coverUrl" alt="Copertina">
                  <div *ngIf="!coverUrl" class="cover-thumb d-grid text-muted fs-7" style="place-items:center">Nessuna copertina</div>
                </div>
                <label class="btn btn-sm btn-outline-primary mb-0" [class.disabled]="busy">
                  <lucide-icon name="upload" [size]="14"></lucide-icon> Carica copertina
                  <input type="file" hidden accept="image/jpeg,image/png,image/webp" (change)="uploadMedia($event, 'cover')">
                </label>
              </div>
            </div>
            <div class="form-text mt-2">JPG, PNG o WEBP. Dopo il caricamento la scheda usa subito l'immagine.</div>
          </div></div>

          <div class="card ecard"><div class="card-body">
            <h2 class="section-title">Social</h2>
            <div class="row g-2 align-items-end mb-2" *ngFor="let s of social; let i = index">
              <div class="col-md-3">
                <select class="form-select" [(ngModel)]="s.network" [name]="'net'+i">
                  <option *ngFor="let n of networks" [value]="n">{{ n }}</option>
                </select>
              </div>
              <div class="col-md-8"><input class="form-control" placeholder="https://..." [(ngModel)]="s.url" [name]="'url'+i"></div>
              <div class="col-md-1">
                <button class="btn btn-outline-danger w-100" type="button" (click)="social.splice(i, 1)" title="Rimuovi">
                  <lucide-icon name="trash-2" [size]="16"></lucide-icon>
                </button>
              </div>
            </div>
            <button class="btn btn-outline-secondary me-2" type="button" (click)="social.push({ network: 'instagram', url: 'https://' })" [disabled]="social.length >= 11">
              <lucide-icon name="plus" [size]="16"></lucide-icon> Aggiungi
            </button>
            <button class="btn btn-primary" type="button" (click)="saveSocial()" [disabled]="busy">Salva social</button>
          </div></div>

          <!-- Sedi (nella tab Profilo) -->
          <div class="card ecard"><div class="card-body">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <h2 class="section-title mb-0">Sedi</h2>
              <button class="btn btn-sm btn-primary" type="button" (click)="editLocation({})">
                <lucide-icon name="plus" [size]="14"></lucide-icon> Nuova sede
              </button>
            </div>
            <ins-spinner *ngIf="!locations"></ins-spinner>
            <div class="row g-3" *ngIf="locations">
              <div class="col-md-6" *ngFor="let l of locations">
                <div class="border rounded-3 p-3 h-100">
                  <div class="d-flex justify-content-between">
                    <h3 class="h6 mb-1">{{ l.name }} <span class="badge text-bg-primary" *ngIf="l.is_primary">Principale</span></h3>
                    <div>
                      <button class="btn btn-sm btn-link" type="button" (click)="editLocation(l)"><lucide-icon name="pencil" [size]="15"></lucide-icon></button>
                      <button class="btn btn-sm btn-link text-danger" type="button" (click)="removeLocation(l)" [disabled]="l.is_primary"><lucide-icon name="trash-2" [size]="15"></lucide-icon></button>
                    </div>
                  </div>
                  <div class="muted fs-7">
                    <lucide-icon name="map-pin" [size]="14"></lucide-icon>
                    {{ l.address_line }} {{ l.street_number }}, {{ l.postal_code }} {{ l.municipality?.name }} ({{ l.municipality?.province?.abbreviation }})
                  </div>
                  <div class="fs-7" *ngIf="l.phone">{{ l.phone }}</div>
                </div>
              </div>
              <div class="col-12" *ngIf="locations && !locations.length">
                <ins-empty icon="map-pin" title="Nessuna sede" text="Aggiungi la sede principale della tua attivita'."></ins-empty>
              </div>
            </div>
          </div></div>

          <!-- Google Place ID + recensioni -->
          <div class="card ecard"><div class="card-body">
            <h2 class="section-title">Google Place ID</h2>
            <label class="form-label">Place ID</label>
            <input class="form-control mb-2" [(ngModel)]="googlePlaceId" name="gpid" placeholder="ChIJ...">
            <div class="form-text mb-3">Collega la scheda Google per sincronizzare rating e recensioni.</div>
            <div class="mb-3" *ngIf="p.google_rating != null">
              <div class="fw-semibold">Rating Google: {{ p.google_rating | number:'1.1-1' }}</div>
              <div class="fs-7 muted">{{ p.google_reviews_count || 0 }} recensioni<span *ngIf="p.google_rating_synced_at"> · sync {{ p.google_rating_synced_at | date:'d MMM y':'':'it' }}</span></div>
            </div>
            <button type="button" class="btn btn-primary mb-4" (click)="saveGoogle()" [disabled]="busy">
              <lucide-icon name="save" [size]="16"></lucide-icon> Salva Place ID
            </button>

            <div class="d-flex justify-content-between align-items-center mb-3 gap-2 flex-wrap">
              <h2 class="section-title mb-0">Recensioni</h2>
              <select class="form-select form-select-sm w-auto" [(ngModel)]="reviewStatus" name="rstatus" (change)="loadReviews(1)">
                <option value="">Tutte</option>
                <option value="published">Pubblicate</option>
                <option value="pending">In moderazione</option>
              </select>
            </div>
            <ins-spinner *ngIf="!reviews"></ins-spinner>
            <ins-empty *ngIf="reviews && !reviews.length" icon="message-square-quote" title="Nessuna recensione"></ins-empty>
            <div class="border-bottom py-3" *ngFor="let r of reviews">
              <div class="d-flex justify-content-between gap-2 flex-wrap">
                <div><ins-stars [value]="r.rating"></ins-stars> <strong class="ms-1">{{ r.title }}</strong></div>
                <span class="badge" [ngClass]="r.status === 'published' ? 'text-bg-success' : 'text-bg-warning'">{{ r.status === 'published' ? 'Pubblicata' : 'In moderazione' }}</span>
              </div>
              <div class="fs-7 muted mb-2">{{ r.author_name }} · {{ r.created_at | date:'d MMM y':'':'it' }}</div>
              <p class="mb-2">{{ r.body }}</p>
              <div class="bg-light rounded p-2 fs-7 mb-2" *ngIf="r.reply_body"><strong>La tua risposta:</strong> {{ r.reply_body }}</div>
              <div *ngIf="replyOpen === r.id" class="mb-2">
                <textarea class="form-control mb-2" rows="3" [(ngModel)]="replyBody" [name]="'reply'+r.id" maxlength="2000" placeholder="Scrivi una risposta pubblica"></textarea>
                <button class="btn btn-sm btn-primary me-2" type="button" (click)="sendReply(r)" [disabled]="busy || replyBody.length < 2">Pubblica risposta</button>
                <button class="btn btn-sm btn-light" type="button" (click)="replyOpen = null">Annulla</button>
              </div>
              <button class="btn btn-sm btn-outline-primary" type="button" (click)="replyOpen = r.id; replyBody = r.reply_body || ''" *ngIf="r.status === 'published'">
                <lucide-icon name="message-circle" [size]="14"></lucide-icon> {{ r.reply_body ? 'Modifica risposta' : 'Rispondi' }}
              </button>
            </div>
            <ins-pager [meta]="reviewMeta" (go)="loadReviews($event)"></ins-pager>
          </div></div>

          <!-- Dati fiscali -->
          <div class="card ecard" *ngIf="fis"><div class="card-body">
            <h2 class="section-title">Dati fiscali</h2>
            <form (ngSubmit)="saveFiscal()" class="row g-3">
              <div class="col-md-6"><label class="form-label">Ragione sociale</label><input class="form-control" name="ln" [(ngModel)]="fis.legal_name"></div>
              <div class="col-md-3"><label class="form-label">Partita IVA</label><input class="form-control" name="vat" [(ngModel)]="fis.vat_number" [class.is-invalid]="err['vat_number']"><div class="invalid-feedback">{{ err['vat_number'] }}</div></div>
              <div class="col-md-3"><label class="form-label">Codice fiscale</label><input class="form-control" name="tc" [(ngModel)]="fis.tax_code" [class.is-invalid]="err['tax_code']"><div class="invalid-feedback">{{ err['tax_code'] }}</div></div>
              <div class="col-md-4"><label class="form-label">REA</label><input class="form-control" name="rea" [(ngModel)]="fis.rea_number"></div>
              <div class="col-md-4"><label class="form-label">Codice SDI</label><input class="form-control" name="sdi" maxlength="7" [(ngModel)]="fis.sdi_code" [class.is-invalid]="err['sdi_code']"><div class="invalid-feedback">{{ err['sdi_code'] }}</div></div>
              <div class="col-md-4"><label class="form-label">PEC</label><input type="email" class="form-control" name="pec" [(ngModel)]="fis.pec_email" [class.is-invalid]="err['pec_email']"><div class="invalid-feedback">{{ err['pec_email'] }}</div></div>
              <div class="col-12"><button class="btn btn-primary" [disabled]="busy">Salva dati fiscali</button></div>
            </form>
          </div></div>
        </div>
      </div>

      <div class="col-lg-4">
        <div class="stack side-sticky">
          <div class="card ecard"><div class="card-body">
            <h2 class="section-title">Stato scheda</h2>
            <div class="identity-row mb-3">
              <img *ngIf="logoUrl" class="thumb" [src]="logoUrl" alt="Logo">
              <div *ngIf="!logoUrl" class="thumb d-grid text-muted fs-7" style="place-items:center">Logo</div>
              <div>
                <div class="fw-bold">{{ p.name }}</div>
                <span class="status-pill" [ngClass]="statusClass">{{ statusLabel }}</span>
              </div>
            </div>
            <div class="fs-7 muted mb-2" *ngIf="primaryCategoryLabel">
              <lucide-icon name="folder" [size]="14"></lucide-icon>
              {{ primaryCategoryLabel }}
            </div>
            <div class="fs-7 muted mb-2" *ngIf="p.primary_location || p.city">
              <lucide-icon name="map-pin" [size]="14"></lucide-icon>
              {{ p.primary_location?.city || p.city }}<span *ngIf="p.primary_location?.province || p.province"> ({{ p.primary_location?.province || p.province }})</span>
            </div>
            <div class="fs-7 muted" *ngIf="p.rating_avg != null">Valutazione media: {{ p.rating_avg | number:'1.1-1' }} ({{ p.reviews_count || 0 }} recensioni)</div>
          </div></div>

          <div class="card ecard"><div class="card-body">
            <h2 class="section-title">Vendita online</h2>
            <div class="form-check form-switch mb-3">
              <input class="form-check-input" type="checkbox" id="ecom" [(ngModel)]="ecommerceEnabled" name="ecom" (ngModelChange)="onCommerceToggle($event)">
              <label class="form-check-label" for="ecom">Abilita catalogo prodotti o servizi</label>
            </div>
            <label class="form-label">Tipo catalogo</label>
            <select class="form-select mb-3" [(ngModel)]="catalogKind" name="ckind" [disabled]="!ecommerceEnabled" (ngModelChange)="onCatalogKindChange($event)">
              <option value="products">Prodotti</option>
              <option value="services">Servizi</option>
            </select>
            <p class="form-text mb-3" *ngIf="ecommerceEnabled">Dopo il salvataggio in sidebar compare la voce <strong>{{ catalogKind === 'products' ? 'Prodotti' : 'Servizi' }}</strong> per caricare gli elementi.</p>
            <div class="d-flex flex-wrap gap-2">
              <button type="button" class="btn btn-primary" (click)="saveCommerce()" [disabled]="busy">
                <lucide-icon name="save" [size]="16"></lucide-icon> Salva impostazioni
              </button>
              <a *ngIf="ecommerceEnabled" class="btn btn-outline-primary" routerLink="/admin/catalogo">
                <lucide-icon [name]="catalogKind === 'products' ? 'package' : 'briefcase'" [size]="16"></lucide-icon>
                Vai a {{ catalogKind === 'products' ? 'Prodotti' : 'Servizi' }}
              </a>
            </div>
          </div></div>

          <div class="card ecard"><div class="card-body">
            <h2 class="section-title">Tab scheda pubblica</h2>
            <p class="form-text mb-3">Scegli quali tab mostrare ai visitatori sulla scheda pubblica.</p>
            <div class="form-check form-switch mb-2">
              <input class="form-check-input" type="checkbox" id="ptBook"
                [ngModel]="publicTabBooking" (ngModelChange)="onPublicTabChange('booking', $event)" name="ptBook" [disabled]="busy">
              <label class="form-check-label" for="ptBook">Mostra tab Prenotazione</label>
            </div>
            <div class="form-check form-switch mb-3">
              <input class="form-check-input" type="checkbox" id="ptCont"
                [ngModel]="publicTabContacts" (ngModelChange)="onPublicTabChange('contacts', $event)" name="ptCont" [disabled]="busy">
              <label class="form-check-label" for="ptCont">Mostra tab Contatti</label>
            </div>
            <p class="form-text mb-0" *ngIf="publicTabsSavedAt">Visibilita' aggiornata.</p>
          </div></div>
        </div>
      </div>

      <!-- Modal sede (Profilo) -->
      <div class="modal d-block" *ngIf="locForm" style="background:rgba(14,26,51,.5)">
        <div class="modal-dialog modal-lg"><div class="modal-content">
          <div class="modal-header">
            <h5 class="modal-title">{{ locForm.id ? 'Modifica sede' : 'Nuova sede' }}</h5>
            <button class="btn-close" type="button" (click)="locForm = null"></button>
          </div>
          <div class="modal-body row g-3">
            <div class="col-md-6">
              <label class="form-label">Nome *</label>
              <input class="form-control" [(ngModel)]="locForm.name" name="lname" [class.is-invalid]="locErr['name']">
              <div class="invalid-feedback">{{ locErr['name'] }}</div>
            </div>
            <div class="col-md-6 position-relative">
              <label class="form-label">Comune *</label>
              <input class="form-control" [ngModel]="cityLabel" (ngModelChange)="cityQ$.next($event); cityLabel = $event" name="lcity" [class.is-invalid]="locErr['municipality_id']" placeholder="Cerca comune...">
              <div class="list-group position-absolute shadow w-100" style="z-index:10" *ngIf="cities.length">
                <button type="button" class="list-group-item list-group-item-action" *ngFor="let c of cities" (click)="pickCity(c)">{{ c.name }} ({{ c.province }})</button>
              </div>
              <div class="invalid-feedback">{{ locErr['municipality_id'] }}</div>
            </div>
            <div class="col-md-7">
              <label class="form-label">Indirizzo *</label>
              <input class="form-control" [(ngModel)]="locForm.address_line" name="laddr" [class.is-invalid]="locErr['address_line']">
              <div class="invalid-feedback">{{ locErr['address_line'] }}</div>
            </div>
            <div class="col-md-2"><label class="form-label">Civico</label><input class="form-control" [(ngModel)]="locForm.street_number" name="lnum"></div>
            <div class="col-md-3">
              <label class="form-label">CAP *</label>
              <input class="form-control" maxlength="5" [(ngModel)]="locForm.postal_code" name="lcap" [class.is-invalid]="locErr['postal_code']">
              <div class="invalid-feedback">{{ locErr['postal_code'] }}</div>
            </div>
            <div class="col-md-3"><label class="form-label">Latitudine</label><input type="number" step="any" class="form-control" [(ngModel)]="locForm.latitude" name="llat"></div>
            <div class="col-md-3"><label class="form-label">Longitudine</label><input type="number" step="any" class="form-control" [(ngModel)]="locForm.longitude" name="llng"></div>
            <div class="col-md-3"><label class="form-label">Telefono</label><input class="form-control" [(ngModel)]="locForm.phone" name="lphone"></div>
            <div class="col-md-3"><label class="form-label">Email</label><input type="email" class="form-control" [(ngModel)]="locForm.email" name="lemail" [class.is-invalid]="locErr['email']"></div>
            <div class="col-12">
              <div class="form-check form-switch">
                <input type="checkbox" class="form-check-input" id="lp" [(ngModel)]="locForm.is_primary" name="lprim">
                <label class="form-check-label" for="lp">Sede principale</label>
              </div>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-light" type="button" (click)="locForm = null">Annulla</button>
            <button class="btn btn-primary" type="button" (click)="saveLocation()" [disabled]="busy">Salva</button>
          </div>
        </div></div>
      </div>
    </div>

    <!-- ORARI -->
    <div *ngIf="tab === 'orari'" class="row g-3">
      <div class="col-xl-6">
        <div class="card ecard"><div class="card-body">
          <h2 class="section-title">Contatti</h2>
          <div class="contact-row" *ngFor="let c of contacts; let i = index">
            <select class="form-select form-select-sm" [(ngModel)]="c.type" [name]="'ctype'+i">
              <option *ngFor="let t of contactTypeKeys" [value]="t">{{ contactTypes[t] }}</option>
            </select>
            <input class="form-control form-control-sm" [(ngModel)]="c.value" [name]="'cval'+i" [placeholder]="c.type === 'website' ? 'https://' : ''">
            <div class="form-check m-0">
              <input type="radio" class="form-check-input" name="prim" [checked]="c.is_primary" (change)="setPrimaryContact(c)" [id]="'p'+i">
              <label class="form-check-label fs-7" [for]="'p'+i">Principale</label>
            </div>
            <div class="form-check form-switch m-0" title="Pubblico">
              <input type="checkbox" class="form-check-input" [(ngModel)]="c.is_public" [name]="'cpub'+i" [id]="'cpub'+i">
              <label class="form-check-label fs-7" [for]="'cpub'+i">Pubblico</label>
            </div>
            <button class="btn btn-sm btn-link text-danger" type="button" (click)="contacts.splice(i, 1)" title="Rimuovi">
              <lucide-icon name="trash-2" [size]="16"></lucide-icon>
            </button>
          </div>
          <div class="fs-7 muted mb-2 mt-2">L'interruttore indica se il contatto e' visibile pubblicamente.</div>
          <button class="btn btn-sm btn-outline-secondary me-2" type="button" (click)="contacts.push({ type: 'phone', value: '', is_primary: !contacts.length, is_public: true })">
            <lucide-icon name="plus" [size]="15"></lucide-icon> Aggiungi
          </button>
          <button class="btn btn-sm btn-primary" type="button" (click)="saveContacts()" [disabled]="busy">Salva contatti</button>
        </div></div>
      </div>

      <div class="col-xl-6">
        <div class="card ecard"><div class="card-body">
          <h2 class="section-title">Orari settimanali</h2>
          <div class="hours-row" *ngFor="let d of week; let i = index">
            <div class="d-flex align-items-center gap-2 flex-wrap mb-1">
              <strong style="width:95px">{{ days[i] }}</strong>
              <div class="form-check form-switch m-0">
                <input class="form-check-input" type="checkbox" [(ngModel)]="d.closed" [id]="'c'+i" [name]="'closed'+i">
                <label class="form-check-label fs-7" [for]="'c'+i">Chiuso</label>
              </div>
              <select class="form-select form-select-sm w-auto" *ngIf="!d.closed" [(ngModel)]="d.mode" [name]="'mode'+i" (ngModelChange)="onHoursMode(d)">
                <option value="continuato">Continuato</option>
                <option value="split">Mattina / Pomeriggio</option>
              </select>
            </div>
            <div class="d-flex gap-2 flex-wrap align-items-center ms-md-5" *ngIf="!d.closed">
              <ng-container *ngIf="d.mode === 'continuato'">
                <span class="fs-7 muted">Orario</span>
                <input type="time" class="form-control form-control-sm" style="width:110px" [(ngModel)]="d.slots[0].opens_at" [name]="'o0'+i">
                <span>–</span>
                <input type="time" class="form-control form-control-sm" style="width:110px" [(ngModel)]="d.slots[0].closes_at" [name]="'c0'+i">
              </ng-container>
              <ng-container *ngIf="d.mode === 'split'">
                <span class="fs-7 muted">Mattina</span>
                <input type="time" class="form-control form-control-sm" style="width:110px" [(ngModel)]="d.slots[0].opens_at" [name]="'om'+i">
                <span>–</span>
                <input type="time" class="form-control form-control-sm" style="width:110px" [(ngModel)]="d.slots[0].closes_at" [name]="'cm'+i">
                <span class="fs-7 muted ms-2">Pomeriggio</span>
                <input type="time" class="form-control form-control-sm" style="width:110px" [(ngModel)]="d.slots[1].opens_at" [name]="'op'+i">
                <span>–</span>
                <input type="time" class="form-control form-control-sm" style="width:110px" [(ngModel)]="d.slots[1].closes_at" [name]="'cp'+i">
              </ng-container>
            </div>
          </div>
          <button class="btn btn-sm btn-outline-secondary mt-2 me-2" type="button" (click)="copyMonday()">Copia lunedi' sui feriali</button>
          <button class="btn btn-sm btn-primary mt-2" type="button" (click)="saveHours()" [disabled]="busy">Salva orari</button>
        </div></div>

        <div class="card ecard mt-3"><div class="card-body">
          <h2 class="section-title">Aperture e chiusure straordinarie</h2>
          <div class="special-row" *ngFor="let s of special; let i = index">
            <input type="date" class="form-control form-control-sm" [(ngModel)]="s.date" [name]="'sdate'+i">
            <div class="form-check form-switch m-0">
              <input type="checkbox" class="form-check-input" [(ngModel)]="s.is_closed" [name]="'sclosed'+i" [id]="'sclosed'+i">
              <label class="form-check-label fs-7" [for]="'sclosed'+i">Chiuso</label>
            </div>
            <input type="time" class="form-control form-control-sm" [(ngModel)]="s.opens_at" [name]="'so'+i" [disabled]="s.is_closed">
            <input type="time" class="form-control form-control-sm" [(ngModel)]="s.closes_at" [name]="'sc'+i" [disabled]="s.is_closed">
            <input class="form-control form-control-sm" placeholder="Nota" [(ngModel)]="s.note" [name]="'snote'+i" maxlength="150">
            <button class="btn btn-sm btn-link text-danger" type="button" (click)="special.splice(i, 1)">
              <lucide-icon name="trash-2" [size]="15"></lucide-icon>
            </button>
          </div>
          <button class="btn btn-sm btn-outline-secondary me-2 mt-2" type="button" (click)="special.push({ date: '', is_closed: true, opens_at: null, closes_at: null, note: '' })">
            <lucide-icon name="plus" [size]="15"></lucide-icon> Aggiungi data
          </button>
          <button class="btn btn-sm btn-primary mt-2" type="button" (click)="saveSpecial()" [disabled]="busy">Salva</button>
        </div></div>
      </div>
    </div>

    <!-- SEO -->
    <div *ngIf="tab === 'seo' && seo" class="row g-3">
      <div class="col-12">
        <div class="card ecard"><div class="card-body d-flex flex-wrap justify-content-between align-items-center gap-2">
          <div>
            <h2 class="section-title mb-1">SEO della scheda</h2>
            <div class="fs-7 muted mb-0">Anteprime Google / Open Graph / Twitter e campi dedicati.</div>
          </div>
          <button type="button" class="btn btn-sm btn-outline-primary" (click)="autoFillSeo()">
            <lucide-icon name="wand-sparkles" [size]="14"></lucide-icon> Compila automaticamente
          </button>
        </div></div>
      </div>

      <div class="col-lg-6">
        <div class="card ecard h-100"><div class="card-body">
          <h2 class="section-title">Anteprima Google</h2>
          <div class="preview-shell preview-google">
            <div class="url">{{ googleUrl }}</div>
            <div class="title">{{ googleTitle }}</div>
            <div class="desc">{{ googleDesc }}</div>
          </div>
        </div></div>
      </div>
      <div class="col-lg-6">
        <div class="card ecard h-100"><div class="card-body">
          <h2 class="section-title">Open Graph / Facebook</h2>
          <div class="preview-shell preview-og">
            <div class="cover" [style.background-image]="coverPreview ? 'url(' + coverPreview + ')' : null"></div>
            <div class="body">
              <div class="domain">{{ previewDomain }}</div>
              <div class="t">{{ ogTitleView }}</div>
              <div class="fs-7 muted">{{ ogDescView }}</div>
            </div>
          </div>
        </div></div>
      </div>
      <div class="col-lg-6">
        <div class="card ecard h-100"><div class="card-body">
          <h2 class="section-title">Twitter / X Card</h2>
          <div class="preview-shell preview-tw">
            <div class="cover" [style.background-image]="coverPreview ? 'url(' + coverPreview + ')' : null"></div>
            <div class="body">
              <div class="fw-semibold">{{ twTitleView }}</div>
              <div class="fs-7 muted">{{ twDescView }}</div>
              <div class="fs-8 muted mt-1">summary_large_image · bizweek.it</div>
            </div>
          </div>
        </div></div>
      </div>
      <div class="col-lg-6">
        <div class="card ecard h-100"><div class="card-body">
          <h2 class="section-title">Schema.org (LocalBusiness)</h2>
          <div class="schema-box">{{ schemaPreview }}</div>
        </div></div>
      </div>

      <div class="col-12">
        <form (ngSubmit)="saveSeo()" class="card ecard"><div class="card-body">
          <div class="row g-3">
            <div class="col-12"><div class="fw-bold text-uppercase fs-8 muted" style="letter-spacing:.08em">Base SEO</div></div>
            <div class="col-md-6">
              <label class="form-label">Titolo SEO <span class="fs-7 muted">({{ (seo.seo_title || '').length }}/70)</span>
                <button type="button" class="btn btn-link btn-sm p-0 ms-2 align-baseline" *ngIf="ai" (click)="suggest('seo_title', seo)" [disabled]="!!aiBusy">
                  <lucide-icon name="sparkles" [size]="13"></lucide-icon> {{ aiBusy === 'seo_title' ? 'Genero...' : 'AI' }}
                </button>
              </label>
              <input class="form-control" name="st" [(ngModel)]="seo.seo_title" maxlength="70">
              <div class="char-meter" [class.bad]="(seo.seo_title || '').length > 60">Consigliato max 60 caratteri</div>
            </div>
            <div class="col-md-6">
              <label class="form-label">Meta description <span class="fs-7 muted">({{ (seo.seo_description || '').length }}/170)</span>
                <button type="button" class="btn btn-link btn-sm p-0 ms-2 align-baseline" *ngIf="ai" (click)="suggest('seo_description', seo)" [disabled]="!!aiBusy">
                  <lucide-icon name="sparkles" [size]="13"></lucide-icon> {{ aiBusy === 'seo_description' ? 'Genero...' : 'AI' }}
                </button>
              </label>
              <textarea class="form-control" rows="3" name="sdesc" [(ngModel)]="seo.seo_description" maxlength="170"></textarea>
              <div class="char-meter" [class.bad]="(seo.seo_description || '').length > 160">Consigliato max 160 caratteri</div>
            </div>
            <div class="col-12">
              <div class="form-check form-switch">
                <input class="form-check-input" type="checkbox" id="ni" name="ni" [(ngModel)]="seo.seo_noindex">
                <label class="form-check-label" for="ni">Escludi dai motori di ricerca (noindex)</label>
              </div>
            </div>

            <div class="col-12 mt-2"><div class="fw-bold text-uppercase fs-8 muted" style="letter-spacing:.08em">Open Graph</div></div>
            <div class="col-md-6">
              <label class="form-label">OG titolo <span class="fs-7 muted">({{ (seo.og_title || '').length }}/120)</span></label>
              <input class="form-control" name="ogt" [(ngModel)]="seo.og_title" maxlength="120" placeholder="Vuoto = titolo SEO">
            </div>
            <div class="col-md-6">
              <label class="form-label">OG description <span class="fs-7 muted">({{ (seo.og_description || '').length }}/300)</span></label>
              <textarea class="form-control" rows="2" name="ogd" [(ngModel)]="seo.og_description" maxlength="300" placeholder="Vuoto = meta description"></textarea>
            </div>
            <div class="col-12 fs-7 muted">Immagine Open Graph: usa la copertina dalla tab Profilo o dalla tab <button type="button" class="btn btn-link btn-sm p-0 align-baseline" (click)="setTab('gallery')">Gallery</button>.</div>

            <div class="col-12 mt-2"><div class="fw-bold text-uppercase fs-8 muted" style="letter-spacing:.08em">Twitter / X</div></div>
            <div class="col-md-6">
              <label class="form-label">Twitter titolo</label>
              <input class="form-control" name="twt" [(ngModel)]="seo.twitter_title" maxlength="120" placeholder="Vuoto = OG / SEO title">
            </div>
            <div class="col-md-6">
              <label class="form-label">Twitter description</label>
              <textarea class="form-control" rows="2" name="twd" [(ngModel)]="seo.twitter_description" maxlength="300" placeholder="Vuoto = OG / meta description"></textarea>
            </div>

            <div class="col-12">
              <button class="btn btn-primary" [disabled]="busy"><lucide-icon name="save" [size]="16"></lucide-icon> Salva SEO</button>
            </div>
          </div>
        </div></form>
      </div>
    </div>

    <!-- GALLERY -->
    <div *ngIf="tab === 'gallery'">
      <ins-area-media [embedded]="true"></ins-area-media>
    </div>

  </ng-container>
  `,
})
export class AreaProfileComponent implements OnInit {
  tabs = [
    { k: 'prof', l: 'Profilo' },
    { k: 'gallery', l: 'Gallery' },
    { k: 'orari', l: 'Orari' },
    { k: 'seo', l: 'SEO' },
  ];
  tab = 'prof';

  get visibleTabs() {
    return this.tabs;
  }
  p: any;
  seo: any;
  fis: any;
  err: Record<string, string> = {};
  busy = false;
  tagsText = '';
  social: any[] = [];
  networks = NETWORKS;
  ai = false;
  aiBusy = '';
  siteOrigin = '';

  ecommerceEnabled = false;
  catalogKind: 'products' | 'services' = 'services';
  googlePlaceId = '';
  publicTabBooking = true;
  publicTabContacts = true;

  // Categorie
  catTree: any[] = [];
  rootCats: any[] = [];
  flatCats: any[] = [];
  primaryRootId: number | null = null;
  primaryChildId: number | null = null;
  secondaryIds: number[] = [];

  // Orari / contatti
  contactsLoaded = false;
  contacts: any[] = [];
  week: any[] = [];
  special: any[] = [];
  days = DAYS;
  contactTypes = CONTACT_TYPES;
  contactTypeKeys = Object.keys(CONTACT_TYPES);

  // Sedi
  locations: any[] | null = null;
  locForm: any = null;
  locErr: Record<string, string> = {};
  cities: any[] = [];
  cityLabel = '';
  cityQ$ = new Subject<string>();

  // Recensioni
  reviews: any[] | null = null;
  reviewMeta: any;
  reviewStatus = '';
  replyOpen: number | null = null;
  replyBody = '';

  constructor(
    private api: ApiService,
    private toast: ToastService,
    private auth: AuthService,
    private route: ActivatedRoute,
    settings: SiteSettings,
  ) {
    this.ai = settings.flag('openai.enabled');
    this.siteOrigin = (typeof window !== 'undefined' ? window.location.origin : 'https://www.bizweek.it').replace(/\/$/, '');
    this.cityQ$.pipe(
      debounceTime(250),
      distinctUntilChanged(),
      switchMap(q => q.length > 1 ? this.api.get<any[]>('/public/locations/search', { q }) : of([])),
    ).subscribe(r => this.cities = r.slice(0, 8));
    const initial = this.route.snapshot.queryParamMap.get('tab');
    // Legacy query ?tab=sedi|google|fis → Profilo (contenuti unificati)
    if (initial === 'sedi' || initial === 'google' || initial === 'fis') {
      this.tab = 'prof';
    } else if (initial && this.tabs.some(t => t.k === initial)) {
      this.tab = initial;
    }
  }

  get logoUrl(): string {
    return this.p?.logo_url || this.p?.logo?.url || '';
  }

  get coverUrl(): string {
    return this.p?.cover_url || this.p?.cover?.url || '';
  }

  get publicUrl(): string {
    const path = this.seo?.preview?.path;
    if (path) { return this.siteOrigin + path; }
    if (!this.p?.slug) { return ''; }
    const cat = this.p.categories?.find((c: any) => c.is_primary)?.slug || 'scheda';
    return `${this.siteOrigin}/attivita/${cat}/${this.p.slug}`;
  }

  get statusLabel(): string {
    const s = String(this.p?.status || '');
    return ({ published: 'Pubblicata', draft: 'Bozza', pending: 'In revisione', rejected: 'Rifiutata', suspended: 'Sospesa' } as any)[s] || s || '—';
  }

  get statusClass(): string {
    const s = String(this.p?.status || '');
    if (s === 'published') { return 'text-bg-success'; }
    if (s === 'pending') { return 'text-bg-warning'; }
    if (s === 'rejected' || s === 'suspended') { return 'text-bg-danger'; }
    return 'text-bg-light';
  }

  get coverPreview(): string {
    return this.seo?.preview?.cover_url || this.coverUrl || '';
  }

  get previewDomain(): string {
    try { return new URL(this.siteOrigin).host; } catch { return 'www.bizweek.it'; }
  }

  get primaryChildren(): any[] {
    if (!this.primaryRootId) { return []; }
    const root = this.catTree.find((c: any) => c.id === this.primaryRootId);
    return root?.children || [];
  }

  get effectivePrimaryId(): number | null {
    return this.primaryChildId || this.primaryRootId;
  }

  get primaryCategoryLabel(): string {
    const id = this.effectivePrimaryId;
    if (!id) {
      const fromP = this.p?.categories?.find((c: any) => c.is_primary);
      return fromP?.name || '';
    }
    return this.flatCats.find((c: any) => c.id === id)?.name || '';
  }

  get googleUrl(): string {
    return (this.publicUrl || this.siteOrigin).replace(/^https?:\/\//, '');
  }

  get googleTitle(): string {
    return (this.seo?.seo_title || this.p?.name || 'Attivita').slice(0, 70);
  }

  get googleDesc(): string {
    return (this.seo?.seo_description || this.p?.short_description || this.p?.description || 'Scheda attivita su BizWeek.').replace(/\s+/g, ' ').trim().slice(0, 170);
  }

  get ogTitleView(): string {
    return (this.seo?.og_title || this.googleTitle).slice(0, 120);
  }

  get ogDescView(): string {
    return (this.seo?.og_description || this.googleDesc).slice(0, 300);
  }

  get twTitleView(): string {
    return (this.seo?.twitter_title || this.ogTitleView).slice(0, 120);
  }

  get twDescView(): string {
    return (this.seo?.twitter_description || this.ogDescView).slice(0, 300);
  }

  get schemaPreview(): string {
    const payload = {
      '@context': 'https://schema.org',
      '@type': 'LocalBusiness',
      name: this.p?.name,
      description: this.googleDesc,
      url: this.publicUrl || undefined,
      image: this.coverPreview || undefined,
      address: this.p?.primary_location ? {
        '@type': 'PostalAddress',
        addressLocality: this.p.primary_location.city,
        addressRegion: this.p.primary_location.province,
        streetAddress: this.p.primary_location.address,
      } : undefined,
    };
    return JSON.stringify(payload, null, 2);
  }

  setTab(k: string) {
    this.tab = k;
    if (k === 'orari' && !this.contactsLoaded) { this.loadHours(); }
    if (k === 'prof' && this.locations === null) { this.loadLocations(); }
  }

  suggest(target: string, obj: any) {
    if (obj[target] && !confirm('Sostituire il testo attuale con una proposta generata?')) { return; }
    this.aiBusy = target;
    this.api.post<any>('/business/ai/suggest', { target }).subscribe({
      next: r => { this.aiBusy = ''; obj[target] = r.text; this.toast.ok('Proposta inserita: controllala e salva'); },
      error: e => { this.aiBusy = ''; this.toast.error(apiError(e)); },
    });
  }

  ngOnInit() {
    forkJoin({
      p: this.api.get<any>('/business/profile'),
      seo: this.api.get<any>('/business/seo'),
      soc: this.api.get<any[]>('/business/social-links'),
      cats: this.api.get<any[]>('/public/categories'),
    }).subscribe({
      next: r => {
        this.p = r.p;
        this.seo = r.seo;
        this.tagsText = (r.p.tags || []).map((t: any) => t.name ?? t).join(', ');
        this.social = r.soc.map((s: any) => ({ network: s.network, url: s.url }));
        const s = r.p.settings || {};
        this.googlePlaceId = s.google_place_id || '';
        this.ecommerceEnabled = !!(s.ecommerce?.enabled);
        this.catalogKind = (s.catalog_kind === 'products' || s.catalog_kind === 'services') ? s.catalog_kind : 'services';
        this.publicTabBooking = s.public_tabs?.booking !== false;
        this.publicTabContacts = s.public_tabs?.contacts !== false;
        this.applyCategoryTree(r.cats || []);
        this.applyPrimaryFromProfile(r.p.categories || []);
        if (this.tab === 'prof') { this.loadLocations(); }
      },
      error: e => this.toast.error(apiError(e)),
    });
    this.api.get<any>('/business/fiscal').subscribe({
      next: f => this.fis = f,
      error: () => { this.fis = null; },
    });
    this.loadReviews(1);
  }

  private applyCategoryTree(cats: any[]) {
    this.catTree = cats || [];
    this.rootCats = this.catTree.slice();
    const flat: any[] = [];
    const walk = (l: any[]) => l.forEach(c => { flat.push(c); walk(c.children || []); });
    walk(this.catTree);
    this.flatCats = flat;
  }

  private applyPrimaryFromProfile(categories: any[]) {
    this.secondaryIds = (categories || [])
      .filter((c: any) => !c.is_primary)
      .map((c: any) => Number(c.id))
      .filter((id: number) => Number.isFinite(id));
    const primary = (categories || []).find((c: any) => c.is_primary) || (categories || [])[0] || null;
    const primaryId = primary ? Number(primary.id) : null;
    if (!primaryId || !Number.isFinite(primaryId)) {
      this.primaryRootId = null;
      this.primaryChildId = null;
      return;
    }
    const cat = this.flatCats.find(c => Number(c.id) === primaryId);
    const parentId = cat?.parent_id != null
      ? Number(cat.parent_id)
      : (primary?.parent_id != null ? Number(primary.parent_id) : null);
    const depth = cat?.depth ?? primary?.depth;
    if (!cat && parentId == null) {
      this.primaryRootId = primaryId;
      this.primaryChildId = null;
      return;
    }
    if (!parentId || depth === 0) {
      this.primaryRootId = primaryId;
      this.primaryChildId = null;
    } else {
      this.primaryRootId = parentId;
      this.primaryChildId = primaryId;
    }
  }

  onPrimaryRootChange() {
    this.primaryChildId = null;
  }

  saveCategories() {
    const primaryId = this.effectivePrimaryId;
    if (!primaryId) {
      this.err = { ...this.err, primary_id: 'Seleziona una categoria' };
      this.toast.error('Seleziona una categoria');
      return;
    }
    const secondary = this.secondaryIds.filter(id => id !== primaryId).slice(0, 4);
    this.run(this.api.put<any[]>('/business/categories', {
      primary_id: primaryId,
      secondary_ids: secondary,
    }), 'Categoria salvata', (cats) => {
      if (Array.isArray(cats)) {
        this.p = { ...this.p, categories: cats };
        this.applyPrimaryFromProfile(cats);
      }
    });
  }

  private run(obs: any, msg: string, after?: (r: any) => void) {
    this.busy = true;
    this.err = {};
    obs.subscribe({
      next: (r: any) => { this.busy = false; this.toast.ok(msg); after?.(r); },
      error: (e: any) => { this.busy = false; this.err = fieldErrors(e); this.toast.error(apiError(e)); },
    });
  }

  saveProfile() {
    const tags = this.tagsText.split(',').map(t => t.trim()).filter(Boolean).slice(0, 20);
    this.run(forkJoin([
      this.api.put('/business/profile', {
        name: this.p.name,
        short_description: this.p.short_description,
        description: this.p.description,
        founded_year: this.p.founded_year || null,
      }),
      this.api.put('/business/tags', { tags }),
    ]), 'Scheda salvata');
  }

  uploadMedia(ev: Event, collection: 'logo' | 'cover') {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) { return; }
    const fd = new FormData();
    fd.append('file', f);
    fd.append('collection', collection);
    this.busy = true;
    this.api.upload<any>('/business/media', fd).subscribe({
      next: m => {
        const field = collection === 'logo' ? 'logo_media_id' : 'cover_media_id';
        this.api.put<any>('/business/profile', { [field]: m.id }).subscribe({
          next: p => {
            this.busy = false;
            this.p = { ...this.p, ...p };
            input.value = '';
            this.toast.ok(collection === 'logo' ? 'Logo aggiornato' : 'Copertina aggiornata');
          },
          error: e => { this.busy = false; this.toast.error(apiError(e)); },
        });
      },
      error: e => { this.busy = false; this.toast.error(apiError(e)); },
    });
  }

  saveSocial() {
    this.run(this.api.put('/business/social-links', { items: this.social }), 'Social salvati');
  }

  onCommerceToggle(on: boolean) {
    if (on && !this.catalogKind) { this.catalogKind = 'services'; }
  }

  onCatalogKindChange(kind: 'products' | 'services') {
    this.catalogKind = kind;
    if (kind) { this.ecommerceEnabled = true; }
  }

  saveCommerce() {
    const enabled = !!this.ecommerceEnabled;
    const kind = this.catalogKind === 'products' ? 'products' : 'services';
    this.run(this.api.put('/business/settings', {
      ecommerce: { enabled },
      catalog_kind: enabled ? kind : kind,
    }), 'Impostazioni salvate', (r) => {
      if (r) { this.p = { ...this.p, ...r }; }
      this.auth.patchBusiness({ online_sales: enabled, catalog_kind: kind });
      this.auth.refresh().subscribe();
    });
  }

  saveGoogle() {
    this.run(this.api.put('/business/settings', {
      google_place_id: this.googlePlaceId || null,
    }), 'Google Place ID salvato', (r) => {
      if (r) {
        this.p = { ...this.p, ...r };
        this.googlePlaceId = (r.settings?.google_place_id ?? this.googlePlaceId) || '';
      }
    });
  }

  publicTabsSavedAt: string | null = null;

  onPublicTabChange(which: 'booking' | 'contacts', on: boolean) {
    if (which === 'booking') { this.publicTabBooking = !!on; }
    else { this.publicTabContacts = !!on; }
    this.savePublicTabs();
  }

  savePublicTabs() {
    this.run(this.api.put('/business/settings', {
      public_tabs: {
        booking: !!this.publicTabBooking,
        contacts: !!this.publicTabContacts,
      },
    }), 'Visibilita\' tab aggiornata', (r) => {
      if (r) {
        this.p = { ...this.p, ...r };
        const pt = r.settings?.public_tabs;
        if (pt) {
          this.publicTabBooking = pt.booking !== false;
          this.publicTabContacts = pt.contacts !== false;
        }
        this.publicTabsSavedAt = new Date().toISOString();
      }
    });
  }

  // --- Orari / contatti ---
  loadHours() {
    forkJoin({
      c: this.api.get<any[]>('/business/contacts'),
      h: this.api.get<any[]>('/business/opening-hours'),
      s: this.api.get<any[]>('/business/special-hours'),
    }).subscribe({
      next: r => {
        this.contacts = r.c.map(c => ({
          type: c.type, value: c.value, label: c.label,
          is_primary: !!c.is_primary, is_public: c.is_public !== false, location_id: c.location_id,
        }));
        this.week = DAYS.map((_, i) => {
          const rows = r.h.filter(h => h.weekday === i + 1 && !h.location_id);
          const open = rows.filter(h => !h.is_closed && h.opens_at);
          if (!open.length) {
            return {
              closed: true,
              mode: 'continuato',
              slots: [
                { opens_at: '09:00', closes_at: '18:00' },
                { opens_at: '16:00', closes_at: '19:00' },
              ],
            };
          }
          const slots = open.map(h => ({
            opens_at: String(h.opens_at).slice(0, 5),
            closes_at: String(h.closes_at || '').slice(0, 5),
          }));
          if (slots.length === 1) {
            return {
              closed: false,
              mode: 'continuato',
              slots: [slots[0], { opens_at: '16:00', closes_at: '19:00' }],
            };
          }
          return {
            closed: false,
            mode: 'split',
            slots: [
              slots[0] || { opens_at: '09:00', closes_at: '13:00' },
              slots[1] || { opens_at: '16:00', closes_at: '19:00' },
            ],
          };
        });
        this.special = r.s.map(s => ({
          date: (s.date || '').slice(0, 10),
          is_closed: !!s.is_closed,
          opens_at: s.opens_at?.slice(0, 5) ?? null,
          closes_at: s.closes_at?.slice(0, 5) ?? null,
          note: s.note,
        }));
        this.contactsLoaded = true;
      },
      error: e => this.toast.error(apiError(e)),
    });
  }

  onHoursMode(d: any) {
    if (d.mode === 'continuato') {
      d.slots = [
        { opens_at: d.slots?.[0]?.opens_at || '09:00', closes_at: d.slots?.[0]?.closes_at || '18:00' },
        { opens_at: '16:00', closes_at: '19:00' },
      ];
    } else {
      d.slots = [
        { opens_at: d.slots?.[0]?.opens_at || '09:00', closes_at: d.slots?.[0]?.closes_at === '18:00' ? '13:00' : (d.slots?.[0]?.closes_at || '13:00') },
        { opens_at: d.slots?.[1]?.opens_at || '16:00', closes_at: d.slots?.[1]?.closes_at || '19:00' },
      ];
    }
  }

  setPrimaryContact(c: any) {
    this.contacts.forEach(x => x.is_primary = x === c);
  }

  copyMonday() {
    for (let i = 1; i < 5; i++) {
      this.week[i] = JSON.parse(JSON.stringify(this.week[0]));
    }
  }

  saveContacts() {
    this.run(
      this.api.put('/business/contacts', { items: this.contacts.filter(c => c.value?.trim()) }),
      'Contatti salvati',
    );
  }

  saveHours() {
    const items: any[] = [];
    this.week.forEach((d, i) => {
      if (d.closed) {
        items.push({ weekday: i + 1, slot: 1, is_closed: true, opens_at: null, closes_at: null });
        return;
      }
      const slots = d.mode === 'split' ? d.slots.slice(0, 2) : d.slots.slice(0, 1);
      slots.forEach((s: any, j: number) => {
        items.push({
          weekday: i + 1,
          slot: j + 1,
          is_closed: false,
          opens_at: s.opens_at,
          closes_at: s.closes_at,
        });
      });
    });
    this.run(this.api.put('/business/opening-hours', { items }), 'Orari salvati');
  }

  saveSpecial() {
    this.run(
      this.api.put('/business/special-hours', {
        items: this.special.filter(s => s.date).map(s => s.is_closed
          ? { date: s.date, is_closed: true, note: s.note || null }
          : s),
      }),
      'Date speciali salvate',
    );
  }

  // --- Sedi ---
  loadLocations() {
    this.api.get<any[]>('/business/locations').subscribe({
      next: r => this.locations = r,
      error: e => this.toast.error(apiError(e)),
    });
  }

  editLocation(l: any) {
    this.locErr = {};
    this.cities = [];
    this.locForm = {
      id: l.id,
      name: l.name || '',
      address_line: l.address_line || '',
      street_number: l.street_number || '',
      postal_code: l.postal_code || '',
      municipality_id: l.municipality_id,
      latitude: l.latitude,
      longitude: l.longitude,
      phone: l.phone,
      email: l.email,
      is_primary: !!l.is_primary,
    };
    this.cityLabel = l.municipality ? l.municipality.name : '';
  }

  pickCity(c: any) {
    this.locForm.municipality_id = c.id;
    this.cityLabel = c.name + ' (' + c.province + ')';
    this.cities = [];
    if (!this.locForm.postal_code && c.postal_codes?.length) {
      this.locForm.postal_code = c.postal_codes[0];
    }
  }

  saveLocation() {
    this.busy = true;
    this.locErr = {};
    const { id, ...body } = this.locForm;
    (id ? this.api.put('/business/locations/' + id, body) : this.api.post('/business/locations', body)).subscribe({
      next: () => { this.busy = false; this.locForm = null; this.toast.ok('Sede salvata'); this.loadLocations(); },
      error: e => { this.busy = false; this.locErr = fieldErrors(e); this.toast.error(apiError(e)); },
    });
  }

  removeLocation(l: any) {
    if (!confirm('Eliminare la sede "' + l.name + '"?')) { return; }
    this.api.delete('/business/locations/' + l.id).subscribe({
      next: () => { this.toast.ok('Sede eliminata'); this.loadLocations(); },
      error: e => this.toast.error(apiError(e)),
    });
  }

  // --- Recensioni ---
  loadReviews(page: number) {
    this.api.page<any>('/business/reviews', { page, status: this.reviewStatus }).subscribe({
      next: r => { this.reviews = r.items; this.reviewMeta = r.meta; },
      error: e => this.toast.error(apiError(e)),
    });
  }

  sendReply(r: any) {
    this.busy = true;
    this.api.post('/business/reviews/' + r.id + '/reply', { body: this.replyBody }).subscribe({
      next: () => {
        this.busy = false;
        this.replyOpen = null;
        this.toast.ok('Risposta pubblicata');
        this.loadReviews(this.reviewMeta?.pagination?.page || 1);
      },
      error: e => { this.busy = false; this.toast.error(apiError(e)); },
    });
  }

  autoFillSeo() {
    if (!this.seo || !this.p) { return; }
    const name = String(this.p.name || 'Attivita').trim();
    const city = String(this.p.primary_location?.city || this.p.city || this.seo.preview?.city || '').trim();
    const cat = String(this.p.categories?.find((c: any) => c.is_primary)?.name || '').trim();
    const title = [name, cat, city ? `a ${city}` : ''].filter(Boolean).join(' — ').slice(0, 70);
    const baseDesc = String(this.p.short_description || this.p.description || '').replace(/\s+/g, ' ').trim();
    const description = (baseDesc || `Scopri ${name}${city ? ` a ${city}` : ''}: contatti, servizi, orari e informazioni utili su BizWeek.`).slice(0, 170);
    this.seo.seo_title = title;
    this.seo.seo_description = description;
    this.seo.og_title = title.slice(0, 120);
    this.seo.og_description = description.slice(0, 300);
    this.seo.twitter_title = title.slice(0, 120);
    this.seo.twitter_description = description.slice(0, 300);
    this.toast.ok('Campi SEO compilati: controlla e salva');
  }

  saveSeo() {
    this.run(this.api.put('/business/seo', {
      seo_title: this.seo.seo_title || null,
      seo_description: this.seo.seo_description || null,
      seo_noindex: !!this.seo.seo_noindex,
      og_title: this.seo.og_title || null,
      og_description: this.seo.og_description || null,
      twitter_title: this.seo.twitter_title || null,
      twitter_description: this.seo.twitter_description || null,
    }), 'SEO salvata', (r) => { Object.assign(this.seo, r); });
  }

  saveFiscal() {
    this.run(this.api.put('/business/fiscal', this.fis), 'Dati fiscali salvati');
  }
}
