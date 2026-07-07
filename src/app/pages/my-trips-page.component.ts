import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Trip } from '../models';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { ReadableTimePipe } from '../pipes/readable-time.pipe';

type TabId = 'requested' | 'hosting' | 'completed' | 'saved';

interface TravelerTrip extends Trip {
  requestStatus: string;
  requestId: number;
}

interface CompletedEntry {
  trip: Trip;
  role: 'host' | 'traveler';
  requestId?: number;
}

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink, ReadableTimePipe],
  template: `
    <section class="container section">
      <div class="section-head">
        <h1>My trips</h1>
      </div>

      <!-- Loading -->
      <div class="state-card" *ngIf="loading()">
        <div class="state-icon">⏳</div>
        <h2>Loading your trips…</h2>
      </div>

      <!-- Error -->
      <div class="state-card error-card" *ngIf="!loading() && error()">
        <div class="state-icon">⚠️</div>
        <h2>Something went wrong</h2>
        <p>{{ error() }}</p>
      </div>

      <ng-container *ngIf="!loading() && !error()">
        <!-- Tabs -->
        <div class="tabs">
          <button class="tab" [class.active]="activeTab() === 'requested'" (click)="activeTab.set('requested')">
            Requested
            <span class="tab-count" [class.count-active]="activeTab() === 'requested'" *ngIf="requestedTrips().length > 0">{{ requestedTrips().length }}</span>
          </button>
          <button class="tab" [class.active]="activeTab() === 'hosting'" (click)="activeTab.set('hosting')">
            Hosting
            <span class="tab-count" [class.count-active]="activeTab() === 'hosting'" *ngIf="activeHostingTrips().length > 0">{{ activeHostingTrips().length }}</span>
          </button>
          <button class="tab" [class.active]="activeTab() === 'completed'" (click)="activeTab.set('completed')">
            Completed
            <span class="tab-count" [class.count-active]="activeTab() === 'completed'" *ngIf="completedTrips().length > 0">{{ completedTrips().length }}</span>
          </button>
          <button class="tab" [class.active]="activeTab() === 'saved'" (click)="activeTab.set('saved')">
            Saved
            <span class="tab-count" [class.count-active]="activeTab() === 'saved'" *ngIf="savedTrips().length > 0">{{ savedTrips().length }}</span>
          </button>
        </div>

        <!-- ── REQUESTED ── -->
        <ng-container *ngIf="activeTab() === 'requested'">
          <div class="empty-state" *ngIf="requestedTrips().length === 0">
            <div class="empty-icon">✈️</div>
            <h2>No trip requests</h2>
            <p>You haven't requested to join any trips yet.</p>
            <a class="button primary" routerLink="/discover">Browse trips</a>
          </div>

          <div class="trip-list" *ngIf="requestedTrips().length > 0">
            <article class="trip-card" *ngFor="let trip of requestedTrips()" [class]="'card-' + trip.requestStatus">
              <div class="card-img" [style.backgroundImage]="'url(' + tripImage(trip) + ')'">
                <div class="card-img-ov"></div>
              </div>
              <div class="card-body">
                <div class="card-header">
                  <div class="route-row">
                    <span class="route-city">{{ trip.origin }}</span>
                    <span class="route-sep">→</span>
                    <span class="route-city dest">{{ trip.destination }}</span>
                  </div>
                  <span class="status-chip req-{{ trip.requestStatus }}">{{ requestStatusLabel(trip.requestStatus) }}</span>
                </div>

                <h3 class="trip-title">{{ trip.title }}</h3>

                <div class="meta-row">
                  <span class="meta-item">📅 {{ trip.departureDate | date:'EEE, MMM d, y' }} · {{ trip.departureTime | readableTime }}</span>
                  <span class="meta-item">👤 {{ trip.host.name }}</span>
                  <span class="meta-item">💰 Rs {{ trip.estimatedSplit }} / person</span>
                </div>

                <div class="chips-row">
                  <span class="vibe-chip">{{ trip.vibe }}</span>
                  <span *ngIf="trip.category" class="cat-chip cat-{{ trip.category }}">{{ categoryLabel(trip.category) }}</span>
                  <span *ngIf="trip.requestStatus === 'approved' && daysUntil(trip.departureDate) !== null"
                        class="days-chip" [class.days-soon]="daysUntil(trip.departureDate)! <= 3">
                    {{ daysUntilLabel(trip.departureDate) }}
                  </span>
                </div>

                <div class="pending-hint" *ngIf="trip.requestStatus === 'pending'">
                  Waiting for the host to respond. You'll be notified when approved.
                </div>

                <div class="card-actions">
                  <a class="button secondary" [routerLink]="['/trips', trip.id]">View trip</a>
                  <a class="button primary" [routerLink]="['/trips', trip.id, 'chat']"
                     *ngIf="trip.requestStatus === 'approved'">💬 Open chat</a>

                  <ng-container *ngIf="trip.requestStatus === 'pending'">
                    <button *ngIf="confirmWithdrawId() !== trip.requestId"
                            class="button danger-outline"
                            (click)="confirmWithdrawId.set(trip.requestId)">Cancel request</button>
                    <ng-container *ngIf="confirmWithdrawId() === trip.requestId">
                      <span class="confirm-text">Cancel request?</span>
                      <button class="button danger" [disabled]="withdrawingId() === trip.requestId" (click)="withdraw(trip)">
                        <span *ngIf="withdrawingId() === trip.requestId" class="btn-spinner"></span>
                        {{ withdrawingId() === trip.requestId ? 'Cancelling…' : 'Yes, cancel' }}
                      </button>
                      <button class="button secondary" (click)="confirmWithdrawId.set(null)">Keep</button>
                    </ng-container>
                  </ng-container>

                  <ng-container *ngIf="trip.requestStatus === 'approved' && isUpcoming(trip.departureDate)">
                    <button *ngIf="confirmWithdrawId() !== trip.requestId"
                            class="button danger-outline"
                            [disabled]="withdrawingId() === trip.requestId"
                            (click)="confirmWithdrawId.set(trip.requestId)">Withdraw</button>
                    <ng-container *ngIf="confirmWithdrawId() === trip.requestId">
                      <span class="confirm-text">Are you sure?</span>
                      <button class="button danger" [disabled]="withdrawingId() === trip.requestId" (click)="withdraw(trip)">
                        <span *ngIf="withdrawingId() === trip.requestId" class="btn-spinner"></span>
                        {{ withdrawingId() === trip.requestId ? 'Withdrawing…' : 'Yes, withdraw' }}
                      </button>
                      <button class="button secondary" (click)="confirmWithdrawId.set(null)">Cancel</button>
                    </ng-container>
                  </ng-container>
                </div>
              </div>
            </article>
          </div>
        </ng-container>

        <!-- ── HOSTING ── -->
        <ng-container *ngIf="activeTab() === 'hosting'">
          <div class="empty-state" *ngIf="activeHostingTrips().length === 0 && cancelledHostingTrips().length === 0">
            <div class="empty-icon">🏕️</div>
            <h2>No active trips</h2>
            <p>You're not hosting any active trips right now.</p>
            <a class="button primary" routerLink="/trips/new">Create a trip</a>
          </div>

          <div class="trip-list" *ngIf="activeHostingTrips().length > 0">
            <article class="trip-card card-hosting" *ngFor="let trip of activeHostingTrips()">
              <div class="card-img" [style.backgroundImage]="'url(' + tripImage(trip) + ')'">
                <div class="card-img-ov"></div>
              </div>
              <div class="card-body">
                <div class="card-header">
                  <div class="route-row">
                    <span class="route-city">{{ trip.origin }}</span>
                    <span class="route-sep">→</span>
                    <span class="route-city dest">{{ trip.destination }}</span>
                  </div>
                  <span class="status-chip trip-{{ trip.status }}">{{ tripStatusLabel(trip.status, trip.seatsLeft) }}</span>
                </div>

                <h3 class="trip-title">{{ trip.title }}</h3>

                <div class="meta-row">
                  <span class="meta-item">📅 {{ trip.departureDate | date:'EEE, MMM d, y' }} · {{ trip.departureTime | readableTime }}</span>
                  <span class="meta-item">💺 {{ trip.seatsLeft }} seat{{ trip.seatsLeft !== 1 ? 's' : '' }} left</span>
                  <span class="meta-item">💰 Rs {{ trip.estimatedSplit }} / person</span>
                </div>

                <div class="chips-row">
                  <span class="vibe-chip">{{ trip.vibe }}</span>
                  <span *ngIf="trip.category" class="cat-chip cat-{{ trip.category }}">{{ categoryLabel(trip.category) }}</span>
                  <span *ngIf="pendingCount(trip) > 0" class="pending-badge">
                    {{ pendingCount(trip) }} pending request{{ pendingCount(trip) !== 1 ? 's' : '' }}
                  </span>
                </div>

                <div class="card-actions">
                  <a class="button secondary" [routerLink]="['/trips', trip.id]">View trip</a>
                  <a class="button primary" [routerLink]="['/trips', trip.id, 'chat']"
                     *ngIf="trip.status === 'open' || trip.status === 'in_progress'">💬 Chat</a>
                  <a class="button outline" [routerLink]="['/host/dashboard']">Manage requests</a>
                </div>
              </div>
            </article>
          </div>

          <!-- Cancelled hosting trips -->
          <div *ngIf="cancelledHostingTrips().length > 0" class="cancelled-section">
            <div class="cancelled-section-hd">Cancelled trips</div>
            <div class="trip-list">
              <article class="trip-card card-hosting card-cancelled-host" *ngFor="let trip of cancelledHostingTrips()">
                <div class="card-img" [style.backgroundImage]="'url(' + tripImage(trip) + ')'">
                  <div class="card-img-ov"></div>
                </div>
                <div class="card-body">
                  <div class="card-header">
                    <div class="route-row">
                      <span class="route-city">{{ trip.origin }}</span>
                      <span class="route-sep">→</span>
                      <span class="route-city dest">{{ trip.destination }}</span>
                    </div>
                    <span class="status-chip trip-cancelled">Cancelled</span>
                  </div>
                  <h3 class="trip-title">{{ trip.title }}</h3>
                  <div class="meta-row">
                    <span class="meta-item">📅 {{ trip.departureDate | date:'EEE, MMM d, y' }} · {{ trip.departureTime | readableTime }}</span>
                  </div>
                  <div class="card-actions">
                    <a class="button secondary" [routerLink]="['/trips', trip.id]">View trip</a>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </ng-container>

        <!-- ── COMPLETED ── -->
        <ng-container *ngIf="activeTab() === 'completed'">
          <div class="empty-state" *ngIf="completedTrips().length === 0">
            <div class="empty-icon">🗓️</div>
            <h2>No completed trips</h2>
            <p>Your travel history will appear here once trips are completed.</p>
            <a class="button primary" routerLink="/discover">Browse trips</a>
          </div>

          <div class="trip-list" *ngIf="completedTrips().length > 0">
            <article class="trip-card card-completed" *ngFor="let entry of completedTrips()">
              <div class="card-img" [style.backgroundImage]="'url(' + tripImage(entry.trip) + ')'">
                <div class="card-img-ov"></div>
              </div>
              <div class="card-body">
                <div class="card-header">
                  <div class="route-row">
                    <span class="route-city">{{ entry.trip.origin }}</span>
                    <span class="route-sep">→</span>
                    <span class="route-city dest">{{ entry.trip.destination }}</span>
                  </div>
                  <span class="role-chip" [class.role-host]="entry.role === 'host'">
                    {{ entry.role === 'host' ? '🏕️ Hosted' : '🎒 Traveled' }}
                  </span>
                </div>

                <h3 class="trip-title">{{ entry.trip.title }}</h3>

                <div class="meta-row">
                  <span class="meta-item">📅 {{ entry.trip.departureDate | date:'EEE, MMM d, y' }}</span>
                  <span class="meta-item" *ngIf="entry.role === 'traveler'">👤 {{ entry.trip.host.name }}</span>
                  <span class="meta-item">💰 Rs {{ entry.trip.estimatedSplit }} / person</span>
                </div>

                <div class="chips-row">
                  <span class="vibe-chip">{{ entry.trip.vibe }}</span>
                  <span *ngIf="entry.trip.category" class="cat-chip cat-{{ entry.trip.category }}">{{ categoryLabel(entry.trip.category) }}</span>
                </div>

                <div class="card-actions">
                  <a class="button secondary" [routerLink]="['/trips', entry.trip.id]">View trip</a>
                </div>
              </div>
            </article>
          </div>
        </ng-container>
        <!-- ── SAVED ── -->
        <ng-container *ngIf="activeTab() === 'saved'">
          <div class="empty-state" *ngIf="savedTrips().length === 0">
            <div class="empty-icon">🔖</div>
            <h2>No saved trips</h2>
            <p>Tap the heart on any trip to save it here for later.</p>
            <a class="button primary" routerLink="/discover">Browse trips</a>
          </div>

          <div class="trip-list" *ngIf="savedTrips().length > 0">
            <article class="trip-card card-saved" *ngFor="let trip of savedTrips()">
              <div class="card-img" [style.backgroundImage]="'url(' + tripImage(trip) + ')'">
                <div class="card-img-ov"></div>
              </div>
              <div class="card-body">
                <div class="card-header">
                  <div class="route-row">
                    <span class="route-city">{{ trip.origin }}</span>
                    <span class="route-sep">→</span>
                    <span class="route-city dest">{{ trip.destination }}</span>
                  </div>
                  <span class="status-chip trip-{{ trip.status }}">{{ tripStatusLabel(trip.status, trip.seatsLeft) }}</span>
                </div>
                <h3 class="trip-title">{{ trip.title }}</h3>
                <div class="meta-row">
                  <span class="meta-item">📅 {{ trip.departureDate | date:'EEE, MMM d, y' }}</span>
                  <span class="meta-item">💺 {{ trip.seatsLeft }} seat{{ trip.seatsLeft !== 1 ? 's' : '' }} left</span>
                  <span class="meta-item">💰 Rs {{ trip.estimatedSplit }} / person</span>
                </div>
                <div class="card-actions">
                  <a class="button primary" [routerLink]="['/trips', trip.id]">View trip</a>
                  <button class="button danger-outline" (click)="unsave(trip.id)">Remove</button>
                </div>
              </div>
            </article>
          </div>
        </ng-container>
      </ng-container>
    </section>
  `,
  styles: [`
    .section { padding:28px 0 60px; }
    .section-head { margin-bottom:24px; }
    .section-head h1 { margin:0; font-family:var(--font-display); font-size:clamp(32px,5vw,52px); line-height:1.05; }

    /* Tabs */
    .tabs { display:flex; gap:0; margin-bottom:28px; border-bottom:2px solid var(--line); }
    .tab { padding:11px 20px; border:none; background:none; font-size:14px; font-weight:700; color:var(--body); cursor:pointer; border-bottom:3px solid transparent; margin-bottom:-2px; border-radius:0; transition:color .15s, border-color .15s; display:flex; align-items:center; gap:8px; white-space:nowrap; }
    .tab:hover { color:var(--ink); }
    .tab.active { color:var(--blue); border-bottom-color:var(--blue); }
    .tab-count { padding:2px 8px; border-radius:999px; background:var(--soft); font-size:11px; font-weight:800; color:var(--body); }
    .tab-count.count-active { background:#dbeafe; color:#1269f3; }

    /* States */
    .state-card { max-width:480px; margin:60px auto; padding:40px 32px; text-align:center; border:1px solid var(--line); border-radius:28px; background:#fff; }
    .state-card h2 { margin:0 0 10px; font-family:var(--font-display); font-size:26px; }
    .state-card p { margin:0; color:var(--body); }
    .state-icon { font-size:36px; margin-bottom:14px; }
    .error-card { border-color:#f5c5be; background:#fff0ee; }
    .empty-state { max-width:480px; margin:48px auto; padding:48px 32px; text-align:center; border:1px solid var(--line); border-radius:28px; background:#fff; box-shadow:0 14px 34px rgba(20,69,128,.06); }
    .empty-icon { font-size:44px; margin-bottom:14px; }
    .empty-state h2 { margin:0 0 10px; font-family:var(--font-display); font-size:26px; }
    .empty-state p { margin:0 0 24px; color:var(--body); line-height:1.6; }

    /* Trip list */
    .trip-list { display:grid; gap:16px; }

    /* Trip card */
    .trip-card {
      border:1px solid var(--line);
      border-radius:20px;
      background:#fff;
      box-shadow:0 6px 20px rgba(20,69,128,.05);
      display:flex;
      flex-direction:row;
      overflow:hidden;
      transition:box-shadow .15s;
    }
    .trip-card:hover { box-shadow:0 10px 28px rgba(20,69,128,.09); }
    /* Left thumbnail */
    .card-img { width:130px; flex-shrink:0; background-size:cover; background-position:center; position:relative; }
    .card-img-ov { position:absolute; inset:0; background:linear-gradient(to right, rgba(0,0,0,.18), transparent); }
    /* Status accent as left border on the image */
    .card-approved  .card-img { border-left:5px solid #52c689; }
    .card-pending   .card-img { border-left:5px solid #f0c550; }
    .card-rejected  .card-img { border-left:5px solid #f87171; }
    .card-withdrawn .card-img { border-left:5px solid #d1d5db; }
    .card-hosting        .card-img { border-left:5px solid #1269f3; }
    .card-completed      .card-img { border-left:5px solid #7c5cbf; }
    .card-saved          .card-img { border-left:5px solid #f43f5e; }
    .card-cancelled-host .card-img { border-left:5px solid #d1d5db; }
    .card-rejected  { opacity:.82; }
    .card-withdrawn { opacity:.78; }
    .card-cancelled-host { opacity:.72; }
    .cancelled-section { margin-top:24px; }
    .cancelled-section-hd { font-size:12px; font-weight:700; color:var(--body); text-transform:uppercase; letter-spacing:.06em; margin-bottom:10px; padding:0 2px; }
    /* Card body */
    .card-body { flex:1; min-width:0; padding:18px 20px 16px; display:grid; gap:12px; }

    /* Card header */
    .card-header { display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; }
    .route-row { display:flex; align-items:center; gap:6px; min-width:0; }
    .route-city { font-size:13px; font-weight:800; color:var(--ink); }
    .route-city.dest { color:var(--blue); }
    .route-sep { color:var(--body); font-size:13px; }

    /* Status chips */
    .status-chip { padding:4px 12px; border-radius:999px; font-size:12px; font-weight:800; flex-shrink:0; }
    .req-approved  { background:#e8faf4; color:#0b5f4b; }
    .req-pending   { background:#fff8e1; color:#a07800; }
    .req-rejected  { background:#fff0ee; color:#b24331; }
    .req-withdrawn { background:#f3f4f6; color:#6b7280; }
    .trip-open        { background:#e8faf4; color:#0b5f4b; }
    .trip-sold_out    { background:#fff8e1; color:#a07800; }
    .trip-in_progress { background:#e8f0ff; color:#1269f3; }
    .trip-draft       { background:#f3f4f6; color:#6b7280; }
    .trip-closed      { background:#f3f4f6; color:#6b7280; }
    .trip-cancelled   { background:#fff0ee; color:#b24331; }
    .role-chip { padding:4px 12px; border-radius:999px; font-size:12px; font-weight:800; background:#f3eeff; color:#7c5cbf; flex-shrink:0; }
    .role-chip.role-host { background:#e8f0ff; color:#1269f3; }

    /* Title */
    .trip-title { margin:0; font-size:19px; font-family:var(--font-display); font-weight:800; line-height:1.2; }

    /* Meta */
    .meta-row { display:flex; flex-wrap:wrap; gap:6px 16px; }
    .meta-item { font-size:13px; color:var(--body); }

    /* Chips */
    .chips-row { display:flex; flex-wrap:wrap; gap:7px; align-items:center; }
    .vibe-chip { padding:4px 11px; border-radius:999px; font-size:12px; font-weight:700; background:#f0f3ff; color:#4456d4; }
    .cat-chip { padding:4px 11px; border-radius:999px; font-size:12px; font-weight:700; }
    .cat-adventure  { background:#fff3e0; color:#e65100; }
    .cat-beach      { background:#e0f7fa; color:#00666b; }
    .cat-mountains  { background:#e8f5e9; color:#1b5e20; }
    .cat-road_trip  { background:#f3e5f5; color:#5e2d91; }
    .cat-workation  { background:#e8eaf6; color:#1a237e; }
    .days-chip { padding:4px 11px; border-radius:999px; font-size:12px; font-weight:700; background:#e8f0ff; color:#1269f3; }
    .days-chip.days-soon { background:#fff8e1; color:#a07800; }
    .pending-badge { padding:4px 11px; border-radius:999px; font-size:12px; font-weight:700; background:#fff8e1; color:#a07800; }

    /* Hints */
    .pending-hint { font-size:12px; color:#a07800; background:#fff8e1; border-radius:10px; padding:8px 12px; line-height:1.5; }

    /* Actions */
    .card-actions { display:flex; flex-wrap:wrap; gap:10px; align-items:center; }
    .danger-outline { border:1.5px solid #f87171; background:transparent; color:#b24331; }
    .danger-outline:hover { background:#fff0ee; }
    .danger { background:#b24331; color:#fff; border-color:#b24331; }
    .danger:disabled { opacity:.6; cursor:not-allowed; }
    .confirm-text { font-size:13px; font-weight:700; color:#b24331; }
    @keyframes spin { to { transform:rotate(360deg); } }
    .btn-spinner { display:inline-block; width:13px; height:13px; border:2px solid rgba(255,255,255,.35); border-top-color:#fff; border-radius:50%; animation:spin .6s linear infinite; vertical-align:middle; margin-right:5px; }

    @media (max-width:600px) {
      .tabs { overflow-x:auto; }
      .tab { padding:10px 14px; font-size:13px; }
      .trip-card { flex-direction:column; }
      .card-img { width:100%; height:150px; border-left:none !important; border-top:5px solid transparent; }
      .card-approved  .card-img { border-top-color:#52c689; }
      .card-pending   .card-img { border-top-color:#f0c550; }
      .card-rejected  .card-img { border-top-color:#f87171; }
      .card-withdrawn .card-img { border-top-color:#d1d5db; }
      .card-hosting        .card-img { border-top-color:#1269f3; }
      .card-completed      .card-img { border-top-color:#7c5cbf; }
      .card-saved          .card-img { border-top-color:#f43f5e; }
      .card-cancelled-host .card-img { border-top-color:#d1d5db; }
      .card-img-ov { background:linear-gradient(to bottom, rgba(0,0,0,.18), transparent); }
    }
  `]
})
export class MyTripsPageComponent {
  private readonly api = inject(ApiService);
  readonly auth = inject(AuthService);

