import { Component, EventEmitter, Input, OnChanges, OnInit, Output, Pipe, PipeTransform, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';
import { ApiService, apiError } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { FollowStatusService } from '../core/follow-status.service';
import { ToastService } from '../core/toast.service';
import { BreadcrumbComponent } from './breadcrumb.component';
import { RevealDirective } from './reveal.directive';
export { BreadcrumbComponent } from './breadcrumb.component';
export type { Crumb } from './breadcrumb.component';
export { RevealDirective } from './reveal.directive';

/** Moduli comuni (senza datatable/editor). */
export const COMMON = [CommonModule, RouterModule, LucideAngularModule, RevealDirective];

@Pipe({ name: 'euro', standalone: true })
export class EuroPipe implements PipeTransform {
  transform(cents: number | null | undefined, decimals = 2): string {
    if (cents === null || cents === undefined) { return '-'; }
    return new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', minimumFractionDigits: decimals }).format(cents / 100);
  }
}

@Component({
  selector: 'ins-stars', standalone: true, imports: [CommonModule],
  template: `<span class="rating" [attr.aria-label]="'Valutazione ' + value + ' su 5'"><span *ngFor="let s of [1,2,3,4,5]" [class.filled]="s <= round">★</span></span>`,
  styles: [`.rating { letter-spacing: .05em; color: #cbd5e1; } .rating .filled { color: #f59e0b; }`],
})
export class StarsComponent { @Input() value = 0; get round() { return Math.round(this.value || 0); } }

@Component({
  selector: 'ins-pager', standalone: true, imports: [CommonModule],
  template: `
  <nav *ngIf="p?.last_page > 1" class="ins-pager d-flex flex-wrap justify-content-between align-items-center gap-2 mt-4 mb-2" aria-label="Paginazione">
    <span class="text-muted fs-7">{{ p.total }} risultat{{ p.total === 1 ? 'o' : 'i' }} &middot; pagina {{ p.page }} di {{ p.last_page }}</span>
    <div class="btn-group flex-wrap">
      <button type="button" class="btn btn-outline-secondary btn-sm" [disabled]="p.page <= 1" (click)="go.emit(p.page - 1)">Precedente</button>
      <button type="button" class="btn btn-sm" *ngFor="let n of pages"
        [class.btn-primary]="n === p.page" [class.btn-outline-secondary]="n !== p.page"
        (click)="go.emit(n)" [attr.aria-current]="n === p.page ? 'page' : null">{{ n }}</button>
      <button type="button" class="btn btn-outline-secondary btn-sm" [disabled]="p.page >= p.last_page" (click)="go.emit(p.page + 1)">Successiva</button>
    </div>
  </nav>`,
})
export class PagerComponent {
  @Input() meta: any;
  @Output() go = new EventEmitter<number>();
  get p() { return this.meta?.pagination; }
  get pages(): number[] {
    const p = this.p;
    if (!p?.last_page) { return []; }
    const cur = +p.page || 1;
    const last = +p.last_page || 1;
    const window = 2;
    const start = Math.max(1, cur - window);
    const end = Math.min(last, cur + window);
    const out: number[] = [];
    for (let i = start; i <= end; i++) { out.push(i); }
    if (out[0] !== 1) { out.unshift(1); }
    if (out[out.length - 1] !== last) { out.push(last); }
    return Array.from(new Set(out));
  }
}

@Component({
  selector: 'ins-business-card', standalone: true, imports: [...COMMON, StarsComponent],
  template: `
  <a class="biz-card" [routerLink]="cardPath">
    <div class="biz-card__media">
      <img *ngIf="b.cover || b.logo" [src]="b.cover || b.logo" [alt]="b.name" loading="lazy">
      <div *ngIf="!b.cover && !b.logo" class="biz-card__media-fallback"><lucide-icon name="store" [size]="40"></lucide-icon></div>
      <div class="biz-card__shade" aria-hidden="true"></div>
      <div class="biz-card__badges">
        <span *ngIf="b.is_promoted" class="chip chip-warn"><lucide-icon name="sparkles" [size]="12"></lucide-icon> In evidenza</span>
        <span *ngIf="b.open_now === true" class="chip chip-success">Aperto ora</span>
        <span *ngIf="b.open_now === false" class="chip">Chiuso</span>
      </div>
      <button type="button" class="biz-card__follow" [class.is-on]="following"
        [attr.aria-label]="following ? 'Smetti di seguire' : 'Segui'"
        [attr.title]="following ? 'Seguita' : 'Segui'"
        [disabled]="busy" (click)="onFollowClick($event)">
        <lucide-icon name="heart" [size]="18"></lucide-icon>
      </button>
      <div class="biz-card__logo" *ngIf="logoSrc || monogram">
        <img *ngIf="logoSrc" [src]="logoSrc" [alt]="'Logo ' + b.name" loading="lazy" (error)="onLogoError()">
        <span *ngIf="!logoSrc">{{ monogram }}</span>
      </div>
    </div>
    <div class="biz-card__body">
      <div class="biz-card__cat" *ngIf="b.primary_category?.name || b.category">{{ b.primary_category?.name || b.category }}</div>
      <div class="d-flex align-items-start gap-2">
        <h3 class="biz-card__title flex-grow-1">{{ b.name }}</h3>
        <lucide-icon *ngIf="b.is_verified" name="badge-check" class="text-primary flex-shrink-0" title="Verificata" [size]="18"></lucide-icon>
      </div>
      <div class="biz-card__meta" *ngIf="b.city"><lucide-icon name="map-pin" [size]="13"></lucide-icon> {{ b.city }}<span *ngIf="b.province"> ({{ b.province }})</span></div>
      <div class="biz-card__rating" *ngIf="b.google_rating != null">
        <ins-stars [value]="b.google_rating"></ins-stars>
        <span class="biz-card__rating-val">{{ b.google_rating | number:'1.1-1' }}</span>
        <span class="biz-card__rating-count" *ngIf="b.google_reviews_count">({{ b.google_reviews_count }})</span>
        <span class="biz-card__rating-src">Google</span>
      </div>
      <p class="biz-card__desc" *ngIf="b.short_description">{{ b.short_description | slice:0:110 }}{{ b.short_description?.length > 110 ? '...' : '' }}</p>
      <div class="biz-card__footer">
        <span *ngIf="b.distance_km !== undefined && b.distance_km !== null" class="chip chip-soft">{{ b.distance_km | number:'1.1-1' }} km</span>
        <span class="biz-card__cta">Vedi scheda</span>
      </div>
    </div>
  </a>`,
})
export class BusinessCardComponent implements OnInit, OnChanges {
  @Input() b: any;
  following = false;
  busy = false;
  private logoFailed = false;

  constructor(
    private auth: AuthService,
    private api: ApiService,
    private follows: FollowStatusService,
    private router: Router,
    private toast: ToastService,
  ) {}

  get cardPath(): string {
    return this.b?.url_path || '/attivita/' + (this.b?.slug || '');
  }

  get monogram(): string {
    const n = String(this.b?.name || '').trim();
    if (!n) return '';
    return n.split(/\s+/).slice(0, 2).map((w: string) => w[0] || '').join('').toUpperCase();
  }
  get logoSrc(): string {
    if (this.logoFailed) return this.b?.cover || '';
    return this.b?.logo || this.b?.cover || '';
  }
  onLogoError() { this.logoFailed = true; }

  ngOnInit() { this.syncFollow(); }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['b'] && !changes['b'].firstChange) { this.syncFollow(); }
  }

  private syncFollow() {
    if (!this.b?.id || !this.auth.user || this.auth.isAdmin) {
      this.following = false;
      return;
    }
    this.follows.ensure().subscribe({
      next: () => { this.following = this.follows.isFollowing(this.b.id); },
      error: () => { this.following = false; },
    });
  }

  onFollowClick(ev: Event) {
    ev.preventDefault();
    ev.stopPropagation();
    if (this.busy || !this.b?.id) { return; }

    if (!this.auth.user) {
      this.router.navigate(['/accedi'], { queryParams: { r: this.cardPath } });
      return;
    }
    if (this.auth.isAdmin) {
      this.toast.info('Accedi come cliente per seguire le attivita\'.');
      return;
    }

    this.busy = true;
    if (this.following) {
      this.api.delete('/me/follows/' + this.b.id).subscribe({
        next: () => {
          this.busy = false;
          this.following = false;
          this.follows.setFollowing(this.b.id, false);
          this.toast.ok('Non segui piu\' ' + this.b.name);
        },
        error: e => { this.busy = false; this.toast.error(apiError(e)); },
      });
      return;
    }
    this.api.post('/me/follows', { business_id: this.b.id, slug: this.b.slug }).subscribe({
      next: () => {
        this.busy = false;
        this.following = true;
        this.follows.setFollowing(this.b.id, true);
        this.toast.ok('Ora segui ' + this.b.name);
      },
      error: e => { this.busy = false; this.toast.error(apiError(e)); },
    });
  }
}

