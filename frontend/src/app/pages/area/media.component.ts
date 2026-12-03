import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { moveItemInArray } from '@angular/cdk/drag-drop';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';

@Component({
  selector: 'ins-area-media', standalone: true, imports: [...COMMON, ...SHARED, FormsModule],
  template: `
  <h1 class="page-title mb-3">Foto e video</h1>
  <div class="card mb-3"><div class="card-body d-flex flex-wrap gap-3 align-items-end">
    <div><label class="form-label">Carica in</label><select class="form-select" [(ngModel)]="collection"><option value="gallery">Galleria</option><option value="logo">Logo</option><option value="cover">Copertina</option></select></div>
    <div class="flex-grow-1"><label class="form-label">Testo alternativo</label><input class="form-control" [(ngModel)]="alt" maxlength="191" placeholder="Descrivi l'immagine"></div>
    <div><label class="btn btn-primary mb-0" [class.disabled]="busy"><lucide-icon name="upload" [size]="16"></lucide-icon> Scegli immagine<input type="file" hidden accept="image/jpeg,image/png,image/webp" (change)="upload($event)"></label></div>
    <div class="vr d-none d-md-block"></div>
    <div class="flex-grow-1"><label class="form-label">Video YouTube/Vimeo (https)</label><input class="form-control" [(ngModel)]="embed" placeholder="https://www.youtube.com/watch?v=..."></div>
    <div><button class="btn btn-outline-primary" (click)="addEmbed()" [disabled]="busy || !embed"><lucide-icon name="clapperboard" [size]="16"></lucide-icon> Aggiungi video</button></div>
  </div><div class="px-3 pb-2 fs-7 text-muted">JPG, PNG o WEBP. Limiti del piano: {{ usage }}</div></div>
  <ins-spinner *ngIf="!items"></ins-spinner>
  <div class="row g-3" *ngIf="items">
    <div class="col-6 col-md-4 col-xl-3" *ngFor="let m of items; let i = index"><div class="card h-100">
      <div class="ratio ratio-4x3 bg-light rounded-top overflow-hidden">
        <img *ngIf="m.kind === 'image'" [src]="m.url" [alt]="m.alt_text || ''" style="object-fit:cover">
        <div *ngIf="m.kind !== 'image'" class="d-flex align-items-center justify-content-center"><lucide-icon name="clapperboard" [size]="36"></lucide-icon><span class="ms-2">{{ m.embed_provider }}</span></div>
      </div>
      <div class="card-body p-2 fs-7">
        <div class="d-flex gap-1 mb-1"><span class="badge text-bg-light">{{ m.collection }}</span><span class="badge text-bg-primary" *ngIf="m.id === logoId">Logo</span><span class="badge text-bg-warning" *ngIf="m.id === coverId">Copertina</span></div>
        <input class="form-control form-control-sm mb-1" [(ngModel)]="m.alt_text" placeholder="Alt" (change)="update(m)">
        <div class="d-flex flex-wrap gap-1">
          <button class="btn btn-sm btn-outline-secondary" *ngIf="m.kind === 'image'" (click)="setAs('logo_media_id', m)">Logo</button>
          <button class="btn btn-sm btn-outline-secondary" *ngIf="m.kind === 'image'" (click)="setAs('cover_media_id', m)">Copertina</button>
          <button class="btn btn-sm btn-light" (click)="shift(i, -1)" [disabled]="i === 0" title="Sposta prima">←</button><button class="btn btn-sm btn-light" (click)="shift(i, 1)" [disabled]="i === items.length - 1" title="Sposta dopo">→</button><button class="btn btn-sm btn-outline-danger ms-auto" (click)="remove(m)"><lucide-icon name="trash-2" [size]="14"></lucide-icon></button>
        </div>
      </div></div></div>
  </div>`,
})
export class AreaMediaComponent implements OnInit {
  items: any[] | null = null; collection = 'gallery'; alt = ''; embed = ''; busy = false; logoId: number | null = null; coverId: number | null = null; usage = '';
  constructor(private api: ApiService, private toast: ToastService) {}
  ngOnInit() { this.load(); }
  load() {
    this.api.get<any[]>('/business/media').subscribe({ next: r => this.items = r, error: e => this.toast.error(apiError(e)) });
    this.api.get<any>('/business/profile').subscribe(p => { this.logoId = p.logo_media_id; this.coverId = p.cover_media_id; });
    this.api.get<any>('/business/dashboard').subscribe(d => { const u = d.media_usage; const l = (v: number) => (v === -1 || v === 0) ? 'illimitati' : v; this.usage = `foto ${u.images.used}/${l(u.images.limit)}, video ${u.videos.used}/${l(u.videos.limit)}`; });
  }
  upload(ev: Event) {
    const f = (ev.target as HTMLInputElement).files?.[0]; if (!f) { return; }
    const fd = new FormData(); fd.append('file', f); fd.append('collection', this.collection); if (this.alt) { fd.append('alt_text', this.alt); }
    this.busy = true;
    this.api.upload<any>('/business/media', fd).subscribe({
      next: m => { this.busy = false; this.alt = ''; (ev.target as HTMLInputElement).value = ''; this.toast.ok('Immagine caricata');
        if (this.collection === 'logo' || this.collection === 'cover') { this.setAs(this.collection === 'logo' ? 'logo_media_id' : 'cover_media_id', m); } else { this.load(); } },
      error: e => { this.busy = false; this.toast.error(apiError(e)); },
    });
  }
  addEmbed() { this.busy = true; this.api.post('/business/media/embed', { url: this.embed }).subscribe({ next: () => { this.busy = false; this.embed = ''; this.toast.ok('Video aggiunto'); this.load(); }, error: e => { this.busy = false; this.toast.error(apiError(e)); } }); }
  update(m: any) { this.api.put('/business/media/' + m.id, { alt_text: m.alt_text || null, caption: m.caption || null }).subscribe({ next: () => this.toast.ok('Testo alternativo salvato'), error: e => this.toast.error(apiError(e)) }); }
  setAs(field: string, m: any) { this.api.put('/business/profile', { [field]: m.id }).subscribe({ next: () => { this.toast.ok('Immagine impostata'); this.load(); }, error: e => this.toast.error(apiError(e)) }); }
  remove(m: any) { if (!confirm('Eliminare questo elemento?')) { return; } this.api.delete('/business/media/' + m.id).subscribe({ next: () => { this.toast.ok('Eliminato'); this.load(); }, error: e => this.toast.error(apiError(e)) }); }
  shift(i: number, d: number) { if (!this.items) { return; } moveItemInArray(this.items, i, i + d); this.api.put('/business/media/reorder', { ids: this.items.map(i => i.id) }).subscribe({ error: er => this.toast.error(apiError(er)) }); }
}