  readonly loading = signal(true);
  readonly error = signal('');
  readonly travelerTrips = signal<TravelerTrip[]>([]);
  readonly hostingTrips = signal<Trip[]>([]);
  readonly savedTrips = signal<Trip[]>([]);
  readonly activeTab = signal<TabId>('requested');
  readonly confirmWithdrawId = signal<number | null>(null);
  readonly withdrawingId = signal<number | null>(null);

  // Active (non-completed) requested trips, sorted soonest first
  readonly requestedTrips = computed(() =>
    this.travelerTrips()
      .filter(t => t.status !== 'completed' && t.status !== 'cancelled')
      .sort((a, b) => new Date(a.departureDate).getTime() - new Date(b.departureDate).getTime())
  );

  // Active (non-completed, non-cancelled) hosting trips, sorted soonest first
  readonly activeHostingTrips = computed(() =>
    this.hostingTrips()
      .filter(t => t.status !== 'completed' && t.status !== 'cancelled')
      .sort((a, b) => new Date(a.departureDate).getTime() - new Date(b.departureDate).getTime())
  );

  // Cancelled hosting trips, most recent first
  readonly cancelledHostingTrips = computed(() =>
    this.hostingTrips()
      .filter(t => t.status === 'cancelled')
      .sort((a, b) => new Date(b.departureDate).getTime() - new Date(a.departureDate).getTime())
  );

