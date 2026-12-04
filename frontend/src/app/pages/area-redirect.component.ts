import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';

/**
 * Catch-all per URL legacy /area/*: riporta sempre a /admin/* (stesso path + query).
 * Usato come fallback se il canActivate non intercetta il deep-link.
 */
@Component({
  selector: 'ins-area-redirect',
  standalone: true,
  template: `<div class="p-4 text-center text-muted">Reindirizzamento…</div>`,
})
export class AreaRedirectComponent implements OnInit {
  constructor(private router: Router) {}

  ngOnInit(): void {
    const url = this.router.url || '/admin';
    const target = url.replace(/^\/area(?=\/|$)/, '/admin') || '/admin';
    void this.router.navigateByUrl(target, { replaceUrl: true });
  }
}
