import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError } from '../../core/api.service';
import { SeoService } from '../../core/seo.service';
import { AuthService } from '../../core/auth.service';
import { FollowStatusService } from '../../core/follow-status.service';
import { RecaptchaService } from '../../core/recaptcha.service';
import { SiteSettings } from '../../core/site-settings.service';
import { ToastService } from '../../core/toast.service';
import { SocialIconComponent } from '../../shared/social-icon.component';

const DAYS = ['', 'Lunedi\'', 'Martedi\'', 'Mercoledi\'', 'Giovedi\'', 'Venerdi\'', 'Sabato', 'Domenica'];
type TabKey = 'profilo' | 'gallery' | 'servizi' | 'recensioni' | 'prenota' | 'contatti';

@Component({
  selector: 'ins-business', standalone: true, imports: [...COMMON, ...SHARED, FormsModule, SocialIconComponent],
  styles: [`
    .bd {
      background:
        radial-gradient(ellipse 55% 40% at 95% 0%, rgba(255,106,61,.08), transparent 55%),
        #F8FAFC;
      padding-bottom: 3.5rem; min-height: 70vh;
    }
    .bd-cover {
      position: relative; height: clamp(220px, 32vw, 360px);
      border-radius: 0 0 1.75rem 1.75rem; overflow: hidden;
      background: linear-gradient(145deg, #0F172A 0%, #1E1B4B 48%, #312E81 100%) center/cover no-repeat;
    }
    .bd-cover img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .bd-cover-shade {
      position: absolute; inset: 0;
      background: linear-gradient(180deg, rgba(15,23,42,.18), rgba(15,23,42,.72));
    }
    .bd-wrap { width: min(1140px, calc(100% - 2rem)); margin: -4.25rem auto 0; position: relative; z-index: 3; }
    .panel {
      background: #fff; border: 1px solid #E2E8F0; border-radius: 1.25rem;
      padding: 1.35rem 1.4rem; margin-bottom: 1rem;
      box-shadow: 0 16px 40px rgba(15,23,42,.08);
    }
    .panel h2 {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-size: 1.08rem; font-weight: 800; letter-spacing: -.015em;
      margin: 0 0 1rem; color: var(--brand-night, #0E1A33);
      display: flex; align-items: center; gap: .45rem;
    }
    .identity { display: flex; gap: 1rem; align-items: flex-start; flex-wrap: wrap; }
    .logo {
      width: 96px; height: 96px; border-radius: 1.15rem; object-fit: cover;
      border: 3px solid #fff; background: #fff; box-shadow: 0 10px 28px rgba(15,23,42,.14);
      flex-shrink: 0;
    }
    .logo-fallback {
      width: 96px; height: 96px; border-radius: 1.15rem; border: 1px solid #E2E8F0;
      background: #F8FAFC; color: var(--brand-primary, #2D46E6);
      display: grid; place-items: center; flex-shrink: 0; font-weight: 800; font-size: 1.35rem;
    }
    .badges { display: flex; flex-wrap: wrap; gap: .45rem; margin-bottom: .55rem; }
    .badge-pill {
      display: inline-flex; align-items: center; gap: .3rem;
      border-radius: 999px; padding: .28rem .7rem; font-size: .78rem; font-weight: 700;
      text-decoration: none; border: 1px solid #E2E8F0; background: #F8FAFC; color: #334155;
    }
    .badge-pill.primary { background: rgba(45,70,230,.1); color: var(--brand-primary, #2D46E6); border-color: transparent; }
    .title {
      font-family: 'Plus Jakarta Sans', Inter, sans-serif;
      font-size: clamp(1.45rem, 2.6vw, 2rem); font-weight: 800; letter-spacing: -.02em;
      margin: 0 0 .35rem; line-height: 1.15;
      display: flex; align-items: center; gap: .45rem; flex-wrap: wrap;
      color: var(--brand-night, #0E1A33);
    }
    .short { color: #64748B; margin: 0; line-height: 1.5; text-align: justify; text-justify: inter-word; }
    .actions {
      display: flex; flex-wrap: wrap; align-items: center; gap: .5rem;
      margin-top: 1rem; padding-top: 1rem; border-top: 1px solid #F1F5F9;
    }
    .actions .btn {
      border-radius: .8rem; font-weight: 650; font-size: .875rem;
      display: inline-flex; align-items: center; gap: .35rem;
      padding: .5rem .95rem;
    }
    .actions-views {
      margin-left: auto;
      color: #64748B;
      font-size: .875rem;
      display: inline-flex; align-items: center; gap: .35rem;
      white-space: nowrap;
    }
    .tabs-bar {
      position: sticky; top: 76px; z-index: 40;
      background: rgba(248,250,252,.94); backdrop-filter: blur(10px);
      border-bottom: 1px solid #E2E8F0; margin: 0 0 1rem;
    }
    .tabs {
      width: min(1140px, calc(100% - 2rem)); margin: 0 auto;
      display: flex; gap: .2rem; overflow-x: auto; padding: .45rem 0;
      scrollbar-width: none;
    }
    .tabs::-webkit-scrollbar { display: none; }
    .tab {
      appearance: none; border: 0; background: transparent; cursor: pointer;
      display: inline-flex; align-items: center; gap: .35rem; white-space: nowrap;
      padding: .6rem .9rem; border-radius: .85rem;
      font-weight: 800; font-size: .86rem; color: #64748B;
    }
    .tab:hover { background: #fff; color: var(--brand-night, #0E1A33); }
    .tab.active {
      background: #fff; color: var(--brand-primary, #2D46E6);
      border: 1px solid #E2E8F0; box-shadow: 0 6px 16px rgba(15,23,42,.07);
    }
    .body { width: min(1140px, calc(100% - 2rem)); margin: 0 auto; }
    .pane { display: none; }
    .pane.active { display: block; }
    .prose { white-space: pre-line; color: #334155; line-height: 1.65; margin: 0; text-align: justify; text-justify: inter-word; hyphens: auto; }
    .gal {
      display: grid; gap: .65rem;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    @media (min-width: 768px) { .gal { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
    .gal button {
      appearance: none; border: 0; padding: 0; border-radius: 1rem; overflow: hidden;
      aspect-ratio: 4/3; background: #E2E8F0; cursor: zoom-in;
      box-shadow: 0 8px 20px rgba(15,23,42,.08);
    }
    .gal img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform .25s ease; }
    .gal button:hover img { transform: scale(1.04); }
    .hero-shot {
      border-radius: 1.1rem; overflow: hidden; margin-bottom: 1rem;
      aspect-ratio: 16/9; background: #E2E8F0;
      box-shadow: 0 12px 28px rgba(15,23,42,.1);
    }
    .hero-shot img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .svc {
      display: flex; justify-content: space-between; gap: 1rem;
      padding: .8rem 0; border-bottom: 1px solid #F1F5F9;
    }
    .svc:last-child { border-bottom: 0; }
    .hours-row {
      display: flex; justify-content: space-between; gap: 1rem;
      font-size: .9rem; padding: .4rem 0; border-bottom: 1px solid #F1F5F9;
    }
    .hours-row.today { font-weight: 800; color: var(--brand-primary, #2D46E6); }
    .contact-row {
      display: flex; gap: .6rem; align-items: flex-start;
      padding: .45rem 0; font-size: .92rem;
    }
    .contact-row lucide-icon { color: var(--brand-primary, #2D46E6); flex-shrink: 0; margin-top: .15rem; }
    .contact-row a { word-break: break-all; }
    .biz-soc {
      display: flex; flex-wrap: wrap; gap: .55rem;
    }
    .biz-soc a {
      width: 42px; height: 42px; border-radius: 12px;
      display: grid; place-items: center;
      background: #F8FAFC; border: 1px solid #E2E8F0;
      color: #334155; text-decoration: none;
      transition: transform .15s ease, background .15s ease, color .15s ease, border-color .15s ease;
    }
    .biz-soc a:hover {
      background: var(--brand-accent, #FF6A3D);
      border-color: transparent; color: #fff;
      transform: translateY(-2px);
    }
    .owner-cta-wrap { padding: 0; overflow: hidden; border: 0; box-shadow: none; background: transparent; }
    .owner-cta {
      padding: 1.1rem 1.15rem; border-radius: 1.15rem; color: #fff;
      background: linear-gradient(125deg, #4F46E5 0%, #2D46E6 45%, #EA580C 100%);
      box-shadow: 0 14px 32px rgba(45,70,230,.22);
    }
    .owner-cta .btn { font-weight: 650; font-size: .875rem; }
    .side-map { border-radius: .9rem; overflow: hidden; background: #E2E8F0; }
    .side-map iframe { border: 0; width: 100%; height: 100%; }
    .lb {
      position: fixed; inset: 0; background: rgba(0,0,0,.88); z-index: 2000;
      display: grid; place-items: center; padding: 1rem;
    }
    .lb img { max-width: 92vw; max-height: 88vh; border-radius: .75rem; }
    .side-sticky { position: sticky; top: 7.5rem; }
    .form-label { font-size: .8rem; font-weight: 700; color: #64748B; }
    .form-control, .form-select { border-radius: .85rem; }
    .badge-soft {
      display: inline-flex; align-items: center; gap: .25rem;
      background: #F1F5F9; color: #334155; border-radius: 999px;
      padding: .35rem .7rem; font-size: .78rem; font-weight: 700; text-decoration: none;
    }
    .bg-paper { background: #F8FAFC; }
    .bk-cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: .35rem; }
    .bk-cal-cell {
      min-height: 52px; border: 1px solid #E2E8F0; border-radius: .65rem; padding: .35rem;
      background: #fff; cursor: default; text-align: center;
    }
    .bk-cal-cell.muted { opacity: .4; }
    .bk-cal-cell.has-slots { cursor: pointer; border-color: #C7D2FE; background: #EEF2FF; }
    .bk-cal-cell.has-slots:hover { border-color: #6366F1; }
    .bk-cal-cell.selected { border-color: #4F46E5; box-shadow: 0 0 0 2px rgba(79,70,229,.25); background: #E0E7FF; }
    .bk-cal-cell .day { font-size: .82rem; font-weight: 700; color: #334155; }
    .bk-slot {
      border: 1px solid #E2E8F0; border-radius: .75rem; padding: .45rem .7rem;
      background: #fff; font-weight: 650; font-size: .85rem; cursor: pointer;
    }
    .bk-slot:hover { border-color: #6366F1; color: #4338CA; }
    .bk-slot.active { background: #4F46E5; border-color: #4F46E5; color: #fff; }
    .bk-success {
      border-radius: 1rem; padding: 1rem 1.1rem; background: #ECFDF5; border: 1px solid #A7F3D0; color: #065F46;
    }
    @media (max-width: 767.98px) {
      .tabs-bar { top: 64px; }
      .logo, .logo-fallback { width: 80px; height: 80px; }
      .bd-wrap { margin-top: -3.2rem; }
      .bd-cover { height: 200px; border-radius: 0 0 1.25rem 1.25rem; }
    }
  `],
  template: `
  <ins-spinner *ngIf="!b && !notFound"></ins-spinner>
  <div class="container py-5" *ngIf="notFound">
    <ins-empty icon="store" title="Attivita' non trovata" text="La scheda potrebbe essere stata rimossa o non ancora pubblicata.">
      <a routerLink="/attivita" class="btn btn-primary mt-3">Torna alle attivita'</a>
    </ins-empty>
  </div>

  <div class="bd" *ngIf="b">
    <div class="bd-cover" [style.background-image]="coverSrc ? 'url(' + coverSrc + ')' : null">
      <img *ngIf="coverSrc" [src]="coverSrc" [alt]="b.name" style="opacity:0;position:absolute;width:1px;height:1px">
      <div class="bd-cover-shade"></div>
    </div>

    <div class="bd-wrap">
      <div class="panel">
        <ins-breadcrumb [items]="crumbs"></ins-breadcrumb>
        <div class="identity mt-2">
          <img class="logo" *ngIf="logoSrc" [src]="logoSrc" [alt]="'Logo ' + b.name">
          <div class="logo-fallback" *ngIf="!logoSrc">{{ monogram || 'BW' }}</div>
          <div class="flex-grow-1 min-w-0">
            <div class="badges">
              <a class="badge-pill primary" *ngIf="b.primary_category" [routerLink]="['/categorie', b.primary_category.slug]">{{ b.primary_category.name }}</a>
              <span class="badge-pill" *ngIf="b.primary_location?.city"><lucide-icon name="map-pin" [size]="12"></lucide-icon> {{ b.primary_location.city }}<span *ngIf="b.primary_location.province"> ({{ b.primary_location.province }})</span></span>
              <span class="badge-pill" *ngIf="b.is_verified"><lucide-icon name="badge-check" [size]="12"></lucide-icon> Verificata</span>
            </div>
            <h1 class="title">
              {{ b.name }}
              <lucide-icon *ngIf="b.is_verified" name="badge-check" class="text-primary" [size]="22"></lucide-icon>
            </h1>
            <div class="mb-2 d-flex flex-wrap align-items-center gap-2" *ngIf="b.google_rating != null">
              <ins-stars [value]="b.google_rating"></ins-stars>
              <strong>{{ b.google_rating | number:'1.1-1' }}</strong>
              <span class="text-muted" *ngIf="b.google_reviews_count">({{ b.google_reviews_count }} recensioni)</span>
              <span class="badge-pill" style="background:rgba(66,133,244,.12);color:#4285F4">Google</span>
            </div>
            <p class="short" *ngIf="b.short_description">{{ b.short_description }}</p>
          </div>
        </div>

        <div class="actions">
          <a *ngIf="b.contacts?.phone" class="btn btn-primary" [href]="'tel:' + b.contacts.phone" (click)="track('phone_click')"><lucide-icon name="phone" [size]="16"></lucide-icon> Chiama</a>
          <a *ngIf="b.contacts?.whatsapp || b.contacts?.mobile" class="btn btn-success" [href]="'https://wa.me/' + digits(b.contacts.whatsapp || b.contacts.mobile)" target="_blank" rel="noopener" (click)="track('whatsapp_click')"><lucide-icon name="message-circle" [size]="16"></lucide-icon> WhatsApp</a>
          <a *ngIf="b.primary_location?.lat != null" class="btn btn-outline-secondary" target="_blank" rel="noopener" [href]="'https://www.google.com/maps/dir/?api=1&destination=' + b.primary_location.lat + ',' + b.primary_location.lng" (click)="track('directions_click')"><lucide-icon name="navigation" [size]="16"></lucide-icon> Indicazioni</a>
          <a *ngIf="websiteUrl" class="btn btn-outline-secondary" [href]="websiteUrl" target="_blank" rel="noopener" (click)="track('website_click')" title="Sito web"><lucide-icon name="globe" [size]="16"></lucide-icon></a>
          <button type="button" class="btn btn-outline-secondary" (click)="share()"><lucide-icon name="share-2" [size]="16"></lucide-icon></button>
          <ng-container *ngIf="auth.user$ | async as u">
            <button type="button" class="btn" [class.btn-primary]="!following" [class.btn-outline-primary]="following"
              *ngIf="canFollow" (click)="toggleFollow()" [disabled]="followBusy">
              <lucide-icon name="heart-handshake" [size]="16"></lucide-icon>
              {{ following ? 'Seguita' : 'Segui' }}
            </button>
          </ng-container>
          <a *ngIf="!(auth.user$ | async)" class="btn btn-outline-primary" routerLink="/accedi" [queryParams]="{ r: path }">
            <lucide-icon name="heart-handshake" [size]="16"></lucide-icon> Segui
          </a>
          <span class="actions-views" *ngIf="b.listing_views_total != null" title="Visite totali della scheda">
            <lucide-icon name="eye" [size]="14"></lucide-icon>
            <strong class="text-body">{{ b.listing_views_total | number }}</strong>
            <span>{{ b.listing_views_total === 1 ? 'visita' : 'visite' }}</span>
          </span>
        </div>
      </div>
    </div>

    <div class="tabs-bar">
      <div class="tabs" role="tablist">
        <button type="button" class="tab" *ngFor="let t of tabs" [class.active]="tab === t.key" (click)="setTab(t.key)">
          <lucide-icon [name]="t.icon" [size]="15"></lucide-icon> {{ t.label }}
        </button>
      </div>
    </div>

    <div class="body">
      <!-- Profilo -->
      <div class="pane" [class.active]="tab === 'profilo'">
        <div class="row g-4">
          <div class="col-lg-8">
            <div class="hero-shot" *ngIf="coverSrc" (click)="lightbox = coverSrc" style="cursor:zoom-in">
              <img [src]="coverSrc" [alt]="b.name">
            </div>
            <section class="panel">
              <h2><lucide-icon name="store" [size]="18"></lucide-icon> Chi siamo</h2>
              <p class="prose">{{ b.description || b.short_description || 'Nessuna descrizione disponibile.' }}</p>
            </section>
            <section class="panel" *ngIf="gallery.length">
              <div class="d-flex justify-content-between align-items-center mb-2">
                <h2 class="mb-0"><lucide-icon name="images" [size]="18"></lucide-icon> Foto</h2>
                <button type="button" class="btn btn-sm btn-link" (click)="setTab('gallery')">Vedi tutte</button>
              </div>
              <div class="gal">
                <button type="button" *ngFor="let g of gallery.slice(0,6)" (click)="lightbox = g.url">
                  <img [src]="g.url" [alt]="g.alt || b.name" loading="eager" decoding="async">
                </button>
              </div>
            </section>
            <section class="panel" *ngIf="b.attributes?.length">
              <h2><lucide-icon name="sparkles" [size]="18"></lucide-icon> Punti di forza</h2>
              <div class="d-flex flex-wrap gap-2">
                <span class="badge badge-soft" *ngFor="let a of b.attributes">{{ a.label }}{{ a.type !== 'boolean' ? ': ' + a.value : '' }}</span>
              </div>
            </section>
          </div>
          <aside class="col-lg-4">
            <div class="side-sticky">
              <ng-container *ngTemplateOutlet="sideContacts"></ng-container>
            </div>
          </aside>
        </div>
      </div>

      <!-- Gallery -->
      <div class="pane" [class.active]="tab === 'gallery'">
        <section class="panel">
          <h2><lucide-icon name="images" [size]="18"></lucide-icon> Gallery</h2>
          <div class="gal" *ngIf="gallery.length">
            <button type="button" *ngFor="let g of gallery" (click)="lightbox = g.url">
              <img [src]="g.url" [alt]="g.alt || b.name" loading="eager" decoding="async">
            </button>
          </div>
          <ins-empty *ngIf="!gallery.length" icon="images" title="Nessuna foto" text="Questa attivita' non ha ancora una gallery."></ins-empty>
        </section>
      </div>

      <!-- Servizi -->
      <div class="pane" [class.active]="tab === 'servizi'">
        <div class="row g-4">
          <div class="col-lg-8">
            <section class="panel">
              <h2><lucide-icon name="briefcase" [size]="18"></lucide-icon> Servizi</h2>
              <ng-container *ngIf="b.services?.length; else noSvc">
                <div class="svc" *ngFor="let s of b.services">
                  <div>
                    <div class="fw-bold">{{ s.name }}</div>
                    <div class="fs-7 text-muted" *ngIf="s.description">{{ s.description }}</div>
                  </div>
                  <div class="text-nowrap fw-bold" *ngIf="s.price_from !== null && s.price_from !== undefined">
                    {{ s.price_to ? 'da ' : '' }}{{ s.price_from | currency:'EUR':'symbol':'1.0-2':'it' }}
                  </div>
                </div>
              </ng-container>
              <ng-template #noSvc>
                <ins-empty icon="briefcase" title="Nessun servizio elencato" text="Contatta l'attivita' per dettagli."></ins-empty>
              </ng-template>
            </section>
            <section class="panel" *ngIf="b.products?.length">
              <h2><lucide-icon name="shopping-bag" [size]="18"></lucide-icon> Prodotti</h2>
              <div class="svc" *ngFor="let s of b.products">
                <div>
                  <div class="fw-bold">{{ s.name }}</div>
                  <div class="fs-7 text-muted" *ngIf="s.description">{{ s.description }}</div>
                </div>
                <div class="fw-bold" *ngIf="s.price !== null && s.price !== undefined">{{ s.price | currency:'EUR':'symbol':'1.0-2':'it' }}</div>
              </div>
            </section>
          </div>
          <aside class="col-lg-4"><ng-container *ngTemplateOutlet="sideContacts"></ng-container></aside>
        </div>
      </div>

      <!-- Recensioni -->
      <div class="pane" [class.active]="tab === 'recensioni'">
        <section class="panel">
          <div class="d-flex justify-content-between align-items-center gap-2 mb-2">
            <h2 class="mb-0"><lucide-icon name="star" [size]="18"></lucide-icon> Recensioni</h2>
            <button class="btn btn-sm btn-outline-primary" type="button" (click)="writing = !writing">Scrivi una recensione</button>
          </div>
          <form *ngIf="writing" class="border rounded-4 p-3 my-3 bg-paper" (ngSubmit)="review()">
            <div *ngIf="!(auth.user$ | async)" class="alert alert-info fs-7">Per recensire devi <a routerLink="/accedi" [queryParams]="{r: path}">accedere</a>.</div>
            <div class="mb-2"><label class="form-label">Voto</label>
              <select class="form-select w-auto" name="rating" [(ngModel)]="rv.rating"><option *ngFor="let n of [5,4,3,2,1]" [ngValue]="n">{{ n }} stelle</option></select>
            </div>
            <div class="mb-2"><label class="form-label">Titolo</label><input class="form-control" name="title" [(ngModel)]="rv.title" maxlength="150"></div>
            <div class="mb-2"><label class="form-label">Recensione</label>
              <textarea class="form-control" rows="4" name="body" [(ngModel)]="rv.body" [minlength]="minReview" maxlength="3000" required></textarea>
            </div>
            <button class="btn btn-primary" [disabled]="sending || !(auth.user$ | async)">Invia</button>
          </form>
          <div class="border rounded-3 p-3 mb-2 bg-white" *ngFor="let r of b.reviews">
            <div class="d-flex justify-content-between"><strong>{{ r.author_name }}</strong><span class="fs-7 text-muted">{{ r.published_at | date:'d MMM y' }}</span></div>
            <ins-stars [value]="r.rating"></ins-stars> <span class="fw-semibold">{{ r.title }}</span>
            <p class="mb-1 mt-1 text-muted">{{ r.body }}</p>
            <div *ngIf="r.reply_body" class="bg-paper rounded p-2 fs-7"><strong>Risposta del titolare:</strong> {{ r.reply_body }}</div>
          </div>
          <div *ngIf="!b.reviews?.length" class="text-muted fs-7">Ancora nessuna recensione.</div>
        </section>
      </div>

      <!-- Prenota -->
      <div class="pane" [class.active]="tab === 'prenota'">
        <div class="row g-4">
          <div class="col-lg-8">
            <section class="panel">
              <h2><lucide-icon name="calendar" [size]="18"></lucide-icon> Prenota</h2>
              <p class="text-muted fs-7 mb-3" *ngIf="b.bookings?.intro">{{ b.bookings.intro }}</p>
              <p class="text-muted fs-7 mb-3" *ngIf="!b.bookings?.intro">Scegli giorno e orario sul calendario, poi completa i tuoi dati.</p>
              <p class="text-muted fs-7 mb-3" *ngIf="!b.bookings?.enabled">La richiesta verra' inviata all'attivita', che ti ricontattera' per confermare.</p>

              <div class="bk-success mb-3" *ngIf="bkDone">
                <strong class="d-block mb-1"><lucide-icon name="circle-check" [size]="16"></lucide-icon> Richiesta inviata</strong>
                {{ bkDone }}
              </div>

              <ng-container *ngIf="!bkDone">
                <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                  <button type="button" class="btn btn-sm btn-outline-secondary" (click)="shiftBkMonth(-1)" aria-label="Mese precedente"><lucide-icon name="chevron-left" [size]="16"></lucide-icon></button>
                  <div class="fw-semibold text-capitalize">{{ bkMonthLabel }}</div>
                  <button type="button" class="btn btn-sm btn-outline-secondary" (click)="shiftBkMonth(1)" aria-label="Mese successivo"><lucide-icon name="chevron-right" [size]="16"></lucide-icon></button>
                </div>
                <div class="bk-cal-grid mb-2">
                  <div class="fs-7 text-muted text-center fw-semibold" *ngFor="let w of bkWeekdays">{{ w }}</div>
                </div>
                <div class="bk-cal-grid mb-3">
                  <div class="bk-cal-cell" *ngFor="let cell of bkCells"
                    [class.muted]="!cell.inMonth" [class.has-slots]="cell.hasSlots" [class.selected]="cell.key === bkSelectedDay"
                    (click)="selectBkDay(cell)">
                    <div class="day">{{ cell.day }}</div>
                  </div>
                </div>
                <ins-spinner *ngIf="bkLoading"></ins-spinner>
                <div *ngIf="!bkLoading && bkSelectedDay">
                  <div class="fw-semibold mb-2">Orari disponibili · {{ bkSelectedDayLabel }}</div>
                  <div class="d-flex flex-wrap gap-2 mb-3" *ngIf="bkDaySlots.length; else noSlots">
                    <button type="button" class="bk-slot" *ngFor="let s of bkDaySlots" [class.active]="bkForm.starts_at === s.start" (click)="pickSlot(s)">{{ slotLabel(s.start) }}</button>
                  </div>
                  <ng-template #noSlots><p class="text-muted fs-7">Nessuno slot libero in questo giorno.</p></ng-template>
                </div>

                <form class="row g-3" (ngSubmit)="sendBooking()" *ngIf="bkForm.starts_at">
                  <div class="col-md-6">
                    <label class="form-label">Nome *</label>
                    <div class="ins-input-icon"><span class="ico"><lucide-icon name="user" [size]="16"></lucide-icon></span>
                      <input class="form-control" name="bkname" [(ngModel)]="bkForm.customer_name" required maxlength="120">
                    </div>
                  </div>
                  <div class="col-md-6">
                    <label class="form-label">Email *</label>
                    <div class="ins-input-icon"><span class="ico"><lucide-icon name="mail" [size]="16"></lucide-icon></span>
                      <input class="form-control" type="email" name="bkemail" [(ngModel)]="bkForm.customer_email" required maxlength="191">
                    </div>
                  </div>
                  <div class="col-md-6">
                    <label class="form-label">Telefono</label>
                    <div class="ins-input-icon"><span class="ico"><lucide-icon name="phone" [size]="16"></lucide-icon></span>
                      <input class="form-control" name="bkphone" [(ngModel)]="bkForm.customer_phone" maxlength="40">
                    </div>
                  </div>
                  <div class="col-md-6" *ngIf="needsPartySize">
                    <label class="form-label">Persone *</label>
                    <div class="ins-input-icon"><span class="ico"><lucide-icon name="users" [size]="16"></lucide-icon></span>
                      <input class="form-control" type="number" name="bkparty" [(ngModel)]="bkForm.party_size" required min="1" [max]="b.bookings?.max_party_size || 20">
                    </div>
                  </div>
                  <div class="col-12">
                    <label class="form-label">Note</label>
                    <div class="ins-input-icon tall"><span class="ico"><lucide-icon name="file-text" [size]="16"></lucide-icon></span>
                      <textarea class="form-control" rows="3" name="bknotes" [(ngModel)]="bkForm.notes" maxlength="2000"></textarea>
                    </div>
                  </div>
                  <div class="col-12">
                    <button class="btn btn-primary" type="submit" [disabled]="bkSending">{{ bkSending ? 'Invio…' : (b.bookings?.enabled ? 'Conferma prenotazione' : 'Invia richiesta') }}</button>
                    <p class="fs-8 text-muted mt-2 mb-0" *ngIf="captcha.enabled">Protetto da reCAPTCHA · <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Privacy</a> · <a href="https://policies.google.com/terms" target="_blank" rel="noopener">Termini</a></p>
                  </div>
                </form>
              </ng-container>
            </section>
          </div>
          <aside class="col-lg-4"><ng-container *ngTemplateOutlet="sideContacts"></ng-container></aside>
        </div>
      </div>

      <!-- Contatti -->
      <div class="pane" [class.active]="tab === 'contatti'">
        <div class="row g-4">
          <div class="col-lg-8">
            <section class="panel">
              <h2><lucide-icon name="mail" [size]="18"></lucide-icon> Scrivi un messaggio</h2>
              <p class="text-muted fs-7 mb-3">Compila il modulo: l'attivita' ricevera' il messaggio e ti ricontattera'.</p>
              <form (ngSubmit)="sendMessage()" class="row g-3">
                <div class="col-md-6"><label class="form-label">Nome *</label><input class="form-control" name="cname" [(ngModel)]="msg.name" required maxlength="120"></div>
                <div class="col-md-6"><label class="form-label">Email *</label><input class="form-control" type="email" name="cemail" [(ngModel)]="msg.email" required maxlength="191"></div>
                <div class="col-md-6"><label class="form-label">Telefono</label><input class="form-control" name="cphone" [(ngModel)]="msg.phone" maxlength="40"></div>
                <div class="col-md-6"><label class="form-label">Oggetto</label><input class="form-control" name="csubject" [(ngModel)]="msg.subject" maxlength="150" placeholder="Es. Informazioni, preventivo..."></div>
                <div class="col-12"><label class="form-label">Messaggio *</label>
                  <textarea class="form-control" rows="5" name="cbody" [(ngModel)]="msg.body" required minlength="10" maxlength="4000"></textarea>
                </div>
                <div class="col-12">
                  <button class="btn btn-primary" type="submit" [disabled]="msgSending">{{ msgSending ? 'Invio…' : 'Invia messaggio' }}</button>
                  <p class="fs-8 text-muted mt-2 mb-0" *ngIf="captcha.enabled">Protetto da reCAPTCHA · <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Privacy</a> · <a href="https://policies.google.com/terms" target="_blank" rel="noopener">Termini</a></p>
                </div>
              </form>
            </section>
            <div class="fs-7 text-muted px-1">Informazioni errate? <a class="cursor-pointer" (click)="report()">Segnala</a></div>
          </div>
          <aside class="col-lg-4"><ng-container *ngTemplateOutlet="sideContacts"></ng-container></aside>
        </div>
      </div>
    </div>

    <ng-template #sideContacts>
      <section class="panel">
        <h2><lucide-icon name="phone" [size]="18"></lucide-icon> Contatti</h2>
        <div class="contact-row" *ngIf="b.contacts?.phone"><lucide-icon name="phone" [size]="16"></lucide-icon><a [href]="'tel:' + b.contacts.phone" (click)="track('phone_click')">{{ b.contacts.phone }}</a></div>
        <div class="contact-row" *ngIf="b.contacts?.mobile"><lucide-icon name="phone" [size]="16"></lucide-icon><a [href]="'tel:' + b.contacts.mobile">{{ b.contacts.mobile }}</a></div>
        <div class="contact-row" *ngIf="b.contacts?.email"><lucide-icon name="mail" [size]="16"></lucide-icon><a [href]="'mailto:' + b.contacts.email" (click)="track('email_click')">{{ b.contacts.email }}</a></div>
        <div class="contact-row" *ngIf="websiteUrl">
          <lucide-icon name="globe" [size]="16"></lucide-icon>
          <a [href]="websiteUrl" target="_blank" rel="noopener" (click)="track('website_click')">{{ websiteLabel }}</a>
        </div>
        <div class="contact-row" *ngIf="b.primary_location"><lucide-icon name="map-pin" [size]="16"></lucide-icon>
          <span class="text-muted">{{ b.primary_location.address }}{{ b.primary_location.city ? ', ' + b.primary_location.city : '' }}{{ b.primary_location.province ? ' (' + b.primary_location.province + ')' : '' }}</span>
        </div>
      </section>
      <section class="panel" *ngIf="b.social_links?.length">
        <h2><lucide-icon name="share-2" [size]="18"></lucide-icon> Social</h2>
        <div class="biz-soc">
          <a *ngFor="let s of b.social_links" [href]="s.url" target="_blank" rel="noopener nofollow" [attr.aria-label]="s.network" [attr.title]="s.network">
            <ins-social-icon [network]="s.network" [size]="18"></ins-social-icon>
          </a>
        </div>
      </section>
      <section class="panel" *ngIf="hours.length">
        <h2><lucide-icon name="clock" [size]="18"></lucide-icon> Orari</h2>
        <div class="hours-row" *ngFor="let h of hours" [class.today]="h.today"><span>{{ h.day }}</span><span>{{ h.text }}</span></div>
      </section>
      <section class="panel" *ngIf="mapUrl">
        <h2><lucide-icon name="map" [size]="18"></lucide-icon> Mappa</h2>
        <div class="side-map ratio ratio-4x3 rounded overflow-hidden"><iframe [src]="mapUrl" title="Mappa" loading="lazy"></iframe></div>
        <a *ngIf="b.primary_location?.lat != null" class="btn btn-outline-secondary btn-sm w-100 mt-2" target="_blank" rel="noopener"
          [href]="'https://www.google.com/maps/dir/?api=1&destination=' + b.primary_location.lat + ',' + b.primary_location.lng"
          (click)="track('directions_click')"><lucide-icon name="navigation" [size]="14"></lucide-icon> Indicazioni</a>
      </section>
      <section class="panel owner-cta-wrap">
        <div class="owner-cta">
          <strong class="d-block mb-1">Hai questa attivita'?</strong>
          <p class="small opacity-75 mb-2">Gestisci scheda, foto e messaggi dall'area riservata.</p>
          <a routerLink="/accedi" class="btn btn-light btn-sm">Accedi all'area</a>
        </div>
      </section>
    </ng-template>

    <div class="lb" *ngIf="lightbox" (click)="lightbox = ''"><img [src]="lightbox" alt="Foto ingrandita"></div>
  </div>`,
})
export class BusinessComponent implements OnInit {
  b: any; notFound = false; hours: any[] = []; lightbox = ''; writing = false; sending = false;
  rv: any = { rating: 5, title: '', body: '' };
  mapUrl: SafeResourceUrl | null = null; path = '';
  minReview = 20;
  tab: TabKey = 'profilo';
  crumbs: { label: string; link?: string }[] = [];
  private allTabs: { key: TabKey; label: string; icon: string }[] = [
    { key: 'profilo', label: 'Profilo', icon: 'store' },
    { key: 'gallery', label: 'Gallery', icon: 'images' },
    { key: 'servizi', label: 'Servizi', icon: 'briefcase' },
    { key: 'recensioni', label: 'Recensioni', icon: 'star' },
    { key: 'prenota', label: 'Prenota', icon: 'calendar' },
    { key: 'contatti', label: 'Contatti', icon: 'contact' },
  ];
  tabs: { key: TabKey; label: string; icon: string }[] = [...this.allTabs];
  msg: any = { name: '', email: '', phone: '', subject: '', body: '' };
  msgSending = false;
  following = false;
  followBusy = false;
  canFollow = false;

