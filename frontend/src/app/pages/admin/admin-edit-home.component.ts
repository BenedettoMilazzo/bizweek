import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError, fieldErrors } from '../../core/api.service';
import { SiteSettings } from '../../core/site-settings.service';
import { ToastService } from '../../core/toast.service';
import { ConfirmService } from '../../core/confirm.service';

const SOCIAL_NETWORKS: { key: string; label: string }[] = [
  { key: 'facebook', label: 'Facebook' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'linkedin', label: 'LinkedIn' },
  { key: 'x', label: 'X (Twitter)' },
  { key: 'youtube', label: 'YouTube' },
  { key: 'tiktok', label: 'TikTok' },
];

const ITEM_ICONS: { key: string; label: string }[] = [
  { key: '', label: 'Nessuna' },
  { key: 'mail', label: 'Email' },
  { key: 'phone', label: 'Telefono' },
  { key: 'map-pin', label: 'Posizione' },
  { key: 'external-link', label: 'Link esterno' },
  { key: 'link', label: 'Link' },
  { key: 'globe', label: 'Web' },
  { key: 'info', label: 'Info' },
  { key: 'file-text', label: 'Documento' },
  { key: 'users', label: 'Persone' },
  { key: 'store', label: 'Negozio' },
  { key: 'calendar', label: 'Calendario' },
  { key: 'message-circle', label: 'Messaggio' },
];

export type FooterItem = { type: 'link' | 'social' | 'icon_link'; label: string; url: string; icon: string };
export type FooterColumn = { title: string; items: FooterItem[] };
export type NavLinkItem = { label: string; url: string; visible: boolean };

const DEFAULT_NAV_LINKS: NavLinkItem[] = [
  { label: "Attivita'", url: '/attivita', visible: true },
  { label: 'Categorie', url: '/categorie', visible: true },
  { label: 'Prezzi', url: '/prezzi', visible: true },
];

const DEFAULT_COLUMNS: FooterColumn[] = [
  {
    title: 'Esplora',
    items: [
      { type: 'link', label: 'Cerca', url: '/cerca', icon: '' },
      { type: 'link', label: 'Categorie', url: '/categorie', icon: '' },
    ],
  },
  {
    title: "Per le attivita'",
    items: [
      { type: 'link', label: 'Iscriviti gratis', url: '/registrati', icon: '' },
      { type: 'link', label: 'Piani e prezzi', url: '/prezzi', icon: '' },
      { type: 'link', label: 'Area riservata', url: '/admin', icon: '' },
    ],
  },
  {
    title: 'Info',
    items: [
      { type: 'link', label: 'Chi siamo', url: '/chi-siamo', icon: '' },
      { type: 'link', label: 'FAQ', url: '/faq', icon: '' },
    ],
  },
  {
    title: 'Social',
    items: [],
  },
];

/**
 * Edit home: topbar, navbar e footer del portale pubblico.
 * I social della topbar si aggiungono e rimuovono da qui (in alto a destra sul sito).
 */
