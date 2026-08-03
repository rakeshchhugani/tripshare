import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';

declare global {
  interface Window {
    dataLayer: unknown[];
    gtag: (...args: unknown[]) => void;
  }
}

/** Loads gtag.js and reports SPA route changes as page_view events.
 *  gtag's own automatic page_view only fires once on script load, which would miss every
 *  client-side navigation, so send_page_view is disabled and trackPageView() drives it instead. */
@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private loaded = false;

  init(): void {
    const id = environment.gaMeasurementId;
    if (!id || this.loaded) return;
    this.loaded = true;

    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
    document.head.appendChild(script);

    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag(...args: unknown[]) { window.dataLayer.push(args); };
    window.gtag('js', new Date());
    window.gtag('config', id, { send_page_view: false });
  }

  trackPageView(path: string, title?: string): void {
    if (!environment.gaMeasurementId || typeof window.gtag !== 'function') return;
    window.gtag('event', 'page_view', {
      page_path: path,
      page_title: title ?? document.title,
      page_location: window.location.href
    });
  }
}
