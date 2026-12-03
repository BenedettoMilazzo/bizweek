import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError, fieldErrors } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { ToastService } from '../../core/toast.service';
import { ConfirmService } from '../../core/confirm.service';

/**
 * Piani SaaS: datatable CRUD + modale a tab (Info, Prezzi, Funzionalita').
 * Solo il ruolo piattaforma admin puo' creare/modificare/eliminare.
 */
@Component({
  selector: 'ins-admin-plans',
  standalone: true,
  imports: [...COMMON, ...SHARED, FormsModule],
  styles: [`
    .plan-tabs .nav-link {
      color: #475569; font-weight: 650; border-radius: .75rem; padding: .45rem .85rem;
    }
    .plan-tabs .nav-link.active {
      background: linear-gradient(135deg, #6366F1, #4F46E5); color: #fff;
    }
    .feat-table { display: flex; flex-direction: column; gap: .55rem; }
    .feat-head, .feat-row {
      display: grid; grid-template-columns: minmax(0, 1fr) 7.5rem 2.5rem;
      gap: .55rem; align-items: center;
    }
    .feat-head {
      font-size: .68rem; text-transform: uppercase; letter-spacing: .06em;
      color: #64748B; font-weight: 800; padding: 0 .15rem;
    }
    .feat-row {
      background: #fff; border: 1px solid #E2E8F0; border-radius: .85rem;
      padding: .55rem .65rem;
    }
    .feat-row .code {
      display: block; font-size: .68rem; color: #94A3B8; font-family: ui-monospace, monospace;
      margin-top: .2rem;
    }
    .feature-picker { display: flex; flex-wrap: wrap; gap: .6rem; margin-bottom: .85rem; align-items: center; }
    .feature-picker select { flex: 1; min-width: 220px; }
    .new-feat-box {
      border: 1px dashed #C7D2FE; background: #EEF2FF; border-radius: .9rem;
      padding: .85rem .9rem; margin-bottom: .9rem;
    }
    .new-feat-box h4 {
      font-size: .78rem; font-weight: 800; margin: 0 0 .65rem; color: #3730A3;
      display: flex; align-items: center; gap: .4rem;
    }
    .euro-hint { font-size: .75rem; color: #64748B; }
    .settings-block {
      border: 1px solid #E2E8F0; border-radius: 1rem; padding: 1rem 1.1rem;
      background: #F8FAFC; margin-bottom: .85rem;
    }
    .settings-block h3 {
      font-size: .72rem; text-transform: uppercase; letter-spacing: .06em;
      color: #64748B; font-weight: 800; margin: 0 0 .75rem;
    }
    .view-kv { display: grid; grid-template-columns: 140px 1fr; gap: .35rem .75rem; font-size: .875rem; }
    .view-kv .k { color: #64748B; }
    .view-kv .v { font-weight: 600; color: #0F172A; }
  `],
  template: `
  <div class="page-hero d-flex flex-wrap justify-content-between align-items-end gap-2">
    <div>
      <div class="text-uppercase fw-bold opacity-75 fs-8 mb-1" style="letter-spacing:.08em">Ricavi</div>
      <h1 class="h3 mb-1">Piani</h1>
      <p class="mb-0 opacity-75 fs-7">Catalogo abbonamenti: prezzi, limiti e funzionalita'.<span *ngIf="!canWrite"> Solo l'amministratore puo' modificarli.</span></p>
    </div>
  </div>

  <ins-datatable
    [columns]="dtCols"
    [rows]="rows"
    title="Piani"
    filename="piani"
    [loading]="loading"
    [deletable]="canWrite"
    [selectable]="canWrite"
    [serverMeta]="null"
    searchPlaceholder="Cerca piano..."
    (deleteMany)="bulkRemove($event)">
    <button dtActions class="btn btn-sm btn-primary" *ngIf="canWrite" type="button" (click)="openCreate()">
      <lucide-icon name="plus" [size]="14"></lucide-icon> Nuovo piano
    </button>
    <ng-template #rowActions let-p>
      <button type="button" class="btn-icon neutral" (click)="openView(p)" title="Visualizza" aria-label="Visualizza">
        <lucide-icon name="eye" [size]="15"></lucide-icon>
      </button>
      <button type="button" class="btn-icon info" *ngIf="canWrite" (click)="openEdit(p)" title="Modifica" aria-label="Modifica">
        <lucide-icon name="pencil" [size]="15"></lucide-icon>
      </button>
      <button type="button" class="btn-icon danger" *ngIf="canWrite" (click)="remove(p)" title="Elimina" aria-label="Elimina">
        <lucide-icon name="trash-2" [size]="15"></lucide-icon>
      </button>
    </ng-template>
  </ins-datatable>

  <!-- VIEW -->
  <div class="modal d-block ins-modal-backdrop" *ngIf="viewPlan">
    <div class="modal-dialog modal-dialog-centered modal-lg ins-modal modal-dialog-scrollable">
      <div class="modal-content">
        <div class="modal-header">
          <div>
            <div class="fs-8 text-uppercase text-muted fw-bold" style="letter-spacing:.08em">Piano</div>
            <h5 class="modal-title mb-0">{{ viewPlan.name }} <span class="badge text-bg-light font-monospace ms-1">{{ viewPlan.code }}</span></h5>
          </div>
          <button class="btn-close" type="button" (click)="viewPlan = null"></button>
        </div>
        <div class="modal-body">
          <div class="settings-block">
            <h3>Informazioni</h3>
            <div class="view-kv">
              <div class="k">Nome</div><div class="v">{{ viewPlan.name }}</div>
              <div class="k">Codice</div><div class="v font-monospace">{{ viewPlan.code }}</div>
              <div class="k">Descrizione</div><div class="v">{{ viewPlan.description || '—' }}</div>
              <div class="k">Prova</div><div class="v">{{ viewPlan.trial_days || 0 }} giorni</div>
              <div class="k">Etichetta</div><div class="v">{{ viewPlan.highlight_label || '—' }}</div>
              <div class="k">Ordine</div><div class="v">{{ viewPlan.sort_order }}</div>
              <div class="k">Livello</div><div class="v">{{ viewPlan.rank_level }}</div>
              <div class="k">Stato</div>
              <div class="v">
                <span class="badge" [class.text-bg-success]="viewPlan.is_active" [class.text-bg-secondary]="!viewPlan.is_active">{{ viewPlan.is_active ? 'Attivo' : 'Disattivo' }}</span>
                <span class="badge ms-1" [class.text-bg-primary]="viewPlan.is_public" [class.text-bg-light]="!viewPlan.is_public">{{ viewPlan.is_public ? 'Pubblico' : 'Nascosto' }}</span>
              </div>
            </div>
          </div>
          <div class="settings-block">
            <h3>Prezzi</h3>
            <div class="row g-2">
              <div class="col-md-6" *ngFor="let pr of activePrices(viewPlan)">
                <div class="p-2 bg-white rounded-3 border">
                  <div class="fs-8 text-muted">{{ pr.billing_interval === 'year' ? 'Annuale' : 'Mensile' }}</div>
                  <div class="fw-bold">{{ euro(pr.amount_cents) }}</div>
                </div>
              </div>
              <div class="col-12 text-muted fs-7" *ngIf="!activePrices(viewPlan).length">Nessun prezzo attivo</div>
            </div>
          </div>
          <div class="settings-block mb-0">
            <h3>Funzionalita'</h3>
            <div class="feat-table" *ngIf="(viewPlan.plan_features || []).length; else viewNoFeat">
              <div class="feat-head"><span>Nome</span><span>Numero</span><span></span></div>
              <div class="feat-row" *ngFor="let pf of viewPlan.plan_features">
                <div>
                  <div class="fw-semibold fs-7">{{ pf.feature?.name }}</div>
                  <span class="code">{{ pf.feature?.code }}</span>
                </div>
                <div class="fw-semibold fs-7">{{ featureDisplay(pf) }}</div>
                <span></span>
              </div>
            </div>
            <ng-template #viewNoFeat><div class="text-muted fs-7">Nessuna funzionalita'</div></ng-template>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-light" type="button" (click)="viewPlan = null">Chiudi</button>
          <button class="btn btn-primary" type="button" *ngIf="canWrite" (click)="openEdit(viewPlan); viewPlan = null">Modifica</button>
        </div>
      </div>
    </div>
  </div>

  <!-- CREATE / EDIT -->
  <div class="modal d-block ins-modal-backdrop" *ngIf="form">
    <div class="modal-dialog modal-dialog-centered modal-xl ins-modal modal-dialog-scrollable">
      <div class="modal-content">
        <div class="modal-header">
          <div>
            <div class="fs-8 text-uppercase text-muted fw-bold" style="letter-spacing:.08em">{{ form.id ? 'Modifica piano' : 'Nuovo piano' }}</div>
            <h5 class="modal-title mb-0">{{ form.name || 'Piano' }} <span class="badge text-bg-light font-monospace ms-1" *ngIf="form.code">{{ form.code }}</span></h5>
          </div>
          <button class="btn-close" type="button" (click)="form = null" [disabled]="busy"></button>
        </div>
        <div class="modal-body">
          <ul class="nav plan-tabs gap-1 mb-3 flex-wrap">
            <li class="nav-item"><button type="button" class="nav-link" [class.active]="tab==='info'" (click)="tab='info'"><lucide-icon name="info" [size]="14"></lucide-icon> Informazioni</button></li>
            <li class="nav-item"><button type="button" class="nav-link" [class.active]="tab==='prices'" (click)="tab='prices'"><lucide-icon name="euro" [size]="14"></lucide-icon> Prezzi</button></li>
            <li class="nav-item"><button type="button" class="nav-link" [class.active]="tab==='features'" (click)="tab='features'"><lucide-icon name="sliders-horizontal" [size]="14"></lucide-icon> Funzionalita'</button></li>
          </ul>
          <div class="alert alert-danger fs-7" *ngIf="error">{{ error }}</div>

          <ng-container *ngIf="tab==='info'">
            <div class="settings-block">
              <h3>Dati commerciali</h3>
              <div class="row g-3">
                <div class="col-md-4">
                  <label class="form-label fs-7 mb-0">Codice</label>
                  <input class="form-control font-monospace text-uppercase" [(ngModel)]="form.code" [disabled]="!!form.id" maxlength="32" placeholder="es. STARTER" [class.is-invalid]="!!err['code']">
                  <div class="invalid-feedback">{{ err['code'] }}</div>
                  <div class="fs-8 text-muted">Univoco, non modificabile dopo la creazione.</div>
                </div>
                <div class="col-md-8">
                  <label class="form-label fs-7 mb-0">Nome commerciale</label>
                  <input class="form-control" [(ngModel)]="form.name" maxlength="100" placeholder="es. Business" [class.is-invalid]="!!err['name']">
                  <div class="invalid-feedback">{{ err['name'] }}</div>
                </div>
                <div class="col-12">
                  <label class="form-label fs-7 mb-0">Descrizione</label>
                  <textarea class="form-control" rows="2" [(ngModel)]="form.description" maxlength="500" placeholder="Breve descrizione mostrata nella pagina prezzi"></textarea>
                </div>
                <div class="col-md-3">
                  <label class="form-label fs-7 mb-0">Prova gratuita (giorni)</label>
                  <input type="number" min="0" max="90" class="form-control" [(ngModel)]="form.trial_days">
                </div>
                <div class="col-md-3">
                  <label class="form-label fs-7 mb-0">Etichetta in evidenza</label>
                  <input class="form-control" [(ngModel)]="form.highlight_label" maxlength="50" placeholder="es. Il piu' scelto">
                </div>
                <div class="col-md-3">
                  <label class="form-label fs-7 mb-0">Ordine elenco</label>
                  <input type="number" class="form-control" [(ngModel)]="form.sort_order">
                </div>
                <div class="col-md-3">
                  <label class="form-label fs-7 mb-0">Livello (upgrade)</label>
                  <input type="number" min="0" max="100" class="form-control" [(ngModel)]="form.rank_level">
                </div>
                <div class="col-md-6">
                  <div class="form-check form-switch">
                    <input type="checkbox" class="form-check-input" id="pl-act" [(ngModel)]="form.is_active">
                    <label class="form-check-label" for="pl-act">Piano attivo</label>
                  </div>
                  <div class="form-check form-switch">
                    <input type="checkbox" class="form-check-input" id="pl-pub" [(ngModel)]="form.is_public">
                    <label class="form-check-label" for="pl-pub">Visibile nella pagina prezzi</label>
                  </div>
                </div>
              </div>
            </div>
          </ng-container>

          <ng-container *ngIf="tab==='prices'">
            <div class="settings-block mb-0">
              <h3>Tariffe (IVA esclusa)</h3>
              <p class="fs-7 text-muted mb-3">Importi in euro. Lascia 0,00 per un piano gratuito sull'intervallo.</p>
              <div class="row g-3">
                <div class="col-md-6" *ngFor="let pr of form.prices">
                  <label class="form-label fs-7 mb-0">Prezzo {{ pr.billing_interval === 'year' ? 'annuale' : 'mensile' }}</label>
                  <div class="input-group">
                    <input type="text" inputmode="decimal" class="form-control" [ngModel]="euroEdit(pr)" (ngModelChange)="setEuroEdit(pr, $event)" placeholder="0,00" autocomplete="off">
                    <span class="input-group-text">€</span>
                  </div>
                  <div class="euro-hint">{{ euro(pr.amount_cents) }} / {{ pr.billing_interval === 'year' ? 'anno' : 'mese' }}</div>
                  <label class="form-label fs-8 mb-0 mt-2">ID prezzo gateway (opzionale)</label>
                  <input class="form-control form-control-sm font-monospace" [(ngModel)]="pr.gateway_price_id" placeholder="price_...">
                </div>
              </div>
            </div>
          </ng-container>

          <ng-container *ngIf="tab==='features'">
            <div class="settings-block mb-0">
              <h3>Limiti e funzionalita' del piano</h3>
              <p class="fs-7 text-muted mb-2">Ogni riga: nome editabile, valore numerico e elimina. Per i limiti <code>0</code> = illimitato, un numero &gt; 0 = tetto massimo; per le flag 0 = no, 1 = si.</p>
              <div class="feature-picker">
                <select class="form-select form-select-sm" [ngModel]="''" (ngModelChange)="addFeature($event)">
                  <option value="">Dal catalogo...</option>
                  <option *ngFor="let f of availableFeatures()" [value]="f.code">{{ f.name }} ({{ f.code }})</option>
                </select>
                <button type="button" class="btn btn-sm btn-primary" (click)="openNewFeature()" [disabled]="!!newFeat">
                  <lucide-icon name="plus" [size]="14"></lucide-icon> Nuova funzionalita'
                </button>
              </div>

              <div class="new-feat-box" *ngIf="newFeat">
                <h4><lucide-icon name="sparkles" [size]="14"></lucide-icon> Crea e aggiungi al piano</h4>
                <div class="row g-2">
                  <div class="col-md-6">
                    <label class="form-label fs-8 mb-0">Nome *</label>
                    <div class="ins-input-icon">
                      <span class="ico"><lucide-icon name="tag" [size]="14"></lucide-icon></span>
                      <input class="form-control form-control-sm" [(ngModel)]="newFeat.name" (ngModelChange)="onNewFeatName()" maxlength="150" placeholder="es. Foto in galleria" [class.is-invalid]="!!newFeatErr['name']">
                    </div>
                    <div class="invalid-feedback d-block" *ngIf="newFeatErr['name']">{{ newFeatErr['name'] }}</div>
                  </div>
                  <div class="col-md-6">
                    <label class="form-label fs-8 mb-0">Codice</label>
                    <div class="ins-input-icon">
                      <span class="ico"><lucide-icon name="hash" [size]="14"></lucide-icon></span>
                      <input class="form-control form-control-sm font-monospace" [(ngModel)]="newFeat.code" (ngModelChange)="newFeat.codeTouched = true" maxlength="64" placeholder="custom.foto_galleria" [class.is-invalid]="!!newFeatErr['code']">
                    </div>
                    <div class="form-text fs-8">Lascia vuoto per generarlo dal nome. Solo a-z, 0-9, _ e .</div>
                    <div class="invalid-feedback d-block" *ngIf="newFeatErr['code']">{{ newFeatErr['code'] }}</div>
                  </div>
                  <div class="col-md-4">
                    <label class="form-label fs-8 mb-0">Tipo *</label>
                    <select class="form-select form-select-sm" [(ngModel)]="newFeat.type">
                      <option value="limit">Limite (numero)</option>
                      <option value="boolean">Flag (0/1)</option>
                      <option value="enum">Enum (testo)</option>
                    </select>
                  </div>
                  <div class="col-md-4">
                    <label class="form-label fs-8 mb-0">Gruppo</label>
                    <select class="form-select form-select-sm" [(ngModel)]="newFeat.group_name" (ngModelChange)="onNewFeatName()">
                      <option *ngFor="let g of featureGroups" [value]="g">{{ groupLabel(g) }}</option>
                      <option value="custom">Custom</option>
                    </select>
                  </div>
                  <div class="col-md-4" *ngIf="newFeat.type !== 'enum'">
                    <label class="form-label fs-8 mb-0">Valore iniziale</label>
                    <input type="number" class="form-control form-control-sm" [(ngModel)]="newFeat.value" step="1" [placeholder]="newFeat.type === 'limit' ? '0 = illimitato' : '0 o 1'">
                  </div>
                  <div class="col-md-4" *ngIf="newFeat.type === 'enum'">
                    <label class="form-label fs-8 mb-0">Opzioni (separate da virgola) *</label>
                    <input class="form-control form-control-sm" [(ngModel)]="newFeat.optionsText" placeholder="none, basic, advanced" [class.is-invalid]="!!newFeatErr['options']">
                    <div class="invalid-feedback d-block" *ngIf="newFeatErr['options']">{{ newFeatErr['options'] }}</div>
                  </div>
                  <div class="col-12" *ngIf="newFeat.type === 'enum'">
                    <label class="form-label fs-8 mb-0">Valore iniziale</label>
                    <input class="form-control form-control-sm" [(ngModel)]="newFeat.valueString" placeholder="prima opzione">
                  </div>
                  <div class="col-12">
                    <label class="form-label fs-8 mb-0">Descrizione (opzionale)</label>
                    <input class="form-control form-control-sm" [(ngModel)]="newFeat.description" maxlength="255" placeholder="Breve aiuto per l'admin">
                  </div>
                </div>
                <div class="d-flex flex-wrap gap-2 mt-3">
                  <button type="button" class="btn btn-sm btn-primary" (click)="createAndAddFeature()" [disabled]="newFeatBusy">
                    <lucide-icon name="plus" [size]="14"></lucide-icon> {{ newFeatBusy ? 'Creazione…' : 'Crea e aggiungi' }}
                  </button>
                  <button type="button" class="btn btn-sm btn-light" (click)="newFeat = null" [disabled]="newFeatBusy">Annulla</button>
                  <span class="fs-8 align-self-center text-danger" *ngIf="newFeatError">{{ newFeatError }}</span>
                </div>
              </div>

              <div class="feat-table" *ngIf="form.plan_features?.length; else noFeat">
                <div class="feat-head">
                  <span>Nome</span>
                  <span>Numero</span>
                  <span></span>
                </div>
                <div class="feat-row" *ngFor="let pf of form.plan_features">
                  <div>
                    <div class="ins-input-icon">
                      <span class="ico"><lucide-icon name="tag" [size]="14"></lucide-icon></span>
                      <input class="form-control form-control-sm" [(ngModel)]="pf.feature.name" maxlength="150" placeholder="Nome funzionalita'">
                    </div>
                    <span class="code">{{ pf.feature.code }} · {{ pf.feature.type }}</span>
                  </div>
                  <div>
                    <ng-container *ngIf="pf.feature.type === 'enum'; else numCell">
                      <input class="form-control form-control-sm" [(ngModel)]="pf.value_string" [placeholder]="(pf.feature.options || []).join(' / ') || 'valore'">
                    </ng-container>
                    <ng-template #numCell>
                      <div class="ins-input-icon">
                        <span class="ico"><lucide-icon name="hash" [size]="14"></lucide-icon></span>
                        <input type="number" class="form-control form-control-sm" [(ngModel)]="pf._num" (ngModelChange)="onFeatureNumber(pf)" step="1">
                      </div>
                    </ng-template>
                  </div>
                  <button type="button" class="btn btn-sm btn-outline-danger" (click)="removeFeature(pf)" title="Elimina" aria-label="Elimina funzionalita'">
                    <lucide-icon name="trash-2" [size]="14"></lucide-icon>
                  </button>
                </div>
              </div>
              <ng-template #noFeat>
                <div class="text-muted fs-7 py-2">Nessuna funzionalita' nel piano. Aggiungine una dal menu sopra.</div>
              </ng-template>
            </div>
          </ng-container>
        </div>
        <div class="modal-footer">
          <button class="btn btn-light" type="button" (click)="form = null" [disabled]="busy">Annulla</button>
          <button class="btn btn-primary" type="button" (click)="save()" [disabled]="busy">
            <lucide-icon name="save" [size]="14"></lucide-icon> {{ form.id ? 'Salva modifiche' : 'Crea piano' }}
          </button>
        </div>
      </div>
    </div>
  </div>
  `,
})
export class AdminPlansComponent implements OnInit {
  rows: any[] = [];
  loading = false;
  canWrite = false;
  form: any = null;
  viewPlan: any = null;
  tab: 'info' | 'prices' | 'features' = 'info';
  busy = false;
  error = '';
  err: Record<string, string> = {};
  allFeatures: any[] = [];
  dtCols: any[] = [];
  newFeat: {
    name: string; code: string; type: 'limit' | 'boolean' | 'enum';
    group_name: string; description: string; value: number;
    optionsText: string; valueString: string; codeTouched: boolean;
  } | null = null;
  newFeatBusy = false;
  newFeatError = '';
  newFeatErr: Record<string, string> = {};
  readonly featureGroups = ['listing', 'media', 'reviews', 'stats', 'visibility', 'builder', 'seo', 'team', 'custom'];

