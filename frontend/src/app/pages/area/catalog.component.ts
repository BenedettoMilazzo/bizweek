import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError, fieldErrors } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';

@Component({
  selector: 'ins-area-catalog', standalone: true, imports: [...COMMON, ...SHARED, FormsModule, DragDropModule],
  template: `
  <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
    <h1 class="page-title">Servizi e prodotti</h1>
    <div class="d-flex gap-2"><div class="btn-group"><button class="btn" [class.btn-primary]="kind === 'services'" [class.btn-outline-primary]="kind !== 'services'" (click)="setKind('services')">Servizi</button><button class="btn" [class.btn-primary]="kind === 'products'" [class.btn-outline-primary]="kind !== 'products'" (click)="setKind('products')">Prodotti</button></div>
      <button class="btn btn-accent" (click)="edit({ is_active: true })"><lucide-icon name="plus" [size]="16"></lucide-icon> Aggiungi</button></div>
  </div>
  <ins-spinner *ngIf="!items"></ins-spinner>
  <ins-empty *ngIf="items && !items.length" icon="package" title="Nessun elemento" text="Aggiungi il primo servizio o prodotto."></ins-empty>
  <div class="card" *ngIf="items?.length"><ul class="list-group list-group-flush" cdkDropList (cdkDropListDropped)="drop($event)">
    <li class="list-group-item d-flex align-items-center gap-3" *ngFor="let it of items" cdkDrag>
      <lucide-icon name="grip-vertical" [size]="16" class="text-muted" cdkDragHandle style="cursor:grab"></lucide-icon>
      <div class="flex-grow-1"><div class="fw-semibold">{{ it.name }} <span class="badge text-bg-secondary" *ngIf="!it.is_active">Nascosto</span></div><div class="fs-7 text-muted text-truncate" style="max-width:520px">{{ it.description }}</div></div>
      <div class="text-nowrap fw-semibold" *ngIf="kind === 'services'"><span *ngIf="it.price_from != null">{{ it.price_to ? 'da ' : '' }}{{ it.price_from | euro }}<span *ngIf="it.price_to"> a {{ it.price_to | euro }}</span></span> <span class="fs-7 text-muted">{{ it.price_unit }}</span></div>
      <div class="text-nowrap fw-semibold" *ngIf="kind === 'products'"><span *ngIf="it.sale_price != null" class="text-decoration-line-through text-muted me-1">{{ it.price | euro }}</span>{{ (it.sale_price ?? it.price) | euro }}</div>
      <button class="btn btn-sm btn-link" (click)="edit(it)"><lucide-icon name="pencil" [size]="15"></lucide-icon></button>
      <button class="btn btn-sm btn-link text-danger" (click)="remove(it)"><lucide-icon name="trash-2" [size]="15"></lucide-icon></button>
    </li></ul></div>
  <div class="modal d-block" *ngIf="form" style="background:rgba(14,26,51,.5)"><div class="modal-dialog modal-lg"><div class="modal-content">
    <div class="modal-header"><h5 class="modal-title">{{ form.id ? 'Modifica' : 'Nuovo' }} {{ kind === 'services' ? 'servizio' : 'prodotto' }}</h5><button class="btn-close" (click)="form = null"></button></div>
    <div class="modal-body row g-3">
      <div class="col-md-8"><label class="form-label">Nome *</label><input class="form-control" [(ngModel)]="form.name" [class.is-invalid]="err['name']"><div class="invalid-feedback">{{ err['name'] }}</div></div>
      <div class="col-md-4 form-check form-switch pt-4 ps-5"><input type="checkbox" class="form-check-input" id="act" [(ngModel)]="form.is_active"><label class="form-check-label" for="act">Visibile</label></div>
      <div class="col-12"><label class="form-label">Descrizione</label><textarea class="form-control" rows="3" [(ngModel)]="form.description"></textarea></div>
      <ng-container *ngIf="kind === 'services'">
        <div class="col-md-3"><label class="form-label">Prezzo da (€)</label><input type="number" step="0.01" class="form-control" [(ngModel)]="form.price_from" [class.is-invalid]="err['price_from']"></div>
        <div class="col-md-3"><label class="form-label">Prezzo a (€)</label><input type="number" step="0.01" class="form-control" [(ngModel)]="form.price_to" [class.is-invalid]="err['price_to']"><div class="invalid-feedback">{{ err['price_to'] }}</div></div>
        <div class="col-md-3"><label class="form-label">Unita'</label><input class="form-control" placeholder="a persona" [(ngModel)]="form.price_unit"></div>
        <div class="col-md-3"><label class="form-label">Durata (min)</label><input type="number" class="form-control" [(ngModel)]="form.duration_min"></div>
      </ng-container>
      <ng-container *ngIf="kind === 'products'">
        <div class="col-md-3"><label class="form-label">Prezzo (€)</label><input type="number" step="0.01" class="form-control" [(ngModel)]="form.price"></div>
        <div class="col-md-3"><label class="form-label">Prezzo scontato (€)</label><input type="number" step="0.01" class="form-control" [(ngModel)]="form.sale_price" [class.is-invalid]="err['sale_price']"><div class="invalid-feedback">{{ err['sale_price'] }}</div></div>
        <div class="col-md-3"><label class="form-label">Disponibilita'</label><select class="form-select" [(ngModel)]="form.availability"><option [ngValue]="null">—</option><option value="in_stock">Disponibile</option><option value="out_of_stock">Esaurito</option><option value="on_request">Su richiesta</option><option value="preorder">Preordine</option></select></div>
        <div class="col-md-3"><label class="form-label">SKU</label><input class="form-control" [(ngModel)]="form.sku"></div>
        <div class="col-md-6"><label class="form-label">Marca</label><input class="form-control" [(ngModel)]="form.brand"></div>
      </ng-container>
      <div class="col-md-6"><label class="form-label">Immagine</label><select class="form-select" [(ngModel)]="form.media_id"><option [ngValue]="null">Nessuna</option><option *ngFor="let m of media" [ngValue]="m.id">{{ m.alt_text || m.original_name }} (#{{ m.id }})</option></select></div>
    </div>
    <div class="modal-footer"><button class="btn btn-light" (click)="form = null">Annulla</button><button class="btn btn-primary" (click)="save()" [disabled]="busy">Salva</button></div>
  </div></div></div>`,
})
export class AreaCatalogComponent implements OnInit {
  kind: 'services' | 'products' = 'services'; items: any[] | null = null; form: any = null; err: Record<string, string> = {}; busy = false; media: any[] = [];
  constructor(private api: ApiService, private toast: ToastService) {}
  ngOnInit() { this.load(); this.api.get<any[]>('/business/media').subscribe(m => this.media = m.filter(x => x.kind === 'image')); }
  setKind(k: any) { this.kind = k; this.items = null; this.load(); }
  load() { this.api.get<any[]>('/business/' + this.kind).subscribe({ next: r => this.items = r, error: e => this.toast.error(apiError(e)) }); }
  edit(it: any) { this.err = {}; this.form = { ...it, media_id: it.media_id ?? null }; }
  save() {
    const keys = this.kind === 'services' ? ['name', 'description', 'is_active', 'media_id', 'price_from', 'price_to', 'price_unit', 'duration_min'] : ['name', 'description', 'is_active', 'media_id', 'sku', 'price', 'sale_price', 'availability', 'brand'];
    const body: any = {}; keys.forEach(k => body[k] = this.form[k] === '' ? null : this.form[k] ?? null); body.is_active = !!this.form.is_active;
    this.busy = true; this.err = {};
    (this.form.id ? this.api.put(`/business/${this.kind}/${this.form.id}`, body) : this.api.post(`/business/${this.kind}`, body)).subscribe({
      next: () => { this.busy = false; this.form = null; this.toast.ok('Salvato'); this.load(); },
      error: e => { this.busy = false; this.err = fieldErrors(e); this.toast.error(apiError(e)); },
    });
  }
  remove(it: any) { if (!confirm('Eliminare "' + it.name + '"?')) { return; } this.api.delete(`/business/${this.kind}/${it.id}`).subscribe({ next: () => { this.toast.ok('Eliminato'); this.load(); }, error: e => this.toast.error(apiError(e)) }); }
  drop(e: CdkDragDrop<any[]>) {
    if (!this.items) { return; }
    moveItemInArray(this.items, e.previousIndex, e.currentIndex);
    this.api.put(`/business/${this.kind}/reorder`, { ids: this.items.map(i => i.id) }).subscribe({ error: er => { this.toast.error(apiError(er)); this.load(); } });
  }
}
