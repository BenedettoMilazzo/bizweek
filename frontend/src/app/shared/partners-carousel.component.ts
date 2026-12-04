import { Component, OnDestroy, OnInit } from '@angular/core';
import { COMMON } from './shared';
import { SiteSettings } from '../core/site-settings.service';

type Partner = { name: string; url?: string; logo?: string };

@Component({
  selector: 'ins-partners-carousel',
  standalone: true,
  imports: [...COMMON],
  styles: [`
    .partners { padding: 1.35rem 0 1rem; background: #fff; border-top: 1px solid #E2E8F0; }
    .partners-head { display:flex; align-items:center; justify-content:space-between; gap:1rem; margin-bottom: .75rem; }
    .partners-title { font-weight:800; color:#0F172A; margin:0; }
    .partners-track { display:flex; gap:.9rem; overflow-x:auto; scrollbar-width:thin; padding:.15rem .1rem .7rem; }
    .partner { min-width:170px; height:82px; display:flex; align-items:center; justify-content:center; padding:1rem; border:1px solid #E2E8F0; border-radius:1rem; background:#fff; box-shadow:0 2px 8px rgba(15,23,42,.04); transition:transform .15s ease, box-shadow .15s ease; }
    .partner:hover { transform:translateY(-2px); box-shadow:0 8px 18px rgba(15,23,42,.1); }
    .partner img { max-width:130px; max-height:48px; object-fit:contain; }
    .partner-name { color:#334155; font-weight:700; font-size:.9rem; text-align:center; }
    @media (max-width:575.98px) { .partner { min-width:145px; } }
  `],
  template: `
    <section class="partners" *ngIf="items.length" aria-label="Partners">
      <div class="container">
        <div class="partners-head">
          <div>
            <div class="text-uppercase text-muted fs-8 fw-bold" style="letter-spacing:.08em">In collaborazione con</div>
            <h2 class="partners-title h5">I nostri partner</h2>
          </div>
          <span class="text-muted fs-8">{{ items.length }} partner</span>
        </div>
        <div class="partners-track">
          <a class="partner" *ngFor="let p of items; trackBy: trackByName" [href]="p.url || null" [target]="p.url ? '_blank' : null" [rel]="p.url ? 'noopener' : null" [attr.aria-label]="p.name">
            <img *ngIf="p.logo; else textPartner" [src]="p.logo" [alt]="p.name" loading="lazy">
            <ng-template #textPartner><span class="partner-name">{{ p.name }}</span></ng-template>
          </a>
        </div>
      </div>
    </section>
  `,
})
export class PartnersCarouselComponent implements OnInit, OnDestroy {
  items: Partner[] = [];
  private sub?: { unsubscribe: () => void };

  constructor(private settings: SiteSettings) {}

  ngOnInit() {
    this.load();
    this.sub = this.settings.changes$.subscribe(() => this.load());
  }

  ngOnDestroy() { this.sub?.unsubscribe(); }

  private load() {
    const raw = this.settings.get<any>('partners.items', []);
    this.items = (Array.isArray(raw) ? raw : []).map(x => ({
      name: String(x?.name || '').trim(),
      url: String(x?.url || '').trim() || undefined,
      logo: String(x?.logo || '').trim() || undefined,
    })).filter(x => x.name);
  }

  trackByName(_: number, item: Partner) { return item.name + '|' + (item.url || ''); }
}
