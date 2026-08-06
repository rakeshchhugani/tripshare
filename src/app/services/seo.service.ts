import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { DOCUMENT } from '@angular/common';

const DEFAULT_TITLE = 'CoRoute — Find Travel Buddies and Shared Trips Across India';
const DEFAULT_DESCRIPTION = 'Find and join shared road trips, treks, and getaways with verified hosts and travelers across India.';
const SITE_URL = 'https://coroute.in';

export interface SeoOptions {
  title?: string;
  description?: string;
  image?: string;
  path?: string;
  /** Set when the page has no real content to show (e.g. a trip that failed to load) — without
   *  SSR every route still returns HTTP 200, so this is how we tell crawlers not to index it
   *  instead of letting Google treat it as a "soft 404". */
  noindex?: boolean;
}

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly titleService = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);

  set(opts: SeoOptions): void {
    const title = opts.title ? `${opts.title} | CoRoute` : DEFAULT_TITLE;
    const description = (opts.description || DEFAULT_DESCRIPTION).slice(0, 300);
    const url = opts.path ? `${SITE_URL}${opts.path}` : SITE_URL;

    this.titleService.setTitle(title);
    this.updateTag('name', 'description', description);
    this.updateTag('property', 'og:title', title);
    this.updateTag('property', 'og:description', description);
    this.updateTag('property', 'og:type', 'website');
    this.updateTag('property', 'og:url', url);
    this.updateTag('property', 'og:image', opts.image || `${SITE_URL}/favicon-180.png`);
    this.updateTag('name', 'twitter:card', 'summary_large_image');
    this.updateTag('name', 'twitter:title', title);
    this.updateTag('name', 'twitter:description', description);
    this.updateTag('name', 'robots', opts.noindex ? 'noindex, nofollow' : 'index, follow');
    this.updateCanonical(url);
    // JSON-LD is page-specific (e.g. Event schema on a trip page) — clear by default on every
    // set() so it doesn't leak onto the next page; callers that need it re-add via setJsonLd().
    this.clearJsonLd();
  }

  reset(): void {
    this.set({});
  }

  /** Injects/replaces a single <script type="application/ld+json"> block in <head>. */
  setJsonLd(data: Record<string, unknown>): void {
    let script = this.document.getElementById('seo-jsonld') as HTMLScriptElement | null;
    if (!script) {
      script = this.document.createElement('script');
      script.id = 'seo-jsonld';
      script.type = 'application/ld+json';
      this.document.head.appendChild(script);
    }
    script.textContent = JSON.stringify({ '@context': 'https://schema.org', ...data });
  }

  clearJsonLd(): void {
    this.document.getElementById('seo-jsonld')?.remove();
  }

  private updateTag(attr: 'name' | 'property', key: string, content: string): void {
    this.meta.updateTag({ [attr]: key, content });
  }

  private updateCanonical(url: string): void {
    let link: HTMLLinkElement | null = this.document.querySelector('link[rel="canonical"]');
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      this.document.head.appendChild(link);
    }
    link.setAttribute('href', url);
  }
}
