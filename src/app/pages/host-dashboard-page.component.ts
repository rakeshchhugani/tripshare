import { CommonModule } from '@angular/common';
import { Component, inject, signal, effect } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { HostDashboard } from '../models';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { ReadableTimePipe } from '../pipes/readable-time.pipe';

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink, ReadableTimePipe],
  template: `
    <section class="container section" *ngIf="dashboard() as dash; else emptyTpl">
      <div class="header-card">
        <div>
          <span class="eyebrow">Host dashboard</span>
          <h1>{{ dash.host?.name }}</h1>
          <p>Track your active trips, review incoming requests, and move conversations into the trip chat.</p>
        </div>
        <div class="stats">
          <div><span>Trips</span><strong>{{ dash.stats.tripsHosted }}</strong></div>
          <div><span>Pending requests</span><strong>{{ dash.stats.pendingRequests }}</strong></div>
          <div><span>Open seats</span><strong>{{ dash.stats.seatsLeft }}</strong></div>
        </div>
      </div>

      <div class="trip-list" *ngIf="drafts(dash.trips).length > 0">
        <h2 class="section-title">Drafts</h2>
        <article class="trip-card draft-card" *ngFor="let trip of drafts(dash.trips)">
          <div class="trip-top">
            <div>
              <h3>{{ trip.title }}</h3>
              <span>{{ trip.origin }} → {{ trip.destination }}</span>
            </div>
            <div class="trip-top-actions">
              <span class="status-chip status-draft">Draft</span>
              <a class="button outline small" [routerLink]="['/trips', trip.id, 'edit']">Edit</a>
              <button class="button primary small" (click)="setTripStatus(trip.id, 'open')">Publish</button>
              <button class="button danger small" (click)="setTripStatus(trip.id, 'cancelled')">Delete</button>
            </div>
          </div>
        </article>
      </div>

      <div class="trip-list">
        <h2 class="section-title" *ngIf="drafts(dash.trips).length > 0">Active trips</h2>
        <article class="trip-card" *ngFor="let trip of published(dash.trips)">
          <div class="trip-top">
            <div>
              <h3>{{ trip.title }}</h3>
              <span>{{ trip.departureDate | date:'EEE, MMM d, y' }} at {{ trip.departureTime | readableTime }}</span>
            </div>
            <div class="trip-top-actions">
              <span class="gender-chip gender-{{ trip.genderPreference }}" *ngIf="trip.genderPreference && trip.genderPreference !== 'mix'">{{ trip.genderPreference === 'women_only' ? '♀ Women only' : '♂ Men only' }}</span>
              <span class="status-chip" [class]="'status-' + displayStatus(trip)">{{ displayStatus(trip) }}</span>
              <a class="button secondary small" [routerLink]="['/trips', trip.id]">View</a>
              <a class="button outline small" [routerLink]="['/trips', trip.id, 'edit']">Edit</a>
              <button *ngIf="trip.status === 'open'" class="button outline small" (click)="setTripStatus(trip.id, 'in_progress')">Start trip</button>
              <button *ngIf="trip.status === 'open'" class="button outline small" (click)="setTripStatus(trip.id, 'closed')">Close</button>
              <button *ngIf="trip.status === 'closed'" class="button outline small" (click)="setTripStatus(trip.id, 'open')">Reopen</button>
              <button *ngIf="trip.status === 'in_progress'" class="button outline small" (click)="setTripStatus(trip.id, 'completed')">Mark completed</button>
              <button *ngIf="trip.status === 'open' || trip.status === 'closed'" class="button danger small" (click)="setTripStatus(trip.id, 'cancelled')">Cancel</button>
            </div>
          </div>
          <div class="request-list">
            <div class="request-card" *ngFor="let request of trip.requests || []">
              <div>
                <strong>{{ request.travelerName }}</strong>
                <p>{{ request.intro }}</p>
              </div>
              <div class="request-actions" *ngIf="request.status === 'pending'; else statusView">
                <button class="button primary small" (click)="updateRequest(request.id, 'approved')">Approve</button>
                <button class="button secondary small" (click)="updateRequest(request.id, 'rejected')">Reject</button>
              </div>
              <ng-template #statusView>
                <span class="req-chip req-{{ request.status }}">{{ request.status }}</span>
              </ng-template>
            </div>
          </div>
        </article>
      </div>
    </section>

    <ng-template #emptyTpl>
      <section class="container section">
        <div class="empty-state">
          <ng-container *ngIf="loading()">
            <span class="eyebrow">Loading</span>
            <h1>Loading your dashboard...</h1>
            <p>Please wait while we fetch your trips and requests.</p>
          </ng-container>
          <ng-container *ngIf="!loading() && error()">
            <span class="eyebrow">Error</span>
            <h1>Something went wrong</h1>
            <p>{{ error() }}</p>
          </ng-container>
          <ng-container *ngIf="!loading() && !error()">
            <span class="eyebrow">No trips</span>
            <h1>You haven't created any trips yet</h1>
            <p>Create your first trip to start hosting travelers.</p>
            <a class="button primary" routerLink="/host/create">Create first trip</a>
          </ng-container>
        </div>
      </section>
    </ng-template>
  `,
  styles: [`
    .section { padding:24px 0 50px; }
    .header-card { padding:28px; display:grid; grid-template-columns:minmax(320px,1fr) 340px; gap:18px; border:1px solid var(--line); border-radius:30px; background:#fff; box-shadow:0 14px 34px rgba(20,69,128,.06); }
    .eyebrow { display:inline-block; margin-bottom:14px; padding:8px 12px; color:#0b5f4b; background:#e8faf4; border-radius:999px; font-size:12px; font-weight:800; }
    h1 { margin:0 0 10px; font-family:var(--font-display); font-size:clamp(32px,5vw,54px); line-height:1.02; }
    p { margin:0; color:var(--body); line-height:1.6; }
    .stats { display:grid; grid-template-columns:repeat(3,1fr); gap:10px; }
    .stats div { padding:18px; border-radius:18px; background:var(--soft); }
    .stats span { display:block; color:var(--body); font-size:11px; font-weight:800; }
    .stats strong { display:block; margin-top:4px; font-size:22px; }
    .trip-list { margin-top:20px; display:grid; gap:18px; }
    .trip-card { padding:22px; border:1px solid var(--line); border-radius:24px; background:#fff; box-shadow:0 14px 34px rgba(20,69,128,.06); }
    .trip-top { display:flex; justify-content:space-between; align-items:flex-start; gap:18px; margin-bottom:16px; }
    h3 { margin:0 0 6px; font-size:22px; }
    .trip-top > div:first-child > span { color:var(--body); font-size:12px; font-weight:700; }
    .trip-top-actions { display:flex; align-items:center; gap:8px; flex-wrap:wrap; flex-shrink:0; }
    .status-chip { padding:4px 10px; border-radius:999px; font-size:11px; font-weight:800; text-transform:capitalize; }
    .status-open { background:#e8faf4; color:#0b5f4b; }
    .status-sold_out { background:#fff8e1; color:#a07800; }
    .status-in_progress { background:#e8f0ff; color:#1269f3; }
    .status-completed { background:#f3eeff; color:#7c5cbf; }
    .status-closed { background:#f3f7fc; color:var(--body); }
    .status-cancelled { background:#fff0ee; color:#b24331; }
    .request-list { display:grid; gap:12px; }
    .request-card { padding:16px; display:flex; justify-content:space-between; gap:12px; border-radius:18px; background:#f8fbff; }
    .request-card p { margin-top:6px; font-size:14px; }
    .request-actions { display:flex; gap:10px; align-items:center; }
    .small { min-height:40px; }
    .chip { height:fit-content; padding:7px 10px; color:#0b5f4b; background:#e8faf4; border-radius:999px; font-size:12px; font-weight:800; text-transform:capitalize; }
    .gender-chip { height:fit-content; padding:5px 10px; border-radius:999px; font-size:11px; font-weight:800; }
    .gender-women_only { background:#fdf0f8; color:#b0388a; }
    .gender-men_only  { background:#eef3ff; color:#2a5bd7; }
    .req-chip { height:fit-content; padding:7px 12px; border-radius:999px; font-size:12px; font-weight:800; text-transform:capitalize; }
    .req-approved { background:#e8faf4; color:#0b5f4b; }
    .req-rejected { background:#fff0ee; color:#b24331; }
    .req-pending  { background:#fff8e1; color:#a07800; }
    .empty-state { padding:40px 28px; text-align:center; border:1px solid var(--line); border-radius:30px; background:#fff; }
    .empty-state h1 { margin:16px 0 12px; }
    .empty-state p { margin:0 0 20px; max-width:500px; }
    .section-title { margin:0 0 12px; font-size:16px; font-weight:800; color:var(--body); }
    .draft-card { border:1.5px dashed var(--line); background:#fafafa; }
    .status-draft { background:#f3f4f6; color:#6b7280; }
    @media (max-width:980px) { .header-card, .stats, .request-card { grid-template-columns:1fr; flex-direction:column; } }
    @media (max-width:640px) { .trip-top { flex-direction:column; align-items:stretch; } .trip-top-actions { flex-wrap:wrap; flex-shrink:1; } .trip-top-actions .button { flex:1 1 auto; text-align:center; } }
  `]
})
export class HostDashboardPageComponent {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  
  dashboard = signal<HostDashboard | null>(null);
  loading = signal(true);
  error = signal('');