@Component({
  selector: 'ins-empty', standalone: true, imports: [LucideAngularModule, CommonModule],
  template: `<div class="empty-state"><lucide-icon [name]="icon" [size]="40" class="mb-2"></lucide-icon><div class="fw-semibold">{{ title }}</div><div class="fs-7">{{ text }}</div><ng-content></ng-content></div>`,
})
export class EmptyComponent { @Input() icon = 'inbox'; @Input() title = 'Nessun elemento'; @Input() text = ''; }

@Component({
  selector: 'ins-spinner', standalone: true,
  template: `<div class="d-flex justify-content-center py-5"><div class="spinner-border text-primary" role="status"><span class="visually-hidden">Caricamento...</span></div></div>`,
})
export class SpinnerComponent {}

@Component({
  selector: 'ins-stat', standalone: true, imports: [CommonModule, LucideAngularModule],
  template: `<div class="card stat-card h-100" [attr.data-tone]="tone || 'default'"><div class="card-body">
  <div class="d-flex justify-content-between align-items-start gap-2">
    <div class="label">{{ label }}</div>
    <span class="stat-icon" *ngIf="icon"><lucide-icon [name]="icon" [size]="18"></lucide-icon></span>
  </div>
  <div class="value">{{ value }}</div>
  <div *ngIf="delta !== null && delta !== undefined" class="fs-7 mt-1" [class.text-success]="delta >= 0" [class.text-danger]="delta < 0">{{ delta >= 0 ? '+' : '' }}{{ delta }}% vs periodo precedente</div>
  </div></div>`,
  styles: [`
    :host { display: block; height: 100%; }
    .stat-card {
      border: 1px solid rgba(226,232,240,.95); border-radius: 1.2rem;
      box-shadow: 0 8px 24px rgba(15,23,42,.05); overflow: hidden;
      transition: transform .15s ease, box-shadow .15s ease;
    }
    .stat-card:hover { transform: translateY(-2px); box-shadow: 0 14px 32px rgba(15,23,42,.09); }
    .stat-icon {
      width: 2.35rem; height: 2.35rem; border-radius: .85rem; display: grid; place-items: center; flex-shrink: 0;
      background: linear-gradient(145deg, rgba(45,70,230,.14), rgba(255,106,61,.12)); color: #2D46E6;
    }
    .stat-card[data-tone="success"] .stat-icon { background: linear-gradient(145deg, rgba(18,184,134,.18), rgba(16,185,129,.08)); color: #0F9F6E; }
    .stat-card[data-tone="warn"] .stat-icon { background: linear-gradient(145deg, rgba(245,158,11,.2), rgba(251,146,60,.1)); color: #D97706; }
    .stat-card[data-tone="danger"] .stat-icon { background: linear-gradient(145deg, rgba(239,68,68,.18), rgba(249,115,22,.1)); color: #DC2626; }
    .stat-card[data-tone="accent"] .stat-icon { background: linear-gradient(145deg, rgba(139,92,246,.2), rgba(45,70,230,.12)); color: #7C3AED; }
  `],
})
export class StatComponent {
  @Input() label = '';
  @Input() value: any;
  @Input() icon?: string;
  @Input() delta?: number | null;
  @Input() tone?: 'default' | 'success' | 'warn' | 'danger' | 'accent';
}

export const PUBLIC_SHARED = [EuroPipe, StarsComponent, PagerComponent, BusinessCardComponent, EmptyComponent, SpinnerComponent, StatComponent, BreadcrumbComponent];