  // Completed trips from both roles, most recent first
  readonly completedTrips = computed((): CompletedEntry[] => {
    const hosted: CompletedEntry[] = this.hostingTrips()
      .filter(t => t.status === 'completed')
      .map(t => ({ trip: t, role: 'host' as const }));

    const traveled: CompletedEntry[] = this.travelerTrips()
      .filter(t => t.status === 'completed')
      .map(t => ({ trip: t, role: 'traveler' as const, requestId: t.requestId }));

    return [...hosted, ...traveled]
      .sort((a, b) => new Date(b.trip.departureDate).getTime() - new Date(a.trip.departureDate).getTime());
  });

  constructor() {
    forkJoin({
      traveler: this.api.getMyTrips().pipe(catchError(() => of([]))),
      hosting: this.api.getMyHostedTrips().pipe(catchError(() => of([]))),
      saved: this.api.getSavedTrips().pipe(catchError(() => of([])))
    }).subscribe({
      next: ({ traveler, hosting, saved }) => {
        this.travelerTrips.set(traveler as TravelerTrip[]);
        this.hostingTrips.set(hosting);
        this.savedTrips.set(saved as Trip[]);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Failed to load your trips. Please try again.');
        this.loading.set(false);
      }
    });
  }

  isUpcoming(departureDate: string): boolean {
    return new Date(departureDate) > new Date();
  }

