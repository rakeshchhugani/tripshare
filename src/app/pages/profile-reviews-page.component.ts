import { CommonModule, Location } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { UserReview } from '../models';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { AvatarComponent } from '../components/avatar.component';

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink, AvatarComponent],
  template: `
    <section class="container section">
      <div class="page-head">
        <button type="button" class="back-btn" (click)="goBack()">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
        </button>
        <h1>Reviews</h1>
      </div>

      <div class="loading-card" *ngIf="loading()">Loading…</div>

      <ng-container *ngIf="!loading()">
        <div class="card summary-card" *ngIf="reviews().length > 0">
          <div class="summary-avg">
            <strong>{{ avgRating() }}</strong>
            <span class="stars">{{ starDisplay(avgRatingNum()) }}</span>
            <span class="count">{{ reviews().length }} Review{{ reviews().length !== 1 ? 's' : '' }}</span>
          </div>
          <div class="summary-bars">
            <div class="bar-row" *ngFor="let b of histogram()">
              <span class="bar-label">{{ b.stars }} ★</span>
              <div class="bar-track"><div class="bar-fill" [style.width.%]="b.pct"></div></div>
              <span class="bar-count">{{ b.count }}</span>
            </div>
          </div>
        </div>

        <div class="reviews-list" *ngIf="reviews().length > 0">
          <div class="review-row" *ngFor="let r of reviews()">
            <app-avatar class="rev-av" [name]="r.reviewerName" [url]="r.reviewerAvatarUrl" [size]="38"></app-avatar>
            <div class="rev-body">
              <div class="rev-top">
                <a class="rev-name" [routerLink]="['/users', r.reviewerUserId]">{{ r.reviewerName }}</a>
                <span class="stars-sm">{{ starDisplay(r.rating) }}</span>
              </div>
              <a class="rev-trip" [routerLink]="['/trips', r.tripId]">{{ r.tripTitle }}</a>
              <p *ngIf="r.comment" class="rev-comment">{{ r.comment }}</p>
              <span class="rev-date">{{ r.createdAt | date:'MMM d, y' }}</span>
            </div>
          </div>
        </div>

        <p class="empty-hint" *ngIf="reviews().length === 0">No reviews yet.</p>
      </ng-container>
    </section>
  `,
  styles: [`
    .section { padding: 20px 16px 60px; max-width: 640px; margin: 0 auto; }
    .page-head { display: flex; align-items: center; gap: 14px; margin-bottom: 20px; }
    .back-btn { width: 36px; height: 36px; border-radius: 50%; border: 1px solid var(--line); background: #fff; display: flex; align-items: center; justify-content: center; cursor: pointer; color: var(--ink); flex-shrink: 0; }
    .page-head h1 { margin: 0; font-size: 19px; font-weight: 900; color: var(--ink); }
    .loading-card { padding: 40px; text-align: center; color: var(--body); }
    .card { background: #fff; border: 1px solid var(--line); border-radius: 18px; padding: 18px 20px; margin-bottom: 16px; }
    .summary-card { display: flex; gap: 22px; align-items: center; }
    .summary-avg { display: flex; flex-direction: column; align-items: center; gap: 2px; flex-shrink: 0; }
    .summary-avg strong { font-size: 32px; font-weight: 900; color: var(--ink); line-height: 1; }
    .summary-avg .stars { color: #f5a623; font-size: 14px; }
    .summary-avg .count { font-size: 11.5px; color: var(--body); font-weight: 600; }
    .summary-bars { flex: 1; display: grid; gap: 5px; min-width: 0; }
    .bar-row { display: flex; align-items: center; gap: 8px; }
    .bar-label { font-size: 11.5px; color: var(--body); font-weight: 700; width: 26px; flex-shrink: 0; }
    .bar-track { flex: 1; height: 6px; border-radius: 999px; background: #eef1f6; overflow: hidden; }
    .bar-fill { height: 100%; background: #22c55e; border-radius: 999px; }
    .bar-count { font-size: 11px; color: var(--body); width: 20px; text-align: right; flex-shrink: 0; }
    .reviews-list { display: grid; gap: 12px; }
    .review-row { display: flex; gap: 12px; align-items: flex-start; padding: 14px 16px; border-radius: 14px; background: var(--soft); border: 1px solid var(--line); }
    .rev-av { display: block; width: 38px; height: 38px; font-size: 15px; flex-shrink: 0; }
    .rev-body { flex: 1; }
    .rev-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 3px; }
    .rev-name { font-weight: 700; font-size: 14px; color: var(--ink); text-decoration: none; }
    .rev-name:hover { color: var(--blue); text-decoration: underline; }
    .stars-sm { font-size: 13px; color: #f5a623; }
    .rev-trip { display: block; font-size: 11px; color: var(--body); font-weight: 700; text-transform: uppercase; letter-spacing: .5px; margin-bottom: 5px; text-decoration: none; }
    .rev-trip:hover { color: var(--blue); }
    .rev-comment { margin: 0 0 5px; font-size: 13px; color: var(--ink); line-height: 1.6; }
    .rev-date { font-size: 11px; color: #aaa; }
    .empty-hint { text-align: center; color: #94a3b8; font-size: 13px; font-style: italic; padding: 30px 0; }
  `]
})
export class ProfileReviewsPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);

  readonly isOwnProfile = !this.route.snapshot.paramMap.get('id');
  readonly reviews = signal<UserReview[]>([]);
  readonly loading = signal(true);

  readonly avgRatingNum = computed(() => {
    const r = this.reviews();
    if (r.length === 0) return 0;
    return r.reduce((sum, x) => sum + x.rating, 0) / r.length;
  });

  readonly avgRating = computed(() => this.avgRatingNum().toFixed(1));

  readonly histogram = computed(() => {
    const r = this.reviews();
    const counts = [5, 4, 3, 2, 1].map((stars) => ({
      stars,
      count: r.filter((x) => Math.round(x.rating) === stars).length
    }));
    const max = Math.max(1, ...counts.map((c) => c.count));
    return counts.map((c) => ({ ...c, pct: (c.count / max) * 100 }));
  });

  constructor() {
    const idParam = this.route.snapshot.paramMap.get('id');
    const userId = idParam || this.auth.user()?.id;
    if (!userId) { this.loading.set(false); return; }
    this.api.getUserReviews(userId).subscribe({
      next: (r) => { this.reviews.set(r); this.loading.set(false); },
      error: () => this.loading.set(false)
    });
  }

  starDisplay(rating: number): string {
    const r = Math.round(rating);
    return '★'.repeat(r) + '☆'.repeat(5 - r);
  }

  goBack(): void {
    history.length > 1 ? this.location.back() : this.location.go(this.isOwnProfile ? '/me' : '/discover');
  }
}
