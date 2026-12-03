import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { COMMON } from '../../shared/shared';
import { AuthService } from '../../core/auth.service';

type Section = 'dashboard' | 'followed' | 'orders' | 'messages' | 'coupons';

@Component({
  selector: 'ins-customer-area', standalone: true, imports: [...COMMON],
  styles: [`
    .hero { border-radius:1.2rem; padding:1.35rem 1.5rem; color:#fff; background:linear-gradient(135deg,#0F172A,#312E81); margin-bottom:1rem; }
    .hero h1 { font-weight:800; margin:0 0 .3rem; }
    .card { border:1px solid #E2E8F0; border-radius:1rem; box-shadow:0 3px 14px rgba(15,23,42,.04); }
    .empty { padding:2.5rem 1rem; text-align:center; color:#64748B; }
    .empty .ic { width:3rem; height:3rem; display:grid; place-items:center; margin:0 auto .8rem; border-radius:1rem; background:#EEF2FF; color:#4F46E5; }
  `],
  template: `
    <div class="hero">
      <div class="text-uppercase fs-8 fw-bold opacity-75 mb-1" style="letter-spacing:.08em">Area cliente</div>
      <h1 class="h3">{{ title }}</h1>
      <p class="mb-0 opacity-75">{{ subtitle }}</p>
    </div>
    <div class="card">
      <div class="empty">
        <div class="ic"><lucide-icon [name]="icon" [size]="24"></lucide-icon></div>
        <h2 class="h5">{{ emptyTitle }}</h2>
        <p class="mb-0">{{ emptyText }}</p>
      </div>
    </div>
  `,
})
export class CustomerAreaComponent implements OnInit {
  section: Section = 'dashboard';
  title = 'Dashboard'; subtitle = 'Tieni sotto controllo le tue attività, ordini e comunicazioni.';
  emptyTitle = ''; emptyText = ''; icon = 'layout-dashboard';

  constructor(private route: ActivatedRoute, public auth: AuthService) {}

  ngOnInit() {
    this.section = (this.route.snapshot.data['section'] || 'dashboard') as Section;
    const meta: Record<Section, { title: string; subtitle: string; emptyTitle: string; emptyText: string; icon: string }> = {
      dashboard: { title: 'Dashboard', subtitle: 'Tieni sotto controllo le tue attività, ordini e comunicazioni.', emptyTitle: 'Tutto in un unico posto', emptyText: 'Qui vedrai un riepilogo delle tue attività recenti.', icon: 'layout-dashboard' },
      followed: { title: 'Schede attività seguite', subtitle: 'Le attività che vuoi ritrovare rapidamente.', emptyTitle: 'Nessuna attività seguita', emptyText: 'Quando seguirai un’attività, la troverai qui.', icon: 'heart-handshake' },
      orders: { title: 'Ordini', subtitle: 'Consulta gli ordini effettuati dai cataloghi delle attività.', emptyTitle: 'Nessun ordine', emptyText: 'Gli ordini effettuati appariranno qui.', icon: 'package' },
      messages: { title: 'Messaggi', subtitle: 'Le conversazioni con le attività che hai contattato.', emptyTitle: 'Nessun messaggio', emptyText: 'I messaggi inviati o ricevuti dalle attività appariranno qui.', icon: 'message-circle' },
      coupons: { title: 'Coupon', subtitle: 'Gestisci i coupon utilizzati e ancora disponibili.', emptyTitle: 'Nessun coupon', emptyText: 'I coupon disponibili e quelli già utilizzati appariranno qui.', icon: 'tag' },
    };
    Object.assign(this, meta[this.section] || meta.dashboard);
  }
}