@Component({
  selector: 'ins-admin-edit-home', standalone: true, imports: [...COMMON, ...SHARED, FormsModule, DragDropModule],
  styles: [`
    :host { display: block; min-width: 0; }
    .eh-page { min-width: 0; }
    .eh-card { border-radius: 1.2rem; border: 1px solid rgba(226,232,240,.95); box-shadow: 0 8px 28px rgba(15,23,42,.05); }
    .eh-card, .eh-card .card-body { min-width: 0; }
    .eh-card .card-header { background: #F8FAFC; border-bottom: 1px solid #E2E8F0; font-weight: 700; }
    .eh-actions { display: flex; justify-content: flex-end; align-items: center; gap: .6rem; width: 100%; }
    .img-prev {
      max-height: 56px; max-width: 200px; background: repeating-conic-gradient(#eee 0 25%, #fff 0 50%) 50% / 16px 16px;
      border: 1px solid var(--ins-line); border-radius: .4rem; padding: .25rem;
    }
    .img-prev.dark { background: #0F172A; }
    .sec-tabs .nav-link {
      color: #334155; font-weight: 650; border-radius: .85rem; padding: .55rem .9rem;
    }
    .sec-tabs .nav-link.active { background: linear-gradient(135deg, #6366F1, #4F46E5); color: #fff; }
    .footer-col {
      border: 1px solid #E2E8F0; border-radius: 1rem; padding: 1rem; background: #F8FAFC; height: 100%;
    }
    .footer-col .col-head {
      display: flex; align-items: center; gap: .4rem; margin-bottom: .75rem;
    }
    .footer-col .col-head h3 {
      font-size: .85rem; font-weight: 800; letter-spacing: .04em; text-transform: uppercase;
      color: #64748B; margin: 0; flex: 1;
    }
    .footer-col .col-head .grip { cursor: grab; color: #94A3B8; flex-shrink: 0; }
    .footer-col .col-idx {
      display: inline-flex; align-items: center; justify-content: center;
      width: 1.35rem; height: 1.35rem; border-radius: 999px; background: #E2E8F0;
      font-size: .7rem; font-weight: 800; color: #475569; flex-shrink: 0;
    }
    .footer-item {
      background: #fff; border: 1px solid #E2E8F0; border-radius: .75rem; padding: .65rem .75rem; margin-bottom: .55rem;
    }
    .cdk-drag-preview .footer-col { box-shadow: 0 12px 32px rgba(15,23,42,.12); }
    .cdk-drag-placeholder { opacity: .35; }
    .nav-links-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: .55rem; }
    .nav-link-row {
      display: grid; grid-template-columns: auto auto minmax(140px, 1fr) minmax(180px, 1.2fr) auto auto; gap: .55rem; align-items: center;
      background: #fff; border: 1px solid #E2E8F0; border-radius: .85rem; padding: .65rem .75rem;
    }
    .nav-link-row .grip { cursor: grab; color: #94A3B8; }
    .nav-link-row .idx {
      width: 1.35rem; height: 1.35rem; border-radius: 999px; background: #E2E8F0;
      display: inline-flex; align-items: center; justify-content: center;
      font-size: .7rem; font-weight: 800; color: #475569;
    }
    @media (max-width: 991.98px) {
      .nav-link-row { grid-template-columns: auto auto minmax(120px, 1fr) auto; }
      .nav-link-row .url-col { grid-column: 3 / 5; }
    }
    @media (max-width: 767.98px) {
      .nav-link-row { grid-template-columns: auto 1fr auto; }
      .nav-link-row .idx { display: none; }
      .nav-link-row .url-col { grid-column: 2 / 4; }
      .eh-actions { flex-wrap: wrap; }
    }
  `],
  template: `
  <div class="eh-page">
  <div class="page-hero d-flex flex-wrap justify-content-between align-items-end gap-2">
    <div>
      <div class="text-uppercase fw-bold opacity-75 fs-8 mb-1" style="letter-spacing:.08em">Portale</div>
      <h1 class="h3 mb-1">Edit home</h1>
      <p class="mb-0 opacity-75 fs-7">Modifica topbar, navbar, colonne footer e bottom footer del sito pubblico.</p>
    </div>
    <a class="btn btn-sm btn-outline-light" routerLink="/" target="_blank" rel="noopener">
      <lucide-icon name="external-link" [size]="14"></lucide-icon> Anteprima portale
    </a>
  </div>

  <ul class="nav sec-tabs gap-1 mb-3 flex-wrap">
    <li class="nav-item"><button type="button" class="nav-link" [class.active]="tab==='topbar'" (click)="tab='topbar'"><lucide-icon name="panel-top" [size]="15"></lucide-icon> Topbar</button></li>
    <li class="nav-item"><button type="button" class="nav-link" [class.active]="tab==='navbar'" (click)="tab='navbar'"><lucide-icon name="menu" [size]="15"></lucide-icon> Navbar</button></li>
    <li class="nav-item"><button type="button" class="nav-link" [class.active]="tab==='footer'" (click)="tab='footer'"><lucide-icon name="panel-bottom" [size]="15"></lucide-icon> Footer</button></li>
  </ul>

  <div class="alert alert-danger fs-7" *ngIf="error">{{ error }}</div>

  <!-- TOPBAR -->
  <div class="card eh-card mb-3" *ngIf="tab==='topbar'">
    <div class="card-header py-3 px-4">Topbar (barra in alto)</div>
    <div class="card-body p-4 row g-3">
      <div class="col-12">
        <div class="form-check form-switch"><input class="form-check-input" type="checkbox" id="tb-en" [(ngModel)]="m.topbarEnabled"><label class="form-check-label" for="tb-en">Topbar attiva</label></div>
      </div>
      <div class="col-12"><p class="text-muted fs-7 mb-0">Lascia testo e CTA vuoti per mostrare solo telefono, email e social. Telefono ed email si impostano nel tab Navbar (o in Impostazioni sito).</p></div>
      <div class="col-md-8"><label class="form-label">Testo (opzionale)</label><input class="form-control" [(ngModel)]="m.topbarText" maxlength="160" placeholder="Vuoto = nessun messaggio"></div>
      <div class="col-md-4">
        <div class="form-check form-switch mt-4"><input class="form-check-input" type="checkbox" id="tb-ct" [(ngModel)]="m.topbarShowContacts"><label class="form-check-label" for="tb-ct">Mostra telefono ed email</label></div>
        <div class="form-check form-switch"><input class="form-check-input" type="checkbox" id="tb-so" [(ngModel)]="m.topbarShowSocial"><label class="form-check-label" for="tb-so">Mostra social in alto a destra</label></div>
      </div>
      <div class="col-md-6"><label class="form-label">Etichetta CTA (opzionale)</label><input class="form-control" [(ngModel)]="m.topbarCtaLabel" maxlength="40" placeholder="Vuoto = niente pulsante"></div>
      <div class="col-md-6"><label class="form-label">URL CTA</label><input class="form-control" [(ngModel)]="m.topbarCtaUrl" maxlength="255" placeholder="/registrati o https://..."></div>
      <div class="col-12"><hr class="my-1"><h2 class="h6 mb-1">Social link (alto a destra)</h2>
        <p class="text-muted fs-7 mb-2">Aggiungi o rimuovi i profili social mostrati nella topbar. Nel footer puoi aggiungere le stesse reti come voci di colonna.</p>
      </div>
      <div class="col-12" *ngFor="let s of socials; let i = index">
        <div class="row g-2 align-items-end">
          <div class="col-md-3">
            <label class="form-label fs-7 mb-0" *ngIf="i===0">Rete</label>
            <select class="form-select" [(ngModel)]="s.network" [name]="'sn'+i">
              <option *ngFor="let n of networks" [value]="n.key" [disabled]="usedNetwork(n.key, i)">{{ n.label }}</option>
            </select>
          </div>
          <div class="col-md-8">
            <label class="form-label fs-7 mb-0" *ngIf="i===0">URL</label>
            <input class="form-control" [(ngModel)]="s.url" [name]="'su'+i" placeholder="https://...">
          </div>
          <div class="col-md-1">
            <button type="button" class="btn-icon danger w-100" (click)="socials.splice(i, 1)" title="Rimuovi" aria-label="Rimuovi"><lucide-icon name="trash-2" [size]="15"></lucide-icon></button>
          </div>
        </div>
      </div>
      <div class="col-12">
        <button type="button" class="btn btn-outline-secondary btn-sm" (click)="addSocial()" [disabled]="socials.length >= networks.length">
          <lucide-icon name="plus" [size]="14"></lucide-icon> Aggiungi social
        </button>
      </div>
      <div class="col-12 pt-2">
        <div class="eh-actions"><a class="btn btn-outline-secondary" routerLink="/admin">Indietro</a><button type="button" class="btn btn-primary" (click)="saveTopbar()" [disabled]="busy"><lucide-icon name="save" [size]="16"></lucide-icon> Salva</button></div>
      </div>
    </div>
  </div>

  <!-- NAVBAR -->
  <div class="card eh-card mb-3" *ngIf="tab==='navbar'">
    <div class="card-header py-3 px-4">Navbar (barra di navigazione)</div>
    <div class="card-body p-4 row g-3">
      <div class="col-md-6"><label class="form-label">Nome sito (wordmark)</label><input class="form-control" [(ngModel)]="m.siteName" maxlength="80"></div>
      <div class="col-md-6"><label class="form-label">Slogan</label><input class="form-control" [(ngModel)]="m.tagline" maxlength="160"></div>
      <div class="col-md-6">
        <label class="form-label">Logo navbar</label>
        <div class="d-flex flex-wrap align-items-center gap-3">
          <img *ngIf="logoUrl" class="img-prev" [src]="logoUrl" alt="Logo">
          <span *ngIf="!logoUrl" class="text-muted fs-7">Nessun logo (si usa il nome testuale)</span>
          <label class="btn btn-sm btn-outline-secondary mb-0">Carica<input type="file" class="d-none" accept="image/*" (change)="upload('brand.logo', $event)"></label>
          <button type="button" class="btn btn-sm btn-outline-danger" *ngIf="logoUrl" (click)="clearImage('brand.logo')">Rimuovi</button>
        </div>
      </div>
      <div class="col-md-6">
        <label class="form-label">Telefono supporto</label><input class="form-control" [(ngModel)]="m.supportPhone" placeholder="+39 ...">
        <label class="form-label mt-2">Email supporto</label><input class="form-control" [(ngModel)]="m.supportEmail" type="email">
      </div>
      <div class="col-md-6">
        <div class="form-check form-switch">
          <input id="eh-login" type="checkbox" class="form-check-input" [(ngModel)]="m.showLogin">
          <label class="form-check-label" for="eh-login">Mostra pulsante Accedi</label>
        </div>
        <label class="form-label mt-2">Etichetta Accedi</label>
        <input class="form-control" [(ngModel)]="m.loginLabel" maxlength="40" placeholder="Accedi">
      </div>
      <div class="col-md-6">
        <div class="form-check form-switch">
          <input id="eh-add-biz" type="checkbox" class="form-check-input" [(ngModel)]="m.showAddBusiness">
          <label class="form-check-label" for="eh-add-biz">Mostra pulsante Aggiungi attivita'</label>
        </div>
        <label class="form-label mt-2">Etichetta Aggiungi attivita'</label>
        <input class="form-control" [(ngModel)]="m.addBusinessLabel" maxlength="40" placeholder="Aggiungi attivita'">
        <div class="fs-8 text-muted mt-1">In coda al menu. Visibile agli ospiti quando le registrazioni sono aperte.</div>
      </div>
      <div class="col-12"><hr class="my-1">
        <h2 class="h6 mb-1">Voci del menu</h2>
        <p class="text-muted fs-7 mb-2">Trascina o usa le frecce per ordinare i link pubblici. Accedi e Aggiungi attivita' restano fissi in coda.</p>
        <ul class="nav-links-list" cdkDropList (cdkDropListDropped)="dropNavLink($event)">
          <li class="nav-link-row" *ngFor="let it of navLinks; let i = index" cdkDrag>
            <lucide-icon name="grip-vertical" [size]="16" class="grip" cdkDragHandle></lucide-icon>
            <span class="idx">{{ i + 1 }}</span>
            <input class="form-control form-control-sm" [(ngModel)]="it.label" [name]="'nl'+i" placeholder="Etichetta" maxlength="40">
            <input class="form-control form-control-sm url-col" [(ngModel)]="it.url" [name]="'nu'+i" placeholder="/percorso o https://..." maxlength="255">
            <div class="form-check form-switch mb-0" title="Visibile">
              <input class="form-check-input" type="checkbox" [(ngModel)]="it.visible" [name]="'nv'+i" [id]="'nv'+i">
            </div>
            <div class="btn-group btn-group-sm">
              <button type="button" class="btn btn-outline-secondary" (click)="moveNavLink(i, -1)" [disabled]="i===0" title="Su"><lucide-icon name="chevron-up" [size]="14"></lucide-icon></button>
              <button type="button" class="btn btn-outline-secondary" (click)="moveNavLink(i, 1)" [disabled]="i===navLinks.length-1" title="Giu'"><lucide-icon name="chevron-down" [size]="14"></lucide-icon></button>
              <button type="button" class="btn btn-outline-danger" (click)="navLinks.splice(i,1)" title="Rimuovi"><lucide-icon name="trash-2" [size]="14"></lucide-icon></button>
            </div>
          </li>
        </ul>
        <div class="d-flex flex-wrap gap-2 mt-2">
          <button type="button" class="btn btn-outline-secondary btn-sm" (click)="addNavLink()" [disabled]="navLinks.length >= 12">
            <lucide-icon name="plus" [size]="14"></lucide-icon> Aggiungi voce
          </button>
          <button type="button" class="btn btn-link btn-sm px-0" (click)="resetNavLinks()">Ripristina predefinite</button>
        </div>
      </div>
      <div class="col-12 pt-2">
        <div class="eh-actions"><a class="btn btn-outline-secondary" routerLink="/admin">Indietro</a><button type="button" class="btn btn-primary" (click)="saveNavbar()" [disabled]="busy"><lucide-icon name="save" [size]="16"></lucide-icon> Salva</button></div>
      </div>
    </div>
  </div>

  <!-- FOOTER -->
  <div class="card eh-card mb-3" *ngIf="tab==='footer'">
    <div class="card-header py-3 px-4">Footer (piede di pagina)</div>
    <div class="card-body p-4 row g-3">
      <div class="col-12">
        <label class="form-label">Logo bianco (footer)</label>
        <div class="d-flex flex-wrap align-items-center gap-3">
          <img *ngIf="logoWhiteUrl" class="img-prev dark" [src]="logoWhiteUrl" alt="Logo bianco">
          <span *ngIf="!logoWhiteUrl" class="text-muted fs-7">Nessun logo bianco</span>
          <label class="btn btn-sm btn-outline-secondary mb-0">Carica<input type="file" class="d-none" accept="image/*" (change)="upload('brand.logo_white', $event)"></label>
          <button type="button" class="btn btn-sm btn-outline-danger" *ngIf="logoWhiteUrl" (click)="clearImage('brand.logo_white')">Rimuovi</button>
        </div>
      </div>
      <div class="col-12"><hr class="my-1">
        <h2 class="h6 mb-1">Colonne footer</h2>
        <p class="text-muted fs-7 mb-0">Trascina le colonne o usa le frecce per cambiare l'ordine di visualizzazione. Social e contatti si caricano automaticamente dalle impostazioni.</p>
      </div>

      <div class="col-12">
        <div class="row g-3" cdkDropList cdkDropListOrientation="horizontal" (cdkDropListDropped)="dropColumn($event)">
          <div class="col-md-6 col-xl-3" *ngFor="let col of columns; let ci = index" cdkDrag>
            <div class="footer-col">
              <div class="col-head">
                <lucide-icon name="grip-vertical" [size]="16" class="grip" cdkDragHandle></lucide-icon>
                <span class="col-idx">{{ ci + 1 }}</span>
                <h3>Colonna {{ ci + 1 }}</h3>
                <div class="btn-group btn-group-sm">
                  <button type="button" class="btn btn-outline-secondary" (click)="moveColumn(ci, -1)" [disabled]="ci === 0" title="Sposta su">
                    <lucide-icon name="chevron-up" [size]="14"></lucide-icon>
                  </button>
                  <button type="button" class="btn btn-outline-secondary" (click)="moveColumn(ci, 1)" [disabled]="ci === columns.length - 1" title="Sposta giu'">
                    <lucide-icon name="chevron-down" [size]="14"></lucide-icon>
                  </button>
                </div>
              </div>
              <label class="form-label fs-7 mb-0">Titolo</label>
              <input class="form-control form-control-sm mb-2" [(ngModel)]="col.title" [name]="'ct'+ci" maxlength="60" placeholder="Es. Esplora">

              <div class="footer-item" *ngFor="let it of col.items; let ii = index">
                <div class="row g-2">
                  <div class="col-12">
                    <label class="form-label fs-8 mb-0">Tipo</label>
                    <select class="form-select form-select-sm" [(ngModel)]="it.type" [name]="'ty'+ci+'_'+ii" (ngModelChange)="onItemTypeChange(it)">
                      <option value="link">Link</option>
                      <option value="social">Icona social</option>
                      <option value="icon_link">Icona + link (contatti)</option>
                    </select>
                  </div>
                  <div class="col-12" *ngIf="it.type === 'social'">
                    <label class="form-label fs-8 mb-0">Rete (URL da Topbar / Impostazioni → Social)</label>
                    <select class="form-select form-select-sm" [(ngModel)]="it.icon" [name]="'ic'+ci+'_'+ii" (ngModelChange)="syncSocialFromSettings(it)">
                      <option *ngFor="let n of networks" [value]="n.key">{{ n.label }}</option>
                    </select>
                    <div class="form-text fs-8 text-truncate" *ngIf="socialUrl(it.icon)">{{ socialUrl(it.icon) }}</div>
                    <div class="form-text fs-8 text-warning" *ngIf="!socialUrl(it.icon)">Nessun URL impostato per questa rete</div>
                  </div>
                  <div class="col-12" *ngIf="it.type === 'icon_link'">
                    <label class="form-label fs-8 mb-0">Icona</label>
                    <select class="form-select form-select-sm" [(ngModel)]="it.icon" [name]="'ii'+ci+'_'+ii" (ngModelChange)="syncContactFromSettings(it)">
                      <option *ngFor="let n of itemIcons" [value]="n.key">{{ n.label }}</option>
                    </select>
                  </div>
                  <div class="col-12" *ngIf="it.type !== 'social'">
                    <label class="form-label fs-8 mb-0">Etichetta</label>
                    <input class="form-control form-control-sm" [(ngModel)]="it.label" [name]="'lb'+ci+'_'+ii" maxlength="80" placeholder="Testo voce">
                  </div>
                  <div class="col-12" *ngIf="it.type !== 'social'">
                    <label class="form-label fs-8 mb-0">URL</label>
                    <input class="form-control form-control-sm" [(ngModel)]="it.url" [name]="'ur'+ci+'_'+ii" placeholder="/percorso, tel:, mailto: o https://...">
                  </div>
                  <div class="col-12">
                    <button type="button" class="btn btn-sm btn-outline-danger" (click)="col.items.splice(ii, 1)">
                      <lucide-icon name="trash-2" [size]="13"></lucide-icon> Elimina voce
                    </button>
                  </div>
                </div>
              </div>

              <div class="d-flex flex-column gap-1 mb-2">
                <button type="button" class="btn btn-outline-secondary btn-sm w-100" (click)="addItem(col)">
                  <lucide-icon name="plus" [size]="14"></lucide-icon> Aggiungi voce
                </button>
                <button type="button" class="btn btn-outline-primary btn-sm w-100" *ngIf="(col.title || '').toLowerCase().includes('social')" (click)="fillSocialColumn(col)">
                  <lucide-icon name="share-2" [size]="14"></lucide-icon> Carica social dalle impostazioni
                </button>
                <button type="button" class="btn btn-outline-primary btn-sm w-100" *ngIf="(col.title || '').toLowerCase().includes('contatt')" (click)="fillContactColumn(col)">
                  <lucide-icon name="phone" [size]="14"></lucide-icon> Carica contatti dalle impostazioni
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="col-12"><hr class="my-2">
        <h2 class="h6 mb-1">Bottom footer (barra copyright)</h2>
        <p class="text-muted fs-7 mb-2">Testo sotto le colonne: ragione sociale, P.IVA, sede e link legali.</p>
      </div>
      <div class="col-12"><label class="form-label">Testo aggiuntivo sotto il copyright</label><textarea class="form-control" rows="2" [(ngModel)]="m.footerText" maxlength="500" placeholder="Es. Messaggio o disclaimer"></textarea></div>
      <div class="col-md-6"><label class="form-label">Ragione sociale</label><input class="form-control" [(ngModel)]="m.companyLegalName" maxlength="191" placeholder="Es. BizWeek S.r.l."></div>
      <div class="col-md-3"><label class="form-label">P.IVA</label><input class="form-control" [(ngModel)]="m.companyVat" maxlength="13" placeholder="IT12345678901"></div>
      <div class="col-md-3"><label class="form-label">REA</label><input class="form-control" [(ngModel)]="m.companyRea" maxlength="30"></div>
      <div class="col-md-6"><label class="form-label">Indirizzo sede</label><input class="form-control" [(ngModel)]="m.companyAddress" maxlength="191"></div>
      <div class="col-md-2"><label class="form-label">CAP</label><input class="form-control" [(ngModel)]="m.companyPostal" maxlength="5"></div>
      <div class="col-md-2"><label class="form-label">Comune</label><input class="form-control" [(ngModel)]="m.companyCity" maxlength="100"></div>
      <div class="col-md-2"><label class="form-label">Provincia</label><input class="form-control" [(ngModel)]="m.companyProvince" maxlength="2" placeholder="SR"></div>
      <div class="col-md-4"><label class="form-label">PEC</label><input class="form-control" type="email" [(ngModel)]="m.companyPec" maxlength="191"></div>
      <div class="col-md-4"><label class="form-label">Capitale sociale</label><input class="form-control" [(ngModel)]="m.companyShareCapital" maxlength="40"></div>
      <div class="col-12">
        <div class="form-text fs-7">I link Privacy / Cookie / Termini usano le pagine impostate in Impostazioni → GDPR. FAQ, Note legali e Contatti puntano alle pagine CMS pubblicate.</div>
      </div>
      <div class="col-12"><p class="text-muted fs-7 mb-0">I social della topbar si impostano nella tab Topbar.</p></div>
      <div class="col-12 pt-2">
        <div class="eh-actions"><a class="btn btn-outline-secondary" routerLink="/admin">Indietro</a><button type="button" class="btn btn-primary" (click)="saveFooter()" [disabled]="busy"><lucide-icon name="save" [size]="16"></lucide-icon> Salva</button></div>
      </div>
    </div>
  </div>
  </div>
  `,
})
export class AdminEditHomeComponent implements OnInit {
  tab: 'topbar' | 'navbar' | 'footer' = 'topbar';
  networks = SOCIAL_NETWORKS;
  itemIcons = ITEM_ICONS;
  socials: { network: string; url: string }[] = [];
  columns: FooterColumn[] = DEFAULT_COLUMNS.map(c => ({ title: c.title, items: c.items.map(i => ({ ...i })) }));
  navLinks: NavLinkItem[] = DEFAULT_NAV_LINKS.map(l => ({ ...l }));
  m: any = {
    topbarEnabled: true, topbarText: '', topbarShowContacts: true, topbarShowSocial: true,
    topbarCtaLabel: '', topbarCtaUrl: '',
    siteName: '', tagline: '', supportPhone: '', supportEmail: '', footerText: '',
    showAddBusiness: true, addBusinessLabel: "Aggiungi attivita'",
    showLogin: true, loginLabel: 'Accedi',
    companyLegalName: '', companyVat: '', companyRea: '', companyAddress: '',
    companyPostal: '', companyCity: '', companyProvince: '', companyPec: '', companyShareCapital: '',
  };
  logoUrl = ''; logoWhiteUrl = '';
  busy = false; error = '';
  err: Record<string, string> = {};

