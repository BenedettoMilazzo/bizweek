import { Directive, ElementRef, Input, OnDestroy, OnInit, Renderer2 } from '@angular/core';

/**
 * Animazione di entrata al scroll: aggiunge .is-in quando l'elemento entra in viewport.
 * Uso: <div insReveal> o <div insReveal="up|fade|left|right|scale" [revealDelay]="80">
 */
@Directive({ selector: '[insReveal]', standalone: true })
export class RevealDirective implements OnInit, OnDestroy {
  @Input('insReveal') variant: string | '' = 'up';
  @Input() revealDelay = 0;
  @Input() revealOnce = true;

  private observer?: IntersectionObserver;
  private shown = false;

  constructor(private el: ElementRef<HTMLElement>, private renderer: Renderer2) {}

  ngOnInit(): void {
    const node = this.el.nativeElement;
    const kind = (this.variant || 'up').trim() || 'up';
    this.renderer.addClass(node, 'ins-reveal');
    this.renderer.addClass(node, `ins-reveal--${kind}`);
    if (this.revealDelay > 0) {
      this.renderer.setStyle(node, 'transition-delay', `${this.revealDelay}ms`);
    }

    if (typeof IntersectionObserver === 'undefined') {
      this.renderer.addClass(node, 'is-in');
      return;
    }

    this.observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            this.renderer.addClass(node, 'is-in');
            this.shown = true;
            if (this.revealOnce) {
              this.observer?.unobserve(node);
            }
          } else if (!this.revealOnce && this.shown) {
            this.renderer.removeClass(node, 'is-in');
          }
        }
      },
      { root: null, rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
    );
    this.observer.observe(node);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }
}
