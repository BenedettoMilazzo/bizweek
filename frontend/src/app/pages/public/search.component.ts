import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService } from '../../core/api.service';
import { SeoService } from '../../core/seo.service';

@Component({
  selector: 'ins-search', standalone: true, imports: [...COMMON, ...SHARED, FormsModule],
  template: `
  <div class="container py-4">
    <form class="row g-2 align-items-end mb-3" (ngSubmit)="apply()">
      <div class="col-md-4"><label class="form-label">Cosa</label>
        <div class="ins-input-icon"><span class="ico"><lucide-icon name="search" [size]="16"></lucide-icon></span>
        <input class="form-control" name="q" [(ngModel)]="f.q" placeholder="es. pizzeria"></div></div>
      <div class="col-md-3"><label class="form-label">Dove</label>
        <div class="ins-input-icon"><span class="ico"><lucide-icon name="map-pin" [size]="16"></lucide-icon></span>
        <input class="form-control" name="where" [(ngModel)]="f.where" placeholder="comune, provincia o regione"></div></div>
      <div class="col-md-3"><label class="form-label">Categoria</label>
        <select class="form-select" name="category" [(ngModel)]="f.category"><option value="">Tutte</option>
          <optgroup *ngFor="let c of cats" [label]="c.name"><option [value]="c.slug">{{ c.name }} (tutte)</option><option *ngFor="let s of c.children" [value]="s.slug">{{ s.name }}</option></optgroup>
        </select></div>
      <div class="col-md-2 d-grid"><button class="btn btn-primary">Cerca</button></div>
      <div class="col-12 d-flex flex-wrap gap-3 align-items-center fs-7">
        <div class="form-check"><input class="form-check-input" type="checkbox" id="on" name="open_now" [(ngModel)]="f.open_now" (change)="apply()"><label class="form-check-label" for="on">Aperto ora</label></div>
        <div class="form-check"><input class="form-check-input" type="checkbox" id="ver" name="verified" [(ngModel)]="f.verified" (change)="apply()"><label class="form-check-label" for="ver">Verificate</label></div>
        <select class="form-select form-select-sm w-auto" name="min_rating" [(ngModel)]="f.min_rating" (change)="apply()"><option value="">Qualsiasi voto</option><option value="4">4+ stelle</option><option value="3">3+ stelle</option></select>
        <select class="form-select form-select-sm w-auto" name="sort" [(ngModel)]="f.sort" (change)="apply()"><option value="relevance">Rilevanza</option><option value="rating">Valutazione</option><option value="recent">Piu' recenti</option><option value="name">Nome</option><option value="distance" [disabled]="!f.lat">Distanza</option></select>
        <button type="button" class="btn btn-sm btn-outline-secondary" (click)="nearMe()"><lucide-icon name="navigation" [size]="14"></lucide-icon> Vicino a me</button>
        <span *ngIf="f.lat" class="badge badge-soft">Entro {{ f.radius_km || 10 }} km dalla tua posizione <a class="ms-1 cursor-pointer" (click)="f.lat=null;f.lng=null;apply()">&times;</a></span>
      </div>
    </form>
    <h1 class="h4 mb-3">{{ heading }}</h1>
    <ins-spinner *ngIf="loading"></ins-spinner>
    <div class="row g-3" *ngIf="!loading">
      <div class="col-sm-6 col-lg-4 col-xl-3" *ngFor="let b of items"><ins-business-card [b]="b"></ins-business-card></div>
    </div>
    <ins-empty *ngIf="!loading && !items.length" icon="search" title="Nessuna attivita' trovata" text="Prova a modificare i filtri o ad allargare la zona."></ins-empty>
    <ins-pager [meta]="meta" (go)="page($event)"></ins-pager>
  </div>`,
})
export class SearchComponent implements OnInit {
  f: any = { q: '', where: '', category: '', sort: 'relevance', min_rating: '', open_now: false, verified: false, lat: null, lng: null };
  items: any[] = []; meta: any; loading = true; cats: any[] = [];
  constructor(private api: ApiService, private route: ActivatedRoute, private router: Router, private seo: SeoService) {}
  get heading() { const t = this.meta?.pagination?.total ?? 0; return `${t} risultat${t === 1 ? 'o' : 'i'}` + (this.f.q ? ` per "${this.f.q}"` : '') + (this.f.where ? ` a ${this.f.where}` : ''); }
  ngOnInit() {
    this.api.get<any[]>('/public/categories').subscribe(c => this.cats = c);
    this.route.queryParams.subscribe(p => {
      this.f = { ...this.f, ...p, open_now: p['open_now'] === '1', verified: p['verified'] === '1' };
      this.seo.set({ title: (p['q'] ? p['q'] + ' ' : 'Attivita\' ') + (p['where'] ? 'a ' + p['where'] : 'in Italia'), path: '/cerca', noindex: true });
      this.load(+p['page'] || 1);
    });
  }
  load(page: number) {
    this.loading = true;
    const q = { ...this.f, open_now: this.f.open_now ? 1 : null, verified: this.f.verified ? 1 : null, page, per_page: 24 };
    this.api.page<any>('/public/search', q).subscribe({ next: r => { this.items = r.items; this.meta = r.meta; this.loading = false; }, error: () => { this.items = []; this.loading = false; } });
  }
  apply() {
    const qp: any = { ...this.f, open_now: this.f.open_now ? 1 : null, verified: this.f.verified ? 1 : null, page: null };
    Object.keys(qp).forEach(k => (qp[k] === '' || qp[k] === false) && (qp[k] = null));
    this.router.navigate(['/cerca'], { queryParams: qp });
  }
  page(n: number) { this.router.navigate(['/cerca'], { queryParams: { page: n }, queryParamsHandling: 'merge' }); }
  nearMe() {
    if (!navigator.geolocation) { return; }
    navigator.geolocation.getCurrentPosition(pos => { this.f.lat = pos.coords.latitude.toFixed(5); this.f.lng = pos.coords.longitude.toFixed(5); try { localStorage.setItem('ins_visitor_geo', JSON.stringify({ latitude: this.f.lat, longitude: this.f.lng })); } catch {} this.f.sort = 'distance'; this.f.where = ''; this.apply(); });
  }
}