  private readonly groupLabels: Record<string, string> = {
    listing: 'Scheda attivita', media: 'Media', reviews: 'Recensioni', stats: 'Statistiche',
    visibility: 'Visibilita', builder: 'Sito web', seo: 'SEO', team: 'Team', custom: 'Custom',
  };
  private readonly featFallback: Record<string, string> = {
    'listing.full_profile': 'Abilita descrizione lunga, orari e dettagli avanzati.',
    'listing.locations.max': 'Quante sedi puo\' avere l\'attivita\'.',
    'gallery.max_images': 'Foto massime in galleria.',
    'media.videos.max': 'Video incorporati massimi.',
    'catalog.items.max': 'Servizi e prodotti nel catalogo.',
    'reviews.reply': 'Risposte pubbliche alle recensioni.',
    'stats.level': 'Dettaglio statistiche (none / basic / advanced).',
    'search.boost': 'Peso extra nei risultati di ricerca.',
    'builder.enabled': 'Sblocca il Website Builder.',
    'builder.templates.premium': 'Template professionali del builder.',
    'builder.pages.max': 'Pagine pubblicabili sul sito.',
    'builder.versions.max': 'Versioni storiche conservate.',
    'domain.custom': 'Dominio personalizzato collegato al sito.',
    'seo.advanced': 'Campi SEO avanzati.',
    'promo.tools': 'Strumenti promozionali e piazzamenti.',
    'team.members.max': 'Utenti del team collegati.',
    'branding.remove': 'Rimuove il badge della piattaforma.',
  };

