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

  set(o: { title: string; description?: string; path?: string; image?: string | null; noindex?: boolean; jsonLd?: any; ogTitle?: string; ogDescription?: string; twitterTitle?: string; twitterDescription?: string }): void {
    // Impostazioni > SEO: suffisso, OG/Twitter, robots, canonical, keywords, JSON-LD
    const name = this.settings.get<string>('site.name', 'BizWeek');
    // Il sito pubblico usa sempre il formato "nome pagina | BizWeek".
    const pageTitle = String(o.title || '').trim().replace(/\s*\|\s*BizWeek(?:\s+Admin)?\s*$/i, '').trim();
    const t = pageTitle + ' | BizWeek';
    const desc = o.description || this.settings.get<string>('seo.default_description', 'Trova attivita\' locali in tutta Italia: orari, contatti, recensioni e siti web.');
    const noindex = o.noindex || this.settings.get('seo.indexing_enabled') === false;
    const ogTitle = o.ogTitle || this.settings.get<string>('seo.og_title') || t;
    const ogDesc = o.ogDescription || this.settings.get<string>('seo.og_description') || desc;
    const ogType = this.settings.get<string>('seo.og_type', 'website') || 'website';
    const ogLocale = this.settings.get<string>('seo.og_locale');
    const twTitle = o.twitterTitle || this.settings.get<string>('seo.twitter_title') || ogTitle;
    const twDesc = o.twitterDescription || this.settings.get<string>('seo.twitter_description') || ogDesc;
    const twCard = this.settings.get<string>('seo.twitter_card', 'summary_large_image') || 'summary_large_image';
    const twSite = this.normalizeAt(this.settings.get<string>('seo.twitter_site'));
    const twCreator = this.normalizeAt(this.settings.get<string>('seo.twitter_creator'));
    const robotsExtra = (this.settings.get<string>('seo.robots_extra') || '').trim();
    const keywords = this.settings.get<any>('seo.keywords');
    const keywordStr = Array.isArray(keywords) ? keywords.filter(Boolean).join(', ') : (typeof keywords === 'string' ? keywords : '');
    const ogImage = o.image || this.settings.get<string>('seo.og_image') || this.settings.get<string>('brand.og_image') || null;
    const twImage = this.settings.get<string>('seo.twitter_image') || ogImage;
    o = { ...o, image: ogImage };
    this.title.setTitle(t);
    this.meta.updateTag({ name: 'description', content: desc });
    if (keywordStr) { this.meta.updateTag({ name: 'keywords', content: keywordStr }); } else { this.meta.removeTag("name='keywords'"); }
    this.meta.updateTag({ property: 'og:site_name', content: name });
    this.meta.updateTag({ property: 'og:title', content: ogTitle });
    this.meta.updateTag({ property: 'og:description', content: ogDesc });
    this.meta.updateTag({ property: 'og:type', content: ogType });
    if (ogLocale) { this.meta.updateTag({ property: 'og:locale', content: ogLocale }); } else { this.meta.removeTag("property='og:locale'"); }
    if (ogImage) { this.meta.updateTag({ property: 'og:image', content: ogImage }); } else { this.meta.removeTag("property='og:image'"); }
    this.meta.updateTag({ name: 'twitter:card', content: twCard });
    this.meta.updateTag({ name: 'twitter:title', content: twTitle });
    this.meta.updateTag({ name: 'twitter:description', content: twDesc });
    if (twSite) { this.meta.updateTag({ name: 'twitter:site', content: twSite }); } else { this.meta.removeTag("name='twitter:site'"); }
    if (twCreator) { this.meta.updateTag({ name: 'twitter:creator', content: twCreator }); } else { this.meta.removeTag("name='twitter:creator'"); }
    if (twImage) { this.meta.updateTag({ name: 'twitter:image', content: twImage }); } else { this.meta.removeTag("name='twitter:image'"); }
    const robots = noindex ? 'noindex,follow' : ('index,follow' + (robotsExtra ? ', ' + robotsExtra : ''));
    this.meta.updateTag({ name: 'robots', content: robots });
    let link = this.doc.head.querySelector('link[rel=canonical]') as HTMLLinkElement | null;
    if (!link) { link = this.doc.createElement('link'); link.rel = 'canonical'; this.doc.head.appendChild(link); }
    const base = (this.settings.get<string>('seo.canonical_base') || environment.siteUrl || '').replace(/\/$/, '');
    link.href = base + (o.path ?? '');
    this.doc.head.querySelectorAll('script[data-ld]').forEach(s => s.remove());
    if (o.jsonLd) {
      const s = this.doc.createElement('script');
      s.type = 'application/ld+json'; s.setAttribute('data-ld', '1');
      s.textContent = JSON.stringify(o.jsonLd).replace(/</g, '\\u003c');
      this.doc.head.appendChild(s);
    }
  }

  private normalizeAt(v?: string | null): string | null {
    if (!v) { return null; }
    const t = String(v).trim();
    if (!t) { return null; }
    return t.startsWith('@') ? t : '@' + t;
  }
}
