import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';

/** Shown after a first Google sign-in: Google gives us name + email only, but trips need a
 *  phone number, city and gender (for women-only / men-only matching). */
@Component({
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="container section">
      <div class="card">
        <span class="eyebrow">Almost there</span>
        <h1>Complete your profile</h1>
        <p class="subtitle">Hi {{ auth.user()?.name }}! Hosts and travelers need a few details before you can join or host trips.</p>

        <form (ngSubmit)="submit()" class="form">
          <p class="error-msg" *ngIf="error()">{{ error() }}</p>
          <label>
            <span>Phone number</span>
            <input [(ngModel)]="phone" name="phone" type="tel" required maxlength="20"
                   placeholder="10-digit mobile number" [disabled]="saving() || !!auth.user()?.phone" />
          </label>
          <label>
            <span>City</span>
            <input [(ngModel)]="city" name="city" required maxlength="80" placeholder="e.g. Pune" [disabled]="saving()" />
          </label>
          <div class="field-block" *ngIf="!auth.user()?.gender">
            <span class="field-label">I identify as</span>
            <div class="pills" role="radiogroup">
              <button type="button" class="pill" [class.active]="gender === 'female'" (click)="gender = 'female'">♀ Female</button>
              <button type="button" class="pill" [class.active]="gender === 'male'" (click)="gender = 'male'">♂ Male</button>
              <button type="button" class="pill" [class.active]="gender === 'prefer_not_to_say'" (click)="gender = 'prefer_not_to_say'">Prefer not to say</button>
            </div>
            <p class="hint">Used for women-only and men-only trips. This can't be changed later.</p>
          </div>
          <label>
            <span>I want to</span>
            <select [(ngModel)]="role" name="role" [disabled]="saving()">
              <option value="traveler">Join trips</option>
              <option value="host">Host trips</option>
              <option value="both">Both — host and join</option>
            </select>
          </label>
          <button class="button primary full" type="submit" [disabled]="saving()">
            <span *ngIf="saving()" class="btn-spinner"></span>
            {{ saving() ? 'Saving...' : 'Continue' }}
          </button>
        </form>
      </div>
    </section>
  `,
  styles: [`
    .section { padding:60px 0; display:flex; justify-content:center; }
    .card { width:100%; max-width:440px; padding:36px 32px; border:1px solid var(--line); border-radius:28px; background:#fff; box-shadow:0 14px 34px rgba(20,69,128,.06); }
    .eyebrow { display:inline-block; margin-bottom:14px; padding:7px 12px; color:#0b5f4b; background:#e8faf4; border-radius:999px; font-size:12px; font-weight:800; }
    h1 { margin:0 0 10px; font-family:var(--font-display); font-size:clamp(26px,4vw,36px); line-height:1.1; }
    .subtitle { margin:0 0 24px; color:var(--body); font-size:14px; line-height:1.6; }
    .form { display:grid; gap:14px; }
    label, .field-block { display:grid; gap:6px; }
    label span, .field-label { font-size:12px; font-weight:800; color:var(--body); }
    input, select { height:48px; padding:0 14px; border:1px solid var(--line); border-radius:14px; background:#fff; font-size:14px; font-family:inherit; width:100%; box-sizing:border-box; }
    input:focus, select:focus { outline:none; border-color:var(--blue); }
    input:disabled { background:var(--soft); cursor:not-allowed; }
    .pills { display:flex; flex-wrap:wrap; gap:8px; }
    .pill { padding:10px 14px; border:1px solid var(--line); border-radius:999px; background:#fff; font-size:13px; font-weight:700; font-family:inherit; color:var(--body); cursor:pointer; }
    .pill.active { border-color:var(--blue); background:#eef4ff; color:var(--blue); }
    .hint { margin:0; color:var(--body); font-size:12px; }
    .full { width:100%; }
    .error-msg { margin:0; padding:12px; border-radius:12px; background:#fff0ee; color:#b24331; font-size:14px; }
    @keyframes spin { to { transform:rotate(360deg); } }
    .btn-spinner { display:inline-block; width:14px; height:14px; border:2px solid rgba(255,255,255,.35); border-top-color:#fff; border-radius:50%; animation:spin .6s linear infinite; vertical-align:middle; margin-right:6px; }
    button:disabled { opacity:.65; cursor:not-allowed; }
    @media (max-width:480px) { .card { padding:28px 20px; border-radius:22px; } }
  `]
})
export class CompleteProfilePageComponent {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  phone = this.auth.user()?.phone ?? '';
  city = this.auth.user()?.city ?? '';
  gender = '';
  role = this.auth.user()?.role ?? 'traveler';
  readonly saving = signal(false);
  readonly error = signal('');

  constructor() {
    if (!this.auth.isAuthenticated()) this.router.navigate(['/auth']);
    else if (!this.auth.needsProfile()) this.router.navigate(['/discover']);
  }

  submit(): void {
    this.error.set('');
    if (this.phone.replace(/\D/g, '').length < 10) {
      this.error.set('Enter a valid 10-digit phone number.');
      return;
    }
    if (!this.city.trim()) {
      this.error.set('Please enter your city.');
      return;
    }
    if (!this.auth.user()?.gender && !this.gender) {
      this.error.set('Please select how you identify.');
      return;
    }
    this.saving.set(true);
    this.api.completeProfile({ phone: this.phone.trim(), city: this.city.trim(), gender: this.gender || undefined, role: this.role }).subscribe({
      next: (user) => {
        this.auth.updateUser(user);
        this.saving.set(false);
        this.router.navigate(['/discover']);
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(err?.error?.message || 'Could not save your details. Please try again.');
      }
    });
  }
}
