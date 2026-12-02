import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';

@Component({
  selector: 'ins-area-reviews', standalone: true, imports: [...COMMON, ...SHARED, FormsModule],
  template: `
  <div class="d-flex justify-content-between align-items-center mb-3"><h1 class="page-title">Recensioni</h1>
    <select class="form-select w-auto" [(ngModel)]="status" (change)="load(1)"><option value="">Tutte</option><option value="published">Pubblicate</option><option value="pending">In moderazione</option></select></div>
  <ins-spinner *ngIf="!items"></ins-spinner>
  <ins-empty *ngIf="items && !items.length" icon="message-square-quote" title="Nessuna recensione"></ins-empty>
  <div class="card mb-3" *ngFor="let r of items"><div class="card-body">
    <div class="d-flex justify-content-between"><div><ins-stars [value]="r.rating"></ins-stars> <strong class="ms-1">{{ r.title }}</strong></div><span class="badge" [ngClass]="r.status === 'published' ? 'text-bg-success' : 'text-bg-warning'">{{ r.status === 'published' ? 'Pubblicata' : 'In moderazione' }}</span></div>
    <div class="fs-7 text-muted mb-2">{{ r.author_name }} &middot; {{ r.created_at | date:'d MMM y':'':'it' }}</div>
    <p class="mb-2">{{ r.body }}</p>
    <div class="bg-light rounded p-2 fs-7 mb-2" *ngIf="r.reply_body"><strong>La tua risposta:</strong> {{ r.reply_body }}</div>
    <div *ngIf="open === r.id" class="mb-2"><textarea class="form-control mb-2" rows="3" [(ngModel)]="reply" maxlength="2000" placeholder="Scrivi una risposta pubblica"></textarea><button class="btn btn-sm btn-primary me-2" (click)="send(r)" [disabled]="busy || reply.length < 2">Pubblica risposta</button><button class="btn btn-sm btn-light" (click)="open = null">Annulla</button></div>
    <div *ngIf="reporting === r.id" class="mb-2 row g-2"><div class="col-md-4"><select class="form-select form-select-sm" [(ngModel)]="reason"><option value="spam">Spam</option><option value="offensive">Offensiva</option><option value="fake">Falsa</option><option value="wrong_info">Informazioni errate</option><option value="other">Altro</option></select></div><div class="col-md-6"><input class="form-control form-control-sm" [(ngModel)]="reportMsg" placeholder="Dettagli"></div><div class="col-md-2"><button class="btn btn-sm btn-danger w-100" (click)="report(r)">Segnala</button></div></div>
    <button class="btn btn-sm btn-outline-primary me-2" (click)="open = r.id; reply = r.reply_body || ''" *ngIf="r.status === 'published'"><lucide-icon name="message-circle" [size]="14"></lucide-icon> {{ r.reply_body ? 'Modifica risposta' : 'Rispondi' }}</button>
    <button class="btn btn-sm btn-outline-danger" (click)="reporting = r.id"><lucide-icon name="flag" [size]="14"></lucide-icon> Segnala</button>
  </div></div>
  <ins-pager [meta]="meta" (go)="load($event)"></ins-pager>`,
})
export class AreaReviewsComponent implements OnInit {
  items: any[] | null = null; meta: any; status = ''; open: number | null = null; reporting: number | null = null; reply = ''; reason = 'spam'; reportMsg = ''; busy = false;
  constructor(private api: ApiService, private toast: ToastService) {}
  ngOnInit() { this.load(1); }
  load(page: number) { this.api.page<any>('/business/reviews', { page, status: this.status }).subscribe({ next: r => { this.items = r.items; this.meta = r.meta; }, error: e => this.toast.error(apiError(e)) }); }
  send(r: any) { this.busy = true; this.api.post('/business/reviews/' + r.id + '/reply', { body: this.reply }).subscribe({ next: () => { this.busy = false; this.open = null; this.toast.ok('Risposta pubblicata'); this.load(this.meta?.pagination?.page || 1); }, error: e => { this.busy = false; this.toast.error(apiError(e)); } }); }
  report(r: any) { this.api.post('/business/reviews/' + r.id + '/report', { reason: this.reason, message: this.reportMsg || null }).subscribe({ next: () => { this.reporting = null; this.toast.ok('Segnalazione inviata alla moderazione'); }, error: e => this.toast.error(apiError(e)) }); }
}
