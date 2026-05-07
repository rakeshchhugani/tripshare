import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { ApiService } from './api.service';

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private initialized = false;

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
      console.log('[push] foreground:', notification.title, notification.body);
    });

    PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
      const { tripId, page } = (notification.data ?? {}) as { tripId?: string; page?: string };
      if (!tripId) return;
      if (page === 'chat') {
        this.router.navigate(['/trips', tripId, 'chat']);
      } else {
        this.router.navigate(['/trips', tripId]);
      }
    });
  }

  reset(): void {
    this.initialized = false;
  }
}
