import { Injectable } from '@angular/core';
import { ToastrService } from 'ngx-toastr';

/** Wrapper su ngx-toastr: API stabile (ok / error / show) usata in tutto il pannello. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  constructor(private toastr: ToastrService) {}

  show(text: string, kind: 'success' | 'danger' | 'info' | 'warning' = 'success', ms = 4000): void {
    const opts = { timeOut: ms, progressBar: true, closeButton: true };
    switch (kind) {
      case 'danger': this.toastr.error(text, '', opts); break;
      case 'warning': this.toastr.warning(text, '', opts); break;
      case 'info': this.toastr.info(text, '', opts); break;
      default: this.toastr.success(text, '', opts); break;
    }
  }

  ok(text: string) { this.show(text, 'success'); }
  error(text: string) { this.show(text, 'danger', 6500); }
  warn(text: string) { this.show(text, 'warning', 5000); }
  info(text: string) { this.show(text, 'info'); }

  /** Compatibilità: il vecchio toast UI usava dismiss per id. Con toastr non serve. */
  dismiss(_id?: number) { this.toastr.clear(); }
}