  daysUntil(departureDate: string): number | null {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dep = new Date(departureDate);
    dep.setHours(0, 0, 0, 0);
    const diff = Math.round((dep.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return diff >= 0 ? diff : null;
  }

  daysUntilLabel(departureDate: string): string {
    const days = this.daysUntil(departureDate);
    if (days === null) return '';
    if (days === 0) return '🎉 Today!';
    if (days === 1) return '⏰ Tomorrow!';
    return `Leaves in ${days} days`;
  }

  pendingCount(trip: Trip): number {
    return (trip.requests ?? []).filter(r => r.status === 'pending').length;
  }

  withdraw(trip: TravelerTrip): void {
    this.withdrawingId.set(trip.requestId);
    this.api.withdrawRequest(trip.requestId).subscribe({
      next: () => {
        this.travelerTrips.update(list =>
          list.map(t => t.requestId === trip.requestId ? { ...t, requestStatus: 'withdrawn' } : t)
        );
        this.withdrawingId.set(null);
        this.confirmWithdrawId.set(null);
      },
      error: () => {
        this.withdrawingId.set(null);
        this.confirmWithdrawId.set(null);
      }
    });
  }

  unsave(tripId: number): void {
    this.api.unsaveTrip(tripId).subscribe(() =>
      this.savedTrips.update(list => list.filter(t => t.id !== tripId))
    );
  }

  tripImage(trip: Trip): string {
    const CATEGORY_PHOTOS: Record<string, string> = {
      adventure: 'photo-1469521669194-babb45599def',
      beach:     'photo-1507525428034-b723cf961d3e',
      mountains: 'photo-1464822759023-fed622ff2c3b',
      road_trip: 'photo-1469854523086-cc02fe5d8800',
      workation: 'photo-1542621334-a254cf47733d',
    };
    if (trip.category && CATEGORY_PHOTOS[trip.category]) {
      return `https://images.unsplash.com/${CATEGORY_PHOTOS[trip.category]}?auto=format&fit=crop&w=400&q=80`;
    }
    const n = (trip.destination + trip.id).split('').reduce((a, c) => a + c.charCodeAt(0), 0);
    return `https://picsum.photos/seed/${n % 997}/400/600`;
  }

  requestStatusLabel(status: string): string {
    if (status === 'approved') return '✓ Approved';
    if (status === 'pending') return '⏳ Pending';
    if (status === 'rejected') return 'Not approved';
    if (status === 'withdrawn') return 'Withdrawn';
    return status;
  }

  tripStatusLabel(status: string, seatsLeft: number): string {
    if (status === 'open' && seatsLeft <= 0) return 'Full';
    if (status === 'open') return 'Open';
    if (status === 'in_progress') return 'In progress';
    if (status === 'draft') return 'Draft';
    if (status === 'closed') return 'Closed';
    if (status === 'cancelled') return 'Cancelled';
    return status;
  }

  categoryLabel(cat: string): string {
    const map: Record<string, string> = {
      adventure: '🏔️ Adventure',
      beach: '🏖️ Beach',
      mountains: '⛰️ Mountains',
      road_trip: '🚗 Road Trip',
      workation: '💻 Workation',
    };
    return map[cat] ?? cat;
  }
}