  constructor(
    private api: ApiService,
    private site: SiteSettings,
    private toast: ToastService,
    private confirm: ConfirmService,
  ) {}

  ngOnInit() {
    this.loadFromPublicCache();
    this.api.get<any>('/admin/settings').subscribe({
      next: d => this.applyAdminSettings(d),
      error: () => { /* resta sulla cache pubblica */ },
    });
  }

  /** Fallback immediato dalle impostazioni pubbliche gia' in memoria. */
  private loadFromPublicCache() {
    const s = this.site;
    const en = s.get<boolean | undefined>('topbar.enabled', undefined);
    this.m.topbarEnabled = en === undefined ? true : s.flag('topbar.enabled');
    this.m.topbarText = s.get('topbar.text', '') || '';
    const sc = s.get<boolean | undefined>('topbar.show_contacts', undefined);
    this.m.topbarShowContacts = sc === undefined ? true : s.flag('topbar.show_contacts');
    const ss = s.get<boolean | undefined>('topbar.show_social', undefined);
    this.m.topbarShowSocial = ss === undefined ? true : s.flag('topbar.show_social');
    this.m.topbarCtaLabel = s.get('topbar.cta_label', '') || '';
    this.m.topbarCtaUrl = s.get('topbar.cta_url', '') || '';
    this.m.siteName = s.get('site.name', 'BizWeek');
    this.m.tagline = s.get('site.tagline', '') || '';
    this.m.supportPhone = s.get('site.support_phone', '') || '';
    this.m.supportEmail = s.get('site.support_email', '') || '';
    this.m.footerText = s.get('brand.footer_text', '') || '';
    const sab = s.get<boolean | undefined>('navbar.show_add_business', undefined);
    this.m.showAddBusiness = sab === undefined ? true : s.flag('navbar.show_add_business');
    this.m.addBusinessLabel = s.get('navbar.add_business_label', "Aggiungi attivita'") || "Aggiungi attivita'";
    const sl = s.get<boolean | undefined>('navbar.show_login', undefined);
    this.m.showLogin = sl === undefined ? true : s.flag('navbar.show_login');
    this.m.loginLabel = s.get('navbar.login_label', 'Accedi') || 'Accedi';
    this.m.companyLegalName = s.get('company.legal_name', '') || '';
    this.m.companyVat = s.get('company.vat_number', '') || '';
    this.m.companyRea = s.get('company.rea', '') || '';
    this.m.companyAddress = s.get('company.address', '') || '';
    this.m.companyPostal = s.get('company.postal_code', '') || '';
    this.m.companyCity = s.get('company.city', '') || '';
    this.m.companyProvince = s.get('company.province', '') || '';
    this.m.companyPec = s.get('company.pec', '') || '';
    this.m.companyShareCapital = s.get('company.share_capital', '') || '';
    this.logoUrl = s.get('brand.logo', '') || '';
    this.logoWhiteUrl = s.get('brand.logo_white', '') || '';
    this.socials = SOCIAL_NETWORKS
      .filter(n => !!s.get('social.' + n.key))
      .map(n => ({ network: n.key, url: s.get<string>('social.' + n.key) || '' }));
    this.columns = this.normalizeColumns(s.get<any>('footer.columns'));
    this.navLinks = this.normalizeNavLinks(s.get<any>('navbar.links'));
  }

