import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../services/api.service';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <section class="container section">

      <!-- No token in URL -->
      <div class="card error-card" *ngIf="!token">
        <h1>Invalid link</h1>
        <p>This reset link is missing a token. Please request a new one.</p>
        <a class="button primary" routerLink="/forgot-password">Request new link</a>
      </div>

      <!-- Already done -->
      <div class="card success-card" *ngIf="token && done()">
        <div class="check-icon">✓</div>
        <h1>Password updated!</h1>
        <p class="subtitle">Your password has been changed. You can now sign in with your new password.</p>
        <a class="button primary" routerLink="/auth">Sign in</a>
      </div>

      <!-- Reset form -->
      <div class="card" *ngIf="token && !done()">
        <span class="eyebrow">Password reset</span>
        <h1>Set a new password</h1>
        <p class="subtitle">Choose a new password for your CoRoute account.</p>

        <form (ngSubmit)="submit()" class="form">
          <p class="error-msg" *ngIf="error()">{{ error() }}</p>

          <label>
            <span>New password</span>
            <input [(ngModel)]="password" name="password" type="password" required maxlength="72"
                   placeholder="Minimum 8 characters, with a letter and a number" [disabled]="loading()" />
            <p class="field-hint">Use 8+ characters with at least one letter and one number.</p>
          </label>

          <label>
            <span>Confirm new password</span>
            <input [(ngModel)]="confirm" name="confirm" type="password" required maxlength="72"
                   placeholder="Repeat password" [disabled]="loading()" />
          </label>

          <button class="button primary full" type="submit"
                  [disabled]="loading() || !isStrongPassword(password) || password !== confirm">
            <span *ngIf="loading()" class="btn-spinner"></span>
            {{ loading() ? 'Updating...' : 'Update password' }}
          </button>
        </form>

        <p class="back-link"><a routerLink="/auth">← Back to sign in</a></p>
      </div>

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
    /* States */
    .error-card p, .success-card p { margin:0 0 20px; color:var(--body); line-height:1.6; }
    .success-card { text-align:center; }
    .check-icon { width:64px; height:64px; border-radius:50%; background:#e8faf4; color:#0b5f4b; font-size:28px; font-weight:800; display:flex; align-items:center; justify-content:center; margin:0 auto 20px; }
    @keyframes spin { to { transform:rotate(360deg); } }
    .btn-spinner { display:inline-block; width:14px; height:14px; border:2px solid rgba(255,255,255,.35); border-top-color:#fff; border-radius:50%; animation:spin .6s linear infinite; vertical-align:middle; margin-right:6px; }
    button:disabled { opacity:.65; cursor:not-allowed; }
  `]
})
export class ResetPasswordPageComponent {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);

  readonly token = this.route.snapshot.queryParamMap.get('token') || '';
  password = '';
  confirm = '';
  readonly loading = signal(false);
  readonly error = signal('');
  readonly done = signal(false);

  private readonly passwordRe = /^(?=.*[A-Za-z])(?=.*\d).{8,72}$/;

  isStrongPassword(password: string): boolean {
    return this.passwordRe.test(password);
  }

  submit(): void {
    if (this.password !== this.confirm) {
      this.error.set('Passwords do not match.');
      return;
    }
    if (!this.isStrongPassword(this.password)) {
      this.error.set('Password must be at least 8 characters and include a letter and a number.');
      return;
    }
    this.loading.set(true);
    this.error.set('');
    this.api.resetPassword(this.token, this.password).subscribe({
      next: () => {
        this.loading.set(false);
        this.done.set(true);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err?.error?.message || 'This link is invalid or has expired. Please request a new one.');
      }
    });
  }
}
