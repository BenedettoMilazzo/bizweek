import { inject } from '@angular/core';
import { CanActivateFn, CanMatchFn, Router } from '@angular/router';
import { map, of, switchMap, catchError } from 'rxjs';
import { AuthService } from './auth.service';
import { ApiService } from './api.service';

/** Legacy /admin/media → Scheda tab Gallery. */
export const mediaToSchedaGuard: CanActivateFn = () =>
  inject(Router).createUrlTree(['/admin/scheda'], { queryParams: { tab: 'gallery' } });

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
    return (u.businesses?.length ?? 0) > 0 ? true : router.createUrlTree(['/admin/nuova-attivita']);
  }));
};

/**
 * Blocca le pagine di modifica scheda finche' non c'e' un piano a pagamento attivo.
 * Abbonamento e dashboard restano raggiungibili.
 */
export const paidPlanGuard: CanActivateFn = (_r, state) => {
  const auth = inject(AuthService); const router = inject(Router); const api = inject(ApiService);
  if (!auth.isBrowser) { return true; }
  if (auth.subscriptionApproved) { return of(true); }
  return auth.ensure().pipe(
    switchMap(u => {
      if (!u) { return of(router.createUrlTree(['/accedi'], { queryParams: { r: state.url } })); }
      if (!(u.businesses?.length)) { return of(router.createUrlTree(['/admin/nuova-attivita'])); }
      return api.get<any>('/subscription/current').pipe(
        map(s => {
          const ok = !!s.subscription && ['active', 'trialing', 'past_due'].includes(s.subscription.status) && s.plan?.code !== 'FREE';
          auth.setSubscriptionApproved(ok);
          return ok ? true : router.createUrlTree(['/admin/abbonamento'], { queryParams: { need: 'plan' } });
        }),
        catchError(() => of(router.createUrlTree(['/admin/abbonamento'], { queryParams: { need: 'plan' } }))),
      );
    }),
  );
};

export const customerGuard: CanActivateFn = (_r, state) => {
  const auth = inject(AuthService); const router = inject(Router);
  if (!auth.isBrowser) { return true; }
  return auth.ensure().pipe(map(u => {
    if (!u) { return router.createUrlTree(['/accedi'], { queryParams: { r: state.url } }); }
    // Cliente e titolare (user): i titolari possono seguire/ordinare da altre schede.
    return (auth.isCustomer || auth.isBusinessUser) ? true : router.createUrlTree(['/admin']);
  }));
};

/** Staff backoffice (admin/editor). */
export const staffMatch: CanMatchFn = () => {
  const auth = inject(AuthService);
  if (!auth.isBrowser) { return true; }
  return auth.ensure().pipe(map(u => !!u && auth.isAdmin));
};

/** Titolare attivita' (platform role user). */
export const ownerMatch: CanMatchFn = () => {
  const auth = inject(AuthService);
  if (!auth.isBrowser) { return of(false); }
  return auth.ensure().pipe(map(u => !!u && !auth.isAdmin && !auth.isCustomer));
};

/**
 * Pannello /admin: staff + titolari. I clienti vanno su /admin/cliente.
 */
export const adminGuard: CanActivateFn = (_r, state) => {
  const auth = inject(AuthService); const router = inject(Router);
  if (!auth.isBrowser) { return true; }
  return auth.ensure().pipe(map(u => {
    if (!u) { return router.createUrlTree(['/accedi'], { queryParams: { r: state.url } }); }
    if (auth.isAdmin || (!auth.isCustomer)) { return true; }
    // cliente: solo sotto /admin/cliente
    if (state.url === '/admin/cliente' || state.url.startsWith('/admin/cliente/') || state.url.startsWith('/admin/sicurezza') || state.url.startsWith('/admin/errore')) {
      return true;
    }
    return router.createUrlTree(['/admin/cliente']);
  }));
};

/**
 * Redirect legacy /area/* → /admin/*
 */
export const areaToAdminGuard: CanActivateFn = (_r, state) => {
  const router = inject(Router);
  const target = state.url.replace(/^\/area(?=\/|$)/, '/admin') || '/admin';
  return router.parseUrl(target);
};

/**
 * Permesso granulare sulle sezioni admin staff.
 * Usa `data.perm` (stringa o array OR). In mancanza di permesso → dashboard pannello.
 */
export const sectionGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthService); const router = inject(Router);
  if (!auth.isBrowser) { return true; }
  const raw = route.data?.['perm'] as string | string[] | undefined;
  if (!raw) { return true; }
  const perms = Array.isArray(raw) ? raw : [raw];
  return auth.ensure().pipe(map(() => {
    if (auth.isSuperAdmin || perms.some(p => auth.can(p))) { return true; }
    if (!auth.isAdmin) { return router.createUrlTree(['/admin']); }
    return router.createUrlTree(['/admin/errore/403'], { queryParams: { from: state.url } });
  }));
};