  private applyAdminSettings(d: any) {
    const groups = d?.groups || d || [];
    const fields: Record<string, any> = {};
    (Array.isArray(groups) ? groups : []).forEach((g: any) => {
      (g.fields || []).forEach((f: any) => { fields[f.key] = f; });
    });
    const val = (k: string, fallback?: any) => {
      if (fields[k] && fields[k].value !== undefined && fields[k].value !== null && fields[k].value !== '') {
        return fields[k].value;
      }
      return fallback;
    };
    const bool = (k: string, fallback = true) => {
      if (fields[k] && typeof fields[k].value === 'boolean') { return fields[k].value; }
      return fallback;
    };
    this.m.topbarEnabled = bool('topbar.enabled', true);
    this.m.topbarText = val('topbar.text', this.m.topbarText) || '';
    this.m.topbarShowContacts = bool('topbar.show_contacts', true);
    this.m.topbarShowSocial = bool('topbar.show_social', true);
    this.m.topbarCtaLabel = val('topbar.cta_label', this.m.topbarCtaLabel) || '';
    this.m.topbarCtaUrl = val('topbar.cta_url', this.m.topbarCtaUrl) || '';
    this.m.siteName = val('site.name', this.m.siteName) || 'BizWeek';
    this.m.tagline = val('site.tagline', this.m.tagline) || '';
    this.m.supportPhone = val('site.support_phone', this.m.supportPhone) || '';
    this.m.supportEmail = val('site.support_email', this.m.supportEmail) || '';
    this.m.footerText = val('brand.footer_text', this.m.footerText) || '';
    this.m.showAddBusiness = bool('navbar.show_add_business', true);
    this.m.addBusinessLabel = val('navbar.add_business_label', this.m.addBusinessLabel) || "Aggiungi attivita'";
    this.m.showLogin = bool('navbar.show_login', true);
    this.m.loginLabel = val('navbar.login_label', this.m.loginLabel) || 'Accedi';
    this.m.companyLegalName = val('company.legal_name', this.m.companyLegalName) || '';
    this.m.companyVat = val('company.vat_number', this.m.companyVat) || '';
    this.m.companyRea = val('company.rea', this.m.companyRea) || '';
    this.m.companyAddress = val('company.address', this.m.companyAddress) || '';
    this.m.companyPostal = val('company.postal_code', this.m.companyPostal) || '';
    this.m.companyCity = val('company.city', this.m.companyCity) || '';
    this.m.companyProvince = val('company.province', this.m.companyProvince) || '';
    this.m.companyPec = val('company.pec', this.m.companyPec) || '';
    this.m.companyShareCapital = val('company.share_capital', this.m.companyShareCapital) || '';
    this.logoUrl = fields['brand.logo']?.url || this.logoUrl || '';
    this.logoWhiteUrl = fields['brand.logo_white']?.url || this.logoWhiteUrl || '';
    this.socials = SOCIAL_NETWORKS
      .filter(n => !!val('social.' + n.key))
      .map(n => ({ network: n.key, url: String(val('social.' + n.key) || '') }));
    if (fields['footer.columns']?.value !== undefined) {
      this.columns = this.normalizeColumns(fields['footer.columns'].value);
    }
    if (fields['navbar.links']?.value !== undefined) {
      this.navLinks = this.normalizeNavLinks(fields['navbar.links'].value);
    }
  }

