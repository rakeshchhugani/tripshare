import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { ApiService } from './api.service';
import { environment } from '../../environments/environment';

export interface ToastNotification {
  title: string;
  body: string;
  tripId?: string;
  page?: string;
}

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private initialized = false;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private webSources = new Map<string, EventSource>();

  readonly toast = signal<ToastNotification | null>(null);
  readonly tapRefreshId = signal<string | null>(null);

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
      const data = (notification.data ?? {}) as { tripId?: string; page?: string };
      this.showToast({ title: notification.title ?? '', body: notification.body ?? '', ...data });
    });

    PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
      const { tripId, page } = (notification.data ?? {}) as { tripId?: string; page?: string };
      if (!tripId) return;
      this.tapRefreshId.set(tripId);
      if (page === 'chat') {
        this.router.navigate(['/trips', tripId, 'chat']);
      } else {
        this.router.navigate(['/trips', tripId]);
      }
    });
  }

  initWeb(trips: Array<{ id: number; title: string }>): void {
    this.closeWebSources();
    for (const trip of trips) {
      const tripId = String(trip.id);
      const es = new EventSource(`${environment.apiUrl}/trips/${tripId}/messages/stream`);

      es.addEventListener('message', (e: MessageEvent) => {
        // Already on this chat — SSE in the chat component handles it
        if (this.router.url === `/trips/${tripId}/chat`) return;
        const msg = JSON.parse(e.data) as { senderName: string; message: string };
        this.showToast({
          title: trip.title,
          body: `${msg.senderName}: ${msg.message}`,
          tripId,
          page: 'chat'
        });
      });

      this.webSources.set(tripId, es);
    }
  }

  showToast(notification: ToastNotification): void {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toast.set(notification);
    this.toastTimer = setTimeout(() => this.toast.set(null), 4000);
  }

  private closeWebSources(): void {
    this.webSources.forEach((es) => es.close());
    this.webSources.clear();
  }

  reset(): void {
    this.initialized = false;
    this.closeWebSources();
  }
}
