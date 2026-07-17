import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Trip, UserReview } from '../models';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';

const AVATAR_COLORS = ['#1269f3', '#0b5f4b', '#b0388a', '#e56c0a', '#7c3aed', '#047857'];

function avatarColor(name: string): string {
  return AVATAR_COLORS[name.charCodeAt(0) % AVATAR_COLORS.length];
}

function tripImage(trip: { destination: string; title?: string; category?: string | null }): string {
  const t = `${trip.destination} ${trip.title ?? ''}`.toLowerCase();
  if (/goa|beach|coastal|alibaug|gokarna|varkala|tarkarli/.test(t))
    return 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=600&q=80';
  if (/manali|spiti|kullu|kasol|kufri|shimla|dharamshala|mcleod/.test(t))
    return 'https://images.unsplash.com/photo-1598091383021-15ddea10925d?auto=format&fit=crop&w=600&q=80';
  if (/leh|ladakh|pangong|nubra/.test(t))
    return 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=600&q=80';
  if (/rishikesh|haridwar|uttarakhand|kedarnath|badrinath|mussoorie|nainital/.test(t))
    return 'https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&w=600&q=80';
  if (/coorg|ooty|munnar|kerala|wayanad|kodaikanal|hampi/.test(t))
    return 'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&w=600&q=80';
  if (/rajasthan|jaipur|jaisalmer|jodhpur|udaipur|pushkar|desert/.test(t))
    return 'https://images.unsplash.com/photo-1524492412937-b28074a5d7da?auto=format&fit=crop&w=600&q=80';
  if (/agra|varanasi|banaras|lucknow|prayagraj/.test(t))
    return 'https://images.unsplash.com/photo-1548013146-72479768bada?auto=format&fit=crop&w=600&q=80';
  if (/mumbai|delhi|bangalore|bengaluru|chennai|hyderabad|kolkata|pune/.test(t))
    return 'https://images.unsplash.com/photo-1477959858617-67f85cf4f1df?auto=format&fit=crop&w=600&q=80';
  return 'https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=600&q=80';
}

function tripBadge(departureDate: string, endDate?: string | null, tripType?: string): string {
  if (endDate) {
    const nights = Math.round((new Date(endDate).getTime() - new Date(departureDate).getTime()) / 86400000);
    if (nights > 0) return `${nights + 1}D · ${nights}N`;
  }
  const labels: Record<string, string> = { day_trip: 'Day trip', one_way: 'One-way', multi_day: 'Multi-day' };
  return labels[tripType || 'day_trip'] || 'Day trip';
}

