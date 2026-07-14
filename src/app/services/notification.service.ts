import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { ApiService } from './api.service';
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
  private readonly router = inject(Router);
  private initialized = false;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private webSources = new Map<string, EventSource>();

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
      const es = new EventSource(`${environment.apiUrl}/trips/${tripId}/messages/stream`);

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
  }

  stopPolling(): void {
    if (this.pollTimer) { clearInterval(this.pollTimer); this.pollTimer = null; }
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
