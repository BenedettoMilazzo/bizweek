import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { AuthService } from './auth.service';

export type PanelTheme = 'light' | 'dark';

/** Tema chiaro/scuro del pannello admin (persistito in localStorage). */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private static readonly KEY = 'ins.admin.theme';
  private readonly subject = new BehaviorSubject<PanelTheme>('light');
  readonly theme$ = this.subject.asObservable();

  constructor(private auth: AuthService) {
    const stored = this.auth.isBrowser
      ? (localStorage.getItem(ThemeService.KEY) as PanelTheme | null)
      : null;
    this.apply(stored === 'dark' ? 'dark' : 'light', false);
  }

  get theme(): PanelTheme {
    return this.subject.value;
  }

  get isDark(): boolean {
    return this.subject.value === 'dark';
  }

  toggle(): void {
    this.apply(this.isDark ? 'light' : 'dark');
  }

  apply(theme: PanelTheme, persist = true): void {
    this.subject.next(theme);
    if (this.auth.isBrowser) {
      document.documentElement.setAttribute('data-panel-theme', theme);
      if (persist) {
        localStorage.setItem(ThemeService.KEY, theme);
      }
    }
  }
}
