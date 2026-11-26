import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Component, PLATFORM_ID, computed, effect, inject, signal, HostListener } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { ProgressBarComponent } from './components/progress-bar.component';
import { AvatarComponent } from './components/avatar.component';
import { ApiService } from './services/api.service';
import { AuthService } from './services/auth.service';
import { NotificationService } from './services/notification.service';
import { AnalyticsService } from './services/analytics.service';

@Component({
  selector: 'app-root',
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive, ProgressBarComponent, AvatarComponent],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  readonly auth = inject(AuthService);
  readonly notifications = inject(NotificationService);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly analytics = inject(AnalyticsService);

  readonly resending = signal(false);
  readonly resendSent = signal(false);
  readonly dropdownOpen = signal(false);

  toggleDropdown(): void { this.dropdownOpen.update(v => !v); }
  closeDropdown(): void { this.dropdownOpen.set(false); }

  @HostListener('document:click', ['$event'])
  onDocumentClick(e: Event): void {
    if (!(e.target as Element).closest('.profile-menu')) this.dropdownOpen.set(false);
    if (!(e.target as Element).closest('.notif-wrap')) this.notifications.closePanel();
  }
  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter(e => e instanceof NavigationEnd),
      map(e => (e as NavigationEnd).urlAfterRedirects)
    ),
    { initialValue: this.router.url }
  );
  readonly isAuthRoute = computed(() => this.currentUrl().startsWith('/auth'));
  // Chat screens fill the viewport like an app, so the site footer is left off there.
  readonly showFooter = computed(() => {
    const url = this.currentUrl().split('?')[0];
    return !url.startsWith('/messages') && !/^\/trips\/[^/]+\/chat/.test(url);
  });
  readonly currentYear = new Date().getFullYear();

  private readonly platformId = inject(PLATFORM_ID);

  constructor() {
    // None of this is relevant to prerendering (auth/notifications/native listeners/analytics
    // are all live-session, runtime-only concerns) — skip it entirely on the server so the
    // build doesn't do pointless work or hang on open SSE/WebSocket connections.
    if (!isPlatformBrowser(this.platformId)) return;

    this.auth.loadMe();
    effect(() => this.analytics.trackPageView(this.currentUrl()));

    // Android hardware back button isn't wired to anything by default — Capacitor just exits
    // the app whenever the WebView has no native history to pop, which happens far more often
    // than users expect in an SPA. canGoBack reflects that same WebView history, so mirror the
    // browser's own back behavior (which the Router already listens to) instead of exiting.
    if (Capacitor.isNativePlatform()) {
      CapacitorApp.addListener('backButton', ({ canGoBack }) => {
        if (canGoBack) {
          window.history.back();
        } else {
          CapacitorApp.exitApp();
        }
      });
    }

    effect(() => {
      if (this.auth.isAuthenticated()) {
        this.notifications.init();
        this.notifications.startPolling();
        this.api.getMyTrips().subscribe({
          next: (trips) => {
            // Each subscribed trip holds one persistent SSE connection open indefinitely, and
            // browsers cap concurrent connections per origin at 6 (HTTP/1.1) — going over that
            // starves every other request (including page navigation) on this origin. Cap to a
            // handful, prioritizing trips actually in progress right now.
            const MAX_LIVE_CHAT_SUBSCRIPTIONS = 3;
            const active = trips
              .filter((t) => t.requestStatus === 'approved' || t.requestStatus === 'host')
              .sort((a, b) => {
                const aLive = a.status === 'in_progress' ? 0 : 1;
                const bLive = b.status === 'in_progress' ? 0 : 1;
                if (aLive !== bLive) return aLive - bLive;
                return new Date(a.departureDate).getTime() - new Date(b.departureDate).getTime();
              })
              .slice(0, MAX_LIVE_CHAT_SUBSCRIPTIONS);
            this.notifications.initWeb(active.map((t) => ({ id: t.id, title: t.title })));
          }
        });
      } else {
        this.notifications.reset();
      }
    });
  }

  logout(): void {
    this.auth.logout().subscribe({
      next:  () => this.router.navigate(['/auth']),
      error: () => { this.auth.clearSession(); this.router.navigate(['/auth']); }
    });
  }

  tapToast(): void {
    const t = this.notifications.toast();
    this.notifications.toast.set(null);
    if (t?.page === 'dm' && t.conversationId) {
      this.router.navigate(['/messages', t.conversationId]);
      return;
    }
    if (t?.page === 'requests' && t.tripId) {
      this.router.navigate(['/trips', t.tripId, 'requests']);
      return;
    }
    if (!t?.tripId) return;
    this.notifications.tapRefreshId.set(t.tripId);
    if (t.page === 'chat') {
      this.router.navigate(['/trips', t.tripId, 'chat']);
    } else {
      this.router.navigate(['/trips', t.tripId]);
    }
  }

  notifLink(n: { type: string; tripId: number | null; conversationId: number | null }): any[] | null {
    if (n.conversationId) return ['/messages', n.conversationId];
    if (!n.tripId) return null;
    return n.type === 'new_request' ? ['/trips', n.tripId, 'requests'] : ['/trips', n.tripId];
  }

  notifIcon(type: string): string {
    const map: Record<string, string> = {
      new_request: '👋', request_approved: '🎉', request_rejected: '😔',
      request_withdrawn: '↩️', request_removed: '🚫', new_message: '💬', direct_message: '✉️', trip_started: '🚗',
      trip_completed: '✅', trip_cancelled: '❌', trip_updated: '⚠️',
    };
    return map[type] ?? '🔔';
  }

  resendVerification(): void {
    this.resending.set(true);
    this.api.resendVerification().subscribe({
      next: () => { this.resending.set(false); this.resendSent.set(true); },
      error: () => this.resending.set(false)
    });
  }
}
