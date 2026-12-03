import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from './auth.service';

/** Sul server (SSR) le aree riservate non hanno token: si rende la shell e il browser ricontrolla. */
export const authGuard: CanActivateFn = (_r, state) => {
  const auth = inject(AuthService); const router = inject(Router);
  if (!auth.isBrowser) { return true; }
  return auth.ensure().pipe(map(u => u ? true : router.createUrlTree(['/accedi'], { queryParams: { r: state.url } })));
};

export const businessGuard: CanActivateFn = (_r, state) => {
  const auth = inject(AuthService); const router = inject(Router);
  if (!auth.isBrowser) { return true; }
  return auth.ensure().pipe(map(u => {
    if (!u) { return router.createUrlTree(['/accedi'], { queryParams: { r: state.url } }); }
    return (u.businesses?.length ?? 0) > 0 ? true : router.createUrlTree(['/area/nuova-attivita']);
  }));
};

export const customerGuard: CanActivateFn = (_r, state) => {
  const auth = inject(AuthService); const router = inject(Router);
  if (!auth.isBrowser) { return true; }
  return auth.ensure().pipe(map(u => {
    if (!u) { return router.createUrlTree(['/accedi'], { queryParams: { r: state.url } }); }
    return auth.isCustomer ? true : router.createUrlTree(['/area']);
  }));
};

export const adminGuard: CanActivateFn = (_r, state) => {
  const auth = inject(AuthService); const router = inject(Router);
  if (!auth.isBrowser) { return true; }
  return auth.ensure().pipe(map(u => {
    if (!u) { return router.createUrlTree(['/accedi'], { queryParams: { r: state.url } }); }
    if (auth.isAdmin) { return true; }
    return router.createUrlTree(['/errore/403'], { queryParams: { from: state.url } });
  }));
};

/**
 * Permesso granulare sulle sezioni admin.
 * Usa `data.perm` (stringa o array OR). In mancanza di permesso → /admin/errore/403.
 */
export const sectionGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthService); const router = inject(Router);
  if (!auth.isBrowser) { return true; }
  const raw = route.data?.['perm'] as string | string[] | undefined;
  if (!raw) { return true; }
  const perms = Array.isArray(raw) ? raw : [raw];
  return auth.ensure().pipe(map(() => {
    if (auth.isSuperAdmin || perms.some(p => auth.can(p))) { return true; }
    return router.createUrlTree(['/admin/errore/403'], { queryParams: { from: state.url } });
  }));
};
