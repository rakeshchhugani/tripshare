import { Injectable } from '@angular/core';

declare global {
  interface Window {
    dataLayer: unknown[];
    gtag: (...args: unknown[]) => void;
  }
}

/** Reports SPA route changes as page_view events. gtag.js itself is loaded via the static
 *  snippet in index.html, which already sends one automatic page_view for the initial load —
 *  trackPageView() skips that first call and fires for every navigation after it instead. */
@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private skippedInitial = false;

  trackPageView(path: string, title?: string): void {
    if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;
    if (!this.skippedInitial) {
      this.skippedInitial = true;
      return;
    }
    window.gtag('event', 'page_view', {
      page_path: path,
      page_title: title ?? document.title,
      page_location: window.location.href
    });
  }
}
