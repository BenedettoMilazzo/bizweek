import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subject, debounceTime, distinctUntilChanged, switchMap, of } from 'rxjs';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError, fieldErrors } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';

@Component({
  selector: 'ins-area-locations', standalone: true, imports: [...COMMON, ...SHARED, FormsModule],
  template: `
  <div class="d-flex justify-content-between align-items-center mb-3"><h1 class="page-title">Sedi</h1><button class="btn btn-primary" (click)="edit({})"><lucide-icon name="plus" [size]="16"></lucide-icon> Nuova sede</button></div>
  <ins-spinner *ngIf="!items"></ins-spinner>
  <div class="row g-3" *ngIf="items">
    <div class="col-md-6" *ngFor="let l of items"><div class="card h-100"><div class="card-body">
      <div class="d-flex justify-content-between"><h3 class="h6 mb-1">{{ l.name }} <span class="badge text-bg-primary" *ngIf="l.is_primary">Principale</span></h3>
        <div><button class="btn btn-sm btn-link" (click)="edit(l)"><lucide-icon name="pencil" [size]="15"></lucide-icon></button><button class="btn btn-sm btn-link text-danger" (click)="remove(l)" [disabled]="l.is_primary"><lucide-icon name="trash-2" [size]="15"></lucide-icon></button></div></div>
      <div class="text-muted fs-7"><lucide-icon name="map-pin" [size]="14"></lucide-icon> {{ l.address_line }} {{ l.street_number }}, {{ l.postal_code }} {{ l.municipality?.name }} ({{ l.municipality?.province?.abbreviation }})</div>
      <div class="fs-7" *ngIf="l.phone">{{ l.phone }}</div>
    </div></div></div>
  </div>
  <div class="modal d-block" *ngIf="form" style="background:rgba(14,26,51,.5)"><div class="modal-dialog modal-lg"><div class="modal-content">
    <div class="modal-header"><h5 class="modal-title">{{ form.id ? 'Modifica sede' : 'Nuova sede' }}</h5><button class="btn-close" (click)="form = null"></button></div>
    <div class="modal-body row g-3">
      <div class="col-md-6"><label class="form-label">Nome *</label><input class="form-control" [(ngModel)]="form.name" [class.is-invalid]="err['name']"><div class="invalid-feedback">{{ err['name'] }}</div></div>
      <div class="col-md-6"><label class="form-label">Comune *</label><input class="form-control" [ngModel]="cityLabel" (ngModelChange)="q$.next($event); cityLabel = $event" [class.is-invalid]="err['municipality_id']" placeholder="Cerca comune...">
        <div class="list-group position-absolute shadow" style="z-index:10" *ngIf="cities.length"><button type="button" class="list-group-item list-group-item-action" *ngFor="let c of cities" (click)="pick(c)">{{ c.name }} ({{ c.province }})</button></div>
        <div class="invalid-feedback">{{ err['municipality_id'] }}</div></div>
      <div class="col-md-7"><label class="form-label">Indirizzo *</label><input class="form-control" [(ngModel)]="form.address_line" [class.is-invalid]="err['address_line']"><div class="invalid-feedback">{{ err['address_line'] }}</div></div>
      <div class="col-md-2"><label class="form-label">Civico</label><input class="form-control" [(ngModel)]="form.street_number"></div>
      <div class="col-md-3"><label class="form-label">CAP *</label><input class="form-control" maxlength="5" [(ngModel)]="form.postal_code" [class.is-invalid]="err['postal_code']"><div class="invalid-feedback">{{ err['postal_code'] }}</div></div>
      <div class="col-md-3"><label class="form-label">Latitudine</label><input type="number" step="any" class="form-control" [(ngModel)]="form.latitude"></div>
      <div class="col-md-3"><label class="form-label">Longitudine</label><input type="number" step="any" class="form-control" [(ngModel)]="form.longitude"></div>
      <div class="col-md-3"><label class="form-label">Telefono</label><input class="form-control" [(ngModel)]="form.phone"></div>
      <div class="col-md-3"><label class="form-label">Email</label><input type="email" class="form-control" [(ngModel)]="form.email" [class.is-invalid]="err['email']"></div>
      <div class="col-12 form-check form-switch ms-2"><input type="checkbox" class="form-check-input" id="lp" [(ngModel)]="form.is_primary"><label class="form-check-label" for="lp">Sede principale</label></div>
    </div>
    <div class="modal-footer"><button class="btn btn-light" (click)="form = null">Annulla</button><button class="btn btn-primary" (click)="save()" [disabled]="busy">Salva</button></div>
  </div></div></div>`,
})
export class AreaLocationsComponent implements OnInit {
  items: any[] | null = null; form: any = null; err: Record<string, string> = {}; busy = false; cities: any[] = []; cityLabel = ''; q$ = new Subject<string>();
  constructor(private api: ApiService, private toast: ToastService) {
    this.q$.pipe(debounceTime(250), distinctUntilChanged(), switchMap(q => q.length > 1 ? this.api.get<any[]>('/public/locations/search', { q }) : of([]))).subscribe(r => this.cities = r.slice(0, 8));
  }
  ngOnInit() { this.load(); }
  load() { this.api.get<any[]>('/business/locations').subscribe({ next: r => this.items = r, error: e => this.toast.error(apiError(e)) }); }
  edit(l: any) {
    this.err = {}; this.cities = [];
    this.form = { id: l.id, name: l.name || '', address_line: l.address_line || '', street_number: l.street_number || '', postal_code: l.postal_code || '', municipality_id: l.municipality_id, latitude: l.latitude, longitude: l.longitude, phone: l.phone, email: l.email, is_primary: !!l.is_primary };
    this.cityLabel = l.municipality ? l.municipality.name : '';
  }
  pick(c: any) { this.form.municipality_id = c.id; this.cityLabel = c.name + ' (' + c.province + ')'; this.cities = []; if (!this.form.postal_code && c.postal_codes?.length) { this.form.postal_code = c.postal_codes[0]; } }
  save() {
    this.busy = true; this.err = {};
    const { id, ...body } = this.form;
    (id ? this.api.put('/business/locations/' + id, body) : this.api.post('/business/locations', body)).subscribe({
      next: () => { this.busy = false; this.form = null; this.toast.ok('Sede salvata'); this.load(); },
      error: e => { this.busy = false; this.err = fieldErrors(e); this.toast.error(apiError(e)); },
    });
  }
  remove(l: any) { if (!confirm('Eliminare la sede "' + l.name + '"?')) { return; } this.api.delete('/business/locations/' + l.id).subscribe({ next: () => { this.toast.ok('Sede eliminata'); this.load(); }, error: e => this.toast.error(apiError(e)) }); }
}