  private normalizeNavLinks(raw: any): NavLinkItem[] {
    const src = Array.isArray(raw) && raw.length ? raw : DEFAULT_NAV_LINKS;
    return src.slice(0, 12).map((it: any) => ({
      label: String(it?.label || '').trim(),
      url: String(it?.url || '').trim() || '/',
      visible: it?.visible === false ? false : true,
    }));
  }

  dropNavLink(e: CdkDragDrop<NavLinkItem[]>) {
    if (e.previousIndex === e.currentIndex) { return; }
    moveItemInArray(this.navLinks, e.previousIndex, e.currentIndex);
  }

  moveNavLink(index: number, delta: number) {
    const next = index + delta;
    if (next < 0 || next >= this.navLinks.length) { return; }
    moveItemInArray(this.navLinks, index, next);
  }

  addNavLink() {
    if (this.navLinks.length >= 12) { return; }
    this.navLinks.push({ label: 'Nuova voce', url: '/', visible: true });
  }

  resetNavLinks() {
    this.navLinks = DEFAULT_NAV_LINKS.map(l => ({ ...l }));
  }

  private normalizeColumns(raw: any): FooterColumn[] {
    const src = Array.isArray(raw) && raw.length ? raw : DEFAULT_COLUMNS;
    // Preserve saved order; pad to 4 for the editor UI; keep extras if present.
    const n = Math.max(src.length, 4);
    const cols: FooterColumn[] = [];
    for (let i = 0; i < n; i++) {
      const c = src[i] || { title: '', items: [] };
      const items = Array.isArray(c.items) ? c.items : [];
      cols.push({
        title: String(c.title || ''),
        items: items.map((it: any) => {
          const type = (['link', 'social', 'icon_link'].includes(it?.type) ? it.type : 'link') as FooterItem['type'];
          return {
            type,
            label: String(it?.label || ''),
            url: String(it?.url || ''),
            icon: String(it?.icon || (type === 'social' ? 'facebook' : '')),
          };
        }),
      });
    }
    return cols;
  }

