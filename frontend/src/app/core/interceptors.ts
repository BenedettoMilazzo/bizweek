import { Injectable } from '@angular/core';
import { HttpEvent, HttpHandler, HttpInterceptor, HttpRequest, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError, catchError } from 'rxjs';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';

/** Aggiunge token Sanctum, header Accept e contesto attivita' (X-Business-Id) alle chiamate API. */
@Injectable()
export class ApiInterceptor implements HttpInterceptor {
  constructor(private auth: AuthService, private router: Router) {}

  intercept(req: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    const token = this.auth.token;
    if (token) { headers['Authorization'] = 'Bearer ' + token; }
    const biz = this.auth.businessId;
    if (biz && !req.headers.has('X-Business-Id')) { headers['X-Business-Id'] = biz; }
    return next.handle(req.clone({ setHeaders: headers })).pipe(
      catchError((err: HttpErrorResponse) => {
        if (err.status === 401 && token && !req.url.endsWith('/auth/login')) {
          this.auth.clear();
          this.router.navigate(['/accedi'], { queryParams: { r: this.router.url } });
        }
        // Impostazioni > Sicurezza: 2FA obbligatoria per gli amministratori -> pagina di attivazione
        if (err.status === 403 && err.error?.error?.code === 'TWO_FACTOR_REQUIRED' && !this.router.url.startsWith('/admin/sicurezza')) {
          this.router.navigate(['/admin/sicurezza'], { queryParams: { obbligatoria: 1 } });
        }
        return throwError(() => err);
      }),
    );
  }
}
