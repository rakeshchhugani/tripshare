import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Trip } from '../models';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';

function travelPhoto(destination: string, title = '', category?: string | null): string {
  const t = `${destination} ${title}`.toLowerCase();
  if (/goa|beach|coastal|alibaug|gokarna|varkala|tarkarli/.test(t))
    return 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=400&q=80';
  if (/manali|spiti|kullu|kasol|kufri|shimla|dharamshala|mcleod/.test(t))
    return 'https://images.unsplash.com/photo-1598091383021-15ddea10925d?auto=format&fit=crop&w=400&q=80';
  if (/leh|ladakh|pangong|nubra/.test(t))
    return 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=400&q=80';
  if (/rishikesh|haridwar|uttarakhand|kedarnath|badrinath|mussoorie|nainital/.test(t))
    return 'https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&w=400&q=80';
  if (/coorg|ooty|munnar|kerala|wayanad|kodaikanal|hampi/.test(t))
    return 'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&w=400&q=80';
  if (/rajasthan|jaipur|jaisalmer|jodhpur|udaipur|pushkar|desert/.test(t))
    return 'https://images.unsplash.com/photo-1524492412937-b28074a5d7da?auto=format&fit=crop&w=400&q=80';
  if (/agra|varanasi|banaras|lucknow|prayagraj/.test(t))
    return 'https://images.unsplash.com/photo-1548013146-72479768bada?auto=format&fit=crop&w=400&q=80';
  if (/mumbai|delhi|bangalore|bengaluru|chennai|hyderabad|kolkata|pune/.test(t))
    return 'https://images.unsplash.com/photo-1477959858617-67f85cf4f1df?auto=format&fit=crop&w=400&q=80';
  const CAT: Record<string, string> = {
    adventure: 'photo-1469521669194-babb45599def',
    beach:     'photo-1507525428034-b723cf961d3e',
    mountains: 'photo-1464822759023-fed622ff2c3b',
    road_trip: 'photo-1469854523086-cc02fe5d8800',
    workation: 'photo-1542621334-a254cf47733d',
  };
  if (category && CAT[category])
    return `https://images.unsplash.com/${CAT[category]}?auto=format&fit=crop&w=400&q=80`;
  return 'https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=400&q=80';
}

type TabId = 'requested' | 'hosting' | 'completed' | 'saved';

interface TravelerTrip extends Trip {
  requestStatus: string;
  requestId: number;
  requestedAt?: string;
  respondedAt?: string;
}

interface CompletedEntry {
  trip: Trip;
  role: 'host' | 'traveler';
  requestId?: number;
}

