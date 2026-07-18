import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../services/api.service';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <section class="container section">
      <div class="card" *ngIf="!sent(); else successTpl">
        <span class="eyebrow">Password reset</span>
        <h1>Forgot your password?</h1>
        <p class="subtitle">Enter your registered email and we'll send you a reset link. It expires in 1 hour.</p>

        <form (ngSubmit)="submit()" class="form">
          <p class="error-msg" *ngIf="error()">{{ error() }}</p>
          <label>
            <span>Email address</span>
            <input [(ngModel)]="email" name="email" type="email" required maxlength="180"
                   placeholder="you@example.com" [disabled]="loading()" />
          </label>
          <button class="button primary full" type="submit" [disabled]="loading() || !email.trim()">
            <span *ngIf="loading()" class="btn-spinner"></span>
            {{ loading() ? 'Sending...' : 'Send reset link' }}
          </button>
        </form>

        <p class="back-link"><a routerLink="/auth">← Back to sign in</a></p>
      </div>

      <ng-template #successTpl>
        <div class="card success-card">
          <div class="check-icon">✓</div>
          <h1>Check your email</h1>
          <p class="subtitle">
            If <strong>{{ email }}</strong> is registered with CoRoute, you'll receive a reset link shortly.
          </p>
          <p class="hint">Didn't get it? Check your spam folder or <button class="link-btn" (click)="sent.set(false)">try again</button>.</p>
          <a class="button secondary" routerLink="/auth">Back to sign in</a>
        </div>
      </ng-template>
    </section>
  `,
  styles: [`
    .section { padding:60px 0; display:flex; justify-content:center; }
    .card { width:100%; max-width:420px; padding:36px 32px; border:1px solid var(--line); border-radius:28px; background:#fff; box-shadow:0 14px 34px rgba(20,69,128,.06); }
    .eyebrow { display:inline-block; margin-bottom:14px; padding:7px 12px; color:#0b5f4b; background:#e8faf4; border-radius:999px; font-size:12px; font-weight:800; }
    h1 { margin:0 0 10px; font-family:var(--font-display); font-size:clamp(26px,4vw,36px); line-height:1.1; }
    .subtitle { margin:0 0 24px; color:var(--body); font-size:14px; line-height:1.6; }
    .form { display:grid; gap:14px; }
    label { display:grid; gap:6px; }
    label span { font-size:12px; font-weight:800; color:var(--body); }
    input { height:48px; padding:0 14px; border:1px solid var(--line); border-radius:14px; background:#fff; font-size:14px; font-family:inherit; transition:border-color .15s; width:100%; box-sizing:border-box; }
    input:focus { outline:none; border-color:var(--blue); }
    input:disabled { background:var(--soft); cursor:not-allowed; }
    .full { width:100%; }
    .error-msg { margin:0; padding:12px; border-radius:12px; background:#fff0ee; color:#b24331; font-size:14px; }
    .back-link { margin:18px 0 0; text-align:center; font-size:13px; }
    .back-link a { color:var(--blue); text-decoration:none; font-weight:700; }
    .back-link a:hover { text-decoration:underline; }
    /* Success */
    .success-card { text-align:center; }
    .check-icon { width:64px; height:64px; border-radius:50%; background:#e8faf4; color:#0b5f4b; font-size:28px; font-weight:800; display:flex; align-items:center; justify-content:center; margin:0 auto 20px; }
    .hint { margin:12px 0 20px; color:var(--body); font-size:13px; }
    .link-btn { background:none; border:none; padding:0; color:var(--blue); font-size:13px; font-weight:700; cursor:pointer; text-decoration:underline; }
    @keyframes spin { to { transform:rotate(360deg); } }
    .btn-spinner { display:inline-block; width:14px; height:14px; border:2px solid rgba(255,255,255,.35); border-top-color:#fff; border-radius:50%; animation:spin .6s linear infinite; vertical-align:middle; margin-right:6px; }
    button:disabled { opacity:.65; cursor:not-allowed; }
  `]
})
export class ForgotPasswordPageComponent {
  private readonly api = inject(ApiService);

  email = '';
  readonly loading = signal(false);
  readonly error = signal('');
  readonly sent = signal(false);

  private readonly emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  submit(): void {
    const trimmed = this.email.trim();
    if (!trimmed) return;
    if (!this.emailRe.test(trimmed)) {
      this.error.set('Please enter a valid email address.');
      return;
    }
    this.loading.set(true);
    this.error.set('');
    this.api.forgotPassword(trimmed).subscribe({
      next: () => {
        this.loading.set(false);
        this.sent.set(true);
      },
      error: () => {
        this.loading.set(false);
        this.error.set('Something went wrong. Please try again.');
      }
    });
  }
}