  bkWeekdays = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
  bkYear = new Date().getFullYear();
  bkMonth = new Date().getMonth();
  bkCells: Array<{ key: string; day: number; inMonth: boolean; hasSlots: boolean }> = [];
  bkDays: Record<string, Array<{ start: string; end: string; remaining: number }>> = {};
  bkSelectedDay = '';
  bkDaySlots: Array<{ start: string; end: string; remaining: number }> = [];
  bkLoading = false;
  bkSending = false;
  bkDone = '';
  bkForm: any = { customer_name: '', customer_email: '', customer_phone: '', party_size: 2, notes: '', starts_at: '', ends_at: '' };

  constructor(
    private api: ApiService, private route: ActivatedRoute, private seo: SeoService,
    private san: DomSanitizer, public auth: AuthService, private toast: ToastService,
    public captcha: RecaptchaService, private settings: SiteSettings,
    private follows: FollowStatusService,
  ) {
    this.minReview = settings.get('reviews.min_length', 20);
    if (this.auth.isBrowser) { void this.captcha.ensureLoaded(); }
  }

  get needsPartySize(): boolean {
    if (this.b?.bookings?.require_party_size) { return true; }
    const slug = (this.b?.primary_category?.slug || '') + ' ' + (this.b?.primary_category?.name || '');
    return /ristoraz|food|ristorant|bar|pizzer|trattor|oster|pub|birr|enotec/i.test(slug);
  }

