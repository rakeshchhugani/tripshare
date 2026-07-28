import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { AppNotification } from '../models';
import { environment } from '../../environments/environment';

export interface ToastNotification {
  title: string;
  body: string;
  tripId?: string;
  conversationId?: string;
  page?: string;
}

const POLL_INTERVAL_MS = 45_000;

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private initialized = false;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private webSources = new Map<string, EventSource>();
  private liveSource: EventSource | null = null;

  readonly toast        = signal<ToastNotification | null>(null);
  readonly tapRefreshId = signal<string | null>(null);
  readonly unreadCount  = signal(0);
  readonly items        = signal<AppNotification[]>([]);
  readonly panelOpen    = signal(false);

  // ── Mobile push (Capacitor) ────────────────────────────────────────────────
  async init(): Promise<void> {
    if (this.initialized || !Capacitor.isNativePlatform()) return;
    this.initialized = true;

    const permission = await PushNotifications.requestPermissions();
    if (permission.receive !== 'granted') return;

    await PushNotifications.register();

    PushNotifications.addListener('registration', ({ value }) => {
      this.api.saveFcmToken(value).subscribe({
        error: (e) => console.error('[push] token registration failed', e)
      });
    });

    PushNotifications.addListener('registrationError', ({ error }) => {
      console.error('[push] registration error:', error);
    });

    PushNotifications.addListener('pushNotificationReceived', (notification) => {
      const data = (notification.data ?? {}) as { tripId?: string; conversationId?: string; page?: string };
      this.showToast({ title: notification.title ?? '', body: notification.body ?? '', ...data });
    });

    PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
      const { tripId, conversationId, page } = (notification.data ?? {}) as { tripId?: string; conversationId?: string; page?: string };
      if (page === 'dm' && conversationId) {
        this.router.navigate(['/messages', conversationId]);
        return;
      }
      if (page === 'requests' && tripId) {
        this.router.navigate(['/trips', tripId, 'requests']);
        return;
      }
      if (!tripId) return;
      this.tapRefreshId.set(tripId);
      if (page === 'chat') {
        this.router.navigate(['/trips', tripId, 'chat']);
      } else {
        this.router.navigate(['/trips', tripId]);
      }
    });
  }

  // ── Web SSE (chat messages while active) ──────────────────────────────────
  initWeb(trips: Array<{ id: number; title: string }>): void {
    this.closeWebSources();
    for (const trip of trips) {
      const tripId = String(trip.id);
      const es = new EventSource(`${environment.apiUrl}/trips/${tripId}/messages/stream?token=${this.auth.token()}`);

      es.addEventListener('message', (e: MessageEvent) => {
        if (this.router.url === `/trips/${tripId}/chat`) return;
        const msg = JSON.parse(e.data) as { senderName: string; message: string };
        this.showToast({
          title: trip.title,
          body: `${msg.senderName}: ${msg.message}`,
          tripId,
          page: 'chat'
        });
        // Bump unread count immediately when a message arrives via SSE
        this.unreadCount.update(n => n + 1);
      });

      this.webSources.set(tripId, es);
    }
  }

  // ── In-app notification polling ───────────────────────────────────────────
  startPolling(): void {
    this.fetchCount();
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = setInterval(() => this.fetchCount(), POLL_INTERVAL_MS);
    this.connectLive();
  }

  stopPolling(): void {
    if (this.pollTimer) { clearInterval(this.pollTimer); this.pollTimer = null; }
    this.closeLive();
  }

  // ── Live notification bell (SSE, works for any notification type) ─────────
  private connectLive(): void {
    this.closeLive();
    const token = this.auth.token();
    if (!token) return;
    this.liveSource = new EventSource(`${environment.apiUrl}/me/notifications/stream?token=${token}`);

    this.liveSource.addEventListener('message', (e: MessageEvent) => {
      const n: AppNotification = JSON.parse(e.data);
      if (this.panelOpen()) {
        // Already looking at the panel — mark it read instead of bumping the badge
        this.api.markAllNotificationsRead().subscribe({ error: () => {} });
        n.readAt = new Date().toISOString();
      } else {
        this.unreadCount.update((c) => c + 1);
      }
      this.items.update((list) => [n, ...list].slice(0, 20));
      this.showToast({
        title: n.title,
        body: n.body ?? '',
        tripId: n.tripId ? String(n.tripId) : undefined,
        conversationId: n.conversationId ? String(n.conversationId) : undefined,
        page: n.conversationId ? 'dm' : (n.type === 'new_message' ? 'chat' : (n.type === 'new_request' ? 'requests' : undefined))
      });
    });
  }

  private closeLive(): void {
    this.liveSource?.close();
    this.liveSource = null;
  }

  fetchCount(): void {
    this.api.getUnreadCount().subscribe({
      next: r => this.unreadCount.set(r.count),
      error: () => {}
    });
  }

  openPanel(): void {
    this.panelOpen.set(true);
    this.api.getNotifications().subscribe({
      next: list => {
        this.items.set(list);
        if (this.unreadCount() > 0) {
          this.api.markAllNotificationsRead().subscribe({
            next: () => this.unreadCount.set(0),
            error: () => {}
          });
        }
      },
      error: () => {}
    });
  }

  closePanel(): void { this.panelOpen.set(false); }

  togglePanel(): void {
    if (this.panelOpen()) { this.closePanel(); } else { this.openPanel(); }
  }

  // ── Toast ─────────────────────────────────────────────────────────────────
  showToast(notification: ToastNotification): void {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toast.set(notification);
    this.toastTimer = setTimeout(() => this.toast.set(null), 4000);
  }

  // ── Cleanup ───────────────────────────────────────────────────────────────
  private closeWebSources(): void {
    this.webSources.forEach((es) => es.close());
    this.webSources.clear();
  }

  reset(): void {
    this.initialized = false;
    this.stopPolling();
    this.closeWebSources();
    this.unreadCount.set(0);
    this.items.set([]);
    this.panelOpen.set(false);
  }
}
