import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { COMMON } from '../../shared/shared-light';
import { ApiService, apiError } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';

interface Section { key: string; label: string; group: string; permissions: string[]; }
interface RoleAccess { id: number; name: string; label: string; users_count: number; sections: Record<string, boolean>; blocked_by_permissions: string[]; }
interface UserAccess { id: number; name: string; email: string; status: string; role: string; role_label: string; overrides: Record<string, boolean>; effective: string[]; }

/** Admin > Accessi editor: voci della sidebar abilitate per il ruolo editor (e ruoli staff personalizzati) e per il singolo editor. */
@Component({
  selector: 'ins-admin-editor-access', standalone: true, imports: [...COMMON, FormsModule],
  styles: [`
    .panel-card { border: 1px solid #E2E8F0; border-radius: 1rem; box-shadow: 0 6px 20px rgba(15,23,42,.04); }
    .grp { font-size: .7rem; text-transform: uppercase; letter-spacing: .08em; color: #64748B; font-weight: 700; margin: .9rem 0 .4rem; }
    .sec { display: flex; align-items: center; justify-content: space-between; gap: .75rem; padding: .55rem .75rem; border: 1px solid #EEF2F7; border-radius: .7rem; margin-bottom: .4rem; background: #fff; }
    .sec.off { background: #F8FAFC; color: #94A3B8; }
    .sec .perm { font-size: .72rem; color: #94A3B8; }
    .seg .btn { font-size: .75rem; padding: .2rem .55rem; }
    .chip { display: inline-block; font-size: .7rem; padding: .12rem .45rem; border-radius: 999px; background: #EEF2FF; color: #3730A3; margin: 0 .25rem .25rem 0; }
    .chip.block { background: #FEE2E2; color: #B91C1C; }
    .chip.allow { background: #DCFCE7; color: #166534; }
  `],
  template: `
  <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
    <div>
      <h1 class="page-title">Accessi editor</h1>
      <p class="text-muted mb-0">L'admin vede sempre tutte le voci. Qui scegli quali voci della sidebar (e le relative API) sono disponibili agli editor: prima per ruolo, poi eventuali eccezioni per il singolo editor.</p>
    </div>
    <button class="btn btn-outline-secondary btn-sm" (click)="load()" [disabled]="loading"><lucide-icon name="refresh-cw" [size]="14"></lucide-icon> Ricarica</button>
  </div>
  <div class="alert alert-danger" *ngIf="error">{{ error }}</div>
  <div class="text-center py-5" *ngIf="loading && !roles.length"><div class="spinner-border text-primary"></div></div>

  <div class="row g-3" *ngIf="roles.length">
    <div class="col-xl-5">
      <div class="card panel-card h-100"><div class="card-body">
        <div class="d-flex justify-content-between align-items-center gap-2 mb-2">
          <h2 class="h6 mb-0">Voci per ruolo</h2>
          <select class="form-select form-select-sm w-auto" [(ngModel)]="roleId" (ngModelChange)="pickRole()" aria-label="Ruolo" *ngIf="roles.length > 1">
            <option *ngFor="let r of roles" [ngValue]="r.id">{{ r.label }} ({{ r.users_count }})</option>
          </select>
        </div>
        <ng-container *ngIf="role">
          <p class="fs-7 text-muted mb-1">Ruolo <strong>{{ role.label }}</strong> · {{ role.users_count }} utent{{ role.users_count === 1 ? 'e' : 'i' }}. Le voci spente spariscono dalla sidebar e le relative API rispondono 403.</p>
          <ng-container *ngFor="let g of groups">
            <div class="grp">{{ g.name }}</div>
            <div class="sec" *ngFor="let s of g.items" [class.off]="!draft[s.key]">
              <div>
                <div class="fw-semibold">{{ s.label }}</div>
                <div class="perm" *ngIf="role.blocked_by_permissions.includes(s.key)"><lucide-icon name="triangle-alert" [size]="12"></lucide-icon> Il ruolo non ha il permesso richiesto ({{ s.permissions.join(' o ') }}): abilitala anche in Impostazioni › Ruoli</div>
              </div>
              <div class="form-check form-switch m-0"><input class="form-check-input" type="checkbox" role="switch" [id]="'r-' + s.key" [(ngModel)]="draft[s.key]" (ngModelChange)="dirty = true" [attr.aria-label]="s.label"></div>
            </div>
          </ng-container>
          <div class="d-flex gap-2 mt-3">
            <button class="btn btn-primary" (click)="saveRole()" [disabled]="busy || !dirty"><lucide-icon name="save" [size]="15"></lucide-icon> Salva voci del ruolo</button>
            <button class="btn btn-outline-secondary" (click)="setAll(true)" [disabled]="busy">Abilita tutte</button>
            <button class="btn btn-outline-secondary" (click)="pickRole()" [disabled]="busy || !dirty">Annulla</button>
          </div>
        </ng-container>
      </div></div>
    </div>

    <div class="col-xl-7">
      <div class="card panel-card h-100"><div class="card-body">
        <h2 class="h6">Eccezioni per singolo editor</h2>
        <p class="fs-7 text-muted">“Eredita” usa l'impostazione del ruolo; “Consenti”/“Blocca” valgono solo per quell'utente.</p>
        <div class="text-muted fs-7 py-3" *ngIf="!users.length">Nessun utente con ruolo editor. Puoi assegnarlo da Utenti.</div>
        <div class="list-group" *ngIf="users.length">
          <div class="list-group-item" *ngFor="let u of users">
            <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
              <div>
                <div class="fw-semibold">{{ u.name }} <span class="badge text-bg-light">{{ u.role_label }}</span> <span class="badge text-bg-warning" *ngIf="u.status !== 'active'">{{ u.status }}</span></div>
                <div class="fs-7 text-muted">{{ u.email }} · {{ u.effective.length }}/{{ sections.length }} voci attive</div>
                <div class="mt-1">
                  <span class="chip" [class.allow]="o.value" [class.block]="!o.value" *ngFor="let o of overrideList(u)">{{ o.value ? 'Consenti' : 'Blocca' }}: {{ label(o.key) }}</span>
                </div>
              </div>
              <button class="btn btn-sm btn-outline-primary" (click)="openUser(u)">{{ editing?.id === u.id ? 'Chiudi' : 'Modifica eccezioni' }}</button>
            </div>
            <div class="mt-3" *ngIf="editing?.id === u.id">
              <div class="table-responsive"><table class="table table-sm align-middle mb-2 fs-7">
                <thead><tr><th>Voce</th><th>Ruolo</th><th class="text-end">Per questo editor</th></tr></thead>
                <tbody>
                  <tr *ngFor="let s of sections">
                    <td>{{ s.label }}</td>
                    <td><span class="badge" [ngClass]="roleFor(u)?.sections?.[s.key] !== false ? 'text-bg-success' : 'text-bg-secondary'">{{ roleFor(u)?.sections?.[s.key] !== false ? 'Attiva' : 'Spenta' }}</span></td>
                    <td class="text-end">
                      <div class="btn-group seg" role="group" [attr.aria-label]="s.label">
                        <button type="button" class="btn" [ngClass]="userDraft[s.key] === null ? 'btn-secondary' : 'btn-outline-secondary'" (click)="userDraft[s.key] = null">Eredita</button>
                        <button type="button" class="btn" [ngClass]="userDraft[s.key] === true ? 'btn-success' : 'btn-outline-success'" (click)="userDraft[s.key] = true">Consenti</button>
                        <button type="button" class="btn" [ngClass]="userDraft[s.key] === false ? 'btn-danger' : 'btn-outline-danger'" (click)="userDraft[s.key] = false">Blocca</button>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table></div>
              <button class="btn btn-primary btn-sm" (click)="saveUser(u)" [disabled]="busy"><lucide-icon name="save" [size]="14"></lucide-icon> Salva eccezioni</button>
            </div>
          </div>
        </div>
      </div></div>
    </div>
  </div>`,
})
export class AdminEditorAccessComponent implements OnInit {
  sections: Section[] = []; roles: RoleAccess[] = []; users: UserAccess[] = [];
  groups: { name: string; items: Section[] }[] = [];
  roleId = 0; role: RoleAccess | null = null; draft: Record<string, boolean> = {}; dirty = false;
  editing: UserAccess | null = null; userDraft: Record<string, boolean | null> = {};
  loading = false; busy = false; error = '';