  dropColumn(e: CdkDragDrop<FooterColumn[]>) {
    if (e.previousIndex === e.currentIndex) { return; }
    moveItemInArray(this.columns, e.previousIndex, e.currentIndex);
  }

  moveColumn(index: number, delta: number) {
    const next = index + delta;
    if (next < 0 || next >= this.columns.length) { return; }
    moveItemInArray(this.columns, index, next);
  }

  usedNetwork(key: string, exceptIndex: number): boolean {
    return this.socials.some((s, i) => i !== exceptIndex && s.network === key);
  }

  addSocial() {
    const free = this.networks.find(n => !this.socials.some(s => s.network === n.key));
    if (!free) { return; }
    this.socials.push({ network: free.key, url: 'https://' });
  }

  addItem(col: FooterColumn) {
    col.items.push({ type: 'link', label: '', url: '/', icon: '' });
  }

  onItemTypeChange(it: FooterItem) {
    if (it.type === 'social') {
      if (!it.icon || !this.networks.some(n => n.key === it.icon)) { it.icon = 'facebook'; }
      this.syncSocialFromSettings(it);
    } else if (it.type === 'link') {
      it.icon = '';
    } else if (it.type === 'icon_link') {
      if (!it.icon) { it.icon = 'link'; }
      this.syncContactFromSettings(it);
    }
  }

