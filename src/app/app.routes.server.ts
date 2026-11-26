import { inject } from '@angular/core';
import { PrerenderFallback, RenderMode, ServerRoute } from '@angular/ssr';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './services/api.service';
import { tripSlug } from './utils/trip-slug.util';

/** All current trips, one prerendered page per slug — rebuild to pick up new/changed trips. */
async function tripSlugParams(): Promise<Record<string, string>[]> {
  const api = inject(ApiService);
  const trips = await firstValueFrom(api.getTrips());
  return trips.map((t) => ({ slug: tripSlug(t.origin, t.destination, t.id) }));
}

/** Every trip host, since that's who public profile links actually point at. */
async function hostUserIdParams(): Promise<Record<string, string>[]> {
  const api = inject(ApiService);
  const trips = await firstValueFrom(api.getTrips());
  const ids = new Set(trips.filter((t) => t.hostId != null).map((t) => String(t.hostId)));
  return Array.from(ids, (id) => ({ id }));
}

export const serverRoutes: ServerRoute[] = [
  // Client-rendered, not prerendered: the homepage's dynamic sections (upcoming trips, hosts,
  // destinations) each toggle between a loading/empty/populated *ngIf branch tied to one async
  // signal that resolves after first paint — Angular 21.2's hydration reconciliation reliably
  // corrupts this pattern (NG0500 "expected a comment node but found <a>", confirmed via
  // multiple isolated rebuilds; ngSkipHydration didn't fully resolve it either). The page's
  // static SEO metadata (title/description/OG tags) is still set via SeoService regardless of
  // render mode, so this only gives up prerendering the dynamic list content specifically.
  { path: '', renderMode: RenderMode.Client },
  { path: 'discover', renderMode: RenderMode.Prerender },
  { path: 'hosts', renderMode: RenderMode.Prerender },
  { path: 'help', renderMode: RenderMode.Prerender },
  { path: 'auth', renderMode: RenderMode.Prerender },
  { path: 'profile', renderMode: RenderMode.Prerender },
  { path: 'forgot-password', renderMode: RenderMode.Prerender },
  { path: 'terms', renderMode: RenderMode.Prerender },
  { path: 'privacy', renderMode: RenderMode.Prerender },
  { path: 'refund-policy', renderMode: RenderMode.Prerender },
  { path: 'contact', renderMode: RenderMode.Prerender },
  { path: 'reset-password', renderMode: RenderMode.Prerender },
  { path: 'verify-email', renderMode: RenderMode.Prerender },

  // Public, per-record pages — one static file per trip/host from live data at build time.
  // Any trip/user created after the last build falls back to client rendering until the next rebuild.
  {
    path: 'trips/:slug',
    renderMode: RenderMode.Prerender,
    fallback: PrerenderFallback.Client,
    getPrerenderParams: tripSlugParams,
  },
  {
    path: 'users/:id',
    renderMode: RenderMode.Prerender,
    fallback: PrerenderFallback.Client,
    getPrerenderParams: hostUserIdParams,
  },
  {
    path: 'users/:id/about',
    renderMode: RenderMode.Prerender,
    fallback: PrerenderFallback.Client,
    getPrerenderParams: hostUserIdParams,
  },
  {
    path: 'users/:id/verification',
    renderMode: RenderMode.Prerender,
    fallback: PrerenderFallback.Client,
    getPrerenderParams: hostUserIdParams,
  },
  {
    path: 'users/:id/reviews',
    renderMode: RenderMode.Prerender,
    fallback: PrerenderFallback.Client,
    getPrerenderParams: hostUserIdParams,
  },
  {
    path: 'users/:id/vehicle',
    renderMode: RenderMode.Prerender,
    fallback: PrerenderFallback.Client,
    getPrerenderParams: hostUserIdParams,
  },
  {
    path: 'users/:id/preferences',
    renderMode: RenderMode.Prerender,
    fallback: PrerenderFallback.Client,
    getPrerenderParams: hostUserIdParams,
  },
  {
    path: 'users/:id/gallery',
    renderMode: RenderMode.Prerender,
    fallback: PrerenderFallback.Client,
    getPrerenderParams: hostUserIdParams,
  },
  {
    path: 'users/:id/trips',
    renderMode: RenderMode.Prerender,
    fallback: PrerenderFallback.Client,
    getPrerenderParams: hostUserIdParams,
  },

  // Everything else (auth-gated, personal, or interaction-only) — client-rendered, same as today.
  { path: '**', renderMode: RenderMode.Client },
];
