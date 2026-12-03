import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import Swal, { SweetAlertIcon, SweetAlertOptions, SweetAlertResult } from 'sweetalert2';

export interface ConfirmOpts {
  title?: string;
  text?: string;
  confirmText?: string;
  cancelText?: string;
  icon?: SweetAlertIcon;
  danger?: boolean;
}

export interface PromptOpts {
  title?: string;
  text?: string;
  inputLabel?: string;
  placeholder?: string;
  required?: boolean;
  confirmText?: string;
  cancelText?: string;
}

@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private browser: boolean;

  constructor(@Inject(PLATFORM_ID) pid: object) {
    this.browser = isPlatformBrowser(pid);
  }

  private base(extra: SweetAlertOptions = {}, confirmBtn = 'btn btn-primary'): SweetAlertOptions {
    return {
      buttonsStyling: false,
      reverseButtons: true,
      focusCancel: true,
      showClass: { popup: 'swal2-show', backdrop: 'swal2-backdrop-show' },
      hideClass: { popup: 'swal2-hide', backdrop: 'swal2-backdrop-hide' },
      ...extra,
      customClass: {
        container: 'ins-swal-container',
        popup: 'ins-swal',
        actions: 'ins-swal-actions',
        confirmButton: confirmBtn,
        cancelButton: 'btn btn-light',
      },
    };
  }

  confirm(opts: ConfirmOpts = {}): Promise<boolean> {
    if (!this.browser) return Promise.resolve(false);
    return Swal.fire(this.base({
      title: opts.title || 'Confermi?',
      text: opts.text || '',
      icon: opts.icon || (opts.danger ? 'warning' : 'question'),
      showCancelButton: true,
      confirmButtonText: opts.confirmText || 'Conferma',
      cancelButtonText: opts.cancelText || 'Annulla',
    }, opts.danger ? 'btn btn-danger' : 'btn btn-primary')).then((r: SweetAlertResult) => !!r.isConfirmed);
  }

  /** Prompt testo; null se annullato. */
  async prompt(opts: PromptOpts = {}): Promise<string | null> {
    if (!this.browser) return null;
    const r = await Swal.fire(this.base({
      title: opts.title || 'Inserisci',
      text: opts.text || '',
      input: 'textarea',
      inputLabel: opts.inputLabel,
      inputPlaceholder: opts.placeholder || '',
      inputAttributes: { 'aria-label': opts.inputLabel || opts.title || 'Testo' },
      showCancelButton: true,
      confirmButtonText: opts.confirmText || 'OK',
      cancelButtonText: opts.cancelText || 'Annulla',
      inputValidator: opts.required === false
        ? undefined
        : (v) => (!v || !String(v).trim() ? 'Campo obbligatorio' : undefined),
    }));
    if (!r.isConfirmed) return null;
    return String(r.value ?? '');
  }

  success(title: string, text = '') {
    if (!this.browser) return Promise.resolve(null);
    return Swal.fire(this.base({
      icon: 'success', title, text, timer: 2200, showConfirmButton: false, focusCancel: false,
    }));
  }

  error(title: string, text = '') {
    if (!this.browser) return Promise.resolve(null);
    return Swal.fire(this.base({
      icon: 'error', title, text,
      confirmButtonText: 'OK',
      showCancelButton: false,
      focusCancel: false,
    }));
  }
}