  socialUrl(key: string): string {
    const row = this.socials.find(s => s.network === key);
    if (row?.url && row.url !== 'https://') { return row.url; }
    return this.site.get('social.' + key, '') || '';
  }

  syncSocialFromSettings(it: FooterItem) {
    const n = this.networks.find(x => x.key === it.icon);
    if (n) { it.label = n.label; }
    const url = this.socialUrl(it.icon);
    it.url = url || ('social:' + it.icon);
  }

  syncContactFromSettings(it: FooterItem) {
    if (it.icon === 'phone' && this.m.supportPhone) {
      if (!it.label || it.label.startsWith('tel:') || /^[\d+\s]+$/.test(it.label)) { it.label = this.m.supportPhone; }
      it.url = 'tel:' + this.m.supportPhone;
    }
    if (it.icon === 'mail' && this.m.supportEmail) {
      if (!it.label || it.label.includes('@')) { it.label = this.m.supportEmail; }
      it.url = 'mailto:' + this.m.supportEmail;
    }
  }

  fillSocialColumn(col: FooterColumn) {
    const items: FooterItem[] = [];
    for (const n of this.networks) {
      const url = this.socialUrl(n.key);
      if (url) {
        items.push({ type: 'social', label: n.label, url, icon: n.key });
      }
    }
    if (!items.length) {
      this.toast.error('Nessun social configurato. Aggiungili nella tab Topbar.');
      return;
    }
    col.items = items;
    if (!(col.title || '').trim()) { col.title = 'Social'; }
  }

  fillContactColumn(col: FooterColumn) {
    const items: FooterItem[] = [];
    if (this.m.supportPhone) {
      items.push({ type: 'icon_link', label: this.m.supportPhone, url: 'tel:' + this.m.supportPhone, icon: 'phone' });
    }
    if (this.m.supportEmail) {
      items.push({ type: 'icon_link', label: this.m.supportEmail, url: 'mailto:' + this.m.supportEmail, icon: 'mail' });
    }
    if (!items.length) {
      this.toast.error('Imposta telefono/email nella tab Navbar.');
      return;
    }
    // Mantieni link non-contatto gia' presenti
    const keep = (col.items || []).filter(it => it.type === 'link');
    col.items = [...keep, ...items];
    if (!(col.title || '').trim()) { col.title = 'Contatti'; }
  }

