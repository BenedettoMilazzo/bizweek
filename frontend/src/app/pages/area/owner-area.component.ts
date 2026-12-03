import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { COMMON } from '../../shared/shared';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'ins-owner-area', standalone: true, imports: [...COMMON],
  styles: [`
    .hero { border-radius:1.2rem; padding:1.35rem 1.5rem; color:#fff; background:linear-gradient(135deg,#0F172A,#312E81); margin-bottom:1rem; }
    .hero h1 { font-weight:800; margin:0 0 .3rem; }
    .card { border:1px solid #E2E8F0; border-radius:1rem; box-shadow:0 3px 14px rgba(15,23,42,.04); }
    .empty { padding:2.5rem 1rem; text-align:center; color:#64748B; }
    .empty .ic { width:3rem; height:3rem; display:grid; place-items:center; margin:0 auto .8rem; border-radius:1rem; background:#EEF2FF; color:#4F46E5; }
  `],
  template: `<div class="hero"><div class="text-uppercase fs-8 fw-bold opacity-75 mb-1" style="letter-spacing:.08em">Area personale</div><h1 class="h3">{{ title }}</h1><p class="mb-0 opacity-75">{{ subtitle }}</p></div><div class="card"><div class="empty"><div class="ic"><lucide-icon [name]="icon" [size]="24"></lucide-icon></div><h2 class="h5">{{ emptyTitle }}</h2><p class="mb-0">{{ emptyText }}</p></div></div>`,
})
export class OwnerAreaComponent implements OnInit {
  title = ''; subtitle = ''; emptyTitle = ''; emptyText = ''; icon = 'chart-line';
  constructor(private route: ActivatedRoute, public auth: AuthService) {}
  ngOnInit() {
    const analytics = this.route.snapshot.data['section'] === 'analytics';
    this.title = analytics ? 'Analytics' : 'Statistiche';
    this.subtitle = analytics ? 'Analisi dell’andamento del tuo account e del percorso di attivazione.' : 'Una panoramica delle attività del tuo account.';
    this.emptyTitle = analytics ? 'Analytics in preparazione' : 'Nessuna statistica disponibile';
    this.emptyText = 'Scegli un piano e crea la tua attività per iniziare a raccogliere dati.';
    this.icon = analytics ? 'activity' : 'chart-line';
  }
}
