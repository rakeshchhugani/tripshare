import { CommonModule, Location } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError } from 'rxjs/operators';
import { of } from 'rxjs';
import { Trip } from '../models';
import { ApiService, mediaBaseUrl } from '../services/api.service';
import { tripSlug } from '../utils/trip-slug.util';

function tripImage(trip: { destination: string; title?: string; category?: string | null }): string {
  const t = `${trip.destination} ${trip.title ?? ''}`.toLowerCase();
  if (/goa|beach|coastal|alibaug|gokarna|varkala|tarkarli/.test(t))
    return 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=600&q=80';
  if (/manali|spiti|kullu|kasol|kufri|shimla|dharamshala|mcleod/.test(t))
    return 'https://images.unsplash.com/photo-1598091383021-15ddea10925d?auto=format&fit=crop&w=600&q=80';
  if (/leh|ladakh|pangong|nubra/.test(t))
    return 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=600&q=80';
  return 'https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=600&q=80';
}

type TripFilter = 'completed' | 'upcoming';

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <section class="container section">
      <div class="page-head">
        <button type="button" class="back-btn" (click)="goBack()">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
        </button>
        <h1>Trips</h1>
      </div>

      <div class="toggle-row">
        <button type="button" [class.toggle-active]="filter() === 'completed'" (click)="filter.set('completed')">Completed</button>
        <button type="button" [class.toggle-active]="filter() === 'upcoming'" (click)="filter.set('upcoming')">Upcoming</button>
      </div>

      <div class="loading-card" *ngIf="loading()">Loading…</div>

      <div class="trip-list" *ngIf="!loading() && filteredTrips().length > 0">
        <a class="trip-item" *ngFor="let t of filteredTrips()" [routerLink]="['/trips', tripSlug(t.origin, t.destination, t.id)]">
          <img [src]="getImg(t)" [alt]="t.title" />
          <div class="trip-info">
            <strong>{{ t.title }}</strong>
            <span>{{ t.departureDate | date:'MMM yyyy' }} · {{ nights(t) }}</span>
            <span class="role-tag">Host</span>
          </div>
        </a>
      </div>
      <p class="empty-hint" *ngIf="!loading() && filteredTrips().length === 0">No {{ filter() }} trips to show.</p>
    </section>
  `,
  styles: [`
    .section { padding: 20px 16px 60px; max-width: 640px; margin: 0 auto; }
    .page-head { display: flex; align-items: center; gap: 14px; margin-bottom: 16px; }
    .back-btn { width: 36px; height: 36px; border-radius: 50%; border: 1px solid var(--line); background: #fff; display: flex; align-items: center; justify-content: center; cursor: pointer; color: var(--ink); flex-shrink: 0; }
    .page-head h1 { margin: 0; font-size: 19px; font-weight: 900; color: var(--ink); }
    .toggle-row { display: flex; gap: 8px; margin-bottom: 18px; }
    .toggle-row button { flex: 1; padding: 10px; border-radius: 12px; border: 1px solid var(--line); background: #fff; color: var(--body); font-weight: 700; font-size: 13.5px; cursor: pointer; }
    .toggle-row button.toggle-active { background: var(--ink); color: #fff; border-color: var(--ink); }
    .loading-card { padding: 40px; text-align: center; color: var(--body); }
    .trip-list { display: grid; gap: 10px; }
    .trip-item { display: flex; gap: 12px; align-items: center; background: #fff; border: 1px solid var(--line); border-radius: 14px; padding: 10px; text-decoration: none; color: inherit; }
    .trip-item img { width: 56px; height: 56px; border-radius: 10px; object-fit: cover; flex-shrink: 0; }
    .trip-info { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .trip-info strong { font-size: 14px; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .trip-info span { font-size: 12px; color: var(--body); }
    .role-tag { align-self: flex-start; padding: 1px 8px; border-radius: 999px; background: #eef4ff; color: #1269f3; font-size: 10.5px; font-weight: 800; }
    .empty-hint { text-align: center; color: #94a3b8; font-size: 13px; font-style: italic; padding: 30px 0; }
  `]
})
export class ProfileTripsPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private readonly api = inject(ApiService);
  readonly tripSlug = tripSlug;

  readonly filter = signal<TripFilter>('completed');
  private readonly hostedTrips = signal<Trip[]>([]);
  readonly loading = signal(true);

  // Public profile trip data only exposes the host's own hosted trips in full (traveled trips
  // are surfaced elsewhere as a count only, not a listable set) — this page reflects that.
  readonly filteredTrips = computed(() => {
    const wantCompleted = this.filter() === 'completed';
    return this.hostedTrips()
      .filter((t) => (t.status === 'completed') === wantCompleted)
      .sort((a, b) => new Date(b.departureDate).getTime() - new Date(a.departureDate).getTime());
  });

  constructor() {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) { this.loading.set(false); return; }
    this.api.getUserPublicTrips(id).pipe(catchError(() => of({ hosted: [], traveledCount: 0 }))).subscribe((res) => {
      this.hostedTrips.set(res.hosted as Trip[]);
      this.loading.set(false);
    });
  }

  getImg(trip: Trip): string {
    if (trip.customImageUrl) return `${mediaBaseUrl}${trip.customImageUrl}`;
    return tripImage(trip);
  }

  nights(trip: Trip): string {
    if (trip.endDate) {
      const n = Math.round((new Date(trip.endDate).getTime() - new Date(trip.departureDate).getTime()) / 86400000);
      if (n > 0) return `${n + 1}D · ${n}N`;
    }
    return trip.tripType === 'one_way' ? 'One-way' : 'Day trip';
  }

  goBack(): void {
    history.length > 1 ? this.location.back() : this.location.go('/discover');
  }
}
