import { CommonModule, Location } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PublicUser, User } from '../models';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <section class="container section">
      <div class="page-head">
        <button type="button" class="back-btn" (click)="goBack()">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
        </button>
        <h1>Trust & Verification</h1>
      </div>

      <div class="loading-card" *ngIf="loading()">Loading…</div>

      <ng-container *ngIf="!loading()">
        <div class="verified-banner" *ngIf="isVerified()">
          <span class="vb-icon">✓</span>
          <div>
            <strong>You're Verified!</strong>
            <span>{{ isOwnProfile ? 'Thanks for helping build a safe travel community.' : 'This traveler has completed verification.' }}</span>
          </div>
        </div>
        <div class="not-verified-banner" *ngIf="!isVerified()">
          <span class="vb-icon">○</span>
          <div>
            <strong>Not yet verified</strong>
            <span>{{ isOwnProfile ? 'Verify your email and phone to build trust with co-travelers.' : 'This traveler hasn\\'t completed verification yet.' }}</span>
          </div>
        </div>

        <!-- Own profile: real per-field breakdown -->
        <div class="card" *ngIf="isOwnProfile && ownUser() as u">
          <div class="verify-list">
            <div class="verify-item" [class.verify-done]="u.emailVerified">
              <span class="verify-dot">{{ u.emailVerified ? '✓' : '○' }}</span>
              <div><strong>Email Address</strong><span>{{ u.emailVerified ? 'Verified' : (u.email || 'Not added') }}</span></div>
            </div>
            <div class="verify-item" [class.verify-done]="u.phoneVerified">
              <span class="verify-dot">{{ u.phoneVerified ? '✓' : '○' }}</span>
              <div><strong>Mobile Number</strong><span>{{ u.phoneVerified ? 'Verified' : (u.phone || 'Not added yet') }}</span></div>
            </div>
            <div class="verify-item verify-soon">
              <span class="verify-dot">○</span>
              <div><strong>Government ID</strong><span>Coming soon</span></div>
            </div>
          </div>
        </div>

        <div class="card tips-card">
          <span class="tips-icon">🔒</span>
          <div>
            <strong>{{ isOwnProfile ? 'Verification tips' : 'Why verification matters' }}</strong>
            <span>{{ isOwnProfile ? 'Keep your info verified to increase trust and get more trip requests.' : 'Verified profiles get higher trust and more trip requests.' }}</span>
          </div>
        </div>

        <div class="card" *ngIf="isOwnProfile">
          <div class="card-head"><h2>Security</h2></div>
          <a class="account-item" routerLink="/forgot-password">
            <span>Change password</span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
          </a>
        </div>
      </ng-container>
    </section>
  `,
  styles: [`
    .section { padding: 20px 16px 60px; max-width: 640px; margin: 0 auto; }
    .page-head { display: flex; align-items: center; gap: 14px; margin-bottom: 20px; }
    .back-btn { width: 36px; height: 36px; border-radius: 50%; border: 1px solid var(--line); background: #fff; display: flex; align-items: center; justify-content: center; cursor: pointer; color: var(--ink); flex-shrink: 0; }
    .page-head h1 { margin: 0; font-size: 19px; font-weight: 900; color: var(--ink); }
    .loading-card { padding: 40px; text-align: center; color: var(--body); }
    .verified-banner, .not-verified-banner { display: flex; align-items: center; gap: 14px; border-radius: 18px; padding: 16px 18px; margin-bottom: 16px; }
    .verified-banner { background: #e8faf4; border: 1px solid #a7f3d0; }
    .not-verified-banner { background: #f4f7fb; border: 1px solid var(--line); }
    .vb-icon { width: 36px; height: 36px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 18px; font-weight: 900; flex-shrink: 0; }
    .verified-banner .vb-icon { background: #0b5f4b; color: #fff; }
    .not-verified-banner .vb-icon { background: #e2e8f0; color: #94a3b8; }
    .verified-banner strong { display: block; color: #0b5f4b; font-size: 14.5px; }
    .verified-banner span { font-size: 12.5px; color: #0b5f4b; opacity: .85; }
    .not-verified-banner strong { display: block; color: var(--ink); font-size: 14.5px; }
    .not-verified-banner span { font-size: 12.5px; color: var(--body); }
    .card { background: #fff; border: 1px solid var(--line); border-radius: 18px; padding: 6px 20px; margin-bottom: 14px; }
    .card-head { display: flex; align-items: center; justify-content: space-between; padding: 12px 0 4px; }
    .card-head h2 { margin: 0; font-size: 15px; font-weight: 800; color: var(--ink); }
    .verify-list { display: grid; gap: 4px; padding: 8px 0; }
    .verify-item { display: flex; align-items: center; gap: 12px; padding: 8px 0; }
    .verify-dot { width: 24px; height: 24px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 800; background: #f4f7fb; color: #94a3b8; flex-shrink: 0; }
    .verify-item.verify-done .verify-dot { background: #e8faf4; color: #0b5f4b; }
    .verify-item div strong { display: block; font-size: 13.5px; color: var(--ink); }
    .verify-item div span { font-size: 12px; color: var(--body); }
    .verify-item.verify-soon { opacity: .6; }
    .tips-card { display: flex; align-items: center; gap: 14px; padding: 16px 18px; background: #eef4ff; border-color: #bfdbfe; }
    .tips-icon { font-size: 18px; flex-shrink: 0; }
    .tips-card strong { display: block; font-size: 13.5px; color: var(--ink); }
    .tips-card span { font-size: 12.5px; color: var(--body); }
    .account-item { display: flex; align-items: center; justify-content: space-between; padding: 13px 0; text-decoration: none; color: var(--ink); font-size: 14px; font-weight: 600; }
    .account-item svg { color: var(--body); }
  `]
})
export class ProfileVerificationPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private readonly api = inject(ApiService);
  readonly auth = inject(AuthService);

  readonly isOwnProfile = !this.route.snapshot.paramMap.get('id');
  private readonly publicVerified = signal(false);
  readonly loading = signal(this.isOwnProfile ? false : true);

  ownUser(): User | null {
    return this.auth.user();
  }

  isVerified(): boolean {
    return this.isOwnProfile ? !!this.auth.user()?.verified : this.publicVerified();
  }

  constructor() {
    if (!this.isOwnProfile) {
      const id = this.route.snapshot.paramMap.get('id')!;
      this.api.getUser(id).subscribe({
        next: (p: PublicUser) => { this.publicVerified.set(p.verified); this.loading.set(false); },
        error: () => this.loading.set(false)
      });
    }
  }

  goBack(): void {
    history.length > 1 ? this.location.back() : this.location.go(this.isOwnProfile ? '/me' : '/discover');
  }
}