  private put(values: Record<string, any>, clear: string[] = []) {
    this.busy = true; this.error = ''; this.err = {};
    return this.api.put<any>('/admin/settings', { values, clear });
  }

  private socialPayload(): { values: Record<string, any>; clear: string[] } {
    const values: Record<string, any> = {};
    const used = new Set(this.socials.map(s => s.network));
    for (const n of this.networks) {
      const row = this.socials.find(s => s.network === n.key);
      const url = (row?.url || '').trim();
      // Non-secret: azzera con null in values (clear[] non cancella URL pubbliche)
      if (used.has(n.key) && url && url !== 'https://') {
        values['social.' + n.key] = url;
      } else {
        values['social.' + n.key] = null;
      }
    }
    return { values, clear: [] };
  }

  saveTopbar() {
    const social = this.socialPayload();
    const values = {
      'topbar.enabled': !!this.m.topbarEnabled,
      'topbar.text': this.m.topbarText || null,
      'topbar.show_contacts': !!this.m.topbarShowContacts,
      'topbar.show_social': !!this.m.topbarShowSocial,
      'topbar.cta_label': this.m.topbarCtaLabel || null,
      'topbar.cta_url': this.m.topbarCtaUrl || null,
      ...social.values,
    };
    this.put(values, social.clear).subscribe({
      next: () => { this.busy = false; this.site.reload(); this.toast.ok('Topbar salvata'); },
      error: e => { this.busy = false; this.err = fieldErrors(e); this.error = apiError(e); this.toast.error(this.error); },
    });
  }

  saveNavbar() {
    const links = this.navLinks
      .map(it => ({
        label: (it.label || '').trim(),
        url: (it.url || '').trim(),
        visible: it.visible !== false,
      }))
      .filter(it => it.label && it.url);
    const values = {
      'site.name': this.m.siteName || 'BizWeek',
      'site.tagline': this.m.tagline || null,
      'site.support_phone': this.m.supportPhone || null,
      'site.support_email': this.m.supportEmail || null,
      'navbar.show_add_business': !!this.m.showAddBusiness,
      'navbar.add_business_label': this.m.addBusinessLabel || "Aggiungi attivita'",
      'navbar.show_login': !!this.m.showLogin,
      'navbar.login_label': this.m.loginLabel || 'Accedi',
      'navbar.links': links,
    };
    this.put(values).subscribe({
      next: () => { this.busy = false; this.site.reload(); this.toast.ok('Navbar salvata'); },
      error: e => { this.busy = false; this.error = apiError(e); this.toast.error(this.error); },
    });
  }

  saveFooter() {
    const columns = this.columns.map(c => ({
      title: (c.title || '').trim(),
      items: (c.items || [])
        .map(it => {
          const type = it.type;
          const icon = (it.icon || '').trim();
          let label = (it.label || '').trim();
          let url = (it.url || '').trim();
          if (type === 'social') {
            const n = this.networks.find(x => x.key === icon);
            label = n?.label || label || icon;
            url = this.socialUrl(icon) || url;
          }
          if (type === 'icon_link' && (icon === 'phone' || icon === 'mail')) {
            if (icon === 'phone' && this.m.supportPhone) { url = 'tel:' + this.m.supportPhone; if (!label) { label = this.m.supportPhone; } }
            if (icon === 'mail' && this.m.supportEmail) { url = 'mailto:' + this.m.supportEmail; if (!label) { label = this.m.supportEmail; } }
          }
          return { type, label, url, icon };
        })
        .filter(it => it.url && (it.type === 'social' || it.label)),
    }));
    const values = {
      'brand.footer_text': this.m.footerText || null,
      'footer.columns': columns,
      'company.legal_name': this.m.companyLegalName || null,
      'company.vat_number': this.m.companyVat || null,
      'company.rea': this.m.companyRea || null,
      'company.address': this.m.companyAddress || null,
      'company.postal_code': this.m.companyPostal || null,
      'company.city': this.m.companyCity || null,
      'company.province': (this.m.companyProvince || '').toUpperCase() || null,
      'company.pec': this.m.companyPec || null,
      'company.share_capital': this.m.companyShareCapital || null,
    };
    this.put(values).subscribe({
      next: () => { this.busy = false; this.site.reload(); this.toast.ok('Footer salvato'); },
      error: e => { this.busy = false; this.error = apiError(e); this.toast.error(this.error); },
    });
  }

  upload(key: string, ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) { return; }
    const fd = new FormData();
    fd.append('key', key);
    fd.append('file', file);
    this.busy = true;
    this.api.upload<any>('/admin/settings/media', fd).subscribe({
      next: r => {
        this.busy = false;
        if (key === 'brand.logo') { this.logoUrl = r.url; }
        if (key === 'brand.logo_white') { this.logoWhiteUrl = r.url; }
        this.site.reload();
        this.toast.ok('Immagine aggiornata');
      },
      error: e => { this.busy = false; this.toast.error(apiError(e)); },
    });
  }

  async clearImage(key: string) {
    const ok = await this.confirm.confirm({
      title: 'Rimuovere immagine?',
      text: 'L\'immagine verra\' eliminata dalle impostazioni.',
      confirmText: 'Rimuovi',
      danger: true,
    });
    if (!ok) { return; }
    this.put({ [key]: null }).subscribe({
      next: () => {
        this.busy = false;
        if (key === 'brand.logo') { this.logoUrl = ''; }
        if (key === 'brand.logo_white') { this.logoWhiteUrl = ''; }
        this.site.reload();
        this.toast.ok('Immagine rimossa');
      },
      error: e => { this.busy = false; this.toast.error(apiError(e)); },
    });
  }
}
