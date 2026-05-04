import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ApiService } from './services/api.service';
import { AuthService } from './services/auth.service';

@Component({
  selector: 'app-root',
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);

  readonly resending = signal(false);
  readonly resendSent = signal(false);

  constructor() {
    this.auth.loadMe();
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
