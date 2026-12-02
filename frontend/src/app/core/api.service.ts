import { Injectable, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../environments/environment';

/** Envelope standard delle API v1. */
export interface ApiEnvelope<T> { success: boolean; data: T; meta?: any; links?: any; }
export interface Paged<T> { items: T[]; meta: any; }

@Injectable({ providedIn: 'root' })
export class ApiService {
  readonly base: string;

  constructor(private http: HttpClient, @Inject(PLATFORM_ID) platformId: object) {
    this.base = isPlatformServer(platformId) ? environment.serverApiUrl : environment.apiUrl;
  }

  private params(p?: Record<string, any>): HttpParams {
    let hp = new HttpParams();
    Object.entries(p || {}).forEach(([k, v]) => {
      if (v === null || v === undefined || v === '') { return; }
      if (Array.isArray(v)) { v.forEach(x => hp = hp.append(k + '[]', String(x))); } else { hp = hp.set(k, String(v)); }
    });
    return hp;
  }

  get<T>(path: string, params?: Record<string, any>): Observable<T> {
    return this.http.get<ApiEnvelope<T>>(this.base + path, { params: this.params(params) }).pipe(map(r => r.data));
  }

  /** Liste paginate: restituisce elementi e meta.pagination. */
  page<T>(path: string, params?: Record<string, any>): Observable<Paged<T>> {
    return this.http.get<ApiEnvelope<T[]>>(this.base + path, { params: this.params(params) }).pipe(map(r => ({ items: r.data, meta: r.meta })));
  }

  getRaw(path: string, params?: Record<string, any>): Observable<ApiEnvelope<any>> {
    return this.http.get<ApiEnvelope<any>>(this.base + path, { params: this.params(params) });
  }

  post<T>(path: string, body: any = {}, headers?: Record<string, string>): Observable<T> {
    return this.http.post<ApiEnvelope<T>>(this.base + path, body, headers ? { headers } : {}).pipe(map(r => r.data));
  }

  put<T>(path: string, body: any = {}): Observable<T> {
    return this.http.put<ApiEnvelope<T>>(this.base + path, body).pipe(map(r => r.data));
  }

  delete<T>(path: string, body?: any): Observable<T> {
    return this.http.delete<ApiEnvelope<T>>(this.base + path, body ? { body } : {}).pipe(map(r => r.data));
  }

  upload<T>(path: string, form: FormData): Observable<T> {
    return this.http.post<ApiEnvelope<T>>(this.base + path, form).pipe(map(r => r.data));
  }

  blob(path: string): Observable<Blob> {
    return this.http.get(this.base + path, { responseType: 'blob' });
  }
}

/** Estrae un messaggio leggibile da un errore HTTP dell'API. */
export function apiError(err: any): string {
  const e = err?.error?.error;
  if (e?.details?.fields) {
    const first = Object.values(e.details.fields)[0] as string[];
    return (e.message || 'Dati non validi') + (first?.length ? ': ' + first[0] : '');
  }
  if (e?.details?.errors?.length) { return e.message + ': ' + e.details.errors[0]; }
  if (err?.status === 0) { return 'Server non raggiungibile'; }
  return e?.message || 'Si e\' verificato un errore';
}

export function fieldErrors(err: any): Record<string, string> {
  const f = err?.error?.error?.details?.fields || {};
  const out: Record<string, string> = {};
  Object.keys(f).forEach(k => out[k] = (f[k] || [])[0]);
  return out;
}
