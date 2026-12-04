import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription, forkJoin } from 'rxjs';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError, fieldErrors } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { ToastService } from '../../core/toast.service';
import { ConfirmService } from '../../core/confirm.service';
import { SiteSettings } from '../../core/site-settings.service';
import { SettingsStudiosComponent } from './settings-studios.component';

interface SField { key: string; type: string; label: string; help?: string; options?: { value: string; label: string }[]; public?: boolean; required?: boolean; value: any; url?: string | null; is_set?: boolean | null; }
interface SGroup { key: string; label: string; icon: string; help?: string; test?: string | null; fields: SField[]; }
interface RoleRow { id: number; name: string; scope: string; label: string; description?: string; is_system: boolean; locked: boolean; users_count: number; permissions: string[]; set: Set<string>; dirty: boolean; }
interface NavCat { id: string; label: string; items: { key: string; label: string; icon: string; kind: 'group' | 'extra' }[]; }

const TEST_LABEL: Record<string, string> = { mail: 'Invia email di prova a me', telegram: 'Invia messaggio di prova', whatsapp: 'Invia messaggio di prova', newsletter: 'Verifica connessione', openai: 'Verifica connessione', stripe: 'Verifica chiavi Stripe' };

interface HealthCard {
  key: string; label: string; group: string; channel: string | null;
  status: 'ok' | 'warn' | 'err' | 'idle'; detail: string;
  last?: string; lastOk?: boolean;
}

/**
 * Impostazioni piattaforma stile SaaS (Stripe/Vercel):
 * sidebar sempre visibile con sezioni raggruppate + pannello a destra.
 */
