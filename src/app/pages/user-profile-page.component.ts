import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Location } from '@angular/common';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { PublicUser, UserReview } from '../models';
import { ApiService } from '../services/api.service';

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <section class="container section" *ngIf="profile(); else stateTpl">
      <button class="back-btn" type="button" (click)="goBack()">← Back</button>

      <div class="profile-card">
        <div class="avatar-wrap">
          <div class="avatar">{{ profile()!.name | slice:0:1 }}</div>
        </div>
        <div class="profile-main">
          <div class="name-row">
            <h1>{{ profile()!.name }}</h1>
            <div class="badge-row">
              <span class="role-badge">{{ roleLabel(profile()!.role) }}</span>
              <span *ngIf="profile()!.verified" class="verified-badge">✓ Verified</span>
            </div>
          </div>
          <div class="meta-row">
            <span *ngIf="profile()!.city" class="meta-item">📍 {{ profile()!.city }}</span>
            <span *ngIf="profile()!.gender && profile()!.gender !== 'prefer_not_to_say'" class="meta-item">
              {{ genderLabel(profile()!.gender!) }}
            </span>
          </div>
          <div class="rating-row" *ngIf="profile()!.reviewCount > 0; else noRatingTpl">
            <span class="stars">{{ starDisplay(profile()!.rating) }}</span>
            <span class="rating-num">{{ profile()!.rating }}</span>
            <span class="review-count">{{ profile()!.reviewCount }} {{ profile()!.reviewCount === 1 ? 'review' : 'reviews' }}</span>
          </div>
          <ng-template #noRatingTpl>
            <div class="rating-row">
              <span class="review-count muted">No ratings yet</span>
            </div>
          </ng-template>
          <p *ngIf="profile()!.bio" class="bio">{{ profile()!.bio }}</p>
          <p *ngIf="!profile()!.bio" class="bio muted">No bio added yet.</p>
        </div>
      </div>

      <article class="card reviews-card">
        <div class="card-header">
          <h3>Reviews received</h3>
          <span class="count-badge" *ngIf="reviews().length > 0">{{ reviews().length }}</span>
        </div>

        <div class="reviews-list" *ngIf="reviews().length > 0">
          <div class="review-row" *ngFor="let r of reviews()">
            <div class="avatar small">{{ r.reviewerName | slice:0:1 }}</div>
            <div class="review-body">
              <div class="review-top">
                <a class="reviewer-link" [routerLink]="['/users', r.reviewerUserId]">{{ r.reviewerName }}</a>
                <span class="stars-display">{{ starDisplay(r.rating) }}</span>
              </div>
              <a class="review-trip" [routerLink]="['/trips', r.tripId]">{{ r.tripTitle }}</a>
              <p *ngIf="r.comment" class="review-comment">{{ r.comment }}</p>
              <span class="review-date">{{ r.createdAt | date:'MMM d, y' }}</span>
            </div>
          </div>
        </div>

        <p class="no-content" *ngIf="reviews().length === 0">No reviews received yet.</p>
      </article>
    </section>

    <ng-template #stateTpl>
      <section class="container section">
        <div class="state-card">
          <span class="eyebrow">{{ loading() ? 'Loading' : 'Not found' }}</span>
          <h1>{{ loading() ? 'Loading profile...' : 'User not found' }}</h1>
          <p>{{ loading() ? 'Please wait.' : 'This profile does not exist or may have been removed.' }}</p>
          <div class="state-actions" *ngIf="!loading()">
            <a class="button primary" routerLink="/discover">Browse trips</a>
          </div>
        </div>
      </section>
    </ng-template>
  `,
  styles: [`
    .section { padding:24px 0 60px; }
    .back-btn { display:inline-flex; align-items:center; gap:6px; margin-bottom:16px; padding:8px 14px; border:1.5px solid var(--line); border-radius:999px; background:#fff; font-size:13px; font-weight:700; color:var(--body); cursor:pointer; transition:border-color .15s, color .15s; }
    .back-btn:hover { border-color:var(--blue); color:var(--blue); }

    .profile-card { display:flex; gap:28px; padding:28px; border-radius:30px; background:#fff; border:1px solid var(--line); box-shadow:0 16px 36px rgba(20,69,128,.07); margin-bottom:20px; }
    .avatar-wrap { flex-shrink:0; }
    .avatar { width:80px; height:80px; border-radius:50%; background:#1269f3; color:#fff; font-weight:800; font-size:32px; display:flex; align-items:center; justify-content:center; text-transform:uppercase; }
    .avatar.small { width:40px; height:40px; font-size:16px; flex-shrink:0; }
    .profile-main { flex:1; min-width:0; }

    .name-row { display:flex; align-items:flex-start; gap:14px; flex-wrap:wrap; margin-bottom:10px; }
    h1 { margin:0; font-family:var(--font-display); font-size:clamp(28px,4vw,40px); line-height:1.1; }
    .badge-row { display:flex; gap:8px; align-items:center; flex-wrap:wrap; padding-top:6px; }
    .role-badge { padding:5px 12px; border-radius:999px; font-size:12px; font-weight:800; background:#e8f0ff; color:#1269f3; }
    .verified-badge { padding:5px 12px; border-radius:999px; font-size:12px; font-weight:800; background:#e8faf4; color:#0b5f4b; }

    .meta-row { display:flex; gap:18px; flex-wrap:wrap; margin-bottom:12px; }
    .meta-item { font-size:14px; color:var(--body); }

    .rating-row { display:flex; align-items:center; gap:8px; margin-bottom:12px; }
    .stars { color:#f5a623; font-size:20px; letter-spacing:1px; }
    .rating-num { font-size:18px; font-weight:800; color:var(--ink); }
    .review-count { font-size:13px; color:var(--body); }

    .bio { margin:0; font-size:14px; color:var(--body); line-height:1.6; max-width:600px; }
    .bio.muted { color:#bbb; font-style:italic; }
    .review-count.muted { color:#9ca3af; font-size:14px; }

    .card { background:#fff; border:1px solid var(--line); border-radius:22px; padding:24px; box-shadow:0 14px 34px rgba(20,69,128,.06); }
    .reviews-card { }
    .card-header { display:flex; align-items:center; gap:12px; margin-bottom:20px; }
    h3 { margin:0; font-size:22px; }
    .count-badge { padding:4px 12px; border-radius:999px; background:var(--soft); font-size:12px; font-weight:700; color:var(--body); border:1px solid var(--line); }

    .reviews-list { display:grid; gap:14px; }
    .review-row { display:flex; gap:14px; align-items:flex-start; padding:16px; border-radius:16px; background:var(--soft); }
    .review-body { flex:1; }
    .review-top { display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:4px; }
    .reviewer-link { font-weight:700; font-size:15px; color:var(--ink); text-decoration:none; }
    .reviewer-link:hover { color:var(--blue); text-decoration:underline; }
    .stars-display { color:#f5a623; font-size:16px; letter-spacing:1px; }
    .review-trip { display:block; font-size:11px; color:var(--body); font-weight:700; text-transform:uppercase; letter-spacing:.5px; margin-bottom:6px; text-decoration:none; }
    .review-trip:hover { color:var(--blue); text-decoration:underline; }
    .review-comment { margin:0 0 6px; font-size:14px; color:var(--ink); line-height:1.6; }
    .review-date { font-size:11px; color:#aaa; }

    .no-content { margin:0; text-align:center; padding:24px 0; color:var(--body); font-size:14px; }

    .state-card { padding:40px 28px; border-radius:30px; background:#fff; border:1px solid var(--line); }
    .eyebrow { display:inline-block; padding:8px 12px; color:#0b5f4b; background:#e8faf4; border-radius:999px; font-size:12px; font-weight:800; margin-bottom:16px; }
    p { margin:0; color:var(--body); }
    .state-actions { display:flex; gap:12px; margin-top:20px; flex-wrap:wrap; }

    @media (max-width:640px) {
      .profile-card { flex-direction:column; }
      .avatar { width:60px; height:60px; font-size:24px; }
    }
  `]
})
export class UserProfilePageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private readonly api = inject(ApiService);

  readonly profile = signal<PublicUser | null>(null);
  readonly reviews = signal<UserReview[]>([]);
  readonly loading = signal(true);

  constructor() {
    this.route.paramMap.subscribe((params) => {
      const id = params.get('id') || '';
      this.loading.set(true);
      this.profile.set(null);
      this.reviews.set([]);

      forkJoin({
        profile: this.api.getUser(id),
        reviews: this.api.getUserReviews(id).pipe(catchError(() => of<UserReview[]>([])))
      }).subscribe({
        next: ({ profile, reviews }) => {
          this.profile.set(profile);
          this.reviews.set(reviews);
          this.loading.set(false);
        },
        error: () => {
          this.profile.set(null);
          this.loading.set(false);
        }
      });
    });
  }

  goBack(): void {
    if (history.length > 1) {
      this.location.back();
    } else {
      this.location.go('/discover');
    }
  }

  starDisplay(rating: number): string {
    const r = Math.round(rating);
    return '★'.repeat(r) + '☆'.repeat(5 - r);
  }

  roleLabel(role: string): string {
    if (role === 'host') return 'Host';
    if (role === 'traveler') return 'Traveler';
    return 'Host & Traveler';
  }

  genderLabel(gender: string): string {
    if (gender === 'female') return '♀ Female';
    if (gender === 'male') return '♂ Male';
    return '';
  }
}
