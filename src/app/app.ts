import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { ProgressBarComponent } from './components/progress-bar.component';
import { ApiService } from './services/api.service';
import { AuthService } from './services/auth.service';
import { NotificationService } from './services/notification.service';

@Component({
  selector: 'app-root',
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive, ProgressBarComponent],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  readonly auth = inject(AuthService);
  readonly notifications = inject(NotificationService);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  readonly resending = signal(false);
  readonly resendSent = signal(false);

  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter(e => e instanceof NavigationEnd),
      map(e => (e as NavigationEnd).urlAfterRedirects)
    ),
    { initialValue: this.router.url }
  );
  readonly isHome = computed(() => this.currentUrl() === '/');

  constructor() {
    this.auth.loadMe();
    effect(() => {
      if (this.auth.isAuthenticated()) {
        this.notifications.init();
      } else {
        this.notifications.reset();
      }
    });
  }

  logout(): void {
    this.auth.logout().subscribe();
  }

  tapToast(): void {
    const t = this.notifications.toast();
    this.notifications.toast.set(null);
    if (!t?.tripId) return;
    this.notifications.tapRefreshId.set(t.tripId);
    if (t.page === 'chat') {
      this.router.navigate(['/trips', t.tripId, 'chat']);
    } else {
      this.router.navigate(['/trips', t.tripId]);
    }
  }

  resendVerification(): void {
    this.resending.set(true);
    this.api.resendVerification().subscribe({
      next: () => { this.resending.set(false); this.resendSent.set(true); },
      error: () => this.resending.set(false)
    });
  }
}