@Component({
  selector: 'ins-admin-settings', standalone: true, imports: [...COMMON, ...SHARED, FormsModule, SettingsStudiosComponent],
  styles: [`
    :host { display: block; font-family: Inter, system-ui, sans-serif; color: var(--ins-night, #0F172A); }

    .page-hero .search-wrap { position: relative; width: min(100%, 280px); }
    .page-hero .search-wrap lucide-icon { position: absolute; left: .85rem; top: 50%; transform: translateY(-50%); color: #94A3B8; pointer-events: none; }
    .page-hero .search-wrap input {
      border-radius: .75rem; border: 1px solid #E2E8F0; background: #fff;
      padding: .55rem .85rem .55rem 2.3rem; font-size: .875rem;
      box-shadow: 0 1px 2px rgba(15,23,42,.04);
    }
    .page-hero .search-wrap input:focus { border-color: rgba(79,70,229,.45); box-shadow: 0 0 0 3px rgba(79,70,229,.12); outline: 0; }

    .layout {
      display: grid; grid-template-columns: 232px minmax(0, 1fr); gap: 1.35rem; align-items: start;
    }
    @media (max-width: 991.98px) { .layout { grid-template-columns: 1fr; } }
    .main-col { min-width: 0; }

    .side-nav {
      position: sticky; top: .75rem; max-height: calc(100vh - 5.5rem); overflow: auto;
      background: #fff; border: 1px solid #E2E8F0; border-radius: 1rem; padding: .55rem;
      box-shadow: 0 1px 2px rgba(15,23,42,.03);
    }
    .side-nav .cat {
      font-size: .65rem; font-weight: 750; letter-spacing: .08em; text-transform: uppercase;
      color: #94A3B8; padding: .65rem .65rem .3rem; margin-top: .15rem;
    }
    .side-nav .cat:first-child { margin-top: 0; padding-top: .35rem; }
    .side-nav .nav-item {
      width: 100%; border: 0; background: transparent; color: #475569;
      border-radius: .65rem; padding: .48rem .6rem; margin-bottom: .1rem;
      display: flex; align-items: center; gap: .5rem; text-align: left;
      font-size: .84rem; font-weight: 600; transition: background .12s ease, color .12s ease;
    }
    .side-nav .nav-item:hover { background: #F8FAFC; color: #0F172A; }
    .side-nav .nav-item.active { background: #EEF2FF; color: #3730A3; }
    .side-nav .nav-item .ic {
      width: 28px; height: 28px; border-radius: .55rem; display: grid; place-items: center; flex-shrink: 0;
      background: #F1F5F9; color: #64748B;
    }
    .side-nav .nav-item.active .ic { background: #E0E7FF; color: #4F46E5; }
    .side-nav .nav-item .lbl { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .side-nav .dot {
      width: .38rem; height: .38rem; border-radius: 50%; background: #F97316;
      box-shadow: 0 0 0 3px rgba(249,115,22,.18); flex-shrink: 0;
    }
    .side-empty { padding: .85rem .65rem; font-size: .8rem; color: #94A3B8; }

    .content-panel {
      background: #fff; border: 1px solid #E2E8F0; border-radius: 1rem;
      box-shadow: 0 1px 2px rgba(15,23,42,.03); overflow: hidden; min-width: 0;
    }
    .panel-body { padding: 1.45rem 1.55rem 1.25rem; }
    @media (max-width: 575.98px) { .panel-body { padding: 1.1rem 1rem; } }
    .panel-head {
      display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start;
      gap: .75rem; margin-bottom: 1.35rem; padding-bottom: 1.1rem; border-bottom: 1px solid #F1F5F9;
    }
    .panel-head h2 {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif; font-size: 1.2rem; font-weight: 800;
      letter-spacing: -.03em; margin: 0 0 .25rem; display: flex; align-items: center; gap: .5rem;
    }
    .panel-head p { margin: 0; font-size: .86rem; color: #64748B; max-width: 42rem; line-height: 1.45; }

    .settings-card {
      border: 1px solid #E2E8F0; border-radius: .95rem; background: #fff;
      margin-bottom: 1rem; overflow: hidden;
    }
    .settings-card:last-child { margin-bottom: 0; }
    .settings-card .card-head {
      padding: .9rem 1.15rem; border-bottom: 1px solid #F1F5F9; background: #F8FAFC;
    }
    .settings-card .card-head h3 {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif; font-size: .88rem; font-weight: 700;
      margin: 0; display: flex; align-items: center; gap: .4rem; letter-spacing: -.01em;
    }
    .settings-card .card-head .help { margin: .25rem 0 0; font-size: .78rem; color: #64748B; line-height: 1.4; }
    .settings-card .card-body { padding: .35rem 1.15rem 1rem; }

    .setting-row {
      display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .75rem 1.25rem;
      align-items: start; padding: .95rem 0; border-bottom: 1px solid #F1F5F9;
    }
    .setting-row:last-child { border-bottom: 0; }
    .setting-row.stack { grid-template-columns: 1fr; }
    .setting-row .row-label { font-weight: 650; font-size: .875rem; color: #0F172A; margin: 0; }
    .setting-row .row-help { margin: .2rem 0 0; font-size: .78rem; color: #64748B; line-height: 1.4; }
    .setting-row .row-ctrl { min-width: min(100%, 320px); }
    .setting-row.stack .row-ctrl { min-width: 0; width: 100%; }
    .setting-row .form-control, .setting-row .form-select {
      border-radius: .7rem; border-color: #E2E8F0; padding: .55rem .75rem; font-size: .875rem;
    }
    .setting-row .form-control:focus, .setting-row .form-select:focus {
      border-color: rgba(79,70,229,.45); box-shadow: 0 0 0 3px rgba(79,70,229,.1);
    }
    .form-check-input { width: 2.2rem; height: 1.2rem; cursor: pointer; }
    .form-check-input:checked { background-color: #4F46E5; border-color: #4F46E5; }

    .save-bar {
      position: sticky; bottom: 0; z-index: 3;
      display: flex; flex-wrap: wrap; gap: .55rem; align-items: center; justify-content: flex-end;
      padding: .8rem 1.35rem; margin: 0;
      background: rgba(255,255,255,.92); backdrop-filter: blur(12px);
      border-top: 1px solid #E2E8F0;
      box-shadow: 0 -6px 20px rgba(15,23,42,.04);
    }
    .save-tools { margin-right: auto; }
    .save-actions { display: inline-flex; align-items: center; justify-content: flex-end; gap: .55rem; }
    .tag {
      display: inline-flex; align-items: center; border-radius: 999px; padding: .18rem .55rem;
      font-size: .7rem; font-weight: 650; background: #F1F5F9; color: #475569;
    }
    .tag.warn { background: #FFF7ED; color: #C2410C; }
    .tag.ok { background: #ECFDF5; color: #047857; }
    .tag.idle { background: #F8FAFC; color: #64748B; border: 1px solid #E2E8F0; }

    .health-strip { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: .85rem; }
    .health-card {
      border: 1px solid #E2E8F0; border-radius: .9rem; padding: 1rem 1.05rem;
      display: flex; flex-direction: column; gap: .4rem; background: #fff;
    }
    .health-card .top { display: flex; align-items: center; gap: .5rem; }
    .health-card .dot { width: .5rem; height: .5rem; border-radius: 50%; flex-shrink: 0; }
    .health-card .dot.ok { background: #10B981; box-shadow: 0 0 0 3px rgba(16,185,129,.16); }
    .health-card .dot.warn { background: #F59E0B; box-shadow: 0 0 0 3px rgba(245,158,11,.16); }
    .health-card .dot.err { background: #EF4444; box-shadow: 0 0 0 3px rgba(239,68,68,.16); }
    .health-card .dot.idle { background: #94A3B8; box-shadow: 0 0 0 3px rgba(148,163,184,.14); }
    .health-meta { font-size: .78rem; color: #64748B; line-height: 1.4; }
    .health-actions { display: flex; flex-wrap: wrap; gap: .4rem; align-items: center; margin-top: .15rem; }

    .quick-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: .65rem; margin-top: 1.25rem; }
    .quick-link {
      border: 1px solid #E2E8F0; border-radius: .8rem; padding: .85rem .9rem; background: #F8FAFC;
      text-align: left; display: flex; align-items: center; gap: .55rem; font-size: .84rem; font-weight: 650;
      color: #334155; transition: border-color .12s, background .12s;
    }
    .quick-link:hover { border-color: #C7D2FE; background: #EEF2FF; color: #3730A3; }
    .quick-link .ic {
      width: 32px; height: 32px; border-radius: .6rem; display: grid; place-items: center;
      background: #fff; border: 1px solid #E2E8F0; color: #4F46E5; flex-shrink: 0;
    }

    .img-prev {
      max-height: 56px; max-width: 180px;
      background: repeating-conic-gradient(#eee 0 25%, #fff 0 50%) 50% / 16px 16px;
      border: 1px solid #E2E8F0; border-radius: .5rem; padding: .2rem;
    }

    .role-hero-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: .75rem; margin-bottom: 1.15rem; }
    .role-hero {
      border: 1px solid #E2E8F0; border-radius: .9rem; background: #fff; padding: 1rem 1.05rem;
    }
    .role-hero .chip-role {
      display: inline-flex; align-items: center; border-radius: 999px;
      padding: .15rem .5rem; font-size: .65rem; font-weight: 700; letter-spacing: .04em; text-transform: uppercase;
    }
    .role-hero.admin { border-color: rgba(79,70,229,.28); background: #F8FAFF; }
    .role-hero.editor { border-color: rgba(2,132,199,.28); background: #F8FCFF; }
    .role-hero.user { border-color: rgba(5,150,105,.28); background: #F7FDFB; }
    .role-hero.customer { border-color: rgba(100,116,139,.28); background: #F8FAFC; }
    .role-hero.admin .chip-role { background: #4F46E5; color: #fff; }
    .role-hero.editor .chip-role { background: #0284C7; color: #fff; }
    .role-hero.user .chip-role { background: #059669; color: #fff; }
    .role-hero.customer .chip-role { background: #475569; color: #fff; }
    .role-hero .ic {
      width: 34px; height: 34px; border-radius: .65rem; display: grid; place-items: center; margin-bottom: .45rem;
      background: #F1F5F9; color: #4F46E5;
    }
    .role-empty {
      border: 1px dashed #CBD5E1; border-radius: .9rem; padding: 1.35rem; background: #F8FAFC; text-align: center;
    }
    .matrix th.rot { white-space: nowrap; font-size: .78rem; }
    .matrix td, .matrix th { vertical-align: middle; }
    .matrix thead th:first-child, .matrix tbody td:first-child, .matrix tfoot td:first-child {
      position: sticky; left: 0; background: #fff; z-index: 1;
    }
    .matrix thead th:first-child { background: #F8FAFC; }
    .soft-card {
      background: #fff; border: 1px solid #E2E8F0; border-radius: 1rem;
      box-shadow: 0 1px 2px rgba(15,23,42,.03); overflow: hidden; margin-bottom: 1rem;
    }
    .soft-card .card-pad { padding: 1.25rem 1.35rem; }
    .env-table th { font-weight: 650; color: #475569; width: 28%; }
    .env-table td code { font-size: .82rem; }
  `],
  template: `
  <ins-breadcrumb [items]="crumbs"></ins-breadcrumb>
  <div class="page-hero d-flex flex-wrap justify-content-between align-items-end gap-2">
    <div>
      <div class="text-uppercase fw-bold opacity-75 fs-8 mb-1" style="letter-spacing:.08em">Piattaforma</div>
      <h1 class="h3 mb-1">Impostazioni</h1>
      <p class="mb-0 opacity-75 fs-7">Configura branding, integrazioni, sicurezza e accessi. Ogni sezione ha un salvataggio dedicato.</p>
    </div>
    <div class="search-wrap" *ngIf="groups.length || canRoles">
      <lucide-icon name="search" [size]="15"></lucide-icon>
      <input class="form-control" [(ngModel)]="navQ" (ngModelChange)="rebuildNavCats()" placeholder="Cerca sezione..." aria-label="Cerca impostazioni">
    </div>
  </div>

  <ins-spinner *ngIf="canSettings && !groups.length && !loadError"></ins-spinner>
  <div class="alert alert-warning" *ngIf="!canSettings && !canRoles">Il tuo ruolo non ha i permessi "Impostazioni" o "Ruoli e permessi". Chiedi a un amministratore.</div>
  <div class="alert alert-danger" *ngIf="loadError">{{ loadError }}</div>

  <div class="layout" *ngIf="(groups.length || canRoles) && !loadError">
    <nav class="side-nav" aria-label="Sezioni impostazioni">
      <button type="button" class="nav-item" [class.active]="tab === 'panoramica'" (click)="select('panoramica')" *ngIf="canSettings && matchesNav('panoramica')">
        <span class="ic"><lucide-icon name="layout-dashboard" [size]="14"></lucide-icon></span>
        <span class="lbl">Panoramica</span>
      </button>

      <ng-container *ngFor="let cat of navCats; trackBy: trackNavCat">
        <div class="cat" *ngIf="cat.items.length">{{ cat.label }}</div>
        <button *ngFor="let it of cat.items; trackBy: trackNavItem" type="button" class="nav-item"
          [class.active]="tab === it.key" (click)="select(it.key)" [attr.data-tab]="it.key">
          <span class="ic"><lucide-icon [name]="it.icon" [size]="14"></lucide-icon></span>
          <span class="lbl">{{ it.label }}</span>
          <span class="dot" *ngIf="it.kind === 'group' && dirty[it.key]" title="Modifiche non salvate"></span>
        </button>
      </ng-container>
      <div class="side-empty" *ngIf="navEmpty">Nessuna sezione trovata</div>
    </nav>

    <div class="main-col">
      <!-- PANORAMICA -->
      <section class="content-panel" *ngIf="tab === 'panoramica' && canSettings">
        <div class="panel-body">
          <div class="panel-head">
            <div>
              <h2><lucide-icon name="layout-dashboard" [size]="20" class="text-primary"></lucide-icon> Panoramica</h2>
              <p>Stato delle integrazioni critiche e accesso rapido alle sezioni piu' usate.</p>
            </div>
            <button type="button" class="btn btn-sm btn-outline-secondary" (click)="runAllHealth()" [disabled]="testing" *ngIf="healthCards.length">
              <lucide-icon name="activity" [size]="14"></lucide-icon> Esegui tutti i test
            </button>
          </div>

          <div class="settings-card" *ngIf="healthCards.length">
            <div class="card-head">
              <h3><lucide-icon name="activity" [size]="15" class="text-primary"></lucide-icon> Stato integrazioni</h3>
              <p class="help">Configurazione e test live dei canali collegati alla piattaforma.</p>
            </div>
            <div class="card-body pt-3">
              <div class="health-strip">
                <div class="health-card" *ngFor="let h of healthCards">
                  <div class="top">
                    <span class="dot" [ngClass]="h.status"></span>
                    <div class="fw-semibold fs-7">{{ h.label }}</div>
                    <button type="button" class="btn btn-link btn-sm p-0 ms-auto" (click)="select(h.group)" title="Apri sezione">
                      <lucide-icon name="arrow-right" [size]="14"></lucide-icon>
                    </button>
                  </div>
                  <div class="health-meta">{{ h.detail }}</div>
                  <div class="health-actions" *ngIf="h.channel">
                    <button type="button" class="btn btn-sm btn-outline-primary" (click)="testChannel(h)" [disabled]="testing || h.status === 'idle'">
                      <lucide-icon name="flask-conical" [size]="13"></lucide-icon> Test
                    </button>
                    <span class="fs-8" *ngIf="h.last" [class.text-success]="h.lastOk" [class.text-danger]="!h.lastOk">{{ h.last }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="settings-card">
            <div class="card-head">
              <h3><lucide-icon name="zap" [size]="15" class="text-primary"></lucide-icon> Accesso rapido</h3>
              <p class="help">Le sezioni piu' frequenti per configurare il prodotto.</p>
            </div>
            <div class="card-body">
              <div class="quick-grid">
                <button type="button" class="quick-link" *ngFor="let q of quickLinks" (click)="select(q.key)">
                  <span class="ic"><lucide-icon [name]="q.icon" [size]="15"></lucide-icon></span>
                  {{ q.label }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- GROUP PANEL -->
      <section class="content-panel" *ngIf="active as g" [attr.data-group]="g.key">
        <div class="panel-body">
          <div class="panel-head">
            <div>
              <h2><lucide-icon [name]="g.icon" [size]="20" class="text-primary"></lucide-icon> {{ g.label }}</h2>
              <p>{{ g.help || groupBlurb(g) }}</p>
            </div>
            <span class="tag warn" *ngIf="dirty[g.key]">Modifiche non salvate</span>
            <span class="tag" *ngIf="!dirty[g.key]">{{ g.fields.length }} campi</span>
          </div>

          <ins-settings-studios
            *ngIf="isStudio(g.key)"
            [kind]="studioKind(g.key)"
            [fields]="g.fields"
            [model]="model"
            [siteName]="siteName"
            [ogImageUrl]="ogImageUrl"
            (changed)="touch(g.key)"
            (uploadFile)="upload($any($event.field), $event.event)"
            (removeFile)="removeImage(g, $any($event))">
          </ins-settings-studios>

          <div *ngIf="g.key === 'partners'" class="settings-card">
            <div class="card-head">
              <h3><lucide-icon name="heart-handshake" [size]="15" class="text-primary"></lucide-icon> Partners del portale</h3>
              <p class="help">Carica un logo, assegna un nome e inserisci il link del partner. L'ordine qui sotto e' quello del carosello pubblico.</p>
            </div>
            <div class="card-body">
              <div class="row g-3">
                <div class="col-12" *ngFor="let p of partnerItems; let i = index">
                  <div class="border rounded-3 p-3 d-flex flex-wrap align-items-center gap-3">
                    <div class="partner-admin-logo">
                      <img *ngIf="p.logo; else noPartnerLogo" [src]="p.logo" [alt]="p.name || 'Partner'">
                      <ng-template #noPartnerLogo><lucide-icon name="image" [size]="20" class="text-muted"></lucide-icon></ng-template>
                    </div>
                    <div class="flex-grow-1" style="min-width:180px">
                      <label class="form-label fs-7 mb-1">Nome</label>
                      <input class="form-control" [(ngModel)]="p.name" (ngModelChange)="touch(g.key)" placeholder="Nome partner">
                    </div>
                    <div class="flex-grow-1" style="min-width:220px">
                      <label class="form-label fs-7 mb-1">Link</label>
                      <input class="form-control" type="url" [(ngModel)]="p.url" (ngModelChange)="touch(g.key)" placeholder="https://...">
                    </div>
                    <div class="d-flex align-items-end gap-2">
                      <label class="btn btn-sm btn-outline-primary mb-0">Carica logo<input type="file" hidden accept="image/png,image/jpeg,image/webp,image/svg+xml" (change)="uploadPartner(i, $event)"></label>
                      <button type="button" class="btn btn-sm btn-outline-danger" (click)="removePartner(i, g.key)" aria-label="Rimuovi partner"><lucide-icon name="trash-2" [size]="14"></lucide-icon></button>
                    </div>
                  </div>
                </div>
              </div>
              <div class="d-flex flex-wrap gap-2 mt-3">
                <button type="button" class="btn btn-sm btn-outline-secondary" (click)="addPartner(g.key)" [disabled]="partnerItems.length >= 24"><lucide-icon name="plus" [size]="14"></lucide-icon> Aggiungi partner</button>
                <span class="text-muted fs-8 align-self-center">{{ partnerItems.length }}/24</span>
              </div>
            </div>
          </div>

          <div *ngIf="!isStudio(g.key) && g.key !== 'partners'">
            <div class="settings-card" *ngFor="let sec of sectionsFor(g)">
              <div class="card-head">
                <h3><lucide-icon [name]="sec.icon" [size]="15" class="text-primary"></lucide-icon> {{ sec.label }}</h3>
                <p class="help" *ngIf="sec.help">{{ sec.help }}</p>
              </div>
              <div class="card-body">
                <div class="setting-row" *ngFor="let f of sec.fields" [class.stack]="f.type !== 'bool'" [attr.data-key]="f.key">
                  <div>
                    <p class="row-label">{{ f.label }} <span class="text-danger" *ngIf="f.required">*</span></p>
                    <p class="row-help" *ngIf="f.help">{{ f.help }}</p>
                  </div>
                  <div class="row-ctrl">
                    <ng-container [ngSwitch]="f.type">
                      <div *ngSwitchCase="'bool'" class="form-check form-switch mb-0 d-flex justify-content-end">
                        <input class="form-check-input" type="checkbox" [id]="'s-' + f.key" [(ngModel)]="model[f.key]" (ngModelChange)="touch(g.key)">
                      </div>

                      <input *ngSwitchCase="'string'" [id]="'s-' + f.key" class="form-control" type="text" [(ngModel)]="model[f.key]" (ngModelChange)="touch(g.key)" [placeholder]="ph(f)" [class.is-invalid]="err[f.key]">
                      <input *ngSwitchCase="'email'" [id]="'s-' + f.key" class="form-control" type="email" [(ngModel)]="model[f.key]" (ngModelChange)="touch(g.key)" [placeholder]="ph(f)" [class.is-invalid]="err[f.key]">
                      <input *ngSwitchCase="'url'" [id]="'s-' + f.key" class="form-control" type="url" [(ngModel)]="model[f.key]" (ngModelChange)="touch(g.key)" [placeholder]="ph(f)" [class.is-invalid]="err[f.key]">
                      <input *ngSwitchCase="'int'" [id]="'s-' + f.key" class="form-control" type="number" step="1" [(ngModel)]="model[f.key]" (ngModelChange)="touch(g.key)" [class.is-invalid]="err[f.key]">
                      <input *ngSwitchCase="'number'" [id]="'s-' + f.key" class="form-control" type="number" step="0.01" [(ngModel)]="model[f.key]" (ngModelChange)="touch(g.key)" [class.is-invalid]="err[f.key]">
                      <textarea *ngSwitchCase="'text'" [id]="'s-' + f.key" class="form-control" rows="3" [(ngModel)]="model[f.key]" (ngModelChange)="touch(g.key)" [placeholder]="ph(f)" [class.is-invalid]="err[f.key]"></textarea>
                      <textarea *ngSwitchCase="'list'" [id]="'s-' + f.key" class="form-control font-monospace fs-7" rows="4" [(ngModel)]="model[f.key]" (ngModelChange)="touch(g.key)" [class.is-invalid]="err[f.key]" [placeholder]="ph(f)"></textarea>

                      <select *ngSwitchCase="'select'" [id]="'s-' + f.key" class="form-select" [(ngModel)]="model[f.key]" (ngModelChange)="touch(g.key)" [class.is-invalid]="err[f.key]">
                        <option [ngValue]="null" *ngIf="!f.required">—</option>
                        <option *ngFor="let o of f.options" [ngValue]="o.value">{{ o.label }}</option>
                      </select>

                      <div *ngSwitchCase="'multiselect'" class="d-flex flex-wrap gap-3">
                        <div class="form-check" *ngFor="let o of f.options">
                          <input class="form-check-input" type="checkbox" [id]="'s-' + f.key + o.value" [checked]="model[f.key]?.includes(o.value)" (change)="toggleMulti(g.key, f.key, o.value)">
                          <label class="form-check-label fs-7" [for]="'s-' + f.key + o.value">{{ o.label }}</label>
                        </div>
                      </div>

                      <div *ngSwitchCase="'color'" class="d-flex gap-2">
                        <input type="color" class="form-control form-control-color" [(ngModel)]="model[f.key]" (ngModelChange)="touch(g.key)" [attr.aria-label]="f.label">
                        <input [id]="'s-' + f.key" class="form-control font-monospace" maxlength="7" [(ngModel)]="model[f.key]" (ngModelChange)="touch(g.key)" [placeholder]="ph(f)" [class.is-invalid]="err[f.key]">
                      </div>

                      <ng-container *ngSwitchCase="'cms_page'">
                        <select *ngIf="cmsPages" [id]="'s-' + f.key" class="form-select" [(ngModel)]="model[f.key]" (ngModelChange)="touch(g.key)" [class.is-invalid]="err[f.key]">
                          <option [ngValue]="null">— Nessuna —</option>
                          <option *ngFor="let p of cmsPages" [ngValue]="p.slug">{{ p.title }} (/pagine/{{ p.slug }}){{ p.status !== 'published' ? ' - bozza' : '' }}</option>
                        </select>
                        <input *ngIf="!cmsPages" [id]="'s-' + f.key" class="form-control" placeholder="slug della pagina CMS" [(ngModel)]="model[f.key]" (ngModelChange)="touch(g.key)" [class.is-invalid]="err[f.key]">
                      </ng-container>

                      <div *ngSwitchCase="'secret'">
                        <div class="input-group">
                          <input [id]="'s-' + f.key" class="form-control" [type]="reveal[f.key] ? 'text' : 'password'" autocomplete="new-password" [(ngModel)]="model[f.key]" (ngModelChange)="touch(g.key)" [disabled]="clear.has(f.key)"
                            [placeholder]="f.is_set ? 'Impostata - lascia vuoto per non modificarla' : 'Non impostata'" [class.is-invalid]="err[f.key]">
                          <button class="btn btn-outline-secondary" type="button" (click)="reveal[f.key] = !reveal[f.key]" [attr.aria-label]="'Mostra ' + f.label"><lucide-icon [name]="reveal[f.key] ? 'eye-off' : 'eye'" [size]="15"></lucide-icon></button>
                        </div>
                        <div class="d-flex gap-3 align-items-center mt-1 fs-8">
                          <span class="badge" [ngClass]="f.is_set ? 'text-bg-success' : 'text-bg-light'">{{ f.is_set ? 'Impostata (cifrata)' : 'Vuota' }}</span>
                          <div class="form-check mb-0" *ngIf="f.is_set"><input class="form-check-input" type="checkbox" [id]="'c-' + f.key" [checked]="clear.has(f.key)" (change)="toggleClear(g.key, f.key)"><label class="form-check-label" [for]="'c-' + f.key">Rimuovi al salvataggio</label></div>
                        </div>
                      </div>

                      <div *ngSwitchCase="'image'" class="d-flex align-items-center gap-3 flex-wrap">
                        <img *ngIf="f.url" [src]="f.url" class="img-prev" [alt]="f.label">
                        <span *ngIf="!f.url" class="text-muted fs-7">Nessuna immagine</span>
                        <label class="btn btn-sm btn-outline-primary mb-0"><lucide-icon name="upload" [size]="14"></lucide-icon> Carica<input type="file" hidden accept=".png,.jpg,.jpeg,.webp,.svg,.ico" (change)="upload(f, $event)"></label>
                        <button *ngIf="f.url" class="btn btn-sm btn-link text-danger" type="button" (click)="removeImage(g, f)">Rimuovi</button>
                      </div>
                    </ng-container>
                    <div class="invalid-feedback d-block" *ngIf="err[f.key]">{{ err[f.key] }}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div class="save-bar">
          <ng-container *ngIf="g.test">
            <button class="btn btn-outline-secondary save-tools" (click)="test(g)" [disabled]="testing || dirty[g.key]" [title]="dirty[g.key] ? 'Salva prima di provare' : ''" [attr.data-test]="g.test">
              <lucide-icon name="flask-conical" [size]="16"></lucide-icon> {{ testLabel(g.test) }}</button>
          </ng-container>
          <div class="save-actions">
            <a class="btn btn-outline-secondary" routerLink="/admin">Indietro</a>
            <button class="btn btn-primary" (click)="save(g)" [disabled]="busy || !dirty[g.key]" data-action="save"><lucide-icon name="save" [size]="16"></lucide-icon> Salva</button>
          </div>
          <div class="w-100 fs-7" *ngIf="testResult && testResult.group === g.key"><span [class]="testResult.ok ? 'text-success' : 'text-danger'">{{ testResult.message }}</span></div>
        </div>
      </section>

      <!-- RUOLI -->
      <section *ngIf="tab === 'ruoli'" data-group="ruoli">
        <div class="soft-card"><div class="card-pad">
          <div class="panel-head mb-3">
            <div>
              <h2><lucide-icon name="shield" [size]="18" class="text-primary"></lucide-icon> Ruoli e permessi</h2>
              <p>Ruoli piattaforma: <strong>admin</strong>, <strong>editor</strong>, <strong>user</strong>, <strong>customer</strong>. I permessi guidano menu e API del backoffice e dell'area attivita'.</p>
            </div>
          </div>
          <div class="role-hero-grid" *ngIf="featuredRoles.length">
            <div class="role-hero" *ngFor="let r of featuredRoles" [ngClass]="r.name">
              <div class="ic"><lucide-icon [name]="roleIcon(r.name)" [size]="18"></lucide-icon></div>
              <span class="chip-role">{{ r.name }}</span>
              <div class="fw-bold mt-2">{{ r.label }}</div>
              <div class="fs-7 text-muted mt-1">{{ r.description || roleBlurb(r.name) }}</div>
              <div class="fs-8 text-muted mt-2">{{ r.users_count }} utent{{ r.users_count === 1 ? 'e' : 'i' }} · {{ r.permissions.length || 0 }} permessi</div>
            </div>
          </div>
          <div class="role-empty mb-3" *ngIf="!featuredRoles.length && canRoles">
            <div class="fw-semibold mb-1">Ruoli non ancora caricati</div>
            <div class="fs-7 text-muted mb-2">Se il database e' vuoto, esegui il seeder di configurazione oppure ricarica la pagina.</div>
            <button type="button" class="btn btn-sm btn-outline-primary" (click)="loadRoles()"><lucide-icon name="refresh-cw" [size]="14"></lucide-icon> Ricarica ruoli</button>
          </div>
          <form class="row g-3 align-items-end" (ngSubmit)="createRole()">
            <div class="col-md-4"><label class="form-label fs-7 mb-1" for="nr-l">Nuovo ruolo di backoffice</label><input id="nr-l" name="nrl" class="form-control" placeholder="es. Moderatore contenuti" [(ngModel)]="newRole.label" [class.is-invalid]="roleErr['label']"><div class="invalid-feedback">{{ roleErr['label'] }}</div></div>
            <div class="col-md-5"><label class="form-label fs-7 mb-1" for="nr-d">Descrizione</label><input id="nr-d" name="nrd" class="form-control" [(ngModel)]="newRole.description"></div>
            <div class="col-md-3"><button class="btn btn-primary w-100" [disabled]="busy || !newRole.label"><lucide-icon name="plus" [size]="14"></lucide-icon> Crea ruolo</button></div>
          </form>
        </div></div>
        <div class="soft-card" *ngFor="let sc of scopes">
          <div class="px-3 py-3 border-bottom fw-semibold">{{ sc.label }}</div>
          <div class="table-responsive"><table class="table table-sm matrix mb-0 fs-7">
            <thead><tr><th>Permesso</th><th class="rot text-center" *ngFor="let r of sc.roles"><span class="badge text-bg-light">{{ r.name }}</span><div>{{ r.label }}</div><div class="fw-normal text-muted">{{ r.users_count }} utenti</div></th></tr></thead>
            <tbody>
              <ng-container *ngFor="let pg of sc.perms">
                <tr class="table-light"><td [attr.colspan]="sc.roles.length + 1" class="fw-semibold text-uppercase fs-8">{{ pg.group }}</td></tr>
                <tr *ngFor="let p of pg.items"><td>{{ p.label || p.name }}<div class="text-muted fs-8"><code>{{ p.name }}</code></div></td>
                  <td class="text-center" *ngFor="let r of sc.roles"><input type="checkbox" class="form-check-input" [checked]="r.locked || r.set.has(p.name)" [disabled]="r.locked" (change)="togglePerm(r, p.name)" [attr.aria-label]="r.label + ' - ' + p.name"></td></tr>
              </ng-container>
            </tbody>
            <tfoot><tr><td></td><td class="text-center" *ngFor="let r of sc.roles">
              <button class="btn btn-sm btn-primary mb-1" *ngIf="!r.locked" [disabled]="busy || !r.dirty" (click)="saveRole(r)">Salva {{ r.label }}</button>
              <div *ngIf="r.locked" class="text-muted fs-8">bloccato</div>
              <button class="btn btn-sm btn-link text-danger d-block mx-auto" *ngIf="!r.is_system" (click)="deleteRole(r)">Elimina</button>
            </td></tr></tfoot>
          </table></div>
        </div>
      </section>

      <!-- AMBIENTE -->
      <section class="content-panel" *ngIf="tab === 'ambiente' && env" data-group="ambiente">
        <div class="panel-body">
          <div class="panel-head">
            <div>
              <h2><lucide-icon name="hard-drive" [size]="18" class="text-primary"></lucide-icon> Ambiente server</h2>
              <p>Domini, code e cache restano in sola lettura. La connessione MySQL si configura qui e viene scritta nel file <code>.env</code>.</p>
            </div>
            <span class="tag">Infrastruttura</span>
          </div>

          <div class="settings-card mb-3">
            <div class="card-head">
              <h3><lucide-icon name="database" [size]="15" class="text-primary"></lucide-icon> Database MySQL</h3>
              <p class="help">Hostname, credenziali e nome database. Dopo il salvataggio riavvia l'API (<code>php artisan serve</code>) per applicare la nuova connessione.</p>
            </div>
            <div class="card-body">
              <div class="row g-3">
                <div class="col-md-8">
                  <label class="form-label fs-7">Hostname</label>
                  <div class="ins-input-icon"><span class="ico"><lucide-icon name="server" [size]="16"></lucide-icon></span>
                    <input class="form-control" [(ngModel)]="dbForm.host" placeholder="localhost" autocomplete="off">
                  </div>
                </div>
                <div class="col-md-4">
                  <label class="form-label fs-7">Porta</label>
                  <div class="ins-input-icon"><span class="ico"><lucide-icon name="hash" [size]="16"></lucide-icon></span>
                    <input type="number" class="form-control" [(ngModel)]="dbForm.port" min="1" max="65535">
                  </div>
                </div>
                <div class="col-md-6">
                  <label class="form-label fs-7">Database</label>
                  <div class="ins-input-icon"><span class="ico"><lucide-icon name="database" [size]="16"></lucide-icon></span>
                    <input class="form-control" [(ngModel)]="dbForm.database" placeholder="bizweek_sg" autocomplete="off">
                  </div>
                </div>
                <div class="col-md-6">
                  <label class="form-label fs-7">Username</label>
                  <div class="ins-input-icon"><span class="ico"><lucide-icon name="user" [size]="16"></lucide-icon></span>
                    <input class="form-control" [(ngModel)]="dbForm.username" autocomplete="off">
                  </div>
                </div>
                <div class="col-md-12">
                  <label class="form-label fs-7">Password <span class="text-muted fw-normal" *ngIf="dbForm.password_set">(lascia vuoto per non cambiarla)</span></label>
                  <div class="ins-input-icon"><span class="ico"><lucide-icon name="key-round" [size]="16"></lucide-icon></span>
                    <input type="password" class="form-control" [(ngModel)]="dbForm.password" autocomplete="new-password" [placeholder]="dbForm.password_set ? '••••••••' : ''">
                  </div>
                </div>
              </div>
              <div class="d-flex flex-wrap gap-2 mt-3">
                <button type="button" class="btn btn-outline-secondary" [disabled]="dbBusy" (click)="testDatabase()">
                  <lucide-icon name="plug" [size]="16"></lucide-icon> Test connessione
                </button>
                <button type="button" class="btn btn-primary" [disabled]="dbBusy" (click)="saveDatabase()">
                  <lucide-icon name="save" [size]="16"></lucide-icon> Salva su .env
                </button>
                <span class="fs-8 align-self-center" *ngIf="dbMsg" [class.text-success]="dbMsgOk" [class.text-danger]="!dbMsgOk">{{ dbMsg }}</span>
              </div>
            </div>
          </div>

          <div class="settings-card mb-0">
            <div class="card-head">
              <h3><lucide-icon name="hard-drive" [size]="15" class="text-primary"></lucide-icon> Altri parametri .env</h3>
              <p class="help">Valori infrastrutturali in sola lettura.</p>
            </div>
            <div class="card-body py-2">
              <table class="table table-sm fs-7 mb-0 env-table"><tbody>
                <tr *ngFor="let e of envRows"><th>{{ e.label }}</th><td><code>{{ e.value || '—' }}</code></td></tr>
              </tbody></table>
            </div>
          </div>
        </div>
      </section>
    </div>
  </div>`,
})
export class AdminSettingsComponent implements OnInit, OnDestroy {
  groups: SGroup[] = []; env: any = null; envRows: { label: string; value: string }[] = [];
  dbForm: { host: string; port: number; database: string; username: string; password: string; password_set: boolean } = {
    host: 'localhost', port: 3306, database: '', username: '', password: '', password_set: false,
  };
  dbBusy = false; dbMsg = ''; dbMsgOk = false;
  tab = 'panoramica'; active: SGroup | null = null; navQ = '';
  navCats: NavCat[] = [];
  model: Record<string, any> = {}; private original: Record<string, string> = {};
  dirty: Record<string, boolean> = {}; err: Record<string, string> = {}; reveal: Record<string, boolean> = {};
  clear = new Set<string>(); busy = false; testing = false; loadError = '';
  testResult: { group: string; ok: boolean; message: string } | null = null;
  cmsPages: any[] | null = null;
  canSettings = false; canRoles = false;
  scopes: { key: string; label: string; roles: RoleRow[]; perms: { group: string; items: any[] }[] }[] = [];
  featuredRoles: RoleRow[] = [];
  newRole = { label: '', description: '' }; roleErr: Record<string, string> = {};
  healthCards: HealthCard[] = [];
  private healthLast: Record<string, { ok: boolean; message: string }> = {};
  siteName = 'BizWeek';
  ogImageUrl: string | null = null;
  private qpSub?: Subscription;
  private settingsReady = false;
  private syncingUrl = false;
  private readonly featuredOrder = ['admin', 'editor', 'user', 'customer'];