const PIN_SVG = `<svg viewBox="0 0 24 24" fill="currentColor" width="11" height="11" style="color:#e11d48;flex-shrink:0"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/></svg>`;
const CAL_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="11" height="11"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`;
const PERSON_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="11" height="11"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>`;
const PEOPLE_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="11" height="11"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>`;
const MONEY_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="11" height="11"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>`;

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <section class="container section">
      <div class="section-head">
        <h1>My trips</h1>
        <a *ngIf="auth.isHost()" routerLink="/host/dashboard" class="dash-link">Host Dashboard →</a>
      </div>

      <div class="state-card" *ngIf="loading()">
        <div class="state-icon">⏳</div>
        <h2>Loading your trips…</h2>
      </div>

      <div class="state-card error-card" *ngIf="!loading() && error()">
        <div class="state-icon">⚠️</div>
        <h2>Something went wrong</h2>
        <p>{{ error() }}</p>
      </div>

      <ng-container *ngIf="!loading() && !error()">
        <div class="tabs">
          <button class="tab" [class.active]="activeTab() === 'requested'" (click)="activeTab.set('requested')">
            Requested
            <span class="tab-count" [class.count-active]="activeTab() === 'requested'" *ngIf="requestedTrips().length > 0">{{ requestedTrips().length }}</span>
          </button>
          <button *ngIf="auth.isHost()" class="tab" [class.active]="activeTab() === 'hosting'" (click)="activeTab.set('hosting')">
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
            <article class="trip-card" [class]="'card-' + trip.requestStatus" *ngFor="let trip of requestedTrips()">
              <div class="trip-img-col">
                <img class="trip-img" [src]="tripImage(trip)" [alt]="trip.title"/>
                <span class="tc-status req-{{ trip.requestStatus }}">{{ requestStatusLabel(trip.requestStatus) }}</span>
              </div>
              <div class="trip-body">
                <div class="trip-body-top">
                  <div class="trip-info">
                    <p class="trip-route" [innerHTML]="pinSvg + ' ' + trip.origin + ' → ' + trip.destination"></p>
                    <h3>{{ trip.title }}</h3>
                    <div class="trip-metas">
                      <span class="tmeta" [innerHTML]="calSvg + ' ' + (trip.departureDate | date:'EEE, MMM d, y') + ' · ' + formatTime(trip.departureTime)"></span>
                      <span class="tmeta" [innerHTML]="personSvg + ' ' + trip.host.name"></span>
                      <span class="tmeta" [innerHTML]="moneySvg + ' Rs ' + trip.estimatedSplit + ' / person'"></span>
                    </div>
                    <div class="chips-row">
                      <span class="vibe-chip">{{ trip.vibe }}</span>
                      <span *ngIf="trip.category" class="cat-chip cat-{{ trip.category }}">{{ categoryLabel(trip.category) }}</span>
                      <span [class]="tripBadgeClass(trip.endDate, trip.tripType)">{{ tripBadge(trip.departureDate, trip.endDate, trip.tripType) }}</span>
                      <span *ngIf="trip.requestStatus === 'approved' && daysUntil(trip.departureDate) !== null"
                            class="days-chip" [class.days-soon]="daysUntil(trip.departureDate)! <= 3">
                        {{ daysUntilLabel(trip.departureDate) }}
                      </span>
                    </div>
                  </div>
                  <div class="trip-actions">
                    <a class="button secondary small" [routerLink]="['/trips', trip.id]">View</a>
                    <a class="button primary small" [routerLink]="['/trips', trip.id, 'chat']"
                       *ngIf="trip.requestStatus === 'approved'">💬 Chat</a>
                    <ng-container *ngIf="trip.requestStatus === 'pending'">
                      <button *ngIf="confirmWithdrawId() !== trip.requestId"
                              class="button danger-outline small"
                              (click)="confirmWithdrawId.set(trip.requestId)">Cancel</button>
                      <ng-container *ngIf="confirmWithdrawId() === trip.requestId">
                        <button class="button danger small" [disabled]="withdrawingId() === trip.requestId" (click)="withdraw(trip)">
                          <span *ngIf="withdrawingId() === trip.requestId" class="btn-spinner"></span>
                          {{ withdrawingId() === trip.requestId ? 'Cancelling…' : 'Yes, cancel' }}
                        </button>
                        <button class="button secondary small" (click)="confirmWithdrawId.set(null)">Keep</button>
                      </ng-container>
                    </ng-container>
                    <ng-container *ngIf="trip.requestStatus === 'approved' && isUpcoming(trip.departureDate)">
                      <button *ngIf="confirmWithdrawId() !== trip.requestId"
                              class="button danger-outline small"
                              [disabled]="withdrawingId() === trip.requestId"
                              (click)="confirmWithdrawId.set(trip.requestId)">Withdraw</button>
                      <ng-container *ngIf="confirmWithdrawId() === trip.requestId">
                        <button class="button danger small" [disabled]="withdrawingId() === trip.requestId" (click)="withdraw(trip)">
                          <span *ngIf="withdrawingId() === trip.requestId" class="btn-spinner"></span>
                          {{ withdrawingId() === trip.requestId ? 'Withdrawing…' : 'Yes, withdraw' }}
                        </button>
                        <button class="button secondary small" (click)="confirmWithdrawId.set(null)">Cancel</button>
                      </ng-container>
                    </ng-container>
                  </div>
                </div>

                <div class="pending-hint" *ngIf="trip.requestStatus === 'pending'">
                  Waiting for the host to respond. You'll be notified when approved.
                </div>

                <div class="req-timestamps" *ngIf="trip.requestedAt || (trip.respondedAt && trip.requestStatus !== 'pending')">
                  <span *ngIf="trip.requestedAt" class="req-ts-item">📨 Requested {{ requestAge(trip.requestedAt) }}</span>
                  <span *ngIf="trip.respondedAt && trip.requestStatus !== 'pending'" class="req-ts-item">
                    <ng-container [ngSwitch]="trip.requestStatus">
                      <ng-container *ngSwitchCase="'approved'">✓ Approved {{ requestAge(trip.respondedAt) }}</ng-container>
                      <ng-container *ngSwitchCase="'rejected'">✗ Declined {{ requestAge(trip.respondedAt) }}</ng-container>
                      <ng-container *ngSwitchCase="'withdrawn'">Withdrawn {{ requestAge(trip.respondedAt) }}</ng-container>
                      <ng-container *ngSwitchCase="'removed'">Removed by host {{ requestAge(trip.respondedAt) }}</ng-container>
                    </ng-container>
                  </span>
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
              <div class="trip-img-col">
                <img class="trip-img" [src]="tripImage(trip)" [alt]="trip.title"/>
                <span class="tc-status status-{{ trip.status }}">{{ tripStatusLabel(trip.status, trip.seatsLeft) }}</span>
              </div>
              <div class="trip-body">
                <div class="trip-body-top">
                  <div class="trip-info">
                    <p class="trip-route" [innerHTML]="pinSvg + ' ' + trip.origin + ' → ' + trip.destination"></p>
                    <h3>{{ trip.title }}</h3>
                    <div class="trip-metas">
                      <span class="tmeta" [innerHTML]="calSvg + ' ' + (trip.departureDate | date:'EEE, MMM d, y') + ' · ' + formatTime(trip.departureTime)"></span>
                      <span class="tmeta" [innerHTML]="peopleSvg + ' ' + trip.seatsLeft + '/' + trip.seatsTotal + ' seats left'"></span>
                      <span class="tmeta" [innerHTML]="moneySvg + ' Rs ' + trip.estimatedSplit + ' / person'"></span>
                    </div>
                    <div class="chips-row">
                      <span class="vibe-chip">{{ trip.vibe }}</span>
                      <span *ngIf="trip.category" class="cat-chip cat-{{ trip.category }}">{{ categoryLabel(trip.category) }}</span>
                      <span [class]="tripBadgeClass(trip.endDate, trip.tripType)">{{ tripBadge(trip.departureDate, trip.endDate, trip.tripType) }}</span>
                      <span *ngIf="pendingCount(trip) > 0" class="pending-badge">
                        {{ pendingCount(trip) }} pending request{{ pendingCount(trip) !== 1 ? 's' : '' }}
                      </span>
                    </div>
                  </div>
                  <div class="trip-actions">
                    <a class="button secondary small" [routerLink]="['/trips', trip.id]">View</a>
                    <a class="button primary small" [routerLink]="['/trips', trip.id, 'chat']"
                       *ngIf="trip.status === 'open' || trip.status === 'in_progress'">💬 Chat</a>
                    <a class="button outline small" routerLink="/host/dashboard">Manage</a>
                  </div>
                </div>
              </div>
            </article>
          </div>

          <div *ngIf="cancelledHostingTrips().length > 0" class="cancelled-section">
            <div class="cancelled-section-hd">Cancelled trips</div>
            <div class="trip-list">
              <article class="trip-card card-hosting card-cancelled-host" *ngFor="let trip of cancelledHostingTrips()">
                <div class="trip-img-col">
                  <img class="trip-img" [src]="tripImage(trip)" [alt]="trip.title"/>
                  <span class="tc-status status-cancelled">Cancelled</span>
                </div>
                <div class="trip-body">
                  <div class="trip-body-top">
                    <div class="trip-info">
                      <p class="trip-route" [innerHTML]="pinSvg + ' ' + trip.origin + ' → ' + trip.destination"></p>
                      <h3>{{ trip.title }}</h3>
                      <div class="trip-metas">
                        <span class="tmeta" [innerHTML]="calSvg + ' ' + (trip.departureDate | date:'EEE, MMM d, y')"></span>
                        <span [class]="tripBadgeClass(trip.endDate, trip.tripType)">{{ tripBadge(trip.departureDate, trip.endDate, trip.tripType) }}</span>
                      </div>
                    </div>
                    <div class="trip-actions">
                      <a class="button secondary small" [routerLink]="['/trips', trip.id]">View</a>
                    </div>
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
              <div class="trip-img-col">
                <img class="trip-img" [src]="tripImage(entry.trip)" [alt]="entry.trip.title"/>
                <span class="tc-status role-chip" [class.role-host]="entry.role === 'host'">
                  {{ entry.role === 'host' ? '🏕️ Hosted' : '🎒 Traveled' }}
                </span>
              </div>
              <div class="trip-body">
                <div class="trip-body-top">
                  <div class="trip-info">
                    <p class="trip-route" [innerHTML]="pinSvg + ' ' + entry.trip.origin + ' → ' + entry.trip.destination"></p>
                    <h3>{{ entry.trip.title }}</h3>
                    <div class="trip-metas">
                      <span class="tmeta" [innerHTML]="calSvg + ' ' + (entry.trip.departureDate | date:'EEE, MMM d, y')"></span>
                      <span class="tmeta" *ngIf="entry.role === 'traveler'" [innerHTML]="personSvg + ' ' + entry.trip.host.name"></span>
                      <span class="tmeta" [innerHTML]="moneySvg + ' Rs ' + entry.trip.estimatedSplit + ' / person'"></span>
                    </div>
                    <div class="chips-row">
                      <span class="vibe-chip">{{ entry.trip.vibe }}</span>
                      <span *ngIf="entry.trip.category" class="cat-chip cat-{{ entry.trip.category }}">{{ categoryLabel(entry.trip.category) }}</span>
                      <span [class]="tripBadgeClass(entry.trip.endDate, entry.trip.tripType)">{{ tripBadge(entry.trip.departureDate, entry.trip.endDate, entry.trip.tripType) }}</span>
                    </div>
                  </div>
                  <div class="trip-actions">
                    <a class="button secondary small" [routerLink]="['/trips', entry.trip.id]">View trip</a>
                  </div>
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
              <div class="trip-img-col">
                <img class="trip-img" [src]="tripImage(trip)" [alt]="trip.title"/>
                <span class="tc-status status-{{ trip.status }}">{{ tripStatusLabel(trip.status, trip.seatsLeft) }}</span>
              </div>
              <div class="trip-body">
                <div class="trip-body-top">
                  <div class="trip-info">
                    <p class="trip-route" [innerHTML]="pinSvg + ' ' + trip.origin + ' → ' + trip.destination"></p>
                    <h3>{{ trip.title }}</h3>
                    <div class="trip-metas">
                      <span class="tmeta" [innerHTML]="calSvg + ' ' + (trip.departureDate | date:'EEE, MMM d, y')"></span>
                      <span class="tmeta" [innerHTML]="peopleSvg + ' ' + trip.seatsLeft + ' seat' + (trip.seatsLeft !== 1 ? 's' : '') + ' left'"></span>
                      <span class="tmeta" [innerHTML]="moneySvg + ' Rs ' + trip.estimatedSplit + ' / person'"></span>
                    </div>
                    <div class="chips-row">
                      <span class="vibe-chip">{{ trip.vibe }}</span>
                      <span *ngIf="trip.category" class="cat-chip cat-{{ trip.category }}">{{ categoryLabel(trip.category) }}</span>
                      <span [class]="tripBadgeClass(trip.endDate, trip.tripType)">{{ tripBadge(trip.departureDate, trip.endDate, trip.tripType) }}</span>
                    </div>
                  </div>
                  <div class="trip-actions">
                    <a class="button primary small" [routerLink]="['/trips', trip.id]">View trip</a>
                    <button class="button danger-outline small" (click)="unsave(trip.id)">Remove</button>
                  </div>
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
    .section-head { margin-bottom:24px; display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap; }
    .section-head h1 { margin:0; font-family:var(--font-display); font-size:clamp(32px,5vw,52px); line-height:1.05; }
    .dash-link { min-height:40px; padding:0 14px; display:inline-flex; align-items:center; justify-content:center; font-size:14px; font-weight:700; white-space:nowrap; border:1px solid var(--line); border-radius:12px; background:#fff; color:var(--ink); text-decoration:none; }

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
      display:flex; gap:0; border-radius:20px; overflow:hidden;
      background:#fff; border:1px solid var(--line);
      box-shadow:0 4px 20px rgba(20,69,128,.06);
      transition:box-shadow .18s;
    }
    .trip-card:hover { box-shadow:0 8px 32px rgba(20,69,128,.12); }

    /* Status accent as left border */
    .card-approved  { border-left:4px solid #52c689; }
    .card-pending   { border-left:4px solid #f0c550; }
    .card-rejected  { border-left:4px solid #f87171; opacity:.85; }
    .card-withdrawn { border-left:4px solid #d1d5db; opacity:.80; }
    .card-hosting   { border-left:4px solid #1269f3; }
    .card-completed { border-left:4px solid #7c5cbf; }
    .card-saved     { border-left:4px solid #f43f5e; }
    .card-cancelled-host { border-left:4px solid #d1d5db; opacity:.72; }

    /* Image column */
    .trip-img-col { position:relative; width:190px; flex-shrink:0; }
    .trip-img { width:100%; height:100%; object-fit:cover; display:block; min-height:175px; }

    /* Status pill overlaid on image */
    .tc-status {
      position:absolute; top:10px; left:10px;
      padding:4px 10px; border-radius:999px; font-size:10.5px; font-weight:800;
    }
    .req-approved  { background:#e8faf4; color:#0b5f4b; }
    .req-pending   { background:#fff8e1; color:#a07800; }
    .req-rejected  { background:#fff0ee; color:#b24331; }
    .req-withdrawn { background:#f3f4f6; color:#6b7280; }
    .req-removed   { background:#fff0ee; color:#b24331; }
    .status-open        { background:#e8faf4; color:#0b5f4b; }
    .status-sold_out    { background:#fff8e1; color:#a07800; }
    .status-in_progress { background:#e8f0ff; color:#1269f3; }
    .status-completed   { background:#f3eeff; color:#7c5cbf; }
    .status-closed      { background:#f3f7fc; color:var(--body); }
    .status-cancelled   { background:#fff0ee; color:#b24331; }
    .status-draft       { background:rgba(0,0,0,.45); color:#fff; }
    .role-chip { background:#f3eeff; color:#7c5cbf; }
    .role-chip.role-host { background:#e8f0ff; color:#1269f3; }

    /* Card body */
    .trip-body { flex:1; min-width:0; padding:18px 20px; display:flex; flex-direction:column; gap:12px; }
    .trip-body-top { display:flex; justify-content:space-between; align-items:flex-start; gap:16px; flex-wrap:wrap; }
    .trip-info { flex:1; min-width:0; }

    .trip-route { display:flex; align-items:center; gap:5px; font-size:12px; font-weight:600; color:var(--body); margin:0 0 5px; }
    h3 { margin:0 0 8px; font-size:17px; font-weight:900; color:var(--ink); font-family:var(--font-display); }
    .trip-metas { display:flex; flex-direction:column; gap:5px; }
    .tmeta { display:flex; align-items:center; gap:5px; font-size:12px; font-weight:600; color:var(--body); }

    /* Actions */
    .trip-actions { display:flex; align-items:center; gap:8px; flex-wrap:wrap; flex-shrink:0; }
    .danger-outline { border:1.5px solid #f87171; background:transparent; color:#b24331; }
    .danger-outline:hover { background:#fff0ee; }
    .danger { background:#b24331; color:#fff; border-color:#b24331; }
    .danger:disabled { opacity:.6; cursor:not-allowed; }

    /* Chips */
    .chips-row { display:flex; flex-wrap:wrap; gap:7px; align-items:center; margin-top:8px; }
    .vibe-chip { padding:4px 11px; border-radius:999px; font-size:11.5px; font-weight:700; background:#f0f3ff; color:#4456d4; }
    .cat-chip { padding:4px 11px; border-radius:999px; font-size:11.5px; font-weight:700; }
    .cat-adventure { background:#fff3e0; color:#e65100; }
    .cat-beach     { background:#e0f7fa; color:#00666b; }
    .cat-mountains { background:#e8f5e9; color:#1b5e20; }
    .cat-road_trip { background:#f3e5f5; color:#5e2d91; }
    .cat-workation { background:#e8eaf6; color:#1a237e; }
    .days-chip { padding:4px 11px; border-radius:999px; font-size:11.5px; font-weight:700; background:#e8f0ff; color:#1269f3; }
    .days-chip.days-soon { background:#fff8e1; color:#a07800; }
    .dur-chip { font-size:11px; font-weight:800; padding:2px 8px; border-radius:999px; white-space:nowrap; }
    .dur-duration { background:#f0fdf4; color:#15803d; }
    .dur-day      { background:#eff6ff; color:#1d4ed8; }
    .dur-oneway   { background:#f5f3ff; color:#7c3aed; }
    .dur-multi    { background:#f0fdf4; color:#15803d; }
    .pending-badge { padding:4px 11px; border-radius:999px; font-size:11.5px; font-weight:700; background:#fff8e1; color:#a07800; }

    /* Pending hint */
    .pending-hint { font-size:12px; color:#a07800; background:#fff8e1; border-radius:10px; padding:8px 12px; line-height:1.5; }

    /* Timestamps */
    .req-timestamps { display:flex; flex-wrap:wrap; gap:6px 16px; }
    .req-ts-item { font-size:12px; color:var(--body); }

    /* Cancelled section */
    .cancelled-section { margin-top:24px; }
    .cancelled-section-hd { font-size:12px; font-weight:700; color:var(--body); text-transform:uppercase; letter-spacing:.06em; margin-bottom:10px; padding:0 2px; }

    @keyframes spin { to { transform:rotate(360deg); } }
    .btn-spinner { display:inline-block; width:13px; height:13px; border:2px solid rgba(255,255,255,.35); border-top-color:#fff; border-radius:50%; animation:spin .6s linear infinite; vertical-align:middle; margin-right:5px; }

    @media (max-width:760px) {
      .tabs { overflow-x:auto; scrollbar-width:none; border-bottom:none; position:relative; }
      .tabs::after { content:''; position:absolute; bottom:0; left:0; right:0; height:2px; background:var(--line); }
      .tabs::-webkit-scrollbar { display:none; }
      .tab { margin-bottom:0; border-bottom:none; position:relative; }
      .tab.active::after { content:''; position:absolute; bottom:0; left:0; right:0; height:3px; background:var(--blue); border-radius:2px 2px 0 0; z-index:1; }
      .tab { padding:10px 14px; font-size:13px; }
      .trip-card { flex-direction:column; }
      .trip-img-col { width:100%; height:160px; }
      .trip-img { min-height:unset; height:160px; }
      .trip-body-top { flex-direction:column; }
      .trip-actions { flex-wrap:wrap; }
      .trip-actions .button { flex:1 1 auto; justify-content:center; }
    }
  `]
})
export class MyTripsPageComponent {
  private readonly api = inject(ApiService);
  readonly auth = inject(AuthService);

  readonly pinSvg    = PIN_SVG;
  readonly calSvg    = CAL_SVG;
  readonly personSvg = PERSON_SVG;
  readonly peopleSvg = PEOPLE_SVG;
  readonly moneySvg  = MONEY_SVG;

  readonly loading = signal(true);
  readonly error = signal('');
  readonly travelerTrips = signal<TravelerTrip[]>([]);
  readonly hostingTrips = signal<Trip[]>([]);
  readonly savedTrips = signal<Trip[]>([]);
  readonly activeTab = signal<TabId>('requested');
  readonly confirmWithdrawId = signal<number | null>(null);
  readonly withdrawingId = signal<number | null>(null);

  readonly requestedTrips = computed(() =>
    this.travelerTrips()
      .filter(t => t.status !== 'completed' && t.status !== 'cancelled')
      .sort((a, b) => new Date(a.departureDate).getTime() - new Date(b.departureDate).getTime())
  );

  readonly activeHostingTrips = computed(() =>
    this.hostingTrips()
      .filter(t => t.status !== 'completed' && t.status !== 'cancelled')
      .sort((a, b) => new Date(a.departureDate).getTime() - new Date(b.departureDate).getTime())
  );

  readonly cancelledHostingTrips = computed(() =>
    this.hostingTrips()
      .filter(t => t.status === 'cancelled')
      .sort((a, b) => new Date(b.departureDate).getTime() - new Date(a.departureDate).getTime())
  );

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

  tripBadge(departureDate: string, endDate?: string | null, tripType?: string): string {
    if (endDate) {
      const nights = Math.round((new Date(endDate).getTime() - new Date(departureDate).getTime()) / 86400000);
      if (nights > 0) return `${nights + 1}D · ${nights}N`;
    }
    const labels: Record<string, string> = { day_trip: 'Day trip', one_way: 'One-way', multi_day: 'Multi-day' };
    return labels[tripType || 'day_trip'] || 'Day trip';
  }

  tripBadgeClass(endDate?: string | null, tripType?: string): string {
    if (endDate) return 'dur-chip dur-duration';
    if (tripType === 'one_way') return 'dur-chip dur-oneway';
    if (tripType === 'multi_day') return 'dur-chip dur-multi';
    return 'dur-chip dur-day';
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

  formatTime(time: string): string {
    if (!time) return '';
    const [h, m] = time.split(':').map(Number);
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 || 12;
    return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
  }

  requestAge(dateStr: string): string {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    if (days < 7) return `${days}d ago`;
    return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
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
    return travelPhoto(trip.destination, trip.title ?? '', trip.category);
  }

  requestStatusLabel(status: string): string {
    if (status === 'approved') return '✓ Approved';
    if (status === 'pending')  return '⏳ Pending';
    if (status === 'rejected') return 'Not approved';
    if (status === 'withdrawn') return 'Withdrawn';
    if (status === 'removed') return 'Removed by host';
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
