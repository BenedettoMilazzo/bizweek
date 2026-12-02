import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { ToastService } from '../../core/toast.service';

@Component({
  selector: 'ins-area-team', standalone: true, imports: [...COMMON, ...SHARED, FormsModule],
  template: `
  <h1 class="page-title mb-3">Team</h1>
  <div class="card mb-3"><div class="card-body">
    <h2 class="section-title">Invita un collaboratore</h2>
    <form class="row g-2" (ngSubmit)="invite()"><div class="col-md-8"><input type="email" class="form-control" name="em" [(ngModel)]="email" placeholder="email@esempio.it" required></div>
      <div class="col-md-4"><button class="btn btn-primary w-100" [disabled]="busy || !email"><lucide-icon name="send" [size]="16"></lucide-icon> Invia invito (editor)</button></div></form>
    <div class="fs-7 text-muted mt-2">L'editor puo' modificare scheda, contenuti e sito, ma non abbonamento, dati fiscali e team.</div>
  </div></div>
  <ins-spinner *ngIf="!members"></ins-spinner>
  <div class="card" *ngIf="members"><div class="table-responsive"><table class="table align-middle mb-0">
    <thead><tr><th>Nome</th><th>Email</th><th>Ruolo</th><th>Stato</th><th></th></tr></thead>
    <tbody><tr *ngFor="let m of members">
      <td>{{ m.name }}</td><td>{{ m.email }}</td><td>{{ m.role === 'business_owner' ? 'Titolare' : 'Editor' }}</td>
      <td><span class="badge" [ngClass]="m.accepted_at ? 'text-bg-success' : 'text-bg-warning'">{{ m.accepted_at ? 'Attivo' : 'Invitato' }}</span></td>
      <td class="text-end"><button class="btn btn-sm btn-outline-danger" *ngIf="m.role !== 'business_owner'" (click)="remove(m)">Rimuovi</button></td>
    </tr></tbody></table></div></div>`,
})
export class AreaTeamComponent implements OnInit {
  members: any[] | null = null; email = ''; busy = false;
  constructor(private api: ApiService, private auth: AuthService, private toast: ToastService) {}
  get bid() { return this.auth.businessId; }
  ngOnInit() { this.load(); }
  load() { this.api.get<any[]>(`/businesses/${this.bid}/members`).subscribe({ next: r => this.members = r, error: e => this.toast.error(apiError(e)) }); }
  invite() { this.busy = true; this.api.post(`/businesses/${this.bid}/invitations`, { email: this.email, role: 'business_editor' }).subscribe({ next: () => { this.busy = false; this.email = ''; this.toast.ok('Invito inviato'); this.load(); }, error: e => { this.busy = false; this.toast.error(apiError(e)); } }); }
  remove(m: any) { if (!confirm('Rimuovere ' + m.name + ' dal team?')) { return; } this.api.delete(`/businesses/${this.bid}/members/${m.user_id}`).subscribe({ next: () => { this.toast.ok('Membro rimosso'); this.load(); }, error: e => this.toast.error(apiError(e)) }); }
}
