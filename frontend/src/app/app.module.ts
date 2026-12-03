import { APP_INITIALIZER, ErrorHandler, LOCALE_ID, NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { CommonModule, registerLocaleData } from '@angular/common';
import { HTTP_INTERCEPTORS, HttpClientModule } from '@angular/common/http';
import localeIt from '@angular/common/locales/it';
import { LucideAngularModule } from 'lucide-angular';
import { ToastrModule } from 'ngx-toastr';

import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';
import { ApiInterceptor } from './core/interceptors';
import { AppErrorHandler } from './core/app-error-handler';
import { PUBLIC_ICONS } from './shared/icons-public';
import { SiteSettings } from './core/site-settings.service';

registerLocaleData(localeIt, 'it');

@NgModule({
  declarations: [AppComponent],
  imports: [
    BrowserModule,
    BrowserAnimationsModule,
    CommonModule,
    HttpClientModule,
    AppRoutingModule,
    // Icone minime al boot: il set completo Lucide bloccava la home.
    LucideAngularModule.pick(PUBLIC_ICONS),
    ToastrModule.forRoot({
      positionClass: 'toast-top-right',
      preventDuplicates: true,
      newestOnTop: true,
      progressBar: true,
      closeButton: true,
      timeOut: 4000,
      extendedTimeOut: 1500,
      tapToDismiss: true,
      easeTime: 250,
    }),
  ],
  providers: [
    { provide: HTTP_INTERCEPTORS, useClass: ApiInterceptor, multi: true },
    { provide: ErrorHandler, useClass: AppErrorHandler },
    { provide: LOCALE_ID, useValue: 'it' },
    // Non bloccare il primo render sulla richiesta settings (causa hang).
    { provide: APP_INITIALIZER, useFactory: (s: SiteSettings) => () => { void s.load(); return Promise.resolve(); }, deps: [SiteSettings], multi: true },
  ],
  bootstrap: [AppComponent],
})
export class AppModule {}