interface AdventureCard {
  kind: 'joined' | 'hosted';
  trip: Trip;
}

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <section class="container section">
      <div class="loading-card" *ngIf="loading()">
        <p>Loading your profile…</p>
      </div>

      <ng-container *ngIf="!loading() && auth.user() as u">
        <!-- ── HEADER ── -->
        <div class="card header-card">
          <div class="avatar" [style.background]="avatarBg(u.name)">{{ u.name[0] }}</div>
          <div class="header-info">
            <div class="name-row">
              <h1>{{ u.name }}</h1>
              <span class="verified-chip" *ngIf="u.verified">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                Verified
              </span>
            </div>
            <div class="meta-row">
              <span class="stars">{{ starDisplay(u.rating) }}</span>
              <span class="rating-num">{{ u.rating }}</span>
              <span class="dot" *ngIf="reviews().length">·</span>
              <a *ngIf="reviews().length" [routerLink]="['/users', u.id]">{{ reviews().length }} review{{ reviews().length !== 1 ? 's' : '' }}</a>
              <span class="dot" *ngIf="u.city">·</span>
              <span *ngIf="u.city">{{ u.city }}</span>
              <span class="dot" *ngIf="u.memberSince">·</span>
              <span *ngIf="u.memberSince">Member since {{ u.memberSince | date:'MMM yyyy' }}</span>
            </div>
          </div>
          <a class="button outline small edit-btn" routerLink="/auth">Edit profile</a>
        </div>

        <!-- ── STATS ── -->
        <div class="stats-row">
          <div class="stat-tile">
            <strong>{{ joinedTrips().length }}</strong>
            <span>Trips joined</span>
          </div>
          <div class="stat-tile">
            <strong>{{ hostedTrips().length }}</strong>
            <span>Trips hosted</span>
          </div>
          <div class="stat-tile">
            <strong>{{ destinations().length }}</strong>
            <span>Destinations</span>
          </div>
          <div class="stat-tile">
            <strong>{{ u.rating }}</strong>
            <span>Avg rating</span>
          </div>
        </div>

        <!-- ── ABOUT + INTERESTS ── -->
        <div class="two-col">
          <div class="card">
            <div class="card-head">
              <h2>About me</h2>
              <a routerLink="/auth">Edit</a>
            </div>
            <p class="bio-text" *ngIf="u.bio; else noBio">{{ u.bio }}</p>
            <ng-template #noBio><p class="empty-hint">Add a bio so travelers know who you are.</p></ng-template>
            <div class="lang-block" *ngIf="(u.languages ?? []).length > 0">
              <span class="field-label">Languages</span>
              <div class="chip-row">
                <span class="chip" *ngFor="let l of u.languages">{{ l }}</span>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-head">
              <h2>Interests</h2>
              <a routerLink="/auth">Edit</a>
            </div>
            <div class="chip-row" *ngIf="(u.interests ?? []).length > 0; else noInterests">
              <span class="chip" *ngFor="let i of u.interests">{{ i }}</span>
            </div>
            <ng-template #noInterests><p class="empty-hint">Add interests so fellow travelers know your vibe.</p></ng-template>
            <div class="lang-block" *ngIf="u.vehicleInfo">
              <span class="field-label">Vehicle</span>
              <p class="vehicle-text">🚗 {{ u.vehicleInfo }}</p>
            </div>
          </div>
        </div>

        <!-- ── RECENT ADVENTURES + TRIPS HOSTED ── -->
        <div class="two-col adventures-grid">
          <div class="card">
            <div class="card-head">
              <h2>Recent adventures</h2>
              <a routerLink="/my-trips">View all</a>
            </div>
            <div class="adv-grid" *ngIf="recentAdventures().length > 0; else noAdventures">
              <a class="adv-card" *ngFor="let a of recentAdventures()" [routerLink]="['/trips', a.trip.id]">
                <div class="adv-img" [style.backgroundImage]="'url(' + getImg(a.trip) + ')'">
                  <span class="adv-badge" [class.adv-badge-hosted]="a.kind === 'hosted'">{{ a.kind === 'hosted' ? 'Hosted' : 'Joined' }}</span>
                </div>
                <div class="adv-body">
                  <strong>{{ a.trip.title }}</strong>
                  <span class="adv-sub">{{ a.trip.departureDate | date:'MMM yyyy' }} · {{ tripBadgeFor(a.trip) }}</span>
                </div>
              </a>
            </div>
            <ng-template #noAdventures><p class="empty-hint">Join or host a trip to see it here.</p></ng-template>
          </div>

          <div class="card" *ngIf="hostedTrips().length > 0">
            <div class="card-head">
              <h2>Trips hosted</h2>
              <a routerLink="/host/dashboard">View all</a>
            </div>
            <div class="hosted-list">
              <a class="hosted-item" *ngFor="let t of hostedTrips().slice(0, 5)" [routerLink]="['/trips', t.id]">
                <img [src]="getImg(t)" [alt]="t.title" />
                <div class="hosted-info">
                  <strong>{{ t.title }}</strong>
                  <span>{{ t.departureDate | date:'MMM yyyy' }} · {{ tripBadgeFor(t) }}</span>
                </div>
              </a>
            </div>
          </div>
        </div>

        <!-- ── PLACES YOU'VE BEEN ── -->
        <div class="card" *ngIf="destinations().length > 0">
          <div class="card-head"><h2>Places you've been</h2></div>
          <div class="chip-row">
            <span class="chip dest-chip" *ngFor="let d of destinations()">📍 {{ d }}</span>
          </div>
        </div>

        <!-- ── REVIEWS ── -->
        <div class="card" *ngIf="reviews().length > 0">
          <div class="card-head">
            <h2>What people say</h2>
          </div>
          <div class="review-list">
            <div class="review-item" *ngFor="let r of reviews().slice(0, 4)">
              <div class="review-top">
                <strong>{{ r.reviewerName }}</strong>
                <span class="stars small">{{ starDisplay(r.rating) }}</span>
              </div>
              <p class="review-trip">{{ r.tripTitle }}</p>
              <p class="review-comment" *ngIf="r.comment">{{ r.comment }}</p>
            </div>
          </div>
        </div>

        <!-- ── VERIFICATION + ACCOUNT ── -->
        <div class="two-col">
          <div class="card">
            <div class="card-head"><h2>Verification</h2></div>
            <div class="verify-list">
              <div class="verify-item" [class.verify-done]="u.emailVerified">
                <span class="verify-dot">{{ u.emailVerified ? '✓' : '○' }}</span>
                <div>
                  <strong>Email verified</strong>
                  <span>{{ u.email }}</span>
                </div>
              </div>
              <div class="verify-item" [class.verify-done]="u.phoneVerified">
                <span class="verify-dot">{{ u.phoneVerified ? '✓' : '○' }}</span>
                <div>
                  <strong>Phone verified</strong>
                  <span>{{ u.phone || 'Not added yet' }}</span>
                </div>
              </div>
              <div class="verify-item verify-soon">
                <span class="verify-dot">○</span>
                <div>
                  <strong>ID verification</strong>
                  <span>Coming soon</span>
                </div>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-head"><h2>Account</h2></div>
            <div class="account-list">
              <a class="account-item" routerLink="/auth">
                <span>Edit profile</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
              </a>
              <a class="account-item" routerLink="/forgot-password">
                <span>Change password</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
              </a>
            </div>
          </div>
        </div>
      </ng-container>
    </section>
  `,
  styles: [`
    .section { padding: 24px 0 60px; display: grid; gap: 20px; }
    .loading-card { padding: 60px; text-align: center; color: var(--body); }

    .card { background: #fff; border: 1px solid var(--line); border-radius: 20px; padding: 20px 22px; }
    .card-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
    .card-head h2 { margin: 0; font-size: 17px; font-weight: 800; color: var(--ink); }
    .card-head a { font-size: 12.5px; font-weight: 700; color: var(--blue); text-decoration: none; }
    .card-head a:hover { text-decoration: underline; }

    /* Header */
    .header-card { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; }
    .avatar { width: 64px; height: 64px; border-radius: 50%; color: #fff; font-size: 26px; font-weight: 800; display: flex; align-items: center; justify-content: center; text-transform: uppercase; flex-shrink: 0; }
    .header-info { flex: 1; min-width: 200px; }
    .name-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .name-row h1 { margin: 0; font-size: 22px; font-weight: 900; color: var(--ink); }
    .verified-chip { display: inline-flex; align-items: center; gap: 4px; padding: 3px 10px; border-radius: 999px; background: #e8faf4; color: #0b5f4b; font-size: 11px; font-weight: 800; }
    .meta-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 6px; font-size: 13px; color: var(--body); }
    .meta-row a { color: var(--blue); font-weight: 600; text-decoration: none; }
    .meta-row a:hover { text-decoration: underline; }
    .stars { color: #f5a623; letter-spacing: 1px; }
    .stars.small { font-size: 12px; }
    .rating-num { font-weight: 800; color: var(--ink); }
    .dot { opacity: .5; }
    .edit-btn { margin-left: auto; white-space: nowrap; }

    /* Stats */
    .stats-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
    .stat-tile { background: #fff; border: 1px solid var(--line); border-radius: 16px; padding: 16px; text-align: center; }
    .stat-tile strong { display: block; font-size: 22px; font-weight: 900; color: var(--ink); }
    .stat-tile span { font-size: 11.5px; color: var(--body); font-weight: 600; }

    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
    .adventures-grid { grid-template-columns: 2fr 1fr; }

    .bio-text { margin: 0; color: var(--body); line-height: 1.6; font-size: 14px; white-space: pre-wrap; }
    .empty-hint { margin: 0; color: #94a3b8; font-size: 13px; font-style: italic; }
    .field-label { display: block; font-size: 11px; font-weight: 800; color: var(--body); text-transform: uppercase; letter-spacing: .04em; margin: 14px 0 8px; }
    .lang-block:first-child .field-label { margin-top: 0; }
    .chip-row { display: flex; flex-wrap: wrap; gap: 8px; }
    .chip { padding: 5px 12px; border-radius: 999px; background: #f4f7fb; color: var(--ink); font-size: 12.5px; font-weight: 700; }
    .dest-chip { background: #eef4ff; color: #1269f3; }
    .vehicle-text { margin: 0; font-size: 13.5px; color: var(--ink); font-weight: 600; }

    /* Adventures */
    .adv-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; }
    .adv-card { border-radius: 14px; overflow: hidden; border: 1px solid var(--line); text-decoration: none; color: inherit; }
    .adv-img { height: 100px; background-size: cover; background-position: center; position: relative; }
    .adv-badge { position: absolute; top: 8px; left: 8px; padding: 3px 9px; border-radius: 999px; background: rgba(0,0,0,.55); color: #fff; font-size: 9.5px; font-weight: 800; text-transform: uppercase; }
    .adv-badge-hosted { background: rgba(18,105,243,.85); }
    .adv-body { padding: 10px 12px; display: flex; flex-direction: column; gap: 3px; }
    .adv-body strong { font-size: 13px; color: var(--ink); line-height: 1.3; }
    .adv-sub { font-size: 11px; color: var(--body); }

    .hosted-list { display: grid; gap: 10px; }
    .hosted-item { display: flex; gap: 10px; align-items: center; text-decoration: none; color: inherit; }
    .hosted-item img { width: 44px; height: 44px; border-radius: 10px; object-fit: cover; flex-shrink: 0; }
    .hosted-info { display: flex; flex-direction: column; min-width: 0; }
    .hosted-info strong { font-size: 12.5px; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .hosted-info span { font-size: 11px; color: var(--body); }

    /* Reviews */
    .review-list { display: grid; gap: 14px; }
    .review-item { padding-bottom: 14px; border-bottom: 1px solid var(--line); }
    .review-item:last-child { border-bottom: none; padding-bottom: 0; }
    .review-top { display: flex; justify-content: space-between; align-items: center; }
    .review-top strong { font-size: 13.5px; color: var(--ink); }
    .review-trip { margin: 2px 0 4px; font-size: 11px; font-weight: 700; color: var(--blue); text-transform: uppercase; letter-spacing: .04em; }
    .review-comment { margin: 0; font-size: 13px; color: var(--body); line-height: 1.5; }

    /* Verification */
    .verify-list { display: grid; gap: 12px; }
    .verify-item { display: flex; align-items: center; gap: 12px; }
    .verify-dot { width: 24px; height: 24px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 800; background: #f4f7fb; color: #94a3b8; flex-shrink: 0; }
    .verify-item.verify-done .verify-dot { background: #e8faf4; color: #0b5f4b; }
    .verify-item div strong { display: block; font-size: 13.5px; color: var(--ink); }
    .verify-item div span { font-size: 12px; color: var(--body); }
    .verify-item.verify-soon { opacity: .6; }

    .account-list { display: grid; }
    .account-item { display: flex; align-items: center; justify-content: space-between; padding: 13px 0; border-bottom: 1px solid var(--line); text-decoration: none; color: var(--ink); font-size: 14px; font-weight: 600; }
    .account-item:last-child { border-bottom: none; }
    .account-item svg { color: var(--body); }

    @media (max-width: 760px) {
      .two-col, .adventures-grid { grid-template-columns: 1fr; }
      .stats-row { grid-template-columns: repeat(2, 1fr); }
      .header-card { flex-direction: column; align-items: flex-start; }
      .edit-btn { margin-left: 0; }
    }
  `]
})
export class ProfileOverviewPageComponent {
  private readonly api = inject(ApiService);
  readonly auth = inject(AuthService);

  readonly loading = signal(true);
  readonly joinedTrips = signal<Trip[]>([]);
  readonly hostedTrips = signal<Trip[]>([]);
  readonly reviews = signal<UserReview[]>([]);

  readonly destinations = computed(() => {
    const all = [...this.joinedTrips(), ...this.hostedTrips()];
    return [...new Set(all.map((t) => t.destination))];
  });

  readonly recentAdventures = computed<AdventureCard[]>(() => {
    const joined: AdventureCard[] = this.joinedTrips().map((trip) => ({ kind: 'joined', trip }));
    const hosted: AdventureCard[] = this.hostedTrips().map((trip) => ({ kind: 'hosted', trip }));
    return [...joined, ...hosted]
      .sort((a, b) => new Date(b.trip.departureDate).getTime() - new Date(a.trip.departureDate).getTime())
      .slice(0, 6);
  });

  constructor() {
    const userId = this.auth.user()?.id;
    forkJoin({
      joined: this.api.getMyTrips().pipe(catchError(() => of([]))),
      hosted: this.api.getMyHostedTrips().pipe(catchError(() => of([]))),
      reviews: userId ? this.api.getUserReviews(userId).pipe(catchError(() => of([]))) : of([])
    }).subscribe(({ joined, hosted, reviews }) => {
      this.joinedTrips.set(joined as Trip[]);
      this.hostedTrips.set(hosted as Trip[]);
      this.reviews.set(reviews);
      this.loading.set(false);
    });
  }

  avatarBg(name: string): string {
    return avatarColor(name);
  }

  getImg(trip: Trip): string {
    return tripImage(trip);
  }

  tripBadgeFor(trip: Trip): string {
    return tripBadge(trip.departureDate, trip.endDate, trip.tripType);
  }

  starDisplay(rating: number): string {
    const r = Math.round(rating);
    return '★'.repeat(r) + '☆'.repeat(5 - r);
  }
}
