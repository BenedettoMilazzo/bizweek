import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { LucideAngularModule } from 'lucide-angular';

export interface Crumb {
  label: string;
  link?: string | any[];
}

/** Breadcrumb navigabile: Home > Sezione > Pagina corrente. */
@Component({
  selector: 'ins-breadcrumb',
  standalone: true,
  imports: [CommonModule, RouterModule, LucideAngularModule],
  template: `
  <nav class="ins-bc" aria-label="Breadcrumb" [class.ins-bc--on-dark]="onDark" [class.ins-bc--compact]="compact">
    <ol class="ins-bc__list">
      <li class="ins-bc__item">
        <a routerLink="/" class="ins-bc__link ins-bc__home" title="Home">
          <lucide-icon name="home" [size]="14"></lucide-icon>
          <span class="ins-bc__home-label">Home</span>
        </a>
      </li>
      <li class="ins-bc__item" *ngFor="let c of crumbs; let last = last">
        <lucide-icon name="chevron-right" class="ins-bc__sep" [size]="13" aria-hidden="true"></lucide-icon>
        <a *ngIf="c.link && !last" class="ins-bc__link" [routerLink]="c.link">{{ c.label }}</a>
        <span *ngIf="!c.link || last" [class.ins-bc__current]="last" [attr.aria-current]="last ? 'page' : null">{{ c.label }}</span>
      </li>
    </ol>
  </nav>`,
  styles: [`
    :host { display: block; margin-bottom: 1rem; }
    .ins-bc__list {
      display: flex; flex-wrap: wrap; align-items: center; gap: .15rem .1rem;
      list-style: none; margin: 0; padding: 0;
      font-size: .78rem; font-weight: 650; letter-spacing: .01em;
    }
    .ins-bc__item { display: inline-flex; align-items: center; gap: .2rem; min-width: 0; }
    .ins-bc__sep { opacity: .45; flex-shrink: 0; color: inherit; }
    .ins-bc__link {
      display: inline-flex; align-items: center; gap: .35rem;
      color: #64748B; text-decoration: none; border-radius: .45rem; padding: .15rem .35rem;
      transition: color .15s ease, background .15s ease;
    }
    .ins-bc__link:hover { color: var(--ins-blue, #4F46E5); background: rgba(79,70,229,.06); }
    .ins-bc__home { padding-left: .25rem; }
    .ins-bc__item > span {
      color: #64748B; padding: .15rem .35rem;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 28rem;
    }
    .ins-bc__current { color: var(--ins-night, #0F172A) !important; }
    .ins-bc--compact .ins-bc__home-label { display: none; }

    .ins-bc--on-dark .ins-bc__link { color: rgba(255,255,255,.72); }
    .ins-bc--on-dark .ins-bc__link:hover { color: #fff; background: rgba(255,255,255,.1); }
    .ins-bc--on-dark .ins-bc__item > span { color: rgba(255,255,255,.78); }
    .ins-bc--on-dark .ins-bc__current { color: #fff !important; }
    .ins-bc--on-dark .ins-bc__sep { color: rgba(255,255,255,.55); }
  `],
})
export class BreadcrumbComponent {
  /** Segmenti dopo Home. L'ultimo e' la pagina corrente (senza link). */
  @Input() items: Crumb[] = [];
  /** Scorciatoia: etichetta della pagina corrente (Home > current). */
  @Input() current = '';
  @Input() onDark = false;
  @Input() compact = false;

  get crumbs(): Crumb[] {
    if (this.items?.length) { return this.items; }
    return this.current ? [{ label: this.current }] : [];
  }
}