  constructor(private api: ApiService, private toast: ToastService) {}
  ngOnInit() { this.load(); }

  load() {
    this.loading = true; this.error = '';
    this.api.get<any>('/admin/editor-access').subscribe({
      next: d => {
        this.loading = false;
        this.sections = d.sections || []; this.roles = d.roles || []; this.users = d.users || [];
        const byGroup: Record<string, Section[]> = {};
        this.sections.forEach(s => (byGroup[s.group] ||= []).push(s));
        this.groups = Object.keys(byGroup).map(name => ({ name, items: byGroup[name] }));
        if (!this.roles.find(r => r.id === this.roleId)) { this.roleId = this.roles[0]?.id || 0; }
        this.pickRole();
        if (this.editing) { const u = this.users.find(x => x.id === this.editing!.id); this.editing = null; if (u) { this.openUser(u); } }
      },
      error: e => { this.loading = false; this.error = apiError(e); },
    });
  }

  pickRole() {
    this.role = this.roles.find(r => r.id === this.roleId) || null;
    this.draft = {}; this.dirty = false;
    this.sections.forEach(s => this.draft[s.key] = this.role ? this.role.sections[s.key] !== false : true);
  }
  setAll(v: boolean) { this.sections.forEach(s => this.draft[s.key] = v); this.dirty = true; }

  saveRole() {
    if (!this.role) { return; }
    this.busy = true;
    this.api.put<any>('/admin/editor-access/roles/' + this.role.id, { sections: { ...this.draft } }).subscribe({
      next: () => { this.busy = false; this.toast.ok(`Voci del ruolo "${this.role?.label}" salvate`); this.load(); },
      error: e => { this.busy = false; this.toast.error(apiError(e)); },
    });
  }

  roleFor(u: UserAccess): RoleAccess | undefined { return this.roles.find(r => r.name === u.role); }
  label(key: string): string { return this.sections.find(s => s.key === key)?.label || key; }
  overrideList(u: UserAccess) { return Object.keys(u.overrides || {}).map(key => ({ key, value: u.overrides[key] })); }

  openUser(u: UserAccess) {
    if (this.editing?.id === u.id) { this.editing = null; return; }
    this.editing = u; this.userDraft = {};
    this.sections.forEach(s => this.userDraft[s.key] = s.key in (u.overrides || {}) ? u.overrides[s.key] : null);
  }

  saveUser(u: UserAccess) {
    this.busy = true;
    this.api.put<any>('/admin/editor-access/users/' + u.id, { overrides: { ...this.userDraft } }).subscribe({
      next: () => { this.busy = false; this.toast.ok(`Eccezioni di ${u.name} salvate`); this.load(); },
      error: e => { this.busy = false; this.toast.error(apiError(e)); },
    });
  }
}