  get bkMonthLabel(): string {
    return new Date(this.bkYear, this.bkMonth, 1).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
  }

  get bkSelectedDayLabel(): string {
    if (!this.bkSelectedDay) { return ''; }
    const [y, m, d] = this.bkSelectedDay.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  get coverSrc(): string { return this.b?.cover || ''; }
  get logoSrc(): string { return this.b?.logo || ''; }
  get websiteUrl(): string { return this.b?.website_url || this.b?.website_preview_url || this.b?.contacts?.website || ''; }
  get websiteLabel(): string {
    const u = this.websiteUrl;
    if (!u) { return ''; }
    try { return u.replace(/^https?:\/\//i, '').replace(/\/$/, ''); } catch { return u; }
  }
  get monogram(): string {
    const n = String(this.b?.name || '').trim();
    return n.split(/\s+/).slice(0, 2).map((w: string) => w[0] || '').join('').toUpperCase();
  }
  get gallery(): any[] {
    const g = Array.isArray(this.b?.gallery) ? [...this.b.gallery] : [];
    if (this.b?.cover && !g.some((x: any) => x.url === this.b.cover)) {
      g.unshift({ id: 0, url: this.b.cover, alt: this.b.name });
    }
    return g;
  }

  ngOnInit() {
    this.route.paramMap.subscribe(p => {
      const slug = p.get('slug')!;
      this.b = null; this.notFound = false; this.tab = 'profilo';
      this.resetBookingUi();
      this.api.get<any>('/public/businesses/' + slug).subscribe({
        next: b => {
          this.b = b; this.path = b.url_path;
          this.applyPublicTabs(b);
          this.hours = this.buildHours(b.opening_hours || []);
          this.buildBkCalendar();
          this.loadBkAvailability();
          this.crumbs = [
            ...(b.primary_category ? [{ label: b.primary_category.name, link: '/categorie/' + b.primary_category.slug }] : [{ label: "Attivita'", link: '/attivita' }]),
            { label: b.name },
          ];
          const l = b.primary_location;
          if (l) {
            const gkey = this.settings.get<string>('google.maps_api_key');
            this.mapUrl = this.san.bypassSecurityTrustResourceUrl(this.settings.get('google.maps_provider') === 'google' && gkey
              ? `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(gkey)}&q=${encodeURIComponent(`${b.name}, ${l.address}, ${l.postal_code} ${l.city}`)}&center=${l.lat},${l.lng}&zoom=16`
              : `https://www.openstreetmap.org/export/embed.html?bbox=${l.lng - 0.006},${l.lat - 0.004},${l.lng + 0.006},${l.lat + 0.004}&marker=${l.lat},${l.lng}`);
          }
          this.seo.set({
            title: b.name,
            description: b.seo?.description || b.short_description,
            path: b.url_path, image: b.cover || b.logo, jsonLd: b.json_ld, noindex: b.seo?.noindex,
            ogTitle: b.seo?.og_title, ogDescription: b.seo?.og_description,
            twitterTitle: b.seo?.twitter_title, twitterDescription: b.seo?.twitter_description,
          });
          if (this.auth.isBrowser) { this.track('listing_view'); }
          this.refreshFollowState();
        },
        error: () => { this.notFound = true; this.seo.status(404); this.seo.set({ title: 'Attivita\' non trovata', noindex: true }); },
      });
    });
  }

  /** Filtra Prenota/Contatti in base a public_tabs (default: visibili). */
  private applyPublicTabs(b: any) {
    const pt = b?.public_tabs || {};
    const showBooking = this.publicTabOn(pt.booking);
    const showContacts = this.publicTabOn(pt.contacts);
    this.tabs = this.allTabs.filter(t => {
      if (t.key === 'prenota') { return showBooking; }
      if (t.key === 'contatti') { return showContacts; }
      return true;
    });
    if (!this.tabs.some(t => t.key === this.tab)) {
      this.tab = 'profilo';
    }
  }

  /** true se la tab e' visibile (default on quando il flag manca). */
  private publicTabOn(v: any): boolean {
    if (v === false || v === 0 || v === '0' || v === 'false') { return false; }
    if (v === true || v === 1 || v === '1' || v === 'true') { return true; }
    return true;
  }

  setTab(key: TabKey) {
    this.tab = key;
    if (key === 'prenota') {
      this.loadBkAvailability();
    }
    if (typeof window !== 'undefined') {
      const el = document.querySelector('.tabs-bar');
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    }
  }

  private resetBookingUi() {
    this.bkDays = {}; this.bkSelectedDay = ''; this.bkDaySlots = []; this.bkDone = '';
    this.bkForm = { customer_name: '', customer_email: '', customer_phone: '', party_size: 2, notes: '', starts_at: '', ends_at: '' };
    const n = new Date(); this.bkYear = n.getFullYear(); this.bkMonth = n.getMonth();
    this.bkCells = [];
  }

  shiftBkMonth(delta: number) {
    const d = new Date(this.bkYear, this.bkMonth + delta, 1);
    this.bkYear = d.getFullYear(); this.bkMonth = d.getMonth();
    this.bkSelectedDay = ''; this.bkDaySlots = []; this.bkForm.starts_at = ''; this.bkForm.ends_at = '';
    this.buildBkCalendar();
    this.loadBkAvailability();
  }

  buildBkCalendar() {
    const first = new Date(this.bkYear, this.bkMonth, 1);
    const startPad = (first.getDay() + 6) % 7; // Mon=0
    const start = new Date(this.bkYear, this.bkMonth, 1 - startPad);
    const cells: typeof this.bkCells = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const slots = this.bkDays[key] || [];
      cells.push({ key, day: d.getDate(), inMonth: d.getMonth() === this.bkMonth, hasSlots: slots.length > 0 });
    }
    this.bkCells = cells;
  }

  loadBkAvailability() {
    if (!this.b?.slug) { return; }
    const from = `${this.bkYear}-${String(this.bkMonth + 1).padStart(2, '0')}-01`;
    const last = new Date(this.bkYear, this.bkMonth + 1, 0).getDate();
    const to = `${this.bkYear}-${String(this.bkMonth + 1).padStart(2, '0')}-${String(last).padStart(2, '0')}`;
    this.bkLoading = true;
    this.api.get<any>('/public/businesses/' + this.b.slug + '/booking-availability', { from, to }).subscribe({
      next: r => {
        this.bkLoading = false;
        const days = r?.days && typeof r.days === 'object' ? r.days : {};
        this.bkDays = days;
        if (r?.config) {
          this.b.bookings = { ...(this.b.bookings || {}), ...r.config };
        }
        this.buildBkCalendar();
        if (this.bkSelectedDay) {
          this.bkDaySlots = this.bkDays[this.bkSelectedDay] || [];
        }
      },
      error: e => { this.bkLoading = false; this.toast.error(apiError(e)); },
    });
  }

  selectBkDay(cell: { key: string; inMonth: boolean; hasSlots: boolean }) {
    if (!cell.inMonth || !cell.hasSlots) { return; }
    this.bkSelectedDay = cell.key;
    this.bkDaySlots = this.bkDays[cell.key] || [];
    this.bkForm.starts_at = ''; this.bkForm.ends_at = '';
  }

  pickSlot(s: { start: string; end: string }) {
    this.bkForm.starts_at = s.start;
    this.bkForm.ends_at = s.end;
  }

  slotLabel(iso: string): string {
    try {
      const d = new Date(iso);
      return d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    } catch { return iso; }
  }

  async sendBooking() {
    if (!this.b?.slug || !this.bkForm.starts_at) { return; }
    if (this.needsPartySize && !(+this.bkForm.party_size > 0)) {
      this.toast.error('Indica il numero di persone');
      return;
    }
    this.bkSending = true;

    // Agenda attiva: prenotazione strutturata. Altrimenti richiesta via messaggio con giorno/orario.
    if (this.b.bookings?.enabled) {
      let headers: Record<string, string> = {};
      try { headers = await this.captcha.headers('booking'); } catch (e: any) { this.toast.error(e.message); this.bkSending = false; return; }
      const body: any = {
        customer_name: this.bkForm.customer_name,
        customer_email: this.bkForm.customer_email,
        customer_phone: this.bkForm.customer_phone || null,
        starts_at: this.bkForm.starts_at,
        ends_at: this.bkForm.ends_at || null,
        notes: this.bkForm.notes || null,
      };
      if (this.needsPartySize || this.bkForm.party_size) {
        body.party_size = +this.bkForm.party_size || null;
      }
      this.api.post<any>('/public/businesses/' + this.b.slug + '/bookings', body, headers).subscribe({
        next: r => {
          this.bkSending = false;
          this.bkDone = r?.message || this.b.bookings?.confirm_message || 'Prenotazione inviata.';
          this.toast.ok(this.bkDone);
          this.loadBkAvailability();
        },
        error: e => { this.bkSending = false; this.toast.error(apiError(e)); this.loadBkAvailability(); },
      });
      return;
    }

    let headers: Record<string, string> = {};
    try { headers = await this.captcha.headers('contact'); } catch (e: any) { this.toast.error(e.message); this.bkSending = false; return; }
    const when = this.slotLabel(this.bkForm.starts_at);
    const day = this.bkSelectedDayLabel || this.bkSelectedDay;
    const party = this.needsPartySize ? `\nPersone: ${this.bkForm.party_size}` : '';
    const notes = this.bkForm.notes ? `\n\nNote:\n${this.bkForm.notes}` : '';
    const payload = {
      name: this.bkForm.customer_name,
      email: this.bkForm.customer_email,
      phone: this.bkForm.customer_phone || null,
      subject: 'Richiesta prenotazione',
      body: `Preferenza: ${day} alle ${when}${party}${notes}`,
    };
    this.api.post<any>('/public/businesses/' + this.b.slug + '/messages', payload, headers).subscribe({
      next: r => {
        this.bkSending = false;
        this.bkDone = r?.message || this.b.bookings?.confirm_message || 'Richiesta inviata. L\'attivita\' ti ricontattera\' per confermare.';
        this.toast.ok(this.bkDone);
      },
      error: e => { this.bkSending = false; this.toast.error(apiError(e)); },
    });
  }

  buildHours(rows: any[]) {
    const today = ((new Date().getDay() + 6) % 7) + 1;
    return [1, 2, 3, 4, 5, 6, 7].map(d => {
      const r = rows.filter(x => x.weekday === d && !x.location_id);
      const text = !r.length ? 'Non indicato' : r.some(x => x.is_closed) ? 'Chiuso' : r.map(x => `${x.opens_at}-${x.closes_at}`).join(', ');
      return { day: DAYS[d], text, today: d === today };
    }).filter(() => rows.length);
  }

  digits(s: string) { return (s || '').replace(/\D/g, ''); }

  private refreshFollowState() {
    this.canFollow = false;
    this.following = false;
    if (!this.b?.id || !this.auth.isBrowser) { return; }
    if (!this.auth.user) { return; }
    // Titoli e clienti possono seguire; staff backoffice no (non e' il caso d'uso).
    this.canFollow = !this.auth.isAdmin;
    if (!this.canFollow) { return; }
    this.follows.ensure().subscribe({
      next: () => { this.following = this.follows.isFollowing(this.b.id); },
      error: () => { this.following = false; },
    });
  }

  toggleFollow() {
    if (!this.b || this.followBusy || !this.canFollow) { return; }
    this.followBusy = true;
    if (this.following) {
      this.api.delete('/me/follows/' + this.b.id).subscribe({
        next: () => {
          this.followBusy = false;
          this.following = false;
          this.follows.setFollowing(this.b.id, false);
          this.toast.ok('Non segui piu\' ' + this.b.name);
        },
        error: e => { this.followBusy = false; this.toast.error(apiError(e)); },
      });
      return;
    }
    this.api.post('/me/follows', { business_id: this.b.id, slug: this.b.slug }).subscribe({
      next: () => {
        this.followBusy = false;
        this.following = true;
        this.follows.setFollowing(this.b.id, true);
        this.toast.ok('Ora segui ' + this.b.name);
      },
      error: e => { this.followBusy = false; this.toast.error(apiError(e)); },
    });
  }

  track(type: string) { if (this.b && this.auth.isBrowser) { let geo: any = {}; try { geo = JSON.parse(localStorage.getItem('ins_visitor_geo') || '{}'); } catch {} this.api.post('/public/businesses/' + this.b.slug + '/events', { type, source: 'portal', latitude: geo.latitude, longitude: geo.longitude }).subscribe({ error: () => {} }); } }
  share() {
    this.track('share_click');
    const url = location.href;
    if ((navigator as any).share) { (navigator as any).share({ title: this.b.name, url }); }
    else { navigator.clipboard?.writeText(url); this.toast.ok('Link copiato'); }
  }

  async review() {
    this.sending = true;
    let headers: Record<string, string> = {};
    try { headers = await this.captcha.headers('review'); } catch (e: any) { this.toast.error(e.message); this.sending = false; return; }
    this.api.post<any>('/public/businesses/' + this.b.slug + '/reviews', this.rv, headers).subscribe({
      next: r => { this.toast.ok(r?.message || 'Grazie per la recensione!'); this.writing = false; this.sending = false; this.rv = { rating: 5, title: '', body: '' }; },
      error: e => { this.toast.error(apiError(e)); this.sending = false; },
    });
  }

  async sendMessage() {
    this.msgSending = true;
    let headers: Record<string, string> = {};
    try { headers = await this.captcha.headers('contact'); } catch (e: any) { this.toast.error(e.message); this.msgSending = false; return; }
    this.api.post<any>('/public/businesses/' + this.b.slug + '/messages', this.msg, headers).subscribe({
      next: r => { this.toast.ok(r?.message || 'Messaggio inviato'); this.msg = { name: '', email: '', phone: '', subject: '', body: '' }; this.msgSending = false; },
      error: e => { this.toast.error(apiError(e)); this.msgSending = false; },
    });
  }

  async report() {
    const message = prompt('Descrivi il problema (es. attivita\' chiusa, dati errati):');
    if (!message) { return; }
    let headers: Record<string, string> = {};
    try { headers = await this.captcha.headers('report'); } catch (e: any) { this.toast.error(e.message); return; }
    this.api.post('/public/reports', { type: 'business', id: this.b.id, reason: 'wrong_info', message }, headers).subscribe({
      next: () => this.toast.ok('Segnalazione inviata, grazie'),
      error: e => this.toast.error(apiError(e)),
    });
  }
}
