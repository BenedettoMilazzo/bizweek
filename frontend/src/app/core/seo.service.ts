import { Injectable, Inject, Optional } from '@angular/core';
import { RESPONSE } from '@nguniversal/express-engine/tokens';
import { DOCUMENT } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { environment } from '../../environments/environment';
import { SiteSettings } from './site-settings.service';

/** Meta tag, canonical e JSON-LD resi lato server (Angular Universal) per ogni pagina pubblica. */
@Injectable({ providedIn: 'root' })
export class SeoService {
  constructor(private title: Title, private meta: Meta, @Inject(DOCUMENT) private doc: Document, @Optional() @Inject(RESPONSE) private res: any, private settings: SiteSettings) {}

  /** Imposta lo status HTTP della risposta SSR (es. 404 per contenuti inesistenti). */
  status(code: number): void { if (this.res && typeof this.res.status === 'function') { this.res.status(code); } }

  set(o: { title: string; description?: string; path?: string; image?: string | null; noindex?: boolean; jsonLd?: any }): void {
    // Impostazioni > SEO: suffisso titolo, descrizione predefinita, indicizzazione globale, immagine social predefinita
    const name = this.settings.get<string>('site.name', 'BizWeek'), suffix = this.settings.get<string>('seo.default_title_suffix', '');
    const t = !suffix || o.title.includes(name) ? o.title : o.title + suffix;
    const desc = o.description || this.settings.get<string>('seo.default_description', 'Trova attivita\' locali in tutta Italia: orari, contatti, recensioni e siti web.');
    const noindex = o.noindex || this.settings.get('seo.indexing_enabled') === false;
    o = { ...o, image: o.image || this.settings.get<string>('brand.og_image') || null };
    this.title.setTitle(t);
    this.meta.updateTag({ name: 'description', content: desc });
    this.meta.updateTag({ property: 'og:site_name', content: name });
    this.meta.updateTag({ property: 'og:title', content: t });
    this.meta.updateTag({ property: 'og:description', content: desc });
    this.meta.updateTag({ property: 'og:type', content: 'website' });
    if (o.image) { this.meta.updateTag({ property: 'og:image', content: o.image }); } else { this.meta.removeTag("property='og:image'"); }
    this.meta.updateTag({ name: 'robots', content: noindex ? 'noindex,follow' : 'index,follow' });
    let link = this.doc.head.querySelector('link[rel=canonical]') as HTMLLinkElement | null;
    if (!link) { link = this.doc.createElement('link'); link.rel = 'canonical'; this.doc.head.appendChild(link); }
    link.href = environment.siteUrl + (o.path ?? '');
    this.doc.head.querySelectorAll('script[data-ld]').forEach(s => s.remove());
    if (o.jsonLd) {
      const s = this.doc.createElement('script');
      s.type = 'application/ld+json'; s.setAttribute('data-ld', '1');
      s.textContent = JSON.stringify(o.jsonLd).replace(/</g, '\\u003c');
      this.doc.head.appendChild(s);
    }
  }
}