  constructor(
    private api: ApiService,
    private toast: ToastService,
    private confirm: ConfirmService,
    auth: AuthService,
  ) {
    this.canWrite = auth.isSuperAdmin;
  }

  ngOnInit() {
    this.dtCols = [
      { key: 'sort_order', label: '#', width: '60px' },
      { key: 'code', label: 'Codice', format: (p: any) => p.code },
      { key: 'name', label: 'Nome' },
      {
        key: '_month', label: 'Mensile',
        format: (p: any) => this.euro(this.priceCents(p, 'month')),
      },
      {
        key: '_year', label: 'Annuale',
        format: (p: any) => this.euro(this.priceCents(p, 'year')),
      },
      {
        key: 'trial_days', label: 'Prova',
        format: (p: any) => (p.trial_days ? p.trial_days + ' gg' : '—'),
      },
      {
        key: 'is_active', label: 'Attivo', html: true,
        format: (p: any) => p.is_active
          ? '<span class="badge-status active">Attivo</span>'
          : '<span class="badge-status canceled">No</span>',
      },
      {
        key: 'is_public', label: 'Pubblico', html: true,
        format: (p: any) => p.is_public
          ? '<span class="badge-status published">Si</span>'
          : '<span class="badge-status draft">No</span>',
      },
      {
        key: 'highlight_label', label: 'Etichetta',
        format: (p: any) => p.highlight_label || '—',
      },
    ];
    this.load();
  }