  private readonly navCatDefs: { id: string; label: string; keys: string[] }[] = [
    { id: 'platform', label: 'Piattaforma', keys: ['general', 'company', 'branding', 'social'] },
    { id: 'visibility', label: 'Visibilita\'', keys: ['seo', 'tracking', 'google'] },
    { id: 'comms', label: 'Comunicazioni', keys: ['mail', 'notifications', 'telegram', 'whatsapp', 'newsletter'] },
    { id: 'business', label: 'Business', keys: ['payments', 'ai'] },
    { id: 'ops', label: 'Operativita\'', keys: ['moderation', 'directory', 'sites', 'uploads'] },
    { id: 'access', label: 'Accesso e privacy', keys: ['security', 'gdpr'] },
  ];

  constructor(private api: ApiService, private toast: ToastService, private confirm: ConfirmService, private site: SiteSettings, private route: ActivatedRoute, private router: Router, auth: AuthService) {
    this.canSettings = auth.can('admin.settings.manage'); this.canRoles = auth.can('admin.roles.manage');
    this.siteName = site.get('site.name', 'BizWeek');
    this.ogImageUrl = site.get('seo.og_image') || site.get('brand.og_image') || null;
    this.rebuildNavCats();
  }

  private readonly studioKeys = ['seo', 'google', 'payments', 'branding', 'general', 'social', 'mail'] as const;
  private readonly groupBlurbs: Record<string, string> = {
    general: 'Nome, slogan, topbar, registrazioni, manutenzione e ordine della sidebar admin.',
    company: 'Ragione sociale, P.IVA e dati fiscali per piede e ricevute.',
    branding: 'Loghi, favicon, palette colori e testo del piede.',
    social: 'Profili social della piattaforma (piede e Schema.org sameAs).',
    seo: 'Meta tag, Open Graph, Twitter Card e JSON-LD del portale.',
    tracking: 'Analytics e pixel pubblicitari (dopo consenso cookie).',
    google: 'Maps, Places, OAuth, reCAPTCHA e chiavi Google Cloud.',
    mail: 'SMTP e mittente per le email transazionali.',
    notifications: 'Canali e eventi di avviso allo staff.',
    telegram: 'Bot Telegram per notifiche staff.',
    whatsapp: 'Widget portale e Business API per lo staff.',
    newsletter: 'Mailchimp / GetResponse per consenso marketing.',
    ai: 'OpenAI per generare descrizioni e meta SEO.',
    payments: 'Stripe, PayPal, bonifico e opzioni di fatturazione.',
    moderation: 'Pubblicazione schede, recensioni e segnalazioni.',
    directory: 'Limiti categorie e parametri di ricerca.',
    sites: 'Domini personalizzati, badge branding e FTP di piattaforma.',
    uploads: 'Dimensione e formati media ammessi.',
    security: '2FA admin, password e sessioni.',
    gdpr: 'Banner cookie, pagine legali e retention.',
  };
  private readonly prefixMeta: Record<string, { label: string; icon: string; help?: string }> = {
    site: { label: 'Piattaforma', icon: 'settings' },
    auth: { label: 'Accesso', icon: 'key-round' },
    topbar: { label: 'Topbar', icon: 'panel-top' },
    admin: { label: 'Backoffice', icon: 'list-checks' },
    navbar: { label: 'Navbar', icon: 'panel-top' },
    company: { label: 'Anagrafica', icon: 'building-2' },
    brand: { label: 'Brand', icon: 'palette' },
    social: { label: 'Profili', icon: 'share-2' },
    seo: { label: 'SEO', icon: 'search' },
    tracking: { label: 'Tracking', icon: 'chart-bar' },
    google: { label: 'Google', icon: 'map' },
    recaptcha: { label: 'reCAPTCHA', icon: 'shield' },
    mail: { label: 'SMTP', icon: 'mail' },
    notify: { label: 'Eventi e canali', icon: 'bell' },
    telegram: { label: 'Bot Telegram', icon: 'send' },
    whatsapp: { label: 'WhatsApp', icon: 'message-circle' },
    newsletter: { label: 'Provider', icon: 'mails' },
    mailchimp: { label: 'Mailchimp', icon: 'mails' },
    getresponse: { label: 'GetResponse', icon: 'mails' },
    openai: { label: 'OpenAI', icon: 'sparkles' },
    payments: { label: 'Pagamenti', icon: 'credit-card' },
    stripe: { label: 'Stripe', icon: 'credit-card' },
    paypal: { label: 'PayPal', icon: 'wallet' },
    billing: { label: 'Fatturazione', icon: 'receipt' },
    moderation: { label: 'Schede', icon: 'shield-check' },
    reviews: { label: 'Recensioni', icon: 'star' },
    reports: { label: 'Segnalazioni', icon: 'flag' },
    listing: { label: 'Schede directory', icon: 'folder-kanban' },
    search: { label: 'Ricerca', icon: 'search' },
    sites: { label: 'Siti', icon: 'globe' },
    domains: { label: 'Domini', icon: 'link' },
    uploads: { label: 'Upload', icon: 'image' },
    security: { label: 'Sicurezza', icon: 'lock' },
    gdpr: { label: 'Privacy e cookie', icon: 'cookie' },
  };

