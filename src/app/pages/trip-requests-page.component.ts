import { CommonModule, Location } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { JoinRequest, Trip } from '../models';
import { ApiService, mediaBaseUrl } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { AvatarComponent } from '../components/avatar.component';
import { ReadableTimePipe } from '../pipes/readable-time.pipe';
import { effectiveTripBadge, tripStatusLabel } from '../utils/trip-status.util';
import { tripImageUrl } from '../utils/trip-image.util';

type RequestTab = 'pending' | 'approved' | 'rejected';

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink, ReadableTimePipe, AvatarComponent],
  template: `
    <div class="container tr-section" *ngIf="loading()">
      <div class="sk shimmer sk-header"></div>
      <div class="sk shimmer sk-card" *ngFor="let i of [1,2,3]"></div>
    </div>

    <div class="container tr-section" *ngIf="!loading() && error()">
      <div class="empty-box">
        <h2>{{ error() }}</h2>
        <a class="button primary" routerLink="/my-trips" [queryParams]="{tab:'hosting'}">Back to My Trips</a>
      </div>
    </div>

    <div class="container tr-section" *ngIf="!loading() && !error() && trip() as t">
      <button type="button" class="back-link" (click)="goBack(t.id)">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="14" height="14"><polyline points="15 18 9 12 15 6"/></svg>
        Back
      </button>

      <div class="tr-header">
        <img class="tr-img" [src]="tripImg(t)" [alt]="t.title" />
        <div class="tr-header-info">
          <span class="tc-status" [class]="'status-' + displayStatus(t)">{{ statusLabel(t) }}</span>
          <h1>{{ t.title }}</h1>
          <p class="tr-route">{{ t.origin }} → {{ t.destination }}</p>
          <p class="tr-meta">{{ t.departureDate | date:'EEE, MMM d, y' }} · {{ t.departureTime | readableTime }} · {{ t.seatsLeft }}/{{ t.seatsTotal }} seats left</p>
        </div>
      </div>

      <div class="tabs">
        <button class="tab" [class.active]="tab() === 'pending'" (click)="tab.set('pending')">Pending <span class="tab-count" *ngIf="pending().length">{{ pending().length }}</span></button>
        <button class="tab" [class.active]="tab() === 'approved'" (click)="tab.set('approved')">Approved <span class="tab-count" *ngIf="approved().length">{{ approved().length }}</span></button>
        <button class="tab" [class.active]="tab() === 'rejected'" (click)="tab.set('rejected')">Rejected <span class="tab-count" *ngIf="rejected().length">{{ rejected().length }}</span></button>
      </div>

      <!-- PENDING -->
      <ng-container *ngIf="tab() === 'pending'">
        <div class="empty-tab" *ngIf="pending().length === 0">
          <p>No pending requests for this trip.</p>
        </div>
        <div class="req-card" *ngFor="let req of pending()">
          <div class="req-left">
            <app-avatar class="req-av" [name]="req.travelerName" [url]="req.travelerAvatarUrl" [size]="44"></app-avatar>
            <div class="req-text">
              <div class="req-name-row">
                <strong>{{ req.travelerName }}</strong>
                <span class="req-rating" *ngIf="req.travelerRating">
                  <svg viewBox="0 0 24 24" fill="#fcd34d" width="11" height="11"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                  {{ req.travelerRating | number:'1.1-1' }}
                  <span *ngIf="req.travelerReviewCount">({{ req.travelerReviewCount }})</span>
                </span>
              </div>
              <p *ngIf="req.intro">{{ req.intro }}</p>
              <p class="req-pickup" *ngIf="req.pickupPreference">Pickup: {{ req.pickupPreference }}</p>
            </div>
          </div>
          <div class="req-actions">
            <button class="button primary small" (click)="respond(req.id, 'approved')">Approve</button>
            <button class="button secondary small" (click)="respond(req.id, 'rejected')">Reject</button>
          </div>
        </div>
      </ng-container>

      <!-- APPROVED -->
      <ng-container *ngIf="tab() === 'approved'">
        <div class="empty-tab" *ngIf="approved().length === 0">
          <p>No approved travelers yet.</p>
        </div>
        <div class="req-card" *ngFor="let req of approved()">
          <div class="req-left">
            <app-avatar class="req-av" [name]="req.travelerName" [url]="req.travelerAvatarUrl" [size]="44"></app-avatar>
            <div class="req-text">
              <strong>{{ req.travelerName }}</strong>
              <p class="req-pickup" *ngIf="req.pickupPreference">Pickup: {{ req.pickupPreference }}</p>
            </div>
          </div>
          <span class="req-chip" [class.req-approved]="req.status === 'approved'" [class.req-awaiting]="req.status === 'awaiting_payment'">{{ req.status === 'awaiting_payment' ? 'Awaiting booking fee' : 'Approved' }}</span>
        </div>
      </ng-container>

      <!-- REJECTED -->
      <ng-container *ngIf="tab() === 'rejected'">
        <div class="empty-tab" *ngIf="rejected().length === 0">
          <p>No rejected requests.</p>
        </div>
        <div class="req-card" *ngFor="let req of rejected()">
          <div class="req-left">
            <app-avatar class="req-av" [name]="req.travelerName" [url]="req.travelerAvatarUrl" [size]="44"></app-avatar>
            <div class="req-text">
              <strong>{{ req.travelerName }}</strong>
            </div>
          </div>
          <span class="req-chip req-rejected">Rejected</span>
        </div>
      </ng-container>
    </div>
  `,
  styles: [`
    .tr-section { padding: 24px 0 80px; max-width: 720px; margin: 0 auto; }
    .sk { border-radius: 20px; background: linear-gradient(90deg,#f0f0f0 25%,#e4e4e4 50%,#f0f0f0 75%); background-size: 200% 100%; animation: shimmer 1.4s infinite; }
    @keyframes shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
    .sk-header { height: 120px; margin-bottom: 20px; }
    .sk-card { height: 90px; margin-bottom: 14px; }

    .empty-box { display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 60px 24px; background: #fff; border: 1px solid var(--line); border-radius: 24px; text-align: center; }
    .empty-tab { padding: 32px; text-align: center; color: var(--body); font-size: 14px; }

    .back-link { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 700; color: var(--body); text-decoration: none; margin-bottom: 16px; background: none; border: none; padding: 0; cursor: pointer; font-family: inherit; }
    .back-link:hover { color: var(--ink); }

    .tr-header { display: flex; gap: 16px; align-items: center; margin-bottom: 20px; background: #fff; border: 1px solid var(--line); border-radius: 20px; padding: 16px; }
    .tr-img { width: 88px; height: 88px; border-radius: 14px; object-fit: cover; flex-shrink: 0; }
    .tr-header-info h1 { margin: 4px 0 4px; font-size: 19px; font-weight: 900; color: var(--ink); }
    .tr-route, .tr-meta { margin: 0; font-size: 12.5px; color: var(--body); font-weight: 600; }
    .tc-status { display: inline-block; padding: 3px 9px; border-radius: 999px; font-size: 10px; font-weight: 800; }

    .tabs { display: flex; gap: 6px; margin-bottom: 20px; border-bottom: 1px solid var(--line); }
    .tab { background: none; border: none; padding: 10px 14px; font-size: 13px; font-weight: 700; color: var(--body); cursor: pointer; border-bottom: 2px solid transparent; display: flex; align-items: center; gap: 6px; }
    .tab.active { color: var(--blue); border-bottom-color: var(--blue); }
    .tab-count { background: var(--soft); color: var(--blue); font-size: 10.5px; font-weight: 800; padding: 1px 7px; border-radius: 999px; }

    .req-card { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 16px; background: #fff; border-radius: 16px; border: 1px solid var(--line); margin-bottom: 12px; }
    .req-left { display: flex; align-items: flex-start; gap: 12px; flex: 1; min-width: 0; }
    .req-av { flex-shrink: 0; }
    .req-name-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .req-text strong { font-size: 14px; font-weight: 800; color: var(--ink); }
    .req-text p { margin: 4px 0 0; font-size: 12.5px; color: var(--body); line-height: 1.5; }
    .req-pickup { color: var(--body); }
    .req-rating { display: inline-flex; align-items: center; gap: 3px; font-size: 12px; font-weight: 700; color: #a07800; }
    .req-actions { display: flex; gap: 8px; flex-shrink: 0; }
    .req-chip { padding: 5px 12px; border-radius: 999px; font-size: 11px; font-weight: 800; flex-shrink: 0; }
    .req-approved { background: #e8faf4; color: #0b5f4b; }
    .req-awaiting { background: #eef6ff; color: #1d4ed8; }
    .req-rejected { background: #fff0ee; color: #b24331; }

    .status-open        { background: #e8faf4; color: #0b5f4b; }
    .status-sold_out    { background: #fff8e1; color: #a07800; }
    .status-in_progress { background: #e8f0ff; color: #1269f3; }
    .status-completed   { background: #f3eeff; color: #7c5cbf; }
    .status-closed      { background: #f3f7fc; color: var(--body); }
    .status-cancelled   { background: #fff0ee; color: #b24331; }
    .status-draft       { background: rgba(0,0,0,.45); color: #fff; }

    @media (max-width: 620px) {
      .req-card { flex-direction: column; }
      .req-actions { width: 100%; }
      .req-actions .button { flex: 1; }
    }
  `]
})
export class TripRequestsPageComponent {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);

  private readonly tripId = this.route.snapshot.paramMap.get('id') || '';

  trip = signal<Trip | null>(null);
  requests = signal<JoinRequest[]>([]);
  loading = signal(true);
  error = signal('');
  tab = signal<RequestTab>('pending');

  readonly pending = computed(() => this.requests().filter(r => r.status === 'pending'));
  // Includes travellers approved but still to pay the booking fee (their seat is held).
  readonly approved = computed(() => this.requests().filter(r => r.status === 'approved' || r.status === 'awaiting_payment'));
  readonly rejected = computed(() => this.requests().filter(r => r.status === 'rejected'));

  constructor() {
    this.api.getTrip(this.tripId).subscribe({
      next: (trip) => {
        const user = this.auth.user();
        const tripHostId = trip.hostId ?? trip.host?.id;
        if (!user || user.id !== tripHostId) {
          this.error.set('You are not authorized to view requests for this trip.');
          this.loading.set(false);
          return;
        }
        this.trip.set(trip);
        this.requests.set(trip.requests ?? []);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Failed to load this trip.');
        this.loading.set(false);
      }
    });
  }

  goBack(tripId: number): void {
    if (window.history.length > 1) this.location.back();
    else this.router.navigate(['/trips', tripId]);
  }

  respond(requestId: number, status: 'approved' | 'rejected'): void {
    this.api.updateRequestStatus(requestId, status).subscribe({
      // The server may answer 'awaiting_payment' instead of 'approved' when a booking fee applies.
      next: (updated) => this.requests.update(list => list.map(r => r.id === requestId ? { ...r, status: updated?.status ?? status } : r)),
      error: () => this.error.set('Failed to update request.')
    });
  }

  tripImg(trip: Trip): string {
    return tripImageUrl(trip, mediaBaseUrl);
  }

  displayStatus(trip: { status: string; seatsLeft: number; outcome?: string | null; verificationState?: string }): string {
    return effectiveTripBadge({ status: trip.status, seatsLeft: trip.seatsLeft, outcome: trip.outcome, verificationState: trip.verificationState });
  }

  statusLabel(trip: { status: string; seatsLeft: number; outcome?: string | null; verificationState?: string }): string {
    return tripStatusLabel(this.displayStatus(trip));
  }
}
