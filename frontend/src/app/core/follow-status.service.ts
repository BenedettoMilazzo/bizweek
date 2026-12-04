import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, of, map, catchError, shareReplay } from 'rxjs';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';

/**
 * Cache delle attivita' seguite dal cliente corrente.
 * Evita N chiamate /me/follows/status dalle card in lista/home.
 */
@Injectable({ providedIn: 'root' })
export class FollowStatusService {
  private readonly ids$ = new BehaviorSubject<Set<number>>(new Set());
  private ready = false;
  private inflight: Observable<Set<number>> | null = null;

  constructor(private api: ApiService, private auth: AuthService) {
    this.auth.user$.subscribe(u => {
      if (!u) { this.reset(); }
    });
  }

  reset(): void {
    this.ready = false;
    this.inflight = null;
    this.ids$.next(new Set());
  }

  /** Carica l'elenco follows una sola volta per sessione utente. */
  ensure(): Observable<Set<number>> {
    if (!this.auth.user || this.auth.isAdmin) {
      return of(new Set<number>());
    }
    if (this.ready) {
      return of(this.ids$.value);
    }
    if (!this.inflight) {
      this.inflight = this.api.get<any[]>('/me/follows').pipe(
        map(list => {
          const s = new Set<number>((list || []).map((f: any) => +f.business_id).filter((n: number) => !!n));
          this.ids$.next(s);
          this.ready = true;
          return s;
        }),
        catchError(() => {
          this.ready = true;
          this.ids$.next(new Set());
          return of(new Set<number>());
        }),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    }
    return this.inflight;
  }

  isFollowing(businessId: number | string | null | undefined): boolean {
    if (businessId == null) { return false; }
    return this.ids$.value.has(+businessId);
  }

  setFollowing(businessId: number | string, on: boolean): void {
    const id = +businessId;
    if (!id) { return; }
    const next = new Set(this.ids$.value);
    if (on) { next.add(id); } else { next.delete(id); }
    this.ids$.next(next);
    this.ready = true;
  }
}