  constructor() {
    effect(() => {
      const user = this.auth.user();
      if (!this.auth.isAuthenticated()) {
        this.router.navigate(['/auth']);
        return;
      }
      if (user && this.dashboard() === null && !this.error()) {
        this.load();
      }
    });
  }

  load(): void {
    const user = this.auth.user();
    if (!user) {
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    this.error.set('');
    
    this.api.getHostDashboard(user.id).subscribe({
      next: (data) => {
        this.dashboard.set(data);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set('Failed to load dashboard. Please try again.');
        this.loading.set(false);
        console.error('Dashboard load error:', err);
      }
    });
  }

  updateRequest(requestId: number, status: string): void {
    this.api.updateRequestStatus(requestId, status).subscribe({
      next: () => this.load(),
      error: () => this.error.set('Failed to update request. Please try again.')
    });
  }

  setTripStatus(tripId: number, status: string): void {
    this.api.updateTripStatus(tripId, status).subscribe({
      next: () => this.load(),
      error: () => this.error.set('Failed to update trip status. Please try again.')
    });
  }

  drafts(trips: any[]): any[] { return (trips || []).filter(t => t.status === 'draft'); }
  published(trips: any[]): any[] { return (trips || []).filter(t => t.status !== 'draft'); }

  displayStatus(trip: { status: string; seatsLeft: number }): string {
    if (trip.status === 'open' && trip.seatsLeft <= 0) return 'sold_out';
    return trip.status;
  }
}
