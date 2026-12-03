import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged, switchMap, of } from 'rxjs';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError, fieldErrors } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { ToastService } from '../../core/toast.service';
import { environment } from '../../../environments/environment';

/** Creazione di una nuova attivita' (anche da utente senza attivita'). */
@Component({
  selector: 'ins-new-business', standalone: true, imports: [...COMMON, ...SHARED, FormsModule],
  template: `
  <div class="container py-4" style="max-width:820px">
  <h1 class="page-title mb-1">Registra la tua attivita'</h1><p class="text-muted">La scheda viene creata in bozza: potrai completarla e inviarla per la pubblicazione.</p>
  <div class="card"><form class="card-body row g-3" (ngSubmit)="save()">
    <div class="col-md-8"><label class="form-label">Nome attivita' *</label><input class="form-control" name="n" [(ngModel)]="f.name" [class.is-invalid]="err['name']" required><div class="invalid-feedback">{{ err['name'] }}</div></div>
    <div class="col-md-4"><label class="form-label">Partita IVA</label><input class="form-control" name="v" [(ngModel)]="f.vat_number" [class.is-invalid]="err['vat_number']"><div class="invalid-feedback">{{ err['vat_number'] }}</div></div>
    <div class="col-12"><label class="form-label">Descrizione breve</label><input class="form-control" name="sd" maxlength="300" [(ngModel)]="f.short_description"></div>
    <div class="col-md-6"><label class="form-label">Categoria *</label><select class="form-select" name="c" [(ngModel)]="f.category_id" [class.is-invalid]="err['category_id']"><option *ngFor="let c of cats" [ngValue]="c.id" [disabled]="c.depth === 0">{{ c.depth ? '— ' : '' }}{{ c.name }}</option></select><div class="invalid-feedback">{{ err['category_id'] }}</div></div>
    <div class="col-md-6 position-relative"><label class="form-label">Comune *</label><input class="form-control" name="city" [ngModel]="cityLabel" (ngModelChange)="cityLabel = $event; q$.next($event)" [class.is-invalid]="err['location.municipality_id']" autocomplete="off">
      <div class="list-group position-absolute shadow w-100" style="z-index:10" *ngIf="cities.length"><button type="button" class="list-group-item list-group-item-action" *ngFor="let c of cities" (click)="pick(c)">{{ c.name }} ({{ c.province }})</button></div>
      <div class="invalid-feedback">{{ err['location.municipality_id'] }}</div></div>
    <div class="col-md-7"><label class="form-label">Indirizzo *</label><input class="form-control" name="a" [(ngModel)]="f.location.address_line" [class.is-invalid]="err['location.address_line']"><div class="invalid-feedback">{{ err['location.address_line'] }}</div></div>
    <div class="col-md-2"><label class="form-label">Civico</label><input class="form-control" name="sn" [(ngModel)]="f.location.street_number"></div>
    <div class="col-md-3"><label class="form-label">CAP *</label><input class="form-control" name="pc" maxlength="5" [(ngModel)]="f.location.postal_code" [class.is-invalid]="err['location.postal_code']"><div class="invalid-feedback">{{ err['location.postal_code'] }}</div></div>
    <div class="col-12"><button class="btn btn-accent btn-lg" [disabled]="busy">Crea attivita'</button></div>
  </form></div></div>`,
})
export class NewBusinessComponent implements OnInit {
  f: any = { name: '', vat_number: '', short_description: '', category_id: null, location: { address_line: '', street_number: '', postal_code: '', municipality_id: null } };
  cats: any[] = []; cities: any[] = []; cityLabel = ''; q$ = new Subject<string>(); err: Record<string, string> = {}; busy = false;
  constructor(private api: ApiService, private auth: AuthService, private toast: ToastService, private router: Router, private route: ActivatedRoute) {
    this.q$.pipe(debounceTime(250), distinctUntilChanged(), switchMap(q => q.length > 1 ? this.api.get<any[]>('/public/locations/search', { q }) : of([]))).subscribe(r => this.cities = r.slice(0, 8));
  }
  selectedPlan = ''; selectedInterval: 'month' | 'year' = 'month';
  ngOnInit() {
    this.selectedPlan = (this.route.snapshot.queryParamMap.get('plan') || '').toUpperCase();
    this.selectedInterval = (this.route.snapshot.queryParamMap.get('interval') || 'month') as 'month' | 'year';
    this.api.get<any[]>('/public/categories').subscribe(r => { const flat: any[] = []; const w = (l: any[]) => l.forEach(c => { flat.push(c); w(c.children || []); }); w(r); this.cats = flat; });
  }
  pick(c: any) { this.f.location.municipality_id = c.id; this.cityLabel = c.name + ' (' + c.province + ')'; this.cities = []; if (c.postal_codes?.length === 1 || !this.f.location.postal_code) { this.f.location.postal_code = c.postal_codes?.[0] || ''; } }
  save() {
    this.busy = true; this.err = {};
    const body = { ...this.f, vat_number: this.f.vat_number || null };
    this.api.post<any>('/businesses', body).subscribe({
      next: b => this.auth.refresh().subscribe(() => {
        const m = this.auth.user?.businesses?.find(x => x.id === b.id); if (m) { this.auth.selectBusiness(m); }
        if (this.selectedPlan && this.selectedPlan !== 'FREE') { this.startCheckout(); return; }
        this.busy = false; this.toast.ok('Attivita\' creata'); this.router.navigate(['/area']);
      }),
      error: e => { this.busy = false; this.err = fieldErrors(e); this.toast.error(apiError(e)); },
    });
  }
  private startCheckout() {
    const back = environment.siteUrl + '/area/abbonamento';
    this.api.post<any>('/subscription/checkout', { plan_code: this.selectedPlan, interval: this.selectedInterval, success_url: back + '?checkout=success', cancel_url: back + '?checkout=cancel' }).subscribe({
      next: r => { this.busy = false; if (r?.url) { window.location.href = r.url; } else { this.router.navigate(['/area/abbonamento']); } },
      error: e => { this.busy = false; this.toast.error(apiError(e)); this.router.navigate(['/area/abbonamento']); },
    });
  }
}

/** Accettazione invito al team (/inviti/:token). */
@Component({
  selector: 'ins-invite', standalone: true, imports: [...COMMON, ...SHARED],
  template: `<div class="container py-5 text-center" style="max-width:560px"><ins-spinner *ngIf="!msg"></ins-spinner><div *ngIf="msg" class="alert" [ngClass]="ok ? 'alert-success' : 'alert-danger'">{{ msg }}</div><a *ngIf="ok" routerLink="/area" class="btn btn-primary">Vai all'area riservata</a></div>`,
})
export class InviteComponent implements OnInit {
  msg = ''; ok = false;
  constructor(private api: ApiService, private route: ActivatedRoute, private auth: AuthService) {}
  ngOnInit() {
    this.api.post('/invitations/' + this.route.snapshot.paramMap.get('token') + '/accept').subscribe({
      next: () => this.auth.refresh().subscribe(() => { this.ok = true; this.msg = 'Invito accettato: ora fai parte del team.'; }),
      error: e => this.msg = apiError(e),
    });
  }
}
