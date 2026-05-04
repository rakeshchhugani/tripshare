import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <section class="container section">
      <div class="card" [ngClass]="{ 'success-card': done(), 'error-card': failed() }">

        <div *ngIf="verifying()">
          <div class="spinner-wrap"><span class="spinner"></span></div>
          <h1>Verifying your email…</h1>
          <p>Please wait a moment.</p>
        </div>

        <div *ngIf="done()">
          <div class="check-icon">✓</div>
          <h1>Email verified!</h1>
          <p>Your email address has been confirmed. You can now request to join trips and create trips.</p>
          <a class="button primary" routerLink="/discover">Browse trips</a>
        </div>

        <div *ngIf="failed()">
          <h1>Link expired or invalid</h1>
          <p>This verification link is no longer valid. Links expire after 24 hours and can only be used once.</p>
          <div class="actions">
            <button class="button primary" [disabled]="resending()" (click)="resend()">
              {{ resending() ? 'Sending...' : 'Send new link' }}
            </button>
            <a class="button secondary" routerLink="/auth">Back to sign in</a>
          </div>
          <p class="resent-msg" *ngIf="resent()">New verification email sent — check your inbox.</p>
        </div>

        <div *ngIf="noToken()">
          <h1>No token found</h1>
          <p>This link is missing the verification token. Please use the link from your email.</p>
          <a class="button secondary" routerLink="/auth">Back to sign in</a>
        </div>

      </div>
    </section>
  `,
  styles: [`
    .section { padding:60px 0; display:flex; justify-content:center; }
    .card { width:100%; max-width:420px; padding:40px 32px; border:1px solid var(--line); border-radius:28px; background:#fff; box-shadow:0 14px 34px rgba(20,69,128,.06); text-align:center; }
    h1 { margin:0 0 12px; font-family:var(--font-display); font-size:clamp(26px,4vw,34px); line-height:1.1; }
    p { margin:0 0 24px; color:var(--body); font-size:14px; line-height:1.6; }
    .spinner-wrap { margin-bottom:20px; }
    .spinner { display:inline-block; width:40px; height:40px; border:4px solid var(--line); border-top-color:var(--blue); border-radius:50%; animation:spin .7s linear infinite; }
    @keyframes spin { to { transform:rotate(360deg); } }
    .check-icon { width:64px; height:64px; border-radius:50%; background:#e8faf4; color:#0b5f4b; font-size:28px; font-weight:800; display:flex; align-items:center; justify-content:center; margin:0 auto 20px; }
    .actions { display:flex; justify-content:center; gap:12px; flex-wrap:wrap; margin-bottom:12px; }
    .resent-msg { margin:0; color:#0b5f4b; font-size:13px; font-weight:700; }
    button:disabled { opacity:.65; cursor:not-allowed; }
  `]
})
export class VerifyEmailPageComponent {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);

  readonly verifying = signal(true);
  readonly done = signal(false);
  readonly failed = signal(false);
  readonly noToken = signal(false);
  readonly resending = signal(false);
  readonly resent = signal(false);

  constructor() {
    const token = this.route.snapshot.queryParamMap.get('token');
    if (!token) {
      this.verifying.set(false);
      this.noToken.set(true);
      return;
    }
    this.api.verifyEmail(token).subscribe({
      next: () => {
        this.verifying.set(false);
        this.done.set(true);
        // Refresh user session so the banner disappears
        this.auth.loadMe();
      },
      error: () => {
        this.verifying.set(false);
        this.failed.set(true);
      }
    });
  }

  resend(): void {
    this.resending.set(true);
    this.api.resendVerification().subscribe({
      next: () => { this.resending.set(false); this.resent.set(true); },
      error: () => this.resending.set(false)
    });
  }
}