  load() {
    this.loading = true;
    this.api.get<any[]>('/admin/plans').subscribe({
      next: p => {
        this.rows = (p || []).slice().sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.id - b.id);
        this.loading = false;
      },
      error: e => { this.loading = false; this.toast.error(apiError(e)); },
    });
    if (this.canWrite) {
      this.api.get<any[]>('/admin/features').subscribe({
        next: f => this.allFeatures = f || [],
        error: () => this.allFeatures = [],
      });
    }
  }

  priceCents(p: any, interval: string): number {
    const pr = (p.prices || []).find((x: any) => x.billing_interval === interval && x.is_active !== false);
    return pr ? +pr.amount_cents : 0;
  }

  activePrices(p: any): any[] {
    return (p.prices || []).filter((x: any) => x.is_active !== false);
  }

  euro(cents: any): string {
    const n = Number(cents);
    if (!Number.isFinite(n)) { return '—'; }
    return (n / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
  }

  euroEdit(pr: any): string {
    return pr._euro != null ? String(pr._euro) : this.formatEuroEdit(pr.amount_cents);
  }

  setEuroEdit(pr: any, raw: string) {
    pr._euro = raw;
    pr.amount_cents = this.parseEuroToCents(raw);
  }

  private formatEuroEdit(cents: any): string {
    const n = Number(cents);
    if (!Number.isFinite(n)) { return ''; }
    return (n / 100).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  private parseEuroToCents(raw: string): number {
    const t = String(raw || '').trim().replace(/[^\d,.-]/g, '');
    if (!t) { return 0; }
    const lastComma = t.lastIndexOf(',');
    const lastDot = t.lastIndexOf('.');
    let normalized = t;
    if (lastComma > lastDot) {
      normalized = t.replace(/\./g, '').replace(',', '.');
    } else if (lastDot > lastComma) {
      normalized = t.replace(/,/g, '');
    } else if (lastComma >= 0) {
      normalized = t.replace(',', '.');
    }
    const n = Number(normalized);
    if (!Number.isFinite(n) || n < 0) { return 0; }
    return Math.round(n * 100);
  }

  groupLabel(k: string) { return this.groupLabels[k] || k || 'Altro'; }
  featHelp(f: any) { return f?.description || this.featFallback[f?.code] || ''; }

  buildGroups(p: any): { key: string; items: any[] }[] {
    const map = new Map<string, any[]>();
    for (const pf of p.plan_features || []) {
      const k = pf.feature?.group_name || 'altro';
      if (!map.has(k)) { map.set(k, []); }
      map.get(k)!.push(pf);
    }
    return Array.from(map.entries()).map(([key, items]) => ({ key, items }));
  }

  featureDisplay(pf: any): string {
    if (pf.feature?.type === 'boolean') { return pf.value_bool ? 'Si' : 'No'; }
    if (pf.feature?.type === 'limit') {
      const n = pf.value_int != null ? +pf.value_int : null;
      return (n === 0 || n === -1) ? 'Illimitato' : String(n ?? 0);
    }
    return pf.value_string || '—';
  }

  setUnlimited(pf: any, on: boolean) {
    if (on) {
      pf._prev_int = (pf.value_int > 0) ? pf.value_int : 1;
      pf.value_int = 0;
      pf._num = 0;
    } else {
      pf.value_int = pf._prev_int != null ? pf._prev_int : 1;
      pf._num = pf.value_int;
    }
  }

  openView(p: any) { this.viewPlan = p; }

  openCreate() {
    this.tab = 'info';
    this.error = '';
    this.err = {};
    const features = this.mergeFeatures(null);
    this.form = {
      id: null,
      code: '',
      name: '',
      description: '',
      trial_days: 0,
      highlight_label: '',
      sort_order: (this.rows.length ? Math.max(...this.rows.map(r => +r.sort_order || 0)) + 1 : 0),
      rank_level: this.rows.length,
      is_active: true,
      is_public: true,
      prices: [
        { billing_interval: 'month', amount_cents: 0, gateway_price_id: '', _euro: '0,00' },
        { billing_interval: 'year', amount_cents: 0, gateway_price_id: '', _euro: '0,00' },
      ],
      plan_features: features,
    };
  }

  openEdit(p: any) {
    this.tab = 'info';
    this.error = '';
    this.err = {};
    const month = (p.prices || []).find((x: any) => x.billing_interval === 'month' && x.is_active !== false)
      || { billing_interval: 'month', amount_cents: 0, gateway_price_id: '' };
    const year = (p.prices || []).find((x: any) => x.billing_interval === 'year' && x.is_active !== false)
      || { billing_interval: 'year', amount_cents: 0, gateway_price_id: '' };
    const features = this.mergeFeatures(p);
    this.form = {
      id: p.id,
      code: p.code,
      name: p.name,
      description: p.description || '',
      trial_days: +p.trial_days || 0,
      highlight_label: p.highlight_label || '',
      sort_order: +p.sort_order || 0,
      rank_level: +p.rank_level || 0,
      is_active: !!p.is_active,
      is_public: !!p.is_public,
      prices: [
        { ...month, billing_interval: 'month', _euro: this.formatEuroEdit(month.amount_cents) },
        { ...year, billing_interval: 'year', _euro: this.formatEuroEdit(year.amount_cents) },
      ],
      plan_features: features,
    };
  }

  private mergeFeatures(p: any | null): any[] {
    const existing = new Map<string, any>();
    for (const pf of p?.plan_features || []) {
      if (pf.feature?.code) { existing.set(pf.feature.code, pf); }
    }
    return Array.from(existing.values()).map((cur: any) => this.normalizeFeatureRow(cur));
  }

  private normalizeFeatureRow(cur: any): any {
    const type = cur.feature?.type;
    const value_bool = !!cur.value_bool;
    const value_int = cur.value_int != null ? +cur.value_int : (type === 'limit' ? 0 : null);
    const value_string = cur.value_string || '';
    let _num = 0;
    if (type === 'boolean') { _num = value_bool ? 1 : 0; }
    else if (type === 'limit') { _num = value_int ?? 0; }
    return {
      ...cur,
      feature: { ...(cur.feature || {}), name: cur.feature?.name || '' },
      value_bool,
      value_int,
      value_string,
      _num,
    };
  }

  private groupsFromFeatures(list: any[]): { key: string; items: any[] }[] {
    const map = new Map<string, any[]>();
    for (const pf of list) {
      const k = pf.feature?.group_name || 'altro';
      if (!map.has(k)) { map.set(k, []); }
      map.get(k)!.push(pf);
    }
    return Array.from(map.entries()).map(([key, items]) => ({ key, items }));
  }

  availableFeatures(): any[] {
    const selected = new Set((this.form?.plan_features || []).map((pf: any) => pf.feature?.code));
    return this.allFeatures.filter(f => !selected.has(f.code));
  }

  addFeature(code: string, initial?: { value?: number; valueString?: string }) {
    if (!this.form || !code) { return; }
    const f = this.allFeatures.find(x => x.code === code);
    if (!f || this.form.plan_features.some((pf: any) => pf.feature?.code === code)) { return; }
    const value_bool = f.type === 'boolean' ? ((initial?.value ?? 0) > 0) : false;
    const value_int = f.type === 'limit' ? (initial?.value != null ? +initial.value : 0) : null;
    const value_string = f.type === 'enum'
      ? (initial?.valueString || f.options?.[0] || '')
      : '';
    this.form.plan_features = [
      ...this.form.plan_features,
      this.normalizeFeatureRow({ feature: { ...f }, value_bool, value_int, value_string }),
    ];
  }

  removeFeature(pf: any) {
    if (!this.form) { return; }
    this.form.plan_features = this.form.plan_features.filter((x: any) => x !== pf);
  }

  openNewFeature() {
    this.newFeatError = '';
    this.newFeatErr = {};
    this.newFeat = {
      name: '',
      code: '',
      type: 'limit',
      group_name: 'custom',
      description: '',
      value: 0,
      optionsText: '',
      valueString: '',
      codeTouched: false,
    };
  }

  onNewFeatName() {
    if (!this.newFeat || this.newFeat.codeTouched) { return; }
    this.newFeat.code = this.suggestFeatureCode(this.newFeat.name, this.newFeat.group_name);
  }

  private suggestFeatureCode(name: string, group: string): string {
    const slug = String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'feature';
    const prefix = String(group || 'custom').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'custom';
    let base = (prefix + '.' + slug).slice(0, 60);
    let code = base;
    let i = 2;
    const used = new Set(this.allFeatures.map(f => f.code));
    while (used.has(code)) {
      code = base.slice(0, 58) + '_' + i;
      i++;
    }
    return code;
  }

  createAndAddFeature() {
    if (!this.newFeat || !this.form) { return; }
    this.newFeatErr = {};
    this.newFeatError = '';
    const name = String(this.newFeat.name || '').trim();
    if (!name) {
      this.newFeatErr = { name: 'Obbligatorio' };
      return;
    }
    let code = String(this.newFeat.code || '').trim().toLowerCase();
    if (code && !/^[a-z][a-z0-9_.]*$/.test(code)) {
      this.newFeatErr = { code: 'Usa solo a-z, 0-9, underscore e punto' };
      return;
    }
    const body: any = {
      name,
      type: this.newFeat.type,
      group_name: this.newFeat.group_name || 'custom',
      description: this.newFeat.description || null,
    };
    if (code) { body.code = code; }
    if (this.newFeat.type === 'enum') {
      const opts = String(this.newFeat.optionsText || '').split(',').map(s => s.trim()).filter(Boolean);
      if (!opts.length) {
        this.newFeatErr = { options: 'Indica almeno un\'opzione' };
        return;
      }
      body.options = opts;
    }
    this.newFeatBusy = true;
    this.api.post<any>('/admin/features', body).subscribe({
      next: f => {
        this.newFeatBusy = false;
        this.allFeatures = [...this.allFeatures, f].sort((a, b) => (+a.sort_order || 0) - (+b.sort_order || 0));
        const initialValue = this.newFeat!.type === 'enum'
          ? { valueString: this.newFeat!.valueString || (body.options?.[0] || '') }
          : { value: +this.newFeat!.value || 0 };
        this.addFeature(f.code, initialValue);
        this.newFeat = null;
        this.toast.ok('Funzionalita\' creata e aggiunta al piano');
      },
      error: e => {
        this.newFeatBusy = false;
        this.newFeatErr = fieldErrors(e);
        this.newFeatError = apiError(e);
        this.toast.error(this.newFeatError);
      },
    });
  }

  onFeatureNumber(pf: any) {
    const n = pf._num === '' || pf._num == null ? 0 : +pf._num;
    pf._num = n;
    if (pf.feature?.type === 'boolean') {
      pf.value_bool = n > 0;
      pf.value_int = null;
    } else if (pf.feature?.type === 'limit') {
      pf.value_int = n;
      pf.value_bool = false;
    }
  }

  private pricesPayload(form: any) {
    return (form.prices || []).map((x: any) => ({
      interval: x.billing_interval,
      amount_cents: x._euro != null ? this.parseEuroToCents(x._euro) : +x.amount_cents,
      gateway_price_id: x.gateway_price_id || null,
    }));
  }

  private featuresPayload(form: any) {
    return (form.plan_features || []).map((pf: any) => {
      this.onFeatureNumber(pf);
      return {
        feature: pf.feature.code,
        name: String(pf.feature?.name || '').trim() || undefined,
        value: pf.feature.type === 'boolean' ? !!pf.value_bool
          : pf.feature.type === 'limit' ? +pf.value_int
            : pf.value_string,
      };
    });
  }

  save() {
    if (!this.form) { return; }
    this.busy = true;
    this.error = '';
    this.err = {};
    const body: any = {
      name: this.form.name,
      description: this.form.description || null,
      trial_days: +this.form.trial_days || 0,
      highlight_label: this.form.highlight_label || null,
      is_active: !!this.form.is_active,
      is_public: !!this.form.is_public,
      sort_order: +this.form.sort_order || 0,
      rank_level: +this.form.rank_level || 0,
      prices: this.pricesPayload(this.form),
    };
    if (!this.form.id) {
      body.code = String(this.form.code || '').trim().toUpperCase();
      body.features = this.featuresPayload(this.form);
      this.api.post<any>('/admin/plans', body).subscribe({
        next: () => {
          this.busy = false;
          this.form = null;
          this.toast.ok('Piano creato');
          this.load();
        },
        error: e => {
          this.busy = false;
          this.err = fieldErrors(e);
          this.error = apiError(e);
          this.toast.error(this.error);
        },
      });
      return;
    }
    this.api.put(`/admin/plans/${this.form.id}`, body).subscribe({
      next: () => this.api.put(`/admin/plans/${this.form.id}/features`, { items: this.featuresPayload(this.form) }).subscribe({
        next: () => {
          this.busy = false;
          this.form = null;
          this.toast.ok('Piano salvato');
          this.load();
        },
        error: e => { this.busy = false; this.error = apiError(e); this.toast.error(this.error); },
      }),
      error: e => {
        this.busy = false;
        this.err = fieldErrors(e);
        this.error = apiError(e);
        this.toast.error(this.error);
      },
    });
  }

  async remove(p: any) {
    const ok = await this.confirm.confirm({
      title: 'Eliminare piano?',
      text: `Eliminare il piano ${p.name} (${p.code})? Non e' possibile se ci sono abbonamenti attivi.`,
      confirmText: 'Elimina',
      danger: true,
    });
    if (!ok) { return; }
    this.api.delete(`/admin/plans/${p.id}`).subscribe({
      next: () => { this.toast.ok('Piano eliminato'); this.load(); },
      error: e => this.toast.error(apiError(e)),
    });
  }

  async bulkRemove(ids: any[]) {
    const list = (ids || []).map(id => this.rows.find(r => r.id === id)).filter(Boolean);
    for (const p of list) {
      try {
        await new Promise<void>((resolve, reject) => {
          this.api.delete(`/admin/plans/${p.id}`).subscribe({ next: () => resolve(), error: reject });
        });
      } catch (e) {
        this.toast.error(apiError(e));
        this.load();
        return;
      }
    }
    this.toast.ok('Piani eliminati');
    this.load();
  }
}