  get crumbs(): { label: string; link?: string | any[] }[] {
    const section = this.sectionLabel(this.tab);
    const items: { label: string; link?: string | any[] }[] = [
      { label: 'Admin', link: '/admin' },
      { label: 'Impostazioni', link: section && this.tab !== 'panoramica' ? ['/admin/impostazioni'] : undefined },
    ];
    if (section && this.tab !== 'panoramica') {
      items.push({ label: section });
    }
    return items;
  }

  get quickLinks(): { key: string; label: string; icon: string }[] {
    const prefer = ['general', 'branding', 'payments', 'mail', 'security', 'seo'];
    return prefer
      .map(k => this.groups.find(g => g.key === k))
      .filter((g): g is SGroup => !!g)
      .map(g => ({ key: g.key, label: g.label, icon: g.icon || 'settings' }));
  }

  get navEmpty(): boolean {
    const hasItems = this.navCats.some(c => c.items.length > 0);
    const showPanoramica = this.canSettings && this.matchesNav('panoramica');
    return !hasItems && !showPanoramica;
  }

  trackNavCat(_: number, cat: NavCat) { return cat.id; }
  trackNavItem(_: number, it: NavCat['items'][number]) { return it.key; }

  rebuildNavCats() {
    const known = new Set(this.navCatDefs.flatMap(c => c.keys));
    const cats: NavCat[] = this.navCatDefs.map(def => ({
      id: def.id,
      label: def.label,
      items: def.keys
        .map(k => this.groups.find(g => g.key === k))
        .filter((g): g is SGroup => !!g && this.matchesGroup(g))
        .map(g => ({ key: g.key, label: g.label, icon: g.icon || 'settings', kind: 'group' as const })),
    }));

    const extras = this.groups
      .filter(g => !known.has(g.key) && this.matchesGroup(g))
      .map(g => ({ key: g.key, label: g.label, icon: g.icon || 'settings', kind: 'group' as const }));
    if (extras.length) {
      cats.push({ id: 'other', label: 'Altro', items: extras });
    }

    const systemItems: NavCat['items'] = [];
    if (this.canRoles && this.matchesNav('ruoli')) {
      systemItems.push({ key: 'ruoli', label: 'Ruoli e permessi', icon: 'shield', kind: 'extra' });
    }
    if (this.env && this.matchesNav('ambiente')) {
      systemItems.push({ key: 'ambiente', label: 'Ambiente server', icon: 'hard-drive', kind: 'extra' });
    }
    cats.push({ id: 'system', label: 'Sistema', items: systemItems });
    this.navCats = cats;
  }

