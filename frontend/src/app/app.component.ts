import { Component, OnInit } from '@angular/core';
import { RecaptchaService } from './core/recaptcha.service';

/** Radice: ngx-toastr gestisce le notifiche del pannello. */
@Component({
  selector: 'app-root',
  template: `<router-outlet></router-outlet>`,
})
export class AppComponent implements OnInit {
  constructor(private captcha: RecaptchaService) {}

  ngOnInit(): void {
    // Precarica reCAPTCHA v3 cosi' il badge Google e' visibile sui form pubblici.
    void this.captcha.ensureLoaded();
  }
}
