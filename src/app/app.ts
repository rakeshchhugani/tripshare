import { CommonModule } from '@angular/common';
import { Component, effect, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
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
  private readonly api = inject(ApiService);
  private readonly notifications = inject(NotificationService);

  readonly resending = signal(false);
  readonly resendSent = signal(false);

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

  resendVerification(): void {
    this.resending.set(true);
    this.api.resendVerification().subscribe({
      next: () => { this.resending.set(false); this.resendSent.set(true); },
      error: () => this.resending.set(false)
    });
  }
}