  private sectionLabel(key: string): string {
    if (key === 'panoramica') { return 'Panoramica'; }
    if (key === 'ruoli') { return 'Ruoli e permessi'; }
    if (key === 'ambiente') { return 'Ambiente server'; }
    return this.groups.find(g => g.key === key)?.label || key;
  }

  get partnerItems(): any[] {
    return Array.isArray(this.model['partners.items']) ? this.model['partners.items'] : (this.model['partners.items'] = []);
  }

  addPartner(group: string) {
    if (this.partnerItems.length >= 24) { return; }
    this.partnerItems.push({ name: '', url: '', logo: '' });
    this.touch(group);
  }

  removePartner(index: number, group: string) {
    this.partnerItems.splice(index, 1);
    this.touch(group);
  }

  uploadPartner(index: number, ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0]; input.value = '';
    if (!file || !this.partnerItems[index]) { return; }
    const fd = new FormData(); fd.append('file', file);
    this.busy = true;
    this.api.upload<any>('/admin/settings/partner-media', fd).subscribe({
      next: r => { this.busy = false; this.partnerItems[index].logo = r.url; this.touch('partners'); this.toast.ok('Logo partner caricato'); },
      error: e => { this.busy = false; this.toast.error(apiError(e)); },
    });
  }

  isStudio(key: string): boolean { return (this.studioKeys as readonly string[]).includes(key); }
  studioKind(key: string): 'seo' | 'google' | 'payments' | 'branding' | 'general' | 'social' | 'mail' {
    return key as 'seo' | 'google' | 'payments' | 'branding' | 'general' | 'social' | 'mail';
  }

  groupBlurb(g: SGroup): string {
    return this.groupBlurbs[g.key] || g.help || (g.fields.length + ' parametri configurabili');
  }

  private sectionsCache = new Map<string, { key: string; label: string; icon: string; help?: string; fields: SField[] }[]>();

  sectionsFor(g: SGroup): { key: string; label: string; icon: string; help?: string; fields: SField[] }[] {
    const cached = this.sectionsCache.get(g.key);
    if (cached) { return cached; }
    const buckets = new Map<string, SField[]>();
    g.fields.forEach(f => {
      if (f.type === 'json') { return; }
      const prefix = (f.key.split('.')[0] || g.key);
      if (!buckets.has(prefix)) { buckets.set(prefix, []); }
      buckets.get(prefix)!.push(f);
    });
    const sections: { key: string; label: string; icon: string; help?: string; fields: SField[] }[] = [];
    buckets.forEach((fields, key) => {
      const meta = this.prefixMeta[key] || { label: key, icon: g.icon || 'settings' };
      for (let i = 0; i < fields.length; i += 8) {
        const chunk = fields.slice(i, i + 8);
        const part = i === 0 ? '' : ` (${Math.floor(i / 8) + 1})`;
        sections.push({
          key: key + part,
          label: meta.label + part,
          icon: meta.icon,
          help: i === 0 ? meta.help : undefined,
          fields: chunk,
        });
      }
    });
    if (sections.length === 1 && !this.prefixMeta[sections[0].key]) {
      sections[0].label = g.label;
      sections[0].icon = g.icon || 'settings';
      sections[0].help = g.help;
    }
    this.sectionsCache.set(g.key, sections);
    return sections;
  }

  matchesNav(label: string): boolean {
    const q = this.navQ.trim().toLowerCase();
    return !q || label.toLowerCase().includes(q);
  }

  private matchesGroup(g: SGroup): boolean {
    const q = this.navQ.trim().toLowerCase();
    if (!q) { return true; }
    return g.label.toLowerCase().includes(q)
      || (g.help || '').toLowerCase().includes(q)
      || g.fields.some(f => f.label.toLowerCase().includes(q) || f.key.toLowerCase().includes(q));
  }

  private fieldByKey(key: string): SField | undefined {
    for (const g of this.groups) {
      const f = g.fields.find(x => x.key === key);
      if (f) { return f; }
    }
    return undefined;
  }

  private secretSet(...keys: string[]): { set: number; total: number } {
    let set = 0;
    keys.forEach(k => { if (this.fieldByKey(k)?.is_set) { set++; } });
    return { set, total: keys.length };
  }

  private rebuildHealth() {
    type Def = { key: string; label: string; group: string; channel: string | null; secrets: string[]; extraOk?: () => boolean; detail: (s: { set: number; total: number }) => string };
    const defs: Def[] = [
      { key: 'mail', label: 'Email / SMTP', group: 'mail', channel: 'mail', secrets: ['mail.password'],
        extraOk: () => !!(this.model['mail.host'] || this.fieldByKey('mail.host')?.value),
        detail: s => s.set ? 'Credenziali presenti' : 'Configura host e password SMTP' },
      { key: 'stripe', label: 'Stripe', group: 'payments', channel: 'stripe', secrets: ['stripe.secret_key', 'stripe.webhook_secret'],
        detail: s => s.set === s.total ? 'Chiavi e webhook impostati' : s.set ? 'Configurazione incompleta' : 'Aggiungi le chiavi Stripe' },
      { key: 'openai', label: 'OpenAI / AI', group: 'ai', channel: 'openai', secrets: ['openai.api_key'],
        detail: s => s.set ? 'API key impostata' : 'Nessuna chiave AI' },
      { key: 'telegram', label: 'Telegram', group: 'telegram', channel: 'telegram', secrets: ['telegram.bot_token'],
        detail: s => s.set ? 'Bot token impostato' : 'Bot non configurato' },
      { key: 'whatsapp', label: 'WhatsApp', group: 'whatsapp', channel: 'whatsapp', secrets: ['whatsapp.api_token'],
        detail: s => s.set ? 'Token impostato' : 'Canale non configurato' },
      { key: 'newsletter', label: 'Newsletter', group: 'newsletter', channel: 'newsletter', secrets: ['mailchimp.api_key', 'getresponse.api_key'],
        detail: s => s.set ? 'Provider collegato' : 'Provider non configurato' },
    ];
    this.healthCards = defs
      .filter(d => this.groups.some(g => g.key === d.group) || d.secrets.some(k => !!this.fieldByKey(k)))
      .map(d => {
        const s = this.secretSet(...d.secrets);
        let status: HealthCard['status'] = 'idle';
        const ready = d.key === 'newsletter'
          ? s.set > 0
          : (s.set === s.total && s.total > 0 && (!d.extraOk || d.extraOk()));
        if (ready) { status = 'ok'; }
        else if (s.set > 0) { status = 'warn'; }
        const last = this.healthLast[d.key];
        if (last && status !== 'idle') { status = last.ok ? 'ok' : 'err'; }
        return {
          key: d.key, label: d.label, group: d.group, channel: d.channel,
          status, detail: d.detail(s),
          last: last?.message, lastOk: last?.ok,
        };
      });
  }

  ngOnInit() {
    if (!this.site.isBrowser) { return; }
    const initialSezione = this.route.snapshot.queryParamMap.get('sezione');
    if (this.canSettings) {
      this.api.get<any>('/admin/settings').subscribe({
        next: d => {
          this.apply(d);
          this.settingsReady = true;
          setTimeout(() => this.applySezione(this.currentSezione() || initialSezione || 'panoramica'), 0);
        },
        error: e => this.loadError = apiError(e),
      });
      this.api.page<any>('/admin/cms-pages', { per_page: 200 }).subscribe({ next: r => this.cmsPages = r.items, error: () => this.cmsPages = null });
    } else if (this.canRoles) { this.select('ruoli', false); }
    if (this.canRoles) { this.loadRoles(); }
    this.qpSub = this.route.queryParamMap.subscribe(q => {
      if (this.syncingUrl) { return; }
      if (!this.settingsReady && this.canSettings) { return; }
      this.applySezione(q.get('sezione') || (this.canSettings ? 'panoramica' : 'ruoli'));
    });
  }

  ngOnDestroy() { this.qpSub?.unsubscribe(); }

  private currentSezione(): string | null {
    const fromRoute = this.route.snapshot.queryParamMap.get('sezione');
    if (fromRoute) { return fromRoute; }
    try {
      const q = this.router.parseUrl(this.router.url).queryParams['sezione'];
      return q ? String(q) : null;
    } catch {
      return null;
    }
  }

  private applySezione(wanted: string | null) {
    const key = (wanted || '').trim() || (this.canSettings ? 'panoramica' : 'ruoli');
    if (key === 'panoramica' || key === 'ruoli' || key === 'ambiente') {
      this.tab = key;
      this.active = null;
      this.testResult = null;
      return;
    }
    if (!this.groups.length) { return; }
    const group = this.groups.find(g => g.key === key);
    if (group) {
      this.tab = key;
      this.testResult = null;
      this.active = group;
    } else if (this.canSettings) {
      this.tab = 'panoramica';
      this.active = null;
    }
  }

  private apply(d: any) {
    this.groups = d.groups; this.env = d.environment;
    this.sectionsCache.clear();
    const labels: Record<string, string> = { app_env: 'Ambiente', app_url: 'URL API', frontend_url: 'URL portale', sites_base_domain: 'Dominio base siti', portal_hosts: 'Host del portale', queue: 'Coda', cache: 'Cache' };
    this.envRows = Object.keys(labels).map(k => ({ label: labels[k], value: this.env?.[k] }));
    const db = this.env?.database || {};
    this.dbForm = {
      host: db.host || 'localhost',
      port: +(db.port || 3306) || 3306,
      database: db.database || '',
      username: db.username || '',
      password: '',
      password_set: !!db.password_set,
    };
    this.groups.forEach(g => this.resetModel(g));
    this.clear.clear();
    if (this.active) { this.active = this.groups.find(g => g.key === this.active!.key) || null; }
    const nameField = this.groups.flatMap(g => g.fields).find(f => f.key === 'site.name');
    if (nameField?.value) { this.siteName = String(nameField.value); }
    const fields = this.groups.flatMap(g => g.fields);
    const seoOg = fields.find(f => f.key === 'seo.og_image');
    const brandOg = fields.find(f => f.key === 'brand.og_image');
    this.ogImageUrl = seoOg?.url || brandOg?.url || null;
    this.rebuildHealth();
    this.rebuildNavCats();
  }

  private dbPayload() {
    const body: any = {
      host: this.dbForm.host,
      port: +this.dbForm.port || 3306,
      database: this.dbForm.database,
      username: this.dbForm.username,
    };
    if (this.dbForm.password) { body.password = this.dbForm.password; }
    return body;
  }

  testDatabase() {
    this.dbBusy = true; this.dbMsg = '';
    this.api.post<{ message: string }>('/admin/settings/database/test', this.dbPayload()).subscribe({
      next: r => { this.dbBusy = false; this.dbMsgOk = true; this.dbMsg = r.message; this.toast.ok(r.message); },
      error: e => { this.dbBusy = false; this.dbMsgOk = false; this.dbMsg = apiError(e); this.toast.error(this.dbMsg); },
    });
  }

  saveDatabase() {
    this.dbBusy = true; this.dbMsg = '';
    this.api.put<any>('/admin/settings/database', this.dbPayload()).subscribe({
      next: r => {
        this.dbBusy = false; this.dbMsgOk = true;
        this.dbMsg = r.message || 'Salvato';
        this.dbForm.password = '';
        this.dbForm.password_set = !!r.password_set;
        this.dbForm.host = r.host || this.dbForm.host;
        this.dbForm.port = +(r.port || this.dbForm.port) || 3306;
        this.dbForm.database = r.database || this.dbForm.database;
        this.dbForm.username = r.username || this.dbForm.username;
        this.toast.ok(this.dbMsg);
      },
      error: e => { this.dbBusy = false; this.dbMsgOk = false; this.dbMsg = apiError(e); this.toast.error(this.dbMsg); },
    });
  }

  private toModel(f: SField): any {
    if (f.type === 'secret') { return ''; }
    if (f.type === 'list') { return (f.value || []).join('\n'); }
    if (f.type === 'json') { return f.value ?? null; }
    if (f.type === 'multiselect') { return [...(f.value || [])]; }
    if (f.type === 'select' && f.value !== null && f.value !== undefined) { return String(f.value); }
    return f.value;
  }

  private resetModel(g: SGroup) {
    g.fields.forEach(f => { this.model[f.key] = this.toModel(f); this.original[f.key] = JSON.stringify(this.model[f.key] ?? null); });
    g.fields.forEach(f => { delete this.err[f.key]; this.clear.delete(f.key); });
    this.dirty[g.key] = false;
  }

  select(key: string, nav = true) {
    this.applySezione(key);
    if (nav) { this.syncSezioneUrl(key === 'panoramica' ? null : key); }
  }

  private syncSezioneUrl(key: string | null) {
    const current = this.route.snapshot.queryParamMap.get('sezione');
    const next = key || null;
    if ((current || null) === next) { return; }
    this.syncingUrl = true;
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: next ? { sezione: next } : {},
      replaceUrl: true,
    }).finally(() => {
      // Lascia emettere eventuale queryParamMap prima di riabilitare.
      setTimeout(() => { this.syncingUrl = false; }, 0);
    });
  }

  testLabel(t: string) { return TEST_LABEL[t] || 'Prova'; }

  ph(f: SField): string {
    if (f.type === 'list') { return 'Un valore per riga'; }
    if (f.type === 'color') { return '#4F46E5'; }
    if (f.type === 'email') {
      const h = (f.help || '').trim();
      return h && h.length <= 72 ? h : 'es. info@bizweek.it';
    }
    if (f.type === 'url') {
      const h = (f.help || '').trim();
      return h && h.length <= 72 ? h : 'https://...';
    }
    const help = (f.help || '').trim();
    if (help && help.length <= 72) { return help; }
    const leaf = (f.key || '').split('.').pop() || f.key;
    const label = (f.label || leaf || '').trim();
    if (f.type === 'text') { return label ? ('Inserisci ' + label.toLowerCase()) : 'Testo libero'; }
    return label ? ('es. ' + label) : ('es. ' + leaf);
  }

  touch(group: string) {
    const g = this.groups.find(x => x.key === group)!;
    this.dirty[group] = g.fields.some(f => this.clear.has(f.key) || JSON.stringify(this.model[f.key] ?? null) !== this.original[f.key]);
  }
  toggleMulti(group: string, key: string, v: string) {
    const cur: string[] = this.model[key] || [];
    this.model[key] = cur.includes(v) ? cur.filter(x => x !== v) : [...cur, v];
    this.touch(group);
  }
  toggleClear(group: string, key: string) { if (this.clear.has(key)) { this.clear.delete(key); } else { this.clear.add(key); this.model[key] = ''; } this.touch(group); }

  private outValue(f: SField): any {
    const v = this.model[f.key];
    if (f.type === 'list') { return String(v || '').split('\n').map(x => x.trim()).filter(Boolean); }
    if ((f.type === 'int' || f.type === 'number') && (v === '' || v === null || v === undefined)) { return null; }
    if (typeof v === 'string' && v.trim() === '' && f.type !== 'secret') { return null; }
    // Chiavi gateway: normalizza copia-incolla da Dashboard / .env (spazi, zero-width, virgolette, KEY=value).
    if (typeof v === 'string' && /^(stripe|paypal|nexi)\./.test(f.key)) {
      let clean = v.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
      const env = clean.match(/^[A-Z0-9_.]+=\s*(.+)$/i);
      if (env) { clean = env[1].trim(); }
      clean = clean.replace(/^[\s"'`“”‘’]+|[\s"'`“”‘’]+$/g, '').replace(/\s+/g, '');
      return clean || null;
    }
    return v;
  }

  reset(g: SGroup) { this.resetModel(g); }

  save(g: SGroup) {
    const values: Record<string, any> = {}; const clear: string[] = [];
    g.fields.forEach(f => {
      if (this.clear.has(f.key)) { clear.push(f.key); return; }
      if (f.type === 'image') { return; }
      if (JSON.stringify(this.model[f.key] ?? null) === this.original[f.key]) { return; }
      if (f.type === 'secret' && !this.model[f.key]) { return; }
      values[f.key] = this.outValue(f);
    });
    if (!Object.keys(values).length && !clear.length) { this.toast.ok('Nessuna modifica da salvare'); return; }
    this.busy = true; g.fields.forEach(f => delete this.err[f.key]);
    this.api.put<any>('/admin/settings', { values, clear }).subscribe({
      next: d => { this.busy = false; this.apply(d); this.site.reload(); this.toast.ok(`${g.label}: impostazioni salvate`); },
      error: e => { this.busy = false; this.err = { ...this.err, ...fieldErrors(e) }; this.toast.error(apiError(e)); },
    });
  }

  upload(f: SField, ev: Event) {
    const input = ev.target as HTMLInputElement; const file = input.files?.[0]; input.value = '';
    if (!file) { return; }
    const fd = new FormData(); fd.append('key', f.key); fd.append('file', file);
    this.busy = true;
    this.api.upload<any>('/admin/settings/media', fd).subscribe({
      next: r => { this.busy = false; f.value = r.value; f.url = r.url; this.site.reload(); this.toast.ok(f.label + ' aggiornato'); },
      error: e => { this.busy = false; this.err[f.key] = fieldErrors(e)['file'] || apiError(e); this.toast.error(apiError(e)); },
    });
  }

  async removeImage(g: SGroup, f: SField) {
    const ok = await this.confirm.confirm({
      title: 'Rimuovere file?',
      text: 'Rimuovere ' + f.label.toLowerCase() + '?',
      confirmText: 'Elimina',
      danger: true,
    });
    if (!ok) { return; }
    this.api.put<any>('/admin/settings', { values: { [f.key]: null } }).subscribe({
      next: d => { this.apply(d); this.site.reload(); this.toast.ok(f.label + ' rimosso'); },
      error: e => this.toast.error(apiError(e)),
    });
  }

  test(g: SGroup) {
    this.testing = true; this.testResult = null;
    this.api.post<any>('/admin/settings/test/' + g.test).subscribe({
      next: r => { this.testing = false; this.testResult = { group: g.key, ok: true, message: r.message }; this.healthLast[g.test!] = { ok: true, message: r.message }; this.rebuildHealth(); },
      error: e => { this.testing = false; this.testResult = { group: g.key, ok: false, message: apiError(e) }; if (g.test) { this.healthLast[g.test] = { ok: false, message: apiError(e) }; this.rebuildHealth(); } },
    });
  }

  testChannel(h: HealthCard) {
    if (!h.channel) { return; }
    this.testing = true;
    this.api.post<any>('/admin/settings/test/' + h.channel).subscribe({
      next: r => { this.testing = false; this.healthLast[h.key] = { ok: true, message: r.message || 'OK' }; this.rebuildHealth(); this.toast.ok(h.label + ': ' + (r.message || 'OK')); },
      error: e => { this.testing = false; this.healthLast[h.key] = { ok: false, message: apiError(e) }; this.rebuildHealth(); this.toast.error(h.label + ': ' + apiError(e)); },
    });
  }

  runAllHealth() {
    const runnable = this.healthCards.filter(h => h.channel && h.status !== 'idle');
    if (!runnable.length) { this.toast.error('Nessuna integrazione pronta da testare'); return; }
    this.testing = true;
    let left = runnable.length;
    runnable.forEach(h => {
      this.api.post<any>('/admin/settings/test/' + h.channel).subscribe({
        next: r => { this.healthLast[h.key] = { ok: true, message: r.message || 'OK' }; if (--left <= 0) { this.testing = false; this.rebuildHealth(); this.toast.ok('Test integrazioni completati'); } else { this.rebuildHealth(); } },
        error: e => { this.healthLast[h.key] = { ok: false, message: apiError(e) }; if (--left <= 0) { this.testing = false; this.rebuildHealth(); this.toast.error('Alcuni test sono falliti'); } else { this.rebuildHealth(); } },
      });
    });
  }

  roleIcon(name: string): string {
    return ({ admin: 'shield', editor: 'pencil', user: 'user', customer: 'users' } as Record<string, string>)[name] || 'shield';
  }
  roleBlurb(name: string): string {
    return ({
      admin: 'Accesso completo a tutte le voci; gestisce ruoli e accessi degli editor',
      editor: 'Tutte le voci del backoffice, limitabili dall\'admin (Accessi editor)',
      user: 'Titolare: dashboard, statistiche, messaggi, ordini, prenotazioni e coupon della propria attivita',
      customer: 'Cliente: schede seguite, aggiornamenti, ordini e messaggi nell\'area riservata',
    } as Record<string, string>)[name] || '';
  }
  loadRoles() {
    forkJoin([this.api.get<any[]>('/admin/roles'), this.api.get<any[]>('/admin/permissions')]).subscribe({
      next: ([roles, perms]) => {
        const rows: RoleRow[] = roles
          .filter(r => r.name !== 'super_admin')
          .map(r => ({ ...r, set: new Set<string>(r.permissions), dirty: false }));
        this.featuredRoles = this.featuredOrder
          .map(n => rows.find(r => r.name === n && r.scope === 'platform'))
          .filter((r): r is RoleRow => !!r);
        this.scopes = [{ key: 'platform', label: 'Ruoli di backoffice (piattaforma)' }, { key: 'business', label: 'Ruoli attivita\'' }].map(sc => {
          const ps = perms.filter(p => p.scope === sc.key); const groups: Record<string, any[]> = {};
          ps.forEach(p => (groups[p.group_name || 'altro'] ||= []).push(p));
          const ordered = rows.filter(r => r.scope === sc.key).sort((a, b) => {
            if (sc.key !== 'platform') { return a.id - b.id; }
            const ia = this.featuredOrder.indexOf(a.name);
            const ib = this.featuredOrder.indexOf(b.name);
            const ra = ia === -1 ? 100 + a.id : ia;
            const rb = ib === -1 ? 100 + b.id : ib;
            return ra - rb;
          });
          return { ...sc, roles: ordered, perms: Object.keys(groups).map(k => ({ group: k, items: groups[k] })) };
        }).filter(sc => sc.roles.length);
      },
      error: e => this.toast.error(apiError(e)),
    });
  }
  togglePerm(r: RoleRow, p: string) { if (r.set.has(p)) { r.set.delete(p); } else { r.set.add(p); } r.dirty = true; }
  saveRole(r: RoleRow) {
    this.busy = true;
    this.api.put<any[]>('/admin/roles/' + r.id, { permissions: [...r.set] }).subscribe({
      next: () => { this.busy = false; r.dirty = false; this.toast.ok(`Permessi di "${r.label}" salvati`); },
      error: e => { this.busy = false; this.toast.error(apiError(e)); },
    });
  }
  createRole() {
    this.busy = true; this.roleErr = {};
    this.api.post<any[]>('/admin/roles', { label: this.newRole.label, description: this.newRole.description || null, permissions: [] }).subscribe({
      next: () => { this.busy = false; this.toast.ok('Ruolo creato: assegna i permessi e salva'); this.newRole = { label: '', description: '' }; this.loadRoles(); },
      error: e => { this.busy = false; this.roleErr = fieldErrors(e); this.toast.error(apiError(e)); },
    });
  }
  async deleteRole(r: RoleRow) {
    const ok = await this.confirm.confirm({
      title: 'Eliminare ruolo?',
      text: `Eliminare il ruolo "${r.label}"?`,
      confirmText: 'Elimina',
      danger: true,
    });
    if (!ok) { return; }
    this.api.delete('/admin/roles/' + r.id).subscribe({ next: () => { this.toast.ok('Ruolo eliminato'); this.loadRoles(); }, error: e => this.toast.error(apiError(e)) });
  }
}
