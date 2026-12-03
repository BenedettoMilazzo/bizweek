import { Injectable, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { BehaviorSubject, Observable, tap, of, map, catchError } from 'rxjs';
import { ApiService } from './api.service';

export interface Membership { id: number; uuid: string; name: string; slug: string; status: string; role: string; plan?: string; }
export interface User { id: number; first_name: string; last_name: string; email: string; email_verified?: boolean; email_verified_at?: string; platform_roles?: string[]; platform_permissions?: string[]; two_factor_enabled?: boolean; businesses?: Membership[]; }

const TOKEN = 'ins_token';
const BIZ = 'ins_business';

/** Sessione: token Sanctum (localStorage, solo browser), utente corrente e attivita' selezionata. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly user$ = new BehaviorSubject<User | null>(null);
  readonly business$ = new BehaviorSubject<Membership | null>(null);
  private loaded = false;
  readonly isBrowser: boolean;

  constructor(private api: ApiService, @Inject(PLATFORM_ID) pid: object) {
    this.isBrowser = isPlatformBrowser(pid);
  }

  get token(): string | null { return this.isBrowser ? localStorage.getItem(TOKEN) : null; }
  get businessId(): string | null { return this.business$.value ? String(this.business$.value.id) : (this.isBrowser ? localStorage.getItem(BIZ) : null); }
  get user(): User | null { return this.user$.value; }
  /** Qualsiasi ruolo di piattaforma (anche ruoli personalizzati creati in Impostazioni > Ruoli e permessi). */
  get isAdmin(): boolean { return (this.user?.platform_roles || []).some(r => r !== 'customer'); }
  get isCustomer(): boolean { return !this.isAdmin && (this.user?.platform_roles || []).includes('customer'); }
  /** Permesso granulare del backoffice (il super admin li ha tutti). */
  can(perm: string): boolean { return this.isSuperAdmin || !!this.user?.platform_permissions?.includes(perm); }
  get isSuperAdmin(): boolean {
    const roles = this.user?.platform_roles || [];
    return roles.includes('super_admin') || roles.includes('admin');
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
    const u: User = d.user ? { ...d.user, businesses: d.businesses ?? d.user.businesses, platform_roles: d.platform_roles ?? d.user.platform_roles } : d;
    this.user$.next(u);
    const list = u.businesses || [];
    const saved = this.isBrowser ? localStorage.getItem(BIZ) : null;
    const current = list.find(b => String(b.id) === saved) || list[0] || null;
    this.selectBusiness(current);
    return u;
  }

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
  }

  selectBusiness(b: Membership | null): void {
    this.business$.next(b);
    if (this.isBrowser) { b ? localStorage.setItem(BIZ, String(b.id)) : localStorage.removeItem(BIZ); }
  }
}
