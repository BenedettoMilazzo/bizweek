import { ErrorHandler, Injectable, Injector, NgZone, isDevMode } from '@angular/core';
import { Router } from '@angular/router';

/**
 * Errori non gestiti: i fallimenti di caricamento chunk portano alla pagina 500
 * del contesto corrente (pubblico / admin / area). Gli altri errori restano in console.
 */
@Injectable()
export class AppErrorHandler implements ErrorHandler {
  private navigating = false;

  constructor(private injector: Injector) {}

  handleError(error: unknown): void {
    console.error(error);
    const msg = String((error as any)?.message || error || '');
    const chunkFail = /Loading chunk|ChunkLoadError|Failed to fetch dynamically imported module|Importing a module script failed/i.test(msg);
    if (!chunkFail || this.navigating || typeof window === 'undefined') { return; }

    try {
      const router = this.injector.get(Router);
      const zone = this.injector.get(NgZone);
      const url = router.url || '/';
      if (/\/errore\/500(?:\?|$)/.test(url)) { return; }
      const target = url.startsWith('/admin')
        ? '/admin/errore/500'
        : url.startsWith('/area')
          ? '/area/errore/500'
          : '/errore/500';
      this.navigating = true;
      zone.run(() => {
        void router.navigateByUrl(target).finally(() => { this.navigating = false; });
      });
    } catch (e) {
      this.navigating = false;
      if (isDevMode()) { console.error(e); }
    }
  }
}
