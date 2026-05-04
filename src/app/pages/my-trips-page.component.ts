import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Trip } from '../models';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { ReadableTimePipe } from '../pipes/readable-time.pipe';

interface MyTrip extends Trip {
  requestStatus: string;
}

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink, ReadableTimePipe],
  template: `
    <section class="container section">
      <div class="section-head">
        <h1>My trips</h1>
        <p>Trips you've requested to join. Approved trips let you access the group chat.</p>
      </div>

      <div class="state-card" *ngIf="loading()">
        <h2>Loading your trips…</h2>
      </div>

      <div class="state-card error-card" *ngIf="error()">
        <h2>Something went wrong</h2>
        <p>{{ error() }}</p>
      </div>

      <div class="empty-state" *ngIf="!loading() && !error() && trips().length === 0">
        <h2>No trips yet</h2>
        <p>You haven't requested to join any trips. Browse available trips and send a request to a host.</p>
        <a class="button primary" routerLink="/discover">Browse trips</a>
      </div>

      <div class="trip-list" *ngIf="!loading() && !error() && trips().length > 0">
        <article class="trip-card" *ngFor="let trip of trips()">
          <div class="trip-header">
            <div class="trip-route">
              <span class="route-label">{{ trip.origin }}</span>
              <span class="route-arrow">→</span>
              <span class="route-label">{{ trip.destination }}</span>
            </div>
            <span class="status-chip" [class]="'req-' + trip.requestStatus">{{ statusLabel(trip.requestStatus) }}</span>
          </div>

          <h3>{{ trip.title }}</h3>

          <div class="trip-meta">
            <div><span>Date</span><strong>{{ trip.departureDate | date:'EEE, MMM d, y' }} at {{ trip.departureTime | readableTime }}</strong></div>
            <div><span>Host</span><strong>{{ trip.host.name }}</strong></div>
            <div><span>Mode</span><strong>{{ trip.travelMode }}</strong></div>
            <div><span>Split</span><strong>Rs {{ trip.estimatedSplit }}</strong></div>
          </div>

          <div class="trip-actions">
            <a class="button secondary" [routerLink]="['/trips', trip.id]">View trip</a>
            <a class="button primary" [routerLink]="['/trips', trip.id, 'chat']" *ngIf="trip.requestStatus === 'approved'">Open chat</a>
          </div>
        </article>
      </div>
    </section>
  `,
  styles: [`
    .section { padding:24px 0 50px; }
    .section-head h1 { margin:0 0 10px; font-family:var(--font-display); font-size:clamp(34px,5vw,58px); line-height:1.02; }
    .section-head p { margin:0 0 28px; color:var(--body); line-height:1.6; }
    .state-card { max-width:520px; margin:40px auto; padding:40px 32px; text-align:center; border:1px solid var(--line); border-radius:30px; background:#fff; }
    .state-card h2 { margin:0 0 12px; font-family:var(--font-display); font-size:32px; }
    .state-card p { margin:0; color:var(--body); }
    .error-card { border-color:#f5c5be; background:#fff0ee; }
    .empty-state { max-width:520px; margin:40px auto; padding:40px 32px; text-align:center; border:1px solid var(--line); border-radius:30px; background:#fff; box-shadow:0 14px 34px rgba(20,69,128,.06); }
    .empty-state h2 { margin:0 0 12px; font-family:var(--font-display); font-size:32px; }
    .empty-state p { margin:0 0 24px; color:var(--body); line-height:1.6; }
    .trip-list { display:grid; gap:18px; }
    .trip-card { padding:24px; border:1px solid var(--line); border-radius:24px; background:#fff; box-shadow:0 14px 34px rgba(20,69,128,.06); display:grid; gap:14px; }
    .trip-header { display:flex; align-items:center; justify-content:space-between; gap:12px; }
    .trip-route { display:flex; align-items:center; gap:8px; }
    .route-label { font-size:13px; font-weight:800; color:var(--ink); }
    .route-arrow { color:var(--body); font-size:13px; }
    .status-chip { padding:5px 12px; border-radius:999px; font-size:12px; font-weight:800; flex-shrink:0; }
    .req-approved { background:#e8faf4; color:#0b5f4b; }
    .req-pending  { background:#fff8e1; color:#a07800; }
    .req-rejected { background:#fff0ee; color:#b24331; }
    h3 { margin:0; font-size:20px; font-family:var(--font-display); }
    .trip-meta { display:grid; grid-template-columns:repeat(2,1fr); gap:10px; }
    .trip-meta div { padding:12px 14px; border-radius:16px; background:var(--soft); }
    .trip-meta span { display:block; color:var(--body); font-size:11px; font-weight:800; }
    .trip-meta strong { display:block; margin-top:3px; font-size:13px; }
    .trip-actions { display:flex; gap:10px; }
    @media (max-width:600px) { .trip-meta { grid-template-columns:1fr; } }
  `]
})
export class MyTripsPageComponent {
  private readonly api = inject(ApiService);
  readonly auth = inject(AuthService);

  readonly loading = signal(true);
  readonly error = signal('');
  readonly trips = signal<MyTrip[]>([]);

  constructor() {
    this.api.getMyTrips().subscribe({
      next: (data) => {
        this.trips.set(data as MyTrip[]);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Failed to load your trips. Please try again.');
        this.loading.set(false);
      }
    });
  }

  statusLabel(status: string): string {
    if (status === 'approved') return 'Approved';
    if (status === 'pending') return 'Pending';
    if (status === 'rejected') return 'Not approved';
    return status;
  }
}
