import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { COMMON, SHARED } from '../../shared/shared';
import { ApiService, apiError, fieldErrors } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { ToastService } from '../../core/toast.service';
import { SiteSettings } from '../../core/site-settings.service';

/** Account > Sicurezza: profilo, cambio password e autenticazione a due fattori (TOTP). */
@Component({
  selector: 'ins-area-security', standalone: true, imports: [...COMMON, ...SHARED, FormsModule],
  styles: [`.qr ::ng-deep svg { width: 200px; height: 200px; } .codes { font-family: ui-monospace, monospace; columns: 2; }`],
  template: `
  <h1 class="page-title">Sicurezza account</h1>
  <p class="text-muted">Dati personali, password e verifica in due passaggi.</p>
  <div class="alert alert-warning" *ngIf="required && !st?.enabled"><strong>Verifica in due passaggi obbligatoria.</strong> Per accedere al backoffice attiva l'autenticazione a due fattori.</div>

  <div class="row g-4">
    <div class="col-lg-6">
      <section class="card mb-4"><div class="card-body">
        <h2 class="section-title mb-3">Dati personali</h2>
        <form (ngSubmit)="saveProfile()">
          <div class="row g-2">
            <div class="col-6"><label class="form-label" for="fn">Nome</label><input id="fn" class="form-control" name="fn" [(ngModel)]="p.first_name" required [class.is-invalid]="pe['first_name']"><div class="invalid-feedback">{{ pe['first_name'] }}</div></div>
            <div class="col-6"><label class="form-label" for="ln">Cognome</label><input id="ln" class="form-control" name="ln" [(ngModel)]="p.last_name" required [class.is-invalid]="pe['last_name']"><div class="invalid-feedback">{{ pe['last_name'] }}</div></div>
            <div class="col-6"><label class="form-label" for="ph">Telefono</label><input id="ph" class="form-control" name="ph" [(ngModel)]="p.phone"></div>
            <div class="col-6"><label class="form-label">Email</label><input class="form-control" [value]="auth.user?.email" disabled></div>
          </div>
          <button class="btn btn-primary mt-3" [disabled]="busy">Salva</button>
        </form>
      </div></section>

      <section class="card mb-4"><div class="card-body">
        <h2 class="section-title mb-3">Cambia password</h2>
        <form (ngSubmit)="changePassword()">
          <div class="mb-2"><label class="form-label" for="cp">Password attuale</label><input id="cp" type="password" class="form-control" name="cp" [(ngModel)]="pw.current_password" autocomplete="current-password" [class.is-invalid]="we['current_password']"><div class="invalid-feedback">{{ we['current_password'] }}</div></div>
          <div class="mb-2"><label class="form-label" for="np">Nuova password</label><input id="np" type="password" class="form-control" name="np" [(ngModel)]="pw.password" autocomplete="new-password" [class.is-invalid]="we['password']"><div class="invalid-feedback">{{ we['password'] }}</div>
            <div class="form-text">Almeno {{ minLen }} caratteri, maiuscole, minuscole e numeri.</div></div>
          <div class="mb-2"><label class="form-label" for="np2">Ripeti nuova password</label><input id="np2" type="password" class="form-control" name="np2" [(ngModel)]="pw.password_confirmation" autocomplete="new-password"></div>
          <button class="btn btn-outline-primary mt-2" [disabled]="busy || !pw.current_password || !pw.password">Aggiorna password</button>
        </form>
      </div></section>
    </div>

    <div class="col-lg-6">
      <section class="card mb-4" id="two-factor"><div class="card-body">
        <h2 class="section-title mb-1"><lucide-icon name="shield-check" [size]="18" class="text-primary"></lucide-icon> Verifica in due passaggi</h2>
        <p class="fs-7 text-muted">Al login, oltre alla password, ti chiederemo un codice generato da un'app (Google Authenticator, Microsoft Authenticator, 1Password...).</p>
        <ins-spinner *ngIf="!st"></ins-spinner>

        <ng-container *ngIf="st?.enabled && !codes.length">
          <div class="alert alert-success fs-7"><strong>Attiva.</strong> Codici di recupero rimasti: {{ st.recovery_codes_left }}.</div>
          <form (ngSubmit)="disable()" class="d-flex gap-2 align-items-end">
            <div class="flex-grow-1"><label class="form-label" for="dp">Password per disattivare</label><input id="dp" type="password" class="form-control" name="dp" [(ngModel)]="disablePw" autocomplete="current-password"></div>
            <button class="btn btn-outline-danger" [disabled]="busy || !disablePw">Disattiva</button>
          </form>
        </ng-container>

        <ng-container *ngIf="codes.length">
          <div class="alert alert-success fs-7"><strong>Verifica in due passaggi attivata.</strong> Conserva questi codici di recupero in un posto sicuro: ognuno vale una sola volta e non verranno piu' mostrati.</div>
          <div class="codes bg-paper rounded p-3 mb-2"><div *ngFor="let c of codes">{{ c }}</div></div>
          <button class="btn btn-outline-secondary btn-sm" (click)="copyCodes()"><lucide-icon name="copy" [size]="14"></lucide-icon> Copia codici</button>
          <button class="btn btn-primary btn-sm ms-2" (click)="codes = []">Li ho salvati</button>
        </ng-container>

        <ng-container *ngIf="st && !st.enabled">
          <button class="btn btn-primary" *ngIf="!setupData" (click)="setup()" [disabled]="busy"><lucide-icon name="qr-code" [size]="16"></lucide-icon> Configura</button>
          <div *ngIf="setupData">
            <ol class="fs-7 ps-3">
              <li>Inquadra il QR code con l'app di autenticazione<span *ngIf="setupData.secret"> oppure inserisci la chiave <code>{{ setupData.secret }}</code></span>.</li>
              <li>Scrivi qui il codice a 6 cifre mostrato dall'app.</li>
            </ol>
            <div class="qr bg-white border rounded d-inline-block p-2 mb-3" [innerHTML]="qr"></div>
            <form (ngSubmit)="confirm()" class="d-flex gap-2 align-items-end">
              <div><label class="form-label" for="tc">Codice</label><input id="tc" class="form-control" name="tc" [(ngModel)]="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" [class.is-invalid]="ce"><div class="invalid-feedback">{{ ce }}</div></div>
              <button class="btn btn-primary" [disabled]="busy || code.length < 6">Conferma e attiva</button>
            </form>
          </div>
        </ng-container>
      </div></section>
    </div>
  </div>`,
})
export class AreaSecurityComponent implements OnInit {
  st: any; setupData: any; qr: SafeHtml = ''; code = ''; ce = ''; codes: string[] = []; disablePw = ''; busy = false; required = false;
  p: any = {}; pe: Record<string, string> = {};
  pw: any = { current_password: '', password: '', password_confirmation: '' }; we: Record<string, string> = {};
  minLen = 10;
  constructor(private api: ApiService, public auth: AuthService, private toast: ToastService, private san: DomSanitizer, route: ActivatedRoute, settings: SiteSettings) {
    this.required = route.snapshot.queryParamMap.has('obbligatoria');
    this.minLen = settings.get('security.password_min_length', 10);
  }
  ngOnInit() {
    if (!this.auth.isBrowser) { return; } // area riservata: dati caricati solo nel browser (con token)
    const u = this.auth.user; this.p = { first_name: u?.first_name, last_name: u?.last_name, phone: (u as any)?.phone || '' };
    this.api.get<any>('/account').subscribe(a => { const x = a.user || a; this.p = { first_name: x.first_name, last_name: x.last_name, phone: x.phone || '' }; });
    this.load();
  }
  load() { this.api.get<any>('/account/two-factor').subscribe({ next: s => this.st = s, error: e => this.toast.error(apiError(e)) }); }
  saveProfile() {
    this.busy = true; this.pe = {};
    this.api.put('/account', this.p).subscribe({ next: () => { this.busy = false; this.toast.ok('Dati salvati'); this.auth.refresh().subscribe(); }, error: e => { this.busy = false; this.pe = fieldErrors(e); this.toast.error(apiError(e)); } });
  }
  changePassword() {
    this.busy = true; this.we = {};
    this.api.put('/account/password', this.pw).subscribe({
      next: () => { this.busy = false; this.pw = { current_password: '', password: '', password_confirmation: '' }; this.toast.ok('Password aggiornata'); },
      error: e => { this.busy = false; this.we = fieldErrors(e); this.toast.error(apiError(e)); },
    });
  }
  setup() {
    this.busy = true;
    this.api.post<any>('/account/two-factor/setup').subscribe({
      next: d => { this.busy = false; this.setupData = d; this.qr = this.san.bypassSecurityTrustHtml(d.qr_svg); },
      error: e => { this.busy = false; this.toast.error(apiError(e)); },
    });
  }
  confirm() {
    this.busy = true; this.ce = '';
    this.api.post<any>('/account/two-factor/confirm', { code: this.code }).subscribe({
      next: d => { this.busy = false; this.codes = d.recovery_codes; this.setupData = null; this.code = ''; this.load(); this.auth.refresh().subscribe(); },
      error: e => { this.busy = false; this.ce = fieldErrors(e)['code'] || apiError(e); },
    });
  }
  disable() {
    this.busy = true;
    this.api.delete<any>('/account/two-factor', { password: this.disablePw }).subscribe({
      next: s => { this.busy = false; this.st = s; this.disablePw = ''; this.toast.ok('Verifica in due passaggi disattivata'); this.auth.refresh().subscribe(); },
      error: e => { this.busy = false; this.toast.error(apiError(e)); },
    });
  }
  copyCodes() { navigator.clipboard?.writeText(this.codes.join('\n')); this.toast.ok('Codici copiati'); }
}
