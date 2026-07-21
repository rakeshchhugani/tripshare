import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Location } from '@angular/common';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { HostReliability, Trip, UserReview } from '../models';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';

const TRUSTED_THRESHOLD = 80;

@Component({
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="container section">
      <div class="page-head">
        <button type="button" class="back-btn" (click)="goBack()">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
        </button>
        <h1>Achievements</h1>
      </div>

      <div class="loading-card" *ngIf="loading()">Loading…</div>

      <ng-container *ngIf="!loading()">
        <div class="badge-card" *ngFor="let b of achievements()">
          <span class="badge-icon">{{ b.icon }}</span>
          <div>
            <strong>{{ b.title }}</strong>
            <span>{{ b.desc }}</span>
          </div>
        </div>
        <p class="empty-hint" *ngIf="achievements().length === 0">Keep traveling to unlock achievements — great reviews, hosting reliability, and trip milestones all count.</p>
      </ng-container>
    </section>
  `,
  styles: [`
    .section { padding: 20px 16px 60px; max-width: 640px; margin: 0 auto; }
    .page-head { display: flex; align-items: center; gap: 14px; margin-bottom: 20px; }
    .back-btn { width: 36px; height: 36px; border-radius: 50%; border: 1px solid var(--line); background: #fff; display: flex; align-items: center; justify-content: center; cursor: pointer; color: var(--ink); flex-shrink: 0; }
    .page-head h1 { margin: 0; font-size: 19px; font-weight: 900; color: var(--ink); }
    .loading-card { padding: 40px; text-align: center; color: var(--body); }
    .badge-card { display: flex; align-items: center; gap: 14px; background: #fff; border: 1px solid var(--line); border-radius: 18px; padding: 16px 18px; margin-bottom: 12px; }
    .badge-icon { font-size: 26px; flex-shrink: 0; }
    .badge-card strong { display: block; font-size: 14.5px; color: var(--ink); }
    .badge-card span { font-size: 12.5px; color: var(--body); }
    .empty-hint { text-align: center; color: #94a3b8; font-size: 13px; font-style: italic; padding: 30px 0; }
  `]
})
export class ProfileAchievementsPageComponent {
  private readonly location = inject(Location);
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);

  private readonly joinedTrips = signal<Trip[]>([]);
  private readonly hostedTrips = signal<Trip[]>([]);
  private readonly reviews = signal<UserReview[]>([]);
  private readonly reliability = signal<HostReliability | null>(null);
  readonly loading = signal(true);

  readonly achievements = computed(() => {
    const u = this.auth.user();
    const rel = this.reliability();
    const badges: { id: string; icon: string; title: string; desc: string }[] = [];
    if (u && this.reviews().length >= 3 && u.rating >= 4.5) {
      badges.push({ id: 'great-reviews', icon: '⭐', title: 'Great Reviews', desc: `${u.rating} average across ${this.reviews().length} reviews` });
    }
    if (rel?.reliabilityScore != null && rel.reliabilityScore >= TRUSTED_THRESHOLD && this.hostedTrips().length > 0) {
      badges.push({ id: 'top-host', icon: '🛡️', title: 'Top Host', desc: `${rel.reliabilityScore}% reliability score` });
    }
    const total = this.joinedTrips().length + this.hostedTrips().length;
    if (total >= 5) {
      badges.push({ id: 'active-member', icon: '🧭', title: 'Active Community Member', desc: `${total} trips and counting` });
    }
    return badges;
  });

  constructor() {
    const userId = this.auth.user()?.id;
    forkJoin({
      joined: this.api.getMyTrips().pipe(catchError(() => of([]))),
      hosted: this.api.getMyHostedTrips().pipe(catchError(() => of([]))),
      reviews: userId ? this.api.getUserReviews(userId).pipe(catchError(() => of([]))) : of([]),
      reliability: userId ? this.api.getHostReliability(userId).pipe(catchError(() => of(null))) : of(null)
    }).subscribe(({ joined, hosted, reviews, reliability }) => {
      this.joinedTrips.set(joined as Trip[]);
      this.hostedTrips.set(hosted as Trip[]);
      this.reviews.set(reviews);
      this.reliability.set(reliability);
      this.loading.set(false);
    });
  }

  goBack(): void {
    history.length > 1 ? this.location.back() : this.location.go('/me');
  }
}
