import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';

const DAYS = ['Lunedi', 'Martedi', 'Mercoledi', 'Giovedi', 'Venerdi', 'Sabato', 'Domenica'];
const TYPES: any = { phone: 'Telefono', mobile: 'Cellulare', whatsapp: 'WhatsApp', email: 'Email', website: 'Sito web', fax: 'Fax', pec: 'PEC' };

@Component({
  selector: 'ins-area-contacts', standalone: true, imports: [...COMMON, ...SHARED, FormsModule],
  template: `
  <h1 class="page-title mb-3">Contatti e orari</h1>
  <ins-spinner *ngIf="!loaded"></ins-spinner>
  <div class="row g-3" *ngIf="loaded">
    <div class="col-xl-6"><div class="card"><div class="card-body">
      <h2 class="section-title">Contatti</h2>
      <div class="row g-2 mb-2 align-items-center" *ngFor="let c of contacts; let i = index">
        <div class="col-4 col-md-3"><select class="form-select form-select-sm" [(ngModel)]="c.type"><option *ngFor="let t of typeKeys" [value]="t">{{ types[t] }}</option></select></div>
        <div class="col-8 col-md-5"><input class="form-control form-control-sm" [(ngModel)]="c.value" [placeholder]="c.type === 'website' ? 'https://' : ''"></div>
        <div class="col-6 col-md-2 form-check ms-2 ms-md-0"><input type="radio" class="form-check-input" name="prim" [checked]="c.is_primary" (change)="primary(c)" [id]="'p'+i"><label class="form-check-label fs-7" [for]="'p'+i">Principale</label></div>
        <div class="col-4 col-md-1 form-check form-switch"><input type="checkbox" class="form-check-input" [(ngModel)]="c.is_public" title="Pubblico"></div>
        <div class="col-1"><button class="btn btn-sm btn-link text-danger" (click)="contacts.splice(i, 1)" title="Rimuovi"><lucide-icon name="trash-2" [size]="16"></lucide-icon></button></div>
      </div>
      <div class="fs-7 text-muted mb-2">L'interruttore indica se il contatto e' visibile pubblicamente.</div>
      <button class="btn btn-sm btn-outline-secondary me-2" (click)="contacts.push({ type: 'phone', value: '', is_primary: !contacts.length, is_public: true })"><lucide-icon name="plus" [size]="15"></lucide-icon> Aggiungi</button>
      <button class="btn btn-sm btn-primary" (click)="saveContacts()" [disabled]="busy">Salva contatti</button>
    </div></div></div>
    <div class="col-xl-6"><div class="card"><div class="card-body">
      <h2 class="section-title">Orari settimanali</h2>
      <div class="border-bottom py-2" *ngFor="let d of week; let i = index">
        <div class="d-flex align-items-center gap-2 flex-wrap">
          <strong style="width:95px">{{ days[i] }}</strong>
          <div class="form-check form-switch m-0"><input class="form-check-input" type="checkbox" [(ngModel)]="d.closed" [id]="'c'+i"><label class="form-check-label fs-7" [for]="'c'+i">Chiuso</label></div>
          <ng-container *ngIf="!d.closed">
            <div class="d-flex gap-1 align-items-center" *ngFor="let s of d.slots; let j = index">
              <input type="time" class="form-control form-control-sm" style="width:105px" [(ngModel)]="s.opens_at"> – <input type="time" class="form-control form-control-sm" style="width:105px" [(ngModel)]="s.closes_at">
              <button class="btn btn-sm btn-link text-danger p-0" *ngIf="d.slots.length > 1" (click)="d.slots.splice(j, 1)"><lucide-icon name="x" [size]="14"></lucide-icon></button>
            </div>
            <button class="btn btn-sm btn-link p-0" *ngIf="d.slots.length < 3" (click)="d.slots.push({ opens_at: '15:00', closes_at: '19:00' })">+ fascia</button>
          </ng-container>
        </div>
      </div>
      <button class="btn btn-sm btn-outline-secondary mt-2 me-2" (click)="copyMonday()">Copia lunedi su tutti i feriali</button>
      <button class="btn btn-sm btn-primary mt-2" (click)="saveHours()" [disabled]="busy">Salva orari</button>
    </div></div>
    <div class="card mt-3"><div class="card-body">
      <h2 class="section-title">Aperture e chiusure straordinarie</h2>
      <div class="row g-2 mb-2 align-items-center" *ngFor="let s of special; let i = index">
        <div class="col-md-3"><input type="date" class="form-control form-control-sm" [(ngModel)]="s.date"></div>
        <div class="col-md-2 form-check form-switch ms-2 ms-md-0"><input type="checkbox" class="form-check-input" [(ngModel)]="s.is_closed"> <span class="fs-7">Chiuso</span></div>
        <div class="col-md-2"><input type="time" class="form-control form-control-sm" [(ngModel)]="s.opens_at" [disabled]="s.is_closed"></div>
        <div class="col-md-2"><input type="time" class="form-control form-control-sm" [(ngModel)]="s.closes_at" [disabled]="s.is_closed"></div>
        <div class="col-md-2"><input class="form-control form-control-sm" placeholder="Nota" [(ngModel)]="s.note" maxlength="150"></div>
        <div class="col-md-1"><button class="btn btn-sm btn-link text-danger" (click)="special.splice(i, 1)"><lucide-icon name="trash-2" [size]="15"></lucide-icon></button></div>
      </div>
      <button class="btn btn-sm btn-outline-secondary me-2" (click)="special.push({ date: '', is_closed: true, opens_at: null, closes_at: null, note: '' })"><lucide-icon name="plus" [size]="15"></lucide-icon> Aggiungi data</button>
      <button class="btn btn-sm btn-primary" (click)="saveSpecial()" [disabled]="busy">Salva</button>
    </div></div></div>
  </div>`,
})
export class AreaContactsComponent implements OnInit {
  loaded = false; busy = false; contacts: any[] = []; week: any[] = []; special: any[] = []; days = DAYS; types = TYPES; typeKeys = Object.keys(TYPES);
  constructor(private api: ApiService, private toast: ToastService) {}
  ngOnInit() {
    forkJoin({ c: this.api.get<any[]>('/business/contacts'), h: this.api.get<any[]>('/business/opening-hours'), s: this.api.get<any[]>('/business/special-hours') }).subscribe({ next: r => {
      this.contacts = r.c.map(c => ({ type: c.type, value: c.value, label: c.label, is_primary: !!c.is_primary, is_public: c.is_public !== false, location_id: c.location_id }));
      this.week = DAYS.map((_, i) => {
        const rows = r.h.filter(h => h.weekday === i + 1 && !h.location_id);
        const open = rows.filter(h => !h.is_closed && h.opens_at);
        return { closed: !open.length, slots: open.length ? open.map(h => ({ opens_at: h.opens_at.slice(0, 5), closes_at: h.closes_at?.slice(0, 5) })) : [{ opens_at: '09:00', closes_at: '18:00' }] };
      });
      this.special = r.s.map(s => ({ date: (s.date || '').slice(0, 10), is_closed: !!s.is_closed, opens_at: s.opens_at?.slice(0, 5) ?? null, closes_at: s.closes_at?.slice(0, 5) ?? null, note: s.note }));
      this.loaded = true;
    }, error: e => this.toast.error(apiError(e)) });
  }
  primary(c: any) { this.contacts.forEach(x => x.is_primary = x === c); }
  copyMonday() { for (let i = 1; i < 5; i++) { this.week[i] = JSON.parse(JSON.stringify(this.week[0])); } }
  private run(o: any, m: string) { this.busy = true; o.subscribe({ next: () => { this.busy = false; this.toast.ok(m); }, error: (e: any) => { this.busy = false; this.toast.error(apiError(e)); } }); }
  saveContacts() { this.run(this.api.put('/business/contacts', { items: this.contacts.filter(c => c.value?.trim()) }), 'Contatti salvati'); }
  saveHours() {
    const items: any[] = [];
    this.week.forEach((d, i) => d.closed ? items.push({ weekday: i + 1, slot: 1, is_closed: true }) : d.slots.forEach((s: any, j: number) => items.push({ weekday: i + 1, slot: j + 1, is_closed: false, opens_at: s.opens_at, closes_at: s.closes_at })));
    this.run(this.api.put('/business/opening-hours', { items }), 'Orari salvati');
  }
  saveSpecial() { this.run(this.api.put('/business/special-hours', { items: this.special.filter(s => s.date).map(s => s.is_closed ? { date: s.date, is_closed: true, note: s.note || null } : s) }), 'Date speciali salvate'); }
}
