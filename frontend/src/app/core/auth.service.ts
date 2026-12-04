import { Injectable, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { BehaviorSubject, Observable, tap, of, map, catchError } from 'rxjs';
import { ApiService } from './api.service';

export interface Membership {
  id: number; uuid: string; name: string; slug: string; status: string; role: string; plan?: string; permissions?: string[];
  /** Vendita online (catalogo) abilitata in fase di registrazione o dalla scheda. */
  online_sales?: boolean;
  /** products | services */
  catalog_kind?: 'products' | 'services' | string;
}
export interface User {
  id: number; first_name: string; last_name: string; email: string;
  email_verified?: boolean; email_verified_at?: string;
  platform_roles?: string[]; platform_permissions?: string[];
  access_level?: 'admin' | 'editor' | 'user' | 'customer' | string;
  admin_sections?: string[];
  two_factor_enabled?: boolean; businesses?: Membership[];
}

const TOKEN = 'ins_token';
const BIZ = 'ins_business';
/** Ruoli di piattaforma senza accesso al backoffice (allineati a AccessLevel::NON_STAFF_ROLES). */
const NON_STAFF = new Set(['user', 'customer']);

/** Sessione: token Sanctum (localStorage, solo browser), utente corrente e attivita' selezionata. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly user$ = new BehaviorSubject<User | null>(null);
  readonly business$ = new BehaviorSubject<Membership | null>(null);
  /** Abbonamento a pagamento attivo (non FREE) sull'attivita' corrente. */
  readonly subscriptionApproved$ = new BehaviorSubject<boolean>(false);
  private loaded = false;
  readonly isBrowser: boolean;

  constructor(private api: ApiService, @Inject(PLATFORM_ID) pid: object) {
    this.isBrowser = isPlatformBrowser(pid);
  }

  get token(): string | null { return this.isBrowser ? localStorage.getItem(TOKEN) : null; }
  get businessId(): string | null { return this.business$.value ? String(this.business$.value.id) : (this.isBrowser ? localStorage.getItem(BIZ) : null); }
  get user(): User | null { return this.user$.value; }
  get subscriptionApproved(): boolean { return this.subscriptionApproved$.value; }

  /**
   * Livello di accesso: admin | editor | user | customer.
   * Preferisce access_level dall'API; altrimenti lo deriva dai platform_roles.
   */
  get accessLevel(): string {
    const u = this.user;
    if (u?.access_level) { return u.access_level; }
    const roles = u?.platform_roles || [];
    if (roles.includes('super_admin') || roles.includes('admin')) { return 'admin'; }
    if (roles.some(r => !NON_STAFF.has(r))) { return 'editor'; }
    if (roles.includes('user')) { return 'user'; }
    if (roles.includes('customer')) { return 'customer'; }
    return (u?.businesses?.length ?? 0) > 0 ? 'user' : 'customer';
  }

  /** Staff backoffice (admin, editor, ruoli personalizzati). Il ruolo "user" NON e' staff. */
  get isAdmin(): boolean { return this.accessLevel === 'admin' || this.accessLevel === 'editor'; }
  get isCustomer(): boolean { return this.accessLevel === 'customer'; }
  get isBusinessUser(): boolean { return this.accessLevel === 'user'; }
  /** Permesso granulare del backoffice (il super admin li ha tutti). */
  can(perm: string): boolean { return this.isSuperAdmin || !!this.user?.platform_permissions?.includes(perm); }
  /** Permesso sull'attivita' corrente (membership.permissions). */
  canBusiness(perm: string): boolean {
    const perms = this.business$.value?.permissions;
    if (!perms?.length) { return this.isBusinessUser || this.isAdmin; }
    return perms.includes(perm) || perms.includes('*');
  }
  get isSuperAdmin(): boolean {
    const roles = this.user?.platform_roles || [];
    return roles.includes('super_admin') || roles.includes('admin') || this.accessLevel === 'admin';
  }

  /** Carica l'utente dal token salvato (una volta per sessione). */
  ensure(): Observable<User | null> {
    if (this.loaded || !this.token) { this.loaded = true; return of(this.user); }
    return this.api.get<any>('/auth/me').pipe(
      map(d => this.applyMe(d)),
      catchError(() => { this.clear(); return of(null); }),
      tap(() => this.loaded = true),
    );
  }

  private applyMe(d: any): User {
    const raw = d.user ? d.user : d;
    const u: User = {
      ...raw,
      businesses: d.businesses ?? raw.businesses,
      platform_roles: d.platform_roles ?? raw.platform_roles,
      platform_permissions: d.platform_permissions ?? raw.platform_permissions,
      access_level: d.access_level ?? raw.access_level,
      admin_sections: d.admin_sections ?? raw.admin_sections,
    };
    this.user$.next(u);
    const list = u.businesses || [];
    const saved = this.isBrowser ? localStorage.getItem(BIZ) : null;
    const current = list.find(b => String(b.id) === saved) || list[0] || null;
    this.selectBusiness(current);
    return u;
  }

  /** Aggiorna lo stato abbonamento a pagamento per l'attivita' corrente. */
  setSubscriptionApproved(ok: boolean): void { this.subscriptionApproved$.next(!!ok); }

  refresh(): Observable<User | null> { this.loaded = false; return this.ensure(); }

  /** Primo passo: se l'account ha la 2FA attiva restituisce la sfida (challenge) invece dell'utente. */
  login(email: string, password: string, headers?: Record<string, string>): Observable<{ user?: User; challenge?: string }> {
    return this.api.post<any>('/auth/login', { email, password, device_name: 'web' }, headers).pipe(
      map(d => d.two_factor_required ? { challenge: d.challenge as string } : { user: this.session(d) }),
    );
  }

  /** Secondo passo: codice dell'app di autenticazione o codice di recupero. */
  twoFactor(challenge: string, code: string, recovery = false): Observable<User> {
    return this.api.post<any>('/auth/two-factor', { challenge, device_name: 'web', ...(recovery ? { recovery_code: code } : { code }) }).pipe(map(d => this.session(d)));
  }

  private session(d: any): User {
    if (this.isBrowser) { localStorage.setItem(TOKEN, d.token); }
    const u = this.applyMe(d);
    this.loaded = true;
    return u;
  }

  register(data: any, headers?: Record<string, string>): Observable<User> {
    return this.api.post<any>('/auth/register', { ...data, device_name: 'web' }, headers).pipe(
      tap(d => { if (this.isBrowser && d.token) { localStorage.setItem(TOKEN, d.token); } }),
      map(d => this.applyMe(d)),
      tap(() => this.loaded = true),
    );
  }

  logout(): Observable<any> {
    const done = () => this.clear();
    return this.api.post('/auth/logout').pipe(tap(done), catchError(() => { done(); return of(null); }));
  }

  clear(): void {
    if (this.isBrowser) { localStorage.removeItem(TOKEN); localStorage.removeItem(BIZ); }
    this.user$.next(null);
    this.business$.next(null);
    this.subscriptionApproved$.next(false);
  }

  selectBusiness(b: Membership | null): void {
    this.business$.next(b);
    this.subscriptionApproved$.next(false);
    if (this.isBrowser) { b ? localStorage.setItem(BIZ, String(b.id)) : localStorage.removeItem(BIZ); }
  }

  /** Aggiorna campi dell'attivita' corrente senza resettare lo stato abbonamento. */
  patchBusiness(partial: Partial<Membership>): void {
    const cur = this.business$.value;
    if (!cur) { return; }
    const next = { ...cur, ...partial };
    this.business$.next(next);
    const list = this.user$.value?.businesses;
    if (list?.length) {
      const idx = list.findIndex(b => b.id === cur.id);
      if (idx >= 0) {
        const businesses = list.slice();
        businesses[idx] = { ...businesses[idx], ...partial };
        this.user$.next({ ...this.user$.value!, businesses });
      }
    }
  }
}
