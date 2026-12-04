import { Component, Input, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { moveItemInArray } from '@angular/cdk/drag-drop';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';
import { OWNER_PANEL_STYLES } from './owner-panel.styles';

@Component({
  selector: 'ins-area-media', standalone: true, imports: [...COMMON, ...SHARED, FormsModule],
  styles: [OWNER_PANEL_STYLES, `
    .media-grid .card { overflow: hidden; }
    .media-actions { display: flex; flex-wrap: wrap; gap: .35rem; }
    .play-hint {
      position: absolute; inset: 0; display: grid; place-items: center;
      background: rgba(15,23,42,.35); color: #fff; font-weight: 800; cursor: pointer;
    }
  `],
  template: `
  <div class="hero d-flex flex-wrap justify-content-between align-items-end gap-2" *ngIf="!embedded">
    <div>
      <div class="eyebrow">Area attivita'</div>
      <h1>Gallery</h1>
      <p class="sub">Logo, copertina, foto e video della scheda pubblica con anteprima.</p>
    </div>
  </div>

  <div class="card ecard mb-3"><div class="card-body">
    <div class="row g-3 align-items-end">
      <div class="col-md-3"><label class="form-label">Carica in</label>
        <select class="form-select" [(ngModel)]="collection">
          <option value="gallery">Galleria</option>
          <option value="logo">Logo</option>
          <option value="cover">Copertina</option>
        </select>
      </div>
      <div class="col-md-4"><label class="form-label">Testo alternativo</label>
        <input class="form-control" [(ngModel)]="alt" maxlength="191" placeholder="Descrivi l'immagine">
      </div>
      <div class="col-md-5 d-flex flex-wrap gap-2">
        <label class="btn btn-primary mb-0" [class.disabled]="busy">
          <lucide-icon name="upload" [size]="16"></lucide-icon> Scegli foto
          <input type="file" hidden accept="image/jpeg,image/png,image/webp" (change)="upload($event)">
        </label>
      </div>
      <div class="col-md-8"><label class="form-label">Video YouTube / Vimeo</label>
        <input class="form-control" [(ngModel)]="embed" placeholder="https://www.youtube.com/watch?v=...">
      </div>
      <div class="col-md-4">
        <button class="btn btn-outline-primary w-100" (click)="addEmbed()" [disabled]="busy || !embed">
          <lucide-icon name="clapperboard" [size]="16"></lucide-icon> Aggiungi video
        </button>
      </div>
    </div>
    <div class="fs-7 muted mt-2">JPG, PNG o WEBP. Limiti del piano: {{ usage }}</div>
  </div></div>

  <ins-spinner *ngIf="!items"></ins-spinner>
  <ins-empty *ngIf="items && !items.length" icon="images" title="Nessun media" text="Carica logo, copertina, foto o aggiungi un video YouTube/Vimeo."></ins-empty>

  <div class="row g-3 media-grid" *ngIf="items?.length">
    <div class="col-6 col-md-4 col-xl-3" *ngFor="let m of items; let i = index">
      <div class="card ecard h-100">
        <div class="ratio ratio-4x3 media-frame rounded-top">
          <img *ngIf="isImage(m) && previewUrl(m)" class="media-thumb" [src]="previewUrl(m)" [alt]="m.alt_text || ''" (error)="onImgError(m)">
          <ng-container *ngIf="isVideo(m)">
            <ng-container *ngIf="!m._play">
              <img *ngIf="videoThumb(m)" class="media-thumb" [src]="videoThumb(m)" [alt]="m.alt_text || 'Video'">
              <div class="play-hint" (click)="m._play = true">
                <span><lucide-icon name="clapperboard" [size]="28"></lucide-icon><br>Anteprima</span>
              </div>
            </ng-container>
            <iframe *ngIf="m._play" [src]="safeEmbed(m)" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe>
          </ng-container>
          <div *ngIf="isImage(m) && !previewUrl(m)" class="d-flex align-items-center justify-content-center text-white-50">Anteprima non disponibile</div>
        </div>
        <div class="card-body p-2 fs-7">
          <div class="d-flex gap-1 mb-1 flex-wrap">
            <span class="badge text-bg-light">{{ m.collection || 'gallery' }}</span>
            <span class="badge text-bg-primary" *ngIf="m.id === logoId">Logo</span>
            <span class="badge text-bg-warning" *ngIf="m.id === coverId">Copertina</span>
            <span class="badge text-bg-dark" *ngIf="isVideo(m)">{{ m.embed_provider || 'video' }}</span>
          </div>
          <input class="form-control form-control-sm mb-2" [(ngModel)]="m.alt_text" placeholder="Alt / didascalia" (change)="update(m)">
          <div class="media-actions">
            <button class="btn btn-sm btn-outline-secondary" *ngIf="isImage(m)" (click)="setAs('logo_media_id', m)">Logo</button>
            <button class="btn btn-sm btn-outline-secondary" *ngIf="isImage(m)" (click)="setAs('cover_media_id', m)">Copertina</button>
            <a class="btn btn-sm btn-outline-primary" *ngIf="isVideo(m)" [href]="watchUrl(m)" target="_blank" rel="noopener">Apri</a>
            <button class="btn btn-sm btn-light" (click)="shift(i, -1)" [disabled]="i === 0" title="Sposta prima">←</button>
            <button class="btn btn-sm btn-light" (click)="shift(i, 1)" [disabled]="!items || i === items.length - 1" title="Sposta dopo">→</button>
            <button class="btn btn-sm btn-outline-danger ms-auto" (click)="remove(m)"><lucide-icon name="trash-2" [size]="14"></lucide-icon></button>
          </div>
        </div>
      </div>
    </div>
  </div>
  `,
})
export class AreaMediaComponent implements OnInit {
  /** Se true (tab Scheda) nasconde l'hero dedicato. */
  @Input() embedded = false;
  items: any[] | null = null;
  collection = 'gallery';
  alt = '';
  embed = '';
  busy = false;
  logoId: number | null = null;
  coverId: number | null = null;
  usage = '';
  private broken = new Set<number>();

  constructor(private api: ApiService, private toast: ToastService, private sanitizer: DomSanitizer) {}

  ngOnInit() { this.load(); }

  isImage(m: any): boolean { return m?.kind === 'image'; }
  isVideo(m: any): boolean { return m?.kind === 'video_embed' || !!m?.embed_id; }

  previewUrl(m: any): string {
    if (this.broken.has(m.id)) { return ''; }
    return m.url || m.thumb_url || m.variants?.thumb || m.variants?.medium || '';
  }

  onImgError(m: any) { this.broken.add(m.id); }

  videoThumb(m: any): string {
    if ((m.embed_provider === 'youtube' || !m.embed_provider) && m.embed_id) {
      return 'https://i.ytimg.com/vi/' + m.embed_id + '/hqdefault.jpg';
    }
    return '';
  }

  safeEmbed(m: any): SafeResourceUrl {
    let url = m.url || '';
    if (m.embed_provider === 'vimeo' && m.embed_id) {
      url = 'https://player.vimeo.com/video/' + m.embed_id;
    } else if (m.embed_id) {
      url = 'https://www.youtube-nocookie.com/embed/' + m.embed_id;
    }
    return this.sanitizer.bypassSecurityTrustResourceUrl(url);
  }

  watchUrl(m: any): string {
    if (m.embed_provider === 'vimeo' && m.embed_id) { return 'https://vimeo.com/' + m.embed_id; }
    if (m.embed_id) { return 'https://www.youtube.com/watch?v=' + m.embed_id; }
    return m.url || '#';
  }

  load() {
    this.broken.clear();
    this.api.get<any[]>('/business/media').subscribe({
      next: r => this.items = (r || []).map(m => ({ ...m, _play: false })),
      error: e => this.toast.error(apiError(e)),
    });
    this.api.get<any>('/business/profile').subscribe(p => {
      this.logoId = p.logo_media_id;
      this.coverId = p.cover_media_id;
    });
    this.api.get<any>('/business/dashboard').subscribe({
      next: d => {
        const u = d.media_usage;
        const l = (v: number) => (v === -1 || v === 0) ? 'illimitati' : v;
        this.usage = `foto ${u.images.used}/${l(u.images.limit)}, video ${u.videos.used}/${l(u.videos.limit)}`;
      },
      error: () => this.usage = '—',
    });
  }

  upload(ev: Event) {
    const f = (ev.target as HTMLInputElement).files?.[0];
    if (!f) { return; }
    const fd = new FormData();
    fd.append('file', f);
    fd.append('collection', this.collection);
    if (this.alt) { fd.append('alt_text', this.alt); }
    this.busy = true;
    this.api.upload<any>('/business/media', fd).subscribe({
      next: m => {
        this.busy = false;
        this.alt = '';
        (ev.target as HTMLInputElement).value = '';
        this.toast.ok('Immagine caricata');
        if (this.collection === 'logo' || this.collection === 'cover') {
          this.setAs(this.collection === 'logo' ? 'logo_media_id' : 'cover_media_id', m);
        } else {
          this.load();
        }
      },
      error: e => { this.busy = false; this.toast.error(apiError(e)); },
    });
  }

  addEmbed() {
    this.busy = true;
    this.api.post('/business/media/embed', { url: this.embed }).subscribe({
      next: () => { this.busy = false; this.embed = ''; this.toast.ok('Video aggiunto'); this.load(); },
      error: e => { this.busy = false; this.toast.error(apiError(e)); },
    });
  }

  update(m: any) {
    this.api.put('/business/media/' + m.id, { alt_text: m.alt_text || null, caption: m.caption || null }).subscribe({
      next: () => this.toast.ok('Testo salvato'),
      error: e => this.toast.error(apiError(e)),
    });
  }

  setAs(field: string, m: any) {
    this.api.put('/business/profile', { [field]: m.id }).subscribe({
      next: () => { this.toast.ok('Immagine impostata'); this.load(); },
      error: e => this.toast.error(apiError(e)),
    });
  }

  remove(m: any) {
    if (!confirm('Eliminare questo elemento?')) { return; }
    this.api.delete('/business/media/' + m.id).subscribe({
      next: () => { this.toast.ok('Eliminato'); this.load(); },
      error: e => this.toast.error(apiError(e)),
    });
  }

  shift(i: number, d: number) {
    if (!this.items) { return; }
    moveItemInArray(this.items, i, i + d);
    this.api.put('/business/media/reorder', { ids: this.items.map(x => x.id) }).subscribe({
      error: er => this.toast.error(apiError(er)),
    });
  }
}
