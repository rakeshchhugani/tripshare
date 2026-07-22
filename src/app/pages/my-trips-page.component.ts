import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { JoinRequest, Trip } from '../models';
import { ApiService, mediaBaseUrl } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { NotificationService } from '../services/notification.service';
import { AvatarComponent } from '../components/avatar.component';
import { effectiveTripBadge, tripStatusLabel as sharedTripStatusLabel } from '../utils/trip-status.util';
import { travelPhoto } from '../utils/trip-image.util';

const AVATAR_COLORS = ['#1269f3', '#0b5f4b', '#b0388a', '#e56c0a', '#7c3aed', '#047857'];

function avatarColor(name: string): string {
  return AVATAR_COLORS[name.charCodeAt(0) % AVATAR_COLORS.length];
}

type TabId = 'upcoming' | 'hosting' | 'completed' | 'saved';
type HostingSubTab = 'active' | 'requests' | 'draft' | 'completed';
type StepState = 'done' | 'current' | 'negative' | 'pending';
type UpcomingFilter = 'all' | 'needs_attention' | 'confirmed' | 'cancelled_removed';

const UPCOMING_FILTERS: { value: UpcomingFilter; label: string }[] = [
  { value: 'all', label: 'All Trips' },
  { value: 'needs_attention', label: 'Needs Attention' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'cancelled_removed', label: 'Cancelled / Removed' }
];

type HostingFilter = 'all' | 'needs_action' | 'filling_up' | 'fully_booked' | 'draft' | 'starting_soon';

const HOSTING_FILTERS: { value: HostingFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'needs_action', label: 'Needs Action' },
  { value: 'filling_up', label: 'Filling Up' },
  { value: 'fully_booked', label: 'Fully Booked' },
  { value: 'draft', label: 'Draft' },
  { value: 'starting_soon', label: 'Starting Soon' }
];

type HostingSort = 'most_requests' | 'soonest' | 'latest' | 'most_earnings';

const HOSTING_SORTS: { value: HostingSort; label: string }[] = [
  { value: 'most_requests', label: 'Most Requests' },
  { value: 'soonest', label: 'Departure (soonest)' },
  { value: 'latest', label: 'Departure (latest)' },
  { value: 'most_earnings', label: 'Highest Earnings' }
];

type CompletedFilter = 'all' | 'needs_review' | 'hosted' | 'joined';

const COMPLETED_FILTERS: { value: CompletedFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'needs_review', label: 'Needs Review' },
  { value: 'hosted', label: 'Hosted' },
  { value: 'joined', label: 'Joined' }
];

type CompletedSort = 'recent' | 'oldest' | 'rating';

const COMPLETED_SORTS: { value: CompletedSort; label: string }[] = [
  { value: 'recent', label: 'Recently Completed' },
  { value: 'oldest', label: 'Oldest First' },
  { value: 'rating', label: 'Highest Rated' }
];

type SavedFilter = 'all' | 'available' | 'sold_out' | 'unbookable';

const SAVED_FILTERS: { value: SavedFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'available', label: 'Still Available' },
  { value: 'sold_out', label: 'Sold Out' },
  { value: 'unbookable', label: 'No Longer Bookable' }
];

type SavedSort = 'recent' | 'starting_soon' | 'price_low';

const SAVED_SORTS: { value: SavedSort; label: string }[] = [
  { value: 'recent', label: 'Recently Saved' },
  { value: 'starting_soon', label: 'Starting Soonest' },
  { value: 'price_low', label: 'Price (lowest)' }
];

interface TripStep {
  label: string;
  date?: string;
  state: StepState;
}

interface TravelerTrip extends Trip {
  requestStatus: string;
  requestId: number;
  requestedAt?: string;
  respondedAt?: string;
  hasReviewed?: boolean;
  memberCount?: number;
  travelers?: { name: string; avatarUrl: string | null }[];
}

interface CompletedEntry {
  trip: Trip & { hasReviewed?: boolean };
  role: 'host' | 'traveler';
  requestId?: number;
}

interface SavedTrip extends Trip {
  savedAt?: string;
}

const STATUS_FLASH: Record<string, string> = {
  in_progress: 'Trip started — have a great journey!',
  completed: 'Trip marked as completed.',
  cancelled: 'Trip has been cancelled.',
  closed: 'Trip closed — no new join requests will be accepted.',
  open: 'Trip reopened and accepting join requests.',
};

const PIN_SVG = `<svg viewBox="0 0 24 24" fill="currentColor" width="11" height="11" style="color:#e11d48;flex-shrink:0"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/></svg>`;
const CAL_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="11" height="11"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`;
const PERSON_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="11" height="11"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>`;
const PEOPLE_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="11" height="11"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>`;
const MONEY_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="11" height="11"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>`;

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule, AvatarComponent],
  template: `
    <section class="container section">
      <div class="section-head">
        <h1>My Trips<ng-container *ngIf="activeTab() !== 'upcoming'"> – {{ tabLabel(activeTab()) }}</ng-container></h1>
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

        <div class="host-stat-row" *ngIf="auth.isHost()">
          <div class="host-stat-card">
            <div class="overview-icon oi-teal">✈️</div>
            <div><strong>{{ activeHostingTrips().length }}</strong><span>Active Hosting</span></div>
          </div>
          <div class="host-stat-card">
            <div class="overview-icon oi-orange">⏰</div>
            <div><strong>{{ hostingPendingRequests() }}</strong><span>Pending Requests</span></div>
          </div>
          <div class="host-stat-card">
            <div class="overview-icon oi-blue">🧑‍🤝‍🧑</div>
            <div><strong>{{ hostingOpenSeats() }}</strong><span>Open Seats</span></div>
          </div>
          <div class="host-stat-card">
            <div class="overview-icon oi-green">💰</div>
            <div><strong>₹{{ hostingEstEarnings() | number }}</strong><span>Est. Earnings</span></div>
          </div>
        </div>

        <div class="mt-page-grid">
        <div class="mt-main">
        <div class="tabs">
          <button class="tab" [class.active]="activeTab() === 'upcoming'" (click)="activeTab.set('upcoming')">
            Upcoming
            <span class="tab-count" [class.count-active]="activeTab() === 'upcoming'" *ngIf="requestedTrips().length > 0">{{ requestedTrips().length }}</span>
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

          <div class="tab-controls">
            <div class="search-box" *ngIf="activeTab() === 'hosting' || activeTab() === 'completed' || activeTab() === 'saved'">
              <span class="search-icon">🔍</span>
              <input type="text" placeholder="Search trips..." maxlength="120"
                     [ngModel]="activeTab() === 'hosting' ? hostingSearch() : activeTab() === 'completed' ? completedSearch() : savedSearch()"
                     (ngModelChange)="onSearchChange($event)" />
            </div>

            <label class="sort-select" *ngIf="activeTab() === 'upcoming'">
              Sort by:
              <select [ngModel]="sortOrder()" (ngModelChange)="sortOrder.set($event)">
                <option value="soonest">Departure (soonest)</option>
                <option value="latest">Departure (latest)</option>
              </select>
            </label>
            <label class="sort-select" *ngIf="activeTab() === 'upcoming'">
              Filter:
              <select [ngModel]="tripFilter()" (ngModelChange)="tripFilter.set($event)">
                <option *ngFor="let f of upcomingFilters" [value]="f.value">{{ f.label }}</option>
              </select>
            </label>

            <label class="sort-select" *ngIf="activeTab() === 'hosting'">
              Hosting Status:
              <select [ngModel]="hostingFilter()" (ngModelChange)="hostingFilter.set($event)">
                <option *ngFor="let f of hostingFilters" [value]="f.value">{{ f.label }}</option>
              </select>
            </label>
            <label class="sort-select" *ngIf="activeTab() === 'hosting'">
              Sort:
              <select [ngModel]="hostingSort()" (ngModelChange)="hostingSort.set($event)">
                <option *ngFor="let s of hostingSorts" [value]="s.value">{{ s.label }}</option>
              </select>
            </label>

            <label class="sort-select" *ngIf="activeTab() === 'completed'">
              Trip Type:
              <select [ngModel]="completedFilter()" (ngModelChange)="completedFilter.set($event)">
                <option *ngFor="let f of completedFilters" [value]="f.value">{{ f.label }}</option>
              </select>
            </label>
            <label class="sort-select" *ngIf="activeTab() === 'completed'">
              Sort:
              <select [ngModel]="completedSort()" (ngModelChange)="completedSort.set($event)">
                <option *ngFor="let s of completedSorts" [value]="s.value">{{ s.label }}</option>
              </select>
            </label>

            <label class="sort-select" *ngIf="activeTab() === 'saved'">
              Saved Filters:
              <select [ngModel]="savedFilter()" (ngModelChange)="savedFilter.set($event)">
                <option *ngFor="let f of savedFilters" [value]="f.value">{{ f.label }}</option>
              </select>
            </label>
            <label class="sort-select" *ngIf="activeTab() === 'saved'">
              Sort:
              <select [ngModel]="savedSort()" (ngModelChange)="savedSort.set($event)">
                <option *ngFor="let s of savedSorts" [value]="s.value">{{ s.label }}</option>
              </select>
            </label>

            <div class="view-toggle" *ngIf="activeTab() === 'hosting' || activeTab() === 'completed' || activeTab() === 'saved'">
              <button type="button" class="view-btn" [class.active]="currentView() === 'list'" (click)="setView('list')" title="List view">☰</button>
              <button type="button" class="view-btn" [class.active]="currentView() === 'grid'" (click)="setView('grid')" title="Grid view">▦</button>
            </div>
          </div>
        </div>

        <!-- ── UPCOMING ── -->
        <ng-container *ngIf="activeTab() === 'upcoming'">
        <div class="trips-layout">
          <aside class="side-col">
            <div class="side-card">
              <div class="side-card-head"><span class="head-icon">🗓️</span> Upcoming summary</div>
              <div class="summary-row">
                <div class="summary-item">
                  <div class="summary-icon si-blue">🧳</div>
                  <div><strong>{{ requestedTrips().length }}</strong><span>Trips</span></div>
                </div>
                <div class="summary-item">
                  <div class="summary-icon si-green">👤</div>
                  <div><strong>{{ thisMonthCount() }}</strong><span>This month</span></div>
                </div>
              </div>
            </div>
            <div class="side-card next-trip-card" *ngIf="nextTrip() as nt">
              <div class="side-card-head"><span class="head-icon">🗓️</span> Next trip</div>
              <a class="next-trip" [routerLink]="['/trips', nt.id]">
                <div class="next-trip-hero" *ngIf="daysUntil(nt.departureDate) !== null; else inProgressHero">
                  <span>Starts in</span>
                  <strong>{{ daysUntil(nt.departureDate) }}</strong>
                  <span>day{{ daysUntil(nt.departureDate) === 1 ? '' : 's' }}</span>
                </div>
                <ng-template #inProgressHero>
                  <div class="next-trip-hero"><strong class="in-progress-text">In progress</strong></div>
                </ng-template>
                <img [src]="tripImage(nt)" [alt]="nt.title" />
              </a>
              <span class="next-trip-title">{{ nt.title }}</span>
            </div>
            <div class="side-card invite-card">
              <div class="side-card-head">Invite friends, travel together!</div>
              <p class="invite-text">Share CoRoute with friends so you can plan trips together.</p>
              <button type="button" class="button primary small invite-btn" (click)="copyInviteLink()">
                {{ inviteCopied() ? 'Link copied!' : 'Invite friends' }}
              </button>
            </div>
          </aside>

          <div class="main-col">
          <div class="empty-state" *ngIf="allUpcomingCandidates().length === 0">
            <div class="empty-icon">✈️</div>
            <h2>No trip requests</h2>
            <p>You haven't requested to join any trips yet.</p>
            <a class="button primary" routerLink="/discover">Browse trips</a>
          </div>

          <div class="empty-state" *ngIf="allUpcomingCandidates().length > 0 && filteredUpcomingTrips().length === 0">
            <div class="empty-icon">🔍</div>
            <h2>No trips match this filter</h2>
            <p>Try a different filter to see more of your trips.</p>
            <button type="button" class="button primary" (click)="tripFilter.set('all')">Clear filter</button>
          </div>

          <div class="trip-list" *ngIf="filteredUpcomingTrips().length > 0">
            <article class="trip-card" [class]="'card-' + trip.requestStatus" *ngFor="let trip of filteredUpcomingTrips()">
              <div class="trip-img-col">
                <img class="trip-img" [src]="tripImage(trip)" [alt]="trip.title"/>
                <span class="tc-status req-{{ trip.requestStatus }}">{{ requestStatusLabel(trip.requestStatus) }}</span>
              </div>
              <div class="trip-body">
                <div class="trip-body-top">
                  <div class="trip-info">
                    <p class="trip-route" [innerHTML]="pinSvg + ' ' + trip.origin + ' → ' + trip.destination"></p>
                    <h3>{{ trip.title }}</h3>
                    <div class="host-row">
                      <app-avatar class="host-av" [name]="trip.host.name" [url]="trip.host.avatarUrl" [size]="20"></app-avatar>
                      <span class="host-name">{{ trip.host.name }}</span>
                      <span class="host-verified" *ngIf="trip.host.verified">✓</span>
                      <span class="host-rating">★ {{ trip.host.rating }}</span>
                      <span class="host-review-count" *ngIf="trip.host.reviewCount">({{ trip.host.reviewCount }} review{{ trip.host.reviewCount !== 1 ? 's' : '' }})</span>
                    </div>
                    <div class="members-row" *ngIf="trip.memberCount">
                      <span class="tmeta" [innerHTML]="peopleSvg + ' ' + trip.memberCount + ' Member' + (trip.memberCount !== 1 ? 's' : '')"></span>
                      <span class="member-avatars">
                        <app-avatar class="member-av" [name]="trip.host.name" [url]="trip.host.avatarUrl" [size]="20"></app-avatar>
                        <app-avatar class="member-av" *ngFor="let t of (trip.travelers || []).slice(0, 3)" [name]="t.name" [url]="t.avatarUrl" [size]="20"></app-avatar>
                        <span class="member-av member-av-more" *ngIf="(trip.travelers || []).length > 3">+{{ (trip.travelers || []).length - 3 }}</span>
                      </span>
                    </div>
                    <div class="trip-metas">
                      <span class="tmeta" [innerHTML]="calSvg + ' ' + dateRange(trip)"></span>
                      <span class="tmeta" [innerHTML]="moneySvg + ' ₹' + formatMoney(trip.estimatedSplit) + ' / person'"></span>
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

                  <ol class="trip-steps">
                    <li *ngFor="let s of tripSteps(trip)" [class]="'step-' + s.state">
                      <span class="step-dot">{{ s.state === 'done' ? '✓' : '' }}</span>
                      <div class="step-text">
                        <strong>{{ s.label }}</strong>
                        <span *ngIf="s.state === 'current'">In progress</span>
                        <span *ngIf="s.state !== 'current' && s.date">{{ s.date | date:'MMM d' }}</span>
                      </div>
                    </li>
                  </ol>

                  <div class="trip-actions actions-stack">
                    <div class="action-row">
                      <a class="button primary small" style="flex:1" [routerLink]="['/trips', trip.id, 'chat']"
                         *ngIf="trip.requestStatus === 'approved'">💬 Open chat</a>
                      <a class="button secondary small" style="flex:1" [routerLink]="['/trips', trip.id]" *ngIf="trip.requestStatus !== 'approved'">View details</a>
                      <div class="menu-wrap">
                        <button type="button" class="menu-btn" title="More options" (click)="toggleMenu(trip.requestId)">⋮</button>
                        <div class="menu-dropdown" *ngIf="openMenuId() === trip.requestId">
                          <button type="button" (click)="shareTrip(trip.id); openMenuId.set(null)">🔗 Share trip</button>
                        </div>
                      </div>
                    </div>
                    <a class="button secondary small" [routerLink]="['/trips', trip.id]" *ngIf="trip.requestStatus === 'approved'">View details</a>
                    <a class="button outline small" [routerLink]="['/trips', trip.id]" *ngIf="trip.requestStatus === 'approved'">👥 See group</a>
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

                <div class="status-hint">
                  <span class="hint-icon">🗒️</span>
                  <ng-container [ngSwitch]="trip.requestStatus">
                    <ng-container *ngSwitchCase="'pending'">Waiting for host approval</ng-container>
                    <ng-container *ngSwitchCase="'approved'">Host approved your request {{ trip.respondedAt ? requestAge(trip.respondedAt) : '' }}</ng-container>
                    <ng-container *ngSwitchCase="'rejected'">Host declined your request {{ trip.respondedAt ? requestAge(trip.respondedAt) : '' }}</ng-container>
                    <ng-container *ngSwitchCase="'withdrawn'">You withdrew this request {{ trip.respondedAt ? requestAge(trip.respondedAt) : '' }}</ng-container>
                    <ng-container *ngSwitchCase="'removed'">Host removed you from this trip {{ trip.respondedAt ? requestAge(trip.respondedAt) : '' }}</ng-container>
                  </ng-container>
                </div>
              </div>
            </article>
          </div>
          </div>
        </div>
        </ng-container>

        <!-- ── HOSTING ── -->
        <ng-container *ngIf="activeTab() === 'hosting'">
        <div class="trips-layout">
          <aside class="side-col">
            <div class="side-card overview-card">
              <div class="side-card-head">Hosting Overview</div>
              <div class="overview-row">
                <div class="overview-icon oi-teal">✈️</div>
                <div><strong>{{ activeHostingTrips().length }}</strong><span>Trips Hosting</span></div>
              </div>
              <div class="overview-row">
                <div class="overview-icon oi-blue">🧑‍🤝‍🧑</div>
                <div><strong>{{ hostingConfirmedSeats() }}/{{ hostingTotalSeats() }}</strong><span>Seats Filled</span></div>
              </div>
              <div class="overview-row">
                <div class="overview-icon oi-orange">⏰</div>
                <div><strong>{{ hostingPendingRequests() }}</strong><span>Pending Requests</span></div>
              </div>
              <div class="overview-row">
                <div class="overview-icon oi-green">💰</div>
                <div><strong>₹{{ hostingEstEarnings() | number }}</strong><span>Est. Earnings</span></div>
              </div>
              <a class="button primary full overview-btn" routerLink="/host/create">Create New Trip</a>
            </div>
          </aside>

          <div class="main-col">

          <div class="sub-tabs">
            <button class="sub-tab" [class.active]="hostingSubTab() === 'active'" (click)="hostingSubTab.set('active')">Active</button>
            <button class="sub-tab" [class.active]="hostingSubTab() === 'requests'" (click)="hostingSubTab.set('requests')">
              Requests <span class="tab-count" *ngIf="pendingRequestsInbox().length > 0">{{ pendingRequestsInbox().length }}</span>
            </button>
            <button class="sub-tab" [class.active]="hostingSubTab() === 'draft'" (click)="hostingSubTab.set('draft')">Drafts</button>
            <button class="sub-tab" [class.active]="hostingSubTab() === 'completed'" (click)="hostingSubTab.set('completed')">Completed</button>
          </div>

          <!-- REQUESTS sub-tab: flat inbox across all hosting trips -->
          <ng-container *ngIf="hostingSubTab() === 'requests'">
            <div class="empty-state" *ngIf="pendingRequestsInbox().length === 0">
              <div class="empty-icon">👋</div>
              <h2>No pending requests</h2>
              <p>New join requests across all your trips will show up here.</p>
            </div>
            <div class="req-card" *ngFor="let item of pendingRequestsInbox()" [attr.data-trip-id]="item.tripId" [class.req-card-highlighted]="highlightTripId() === item.tripId">
              <div class="req-left">
                <app-avatar class="req-av" [name]="item.req.travelerName" [url]="item.req.travelerAvatarUrl" [size]="40"></app-avatar>
                <div class="req-text">
                  <span class="req-trip-label">{{ item.tripTitle }}</span>
                  <strong>{{ item.req.travelerName }}</strong>
                  <p *ngIf="item.req.intro">{{ item.req.intro }}</p>
                </div>
              </div>
              <div class="req-actions">
                <button type="button" class="button primary small" (click)="respondToRequest(item.req.id, item.tripId, 'approved')">Approve</button>
                <button type="button" class="button secondary small" (click)="respondToRequest(item.req.id, item.tripId, 'rejected')">Reject</button>
              </div>
            </div>
          </ng-container>

          <!-- ACTIVE / DRAFT / COMPLETED sub-tabs: trip cards -->
          <ng-container *ngIf="hostingSubTab() !== 'requests'">
          <div class="empty-state" *ngIf="hostingSubTabTrips().length === 0">
            <div class="empty-icon">🏕️</div>
            <h2>{{ hostingSubTab() === 'draft' ? 'No drafts' : hostingSubTab() === 'completed' ? 'No completed trips yet' : 'No active trips' }}</h2>
            <p *ngIf="hostingSubTab() === 'active'">You're not hosting any active trips right now.</p>
            <a class="button primary" *ngIf="hostingSubTab() === 'active'" routerLink="/host/create">Create a trip</a>
          </div>

          <div class="trip-list hx-list" [class.hx-grid]="hostingView() === 'grid'" *ngIf="hostingSubTabTrips().length > 0">
            <article class="hx-card" [attr.data-trip-id]="trip.id" [class.hx-card-highlighted]="highlightTripId() === trip.id" *ngFor="let trip of visibleHostingTrips()">
              <div class="hx-thumb-wrap">
                <img class="hx-thumb" [src]="tripImage(trip)" [alt]="trip.title" />
                <span class="hx-badge" [class]="'hxb-' + hostingBadgeKind(trip)">{{ hostingBadgeLabel(trip) }}</span>
              </div>
              <div class="hx-main">
                <h3>{{ trip.title }}</h3>
                <span class="hx-daterange">{{ dateRange(trip) }}</span>

                <ng-container [ngSwitch]="true">
                  <p class="hx-substatus" *ngSwitchCase="trip.status === 'draft'">Trip not published yet</p>
                  <p class="hx-substatus hx-substatus-cancelled" *ngSwitchCase="trip.status === 'cancelled'">Trip was cancelled</p>
                  <ng-container *ngSwitchDefault>
                    <div class="hx-progress-row">
                      <span class="hx-progress-label">{{ confirmedSeats(trip) }}/{{ trip.seatsTotal }} Seats Filled</span>
                    </div>
                    <div class="hx-progress-track"><div class="hx-progress-fill" [style.width.%]="seatsFilledPct(trip)"></div></div>
                  </ng-container>
                </ng-container>

                <div class="hx-pending-row" *ngIf="hostingSubTab() !== 'completed'">
                  <span class="hx-pending-text">{{ pendingCount(trip) }} {{ trip.status === 'draft' || trip.status === 'cancelled' ? 'Request' + (pendingCount(trip) !== 1 ? 's' : '') : 'Pending Request' + (pendingCount(trip) !== 1 ? 's' : '') }}</span>
                  <span class="member-avatars" *ngIf="pendingTravelerNames(trip).length > 0">
                    <span class="member-av" *ngFor="let n of pendingTravelerNames(trip).slice(0, 3)" [style.background]="hostAvatarColor(n)">{{ n[0] }}</span>
                    <span class="member-av member-av-more" *ngIf="pendingTravelerNames(trip).length > 3">+{{ pendingTravelerNames(trip).length - 3 }}</span>
                  </span>
                </div>

                <div class="chips-row">
                  <span class="vibe-chip">{{ trip.vibe }}</span>
                  <span *ngIf="trip.category" class="cat-chip cat-{{ trip.category }}">{{ categoryLabel(trip.category) }}</span>
                  <span [class]="tripBadgeClass(trip.endDate, trip.tripType)">{{ tripBadge(trip.departureDate, trip.endDate, trip.tripType) }}</span>
                </div>
              </div>
              <div class="hx-side">
                <div class="hx-earnings">
                  <strong>{{ trip.status === 'draft' || trip.status === 'cancelled' ? '—' : ('₹' + formatMoney(earningsFor(trip))) }}</strong>
                  <span>Est. Earnings</span>
                </div>
                <div class="hx-actions">
                  <ng-container [ngSwitch]="true">
                    <ng-container *ngSwitchCase="trip.status === 'draft'">
                      <a class="button outline small" [routerLink]="['/trips', trip.id, 'edit']">Edit Trip</a>
                      <button type="button" class="button primary small" (click)="publishTrip(trip.id)">Publish Trip</button>
                      <button type="button" class="btn-danger-link" (click)="setTripStatus(trip.id, 'cancelled')">Discard</button>
                    </ng-container>
                    <ng-container *ngSwitchCase="trip.status === 'cancelled'">
                      <a class="button outline small" [routerLink]="['/trips', trip.id]">View Details</a>
                    </ng-container>
                    <ng-container *ngSwitchCase="trip.status === 'completed'">
                      <a class="button outline small" [routerLink]="['/trips', trip.id]">View Details</a>
                    </ng-container>
                    <ng-container *ngSwitchDefault>
                      <button *ngIf="trip.status === 'open'" type="button" class="button primary small" (click)="setTripStatus(trip.id, 'in_progress')">Start Trip</button>
                      <button *ngIf="trip.status === 'closed'" type="button" class="button primary small" (click)="setTripStatus(trip.id, 'open')">Reopen</button>
                      <button *ngIf="trip.status === 'in_progress'" type="button" class="button success small" (click)="setTripStatus(trip.id, 'completed')">Mark Complete</button>
                      <a class="button outline small" [routerLink]="['/trips', trip.id, 'requests']">
                        View Requests<span class="req-badge" *ngIf="pendingCount(trip) > 0"> · {{ pendingCount(trip) }}</span>
                      </a>
                      <a class="button secondary small" [routerLink]="['/trips', trip.id]">View</a>
                      <a *ngIf="trip.status !== 'in_progress'" class="button outline small" [routerLink]="['/trips', trip.id, 'edit']">Edit</a>
                      <button *ngIf="trip.status === 'open'" type="button" class="btn-danger-link" (click)="setTripStatus(trip.id, 'closed')">Close</button>
                      <button *ngIf="trip.status === 'open' || trip.status === 'closed'" type="button" class="btn-danger-link" (click)="setTripStatus(trip.id, 'cancelled')">Cancel Trip</button>
                    </ng-container>
                  </ng-container>
                </div>
              </div>
            </article>
          </div>

          <button type="button" class="load-more-link" *ngIf="visibleHostingTrips().length < hostingSubTabTrips().length" (click)="loadMoreHosting()">Load more ↓</button>
          </ng-container>
          </div>
        </div>
        </ng-container>

        <!-- ── COMPLETED ── -->
        <ng-container *ngIf="activeTab() === 'completed'">
        <div class="trips-layout">
          <aside class="side-col">
            <div class="side-card overview-card">
              <div class="side-card-head">Completed Summary</div>
              <div class="overview-row">
                <div class="overview-icon oi-teal">🎒</div>
                <div><strong>{{ completedSummary().joined }}</strong><span>Trips Joined</span></div>
              </div>
              <div class="overview-row">
                <div class="overview-icon oi-orange">🏕️</div>
                <div><strong>{{ completedSummary().hosted }}</strong><span>Trips Hosted</span></div>
              </div>
              <div class="overview-row">
                <div class="overview-icon oi-purple">⭐</div>
                <div><strong>{{ completedSummary().avg | number:'1.1-1' }}</strong><span>Average Rating</span></div>
              </div>
              <div class="overview-row">
                <div class="overview-icon oi-green">💬</div>
                <div><strong>{{ completedSummary().reviewed }}</strong><span>Reviews Received</span></div>
              </div>
            </div>
          </aside>

          <div class="main-col">
          <div class="empty-state" *ngIf="completedTrips().length === 0">
            <div class="empty-icon">🗓️</div>
            <h2>No completed trips</h2>
            <p>Your travel history will appear here once trips are completed.</p>
            <a class="button primary" routerLink="/discover">Browse trips</a>
          </div>

          <div class="empty-state" *ngIf="completedTrips().length > 0 && filteredCompletedTrips().length === 0">
            <div class="empty-icon">🔍</div>
            <h2>No trips match this filter</h2>
            <p>Try a different filter or search to see more of your completed trips.</p>
            <button type="button" class="button primary" (click)="completedFilter.set('all'); completedSearch.set('')">Clear filter</button>
          </div>

          <div class="cx-grid" [class.cx-list-mode]="completedView() === 'list'" *ngIf="filteredCompletedTrips().length > 0">
            <article class="cx-card" *ngFor="let entry of visibleCompletedTrips()">
              <div class="cx-thumb-wrap">
                <img class="cx-thumb" [src]="tripImage(entry.trip)" [alt]="entry.trip.title"/>
                <span class="cx-badge" [class.cx-badge-host]="entry.role === 'host'">{{ entry.role === 'host' ? 'Hosted' : 'Joined' }}</span>
              </div>
              <div class="cx-body">
                <h3>{{ entry.trip.title }}</h3>
                <span class="cx-daterange">{{ dateRange(entry.trip) }}</span>
                <span class="hx-badge" [class]="'hxb-' + completedExceptionKind(entry.trip)" *ngIf="completedExceptionKind(entry.trip)">{{ hostingBadgeLabel(entry.trip) }}</span>
                <span class="cx-price">₹{{ formatMoney(entry.trip.estimatedSplit) }} / person</span>
                <div class="cx-rating-row">
                  <span class="cx-rating">★ {{ entry.trip.host.rating }}</span>
                  <span class="cx-review-count" *ngIf="entry.trip.host.reviewCount">({{ entry.trip.host.reviewCount }} review{{ entry.trip.host.reviewCount !== 1 ? 's' : '' }})</span>
                </div>
                <div class="member-avatars" *ngIf="approvedTravelerNames(entry.trip).length > 0">
                  <span class="member-av" *ngFor="let n of approvedTravelerNames(entry.trip).slice(0, 4)" [style.background]="hostAvatarColor(n)">{{ n[0] }}</span>
                  <span class="member-av member-av-more" *ngIf="approvedTravelerNames(entry.trip).length > 4">+{{ approvedTravelerNames(entry.trip).length - 4 }}</span>
                </div>
                <div class="cx-actions">
                  <a class="button outline small" [routerLink]="['/trips', entry.trip.id]">View Trip</a>
                  <a *ngIf="entry.role === 'traveler' && !entry.trip.hasReviewed && !completedExceptionKind(entry.trip)" class="button primary small" [routerLink]="['/trips', entry.trip.id]">Leave Review</a>
                  <span *ngIf="entry.role === 'traveler' && entry.trip.hasReviewed" class="reviewed-tag">✓ Reviewed</span>
                </div>
                <div class="cx-stars" *ngIf="entry.role === 'traveler' && !entry.trip.hasReviewed && !completedExceptionKind(entry.trip)" aria-hidden="true">
                  <span class="cx-star" *ngFor="let s of [1,2,3,4,5]">☆</span>
                </div>
              </div>
            </article>
          </div>

          <button type="button" class="load-more-link" *ngIf="visibleCompletedTrips().length < filteredCompletedTrips().length" (click)="loadMoreCompleted()">View all completed trips →</button>
          </div>
        </div>
        </ng-container>

        <!-- ── SAVED ── -->
        <ng-container *ngIf="activeTab() === 'saved'">
        <div class="trips-layout">
          <aside class="side-col">
            <div class="side-card overview-card">
              <div class="side-card-head">Saved Summary</div>
              <div class="overview-row">
                <div class="overview-icon oi-teal">🔖</div>
                <div><strong>{{ savedSummary().total }}</strong><span>Trips Saved</span></div>
              </div>
              <div class="overview-row">
                <div class="overview-icon oi-orange">💸</div>
                <div><strong>0</strong><span>Price Dropped</span></div>
              </div>
              <div class="overview-row">
                <div class="overview-icon oi-red">⏳</div>
                <div><strong>{{ savedSummary().fewSeats }}</strong><span>Few Seats Left</span></div>
              </div>
              <div class="overview-row">
                <div class="overview-icon oi-blue">⏰</div>
                <div><strong>{{ savedSummary().startingSoon }}</strong><span>Starting Soon</span></div>
              </div>
            </div>
          </aside>

          <div class="main-col">
          <div class="empty-state" *ngIf="savedTrips().length === 0">
            <div class="empty-icon">🔖</div>
            <h2>No saved trips</h2>
            <p>Tap the heart on any trip to save it here for later.</p>
            <a class="button primary" routerLink="/discover">Browse trips</a>
          </div>

          <div class="empty-state" *ngIf="savedTrips().length > 0 && filteredSavedTrips().length === 0">
            <div class="empty-icon">🔍</div>
            <h2>No trips match this filter</h2>
            <p>Try a different filter or search to see more of your saved trips.</p>
            <button type="button" class="button primary" (click)="savedFilter.set('all'); savedSearch.set('')">Clear filter</button>
          </div>

          <div class="trip-list sx-list" [class.sx-grid]="savedView() === 'grid'" *ngIf="filteredSavedTrips().length > 0">
            <article class="sx-card" *ngFor="let trip of visibleSavedTrips()">
              <a class="sx-link" [routerLink]="['/trips', trip.id]">
                <div class="sx-thumb-wrap">
                  <img class="sx-thumb" [src]="tripImage(trip)" [alt]="trip.title"/>
                  <span class="sx-badge" *ngIf="savedBadge(trip) as b" [class]="'sxb-' + b.kind">{{ b.label }}</span>
                </div>
                <div class="sx-main">
                  <h3>{{ trip.title }}</h3>
                  <span class="sx-daterange">{{ dateRange(trip) }}</span>
                  <div class="host-row">
                    <app-avatar class="host-av" [name]="trip.host.name" [url]="trip.host.avatarUrl" [size]="18"></app-avatar>
                    <span class="host-name">Hosted by {{ trip.host.name }}</span>
                    <span class="host-rating">★ {{ trip.host.rating }}</span>
                  </div>
                </div>
              </a>
              <div class="sx-side">
                <span class="sx-price">₹{{ formatMoney(trip.estimatedSplit) }} / person</span>
                <span class="sx-chip sx-chip-low" *ngIf="trip.seatsLeft > 0 && trip.seatsLeft <= 2">{{ trip.seatsLeft }} seat{{ trip.seatsLeft !== 1 ? 's' : '' }} left</span>
                <span class="sx-chip sx-chip-soon" *ngIf="daysUntil(trip.departureDate) !== null">Starts in {{ daysUntil(trip.departureDate) }} Days</span>
                <div class="sx-icons">
                  <button type="button" class="sx-bookmark" title="Remove from saved" (click)="unsave(trip.id)">🔖</button>
                  <div class="menu-wrap">
                    <button type="button" class="menu-btn" title="More options" (click)="toggleMenu(trip.id)">⋮</button>
                    <div class="menu-dropdown" *ngIf="openMenuId() === trip.id">
                      <button type="button" (click)="shareTrip(trip.id); openMenuId.set(null)">🔗 Share trip</button>
                      <button type="button" (click)="unsave(trip.id); openMenuId.set(null)">🗑️ Remove from saved</button>
                    </div>
                  </div>
                </div>
              </div>
            </article>
          </div>

          <button type="button" class="load-more-link" *ngIf="visibleSavedTrips().length < filteredSavedTrips().length" (click)="loadMoreSaved()">View all saved trips →</button>
          </div>
        </div>
        </ng-container>

        </div>

        <aside class="requests-sidebar" *ngIf="auth.isHost()">
          <div class="side-card">
            <div class="side-card-head">Requests (Inbox)
              <span class="count-badge" *ngIf="pendingRequestsInbox().length">{{ pendingRequestsInbox().length }}</span>
            </div>
            <div class="empty-tab" *ngIf="pendingRequestsInbox().length === 0">
              <p>No pending requests right now.</p>
            </div>
            <div class="sidebar-req-card" *ngFor="let item of pendingRequestsInbox().slice(0, 4)">
              <app-avatar class="req-av" [name]="item.req.travelerName" [url]="item.req.travelerAvatarUrl" [size]="34"></app-avatar>
              <div class="sidebar-req-text">
                <strong>{{ item.req.travelerName }}</strong>
                <span>{{ item.tripTitle }}</span>
              </div>
              <div class="sidebar-req-actions">
                <button type="button" class="button primary small" (click)="respondToRequest(item.req.id, item.tripId, 'approved')">Approve</button>
                <button type="button" class="button secondary small" (click)="respondToRequest(item.req.id, item.tripId, 'rejected')">Reject</button>
              </div>
            </div>
            <button type="button" class="view-all-link" *ngIf="pendingRequestsInbox().length > 0" (click)="goToHostingRequests()">View all →</button>
          </div>

          <div class="side-card" *ngIf="upcomingJoiningPreview().length > 0">
            <div class="side-card-head">Upcoming (Joining)</div>
            <div class="sidebar-joining-card" *ngFor="let trip of upcomingJoiningPreview()">
              <img class="sidebar-joining-img" [src]="tripImage(trip)" [alt]="trip.title" />
              <div class="sidebar-joining-text">
                <strong>{{ trip.title }}</strong>
                <span>{{ trip.origin }} → {{ trip.destination }}</span>
              </div>
              <a class="button outline small" [routerLink]="['/trips', trip.id, 'chat']">Chat Host</a>
            </div>
            <button type="button" class="view-all-link" (click)="activeTab.set('upcoming')">View all →</button>
          </div>
        </aside>
        </div>

      </ng-container>
    </section>
  `,
  styles: [`
    .section { padding:28px 0 60px; }
    .section-head { margin-bottom:24px; display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap; }
    .section-head h1 { margin:0; font-family:var(--font-display); font-size:clamp(32px,5vw,52px); line-height:1.05; }

    /* Host stat row */
    .host-stat-row { display:grid; grid-template-columns:repeat(4, 1fr); gap:14px; margin-bottom:24px; }
    .host-stat-card { display:flex; align-items:center; gap:12px; background:#fff; border:1px solid var(--line); border-radius:16px; padding:14px 16px; min-width:0; }
    .host-stat-card > div:last-child { display:flex; flex-direction:column; min-width:0; }
    .host-stat-card strong { font-size:20px; font-weight:900; color:var(--ink); line-height:1.15; }
    .host-stat-card span { font-size:11.5px; color:var(--body); font-weight:600; white-space:nowrap; }

    /* Page grid: main content + requests sidebar (desktop) */
    .mt-page-grid { display:grid; grid-template-columns:1fr 320px; gap:24px; align-items:start; min-width:0; }
    .mt-main { min-width:0; }
    .requests-sidebar { position:sticky; top:90px; display:grid; gap:14px; min-width:0; }
    .count-badge { background:var(--soft); color:var(--blue); font-size:11px; font-weight:800; padding:3px 9px; border-radius:999px; margin-left:6px; }
    .empty-tab { padding:16px 0; text-align:center; color:var(--body); font-size:12.5px; }
    .sidebar-req-card { display:flex; align-items:flex-start; gap:10px; padding:10px 0; border-top:1px solid var(--line); flex-wrap:wrap; }
    .sidebar-req-card:first-of-type { border-top:none; }
    .sidebar-req-text { flex:1; min-width:0; display:flex; flex-direction:column; }
    .sidebar-req-text strong { font-size:12.5px; font-weight:800; color:var(--ink); }
    .sidebar-req-text span { font-size:11px; color:var(--body); }
    .sidebar-req-actions { display:flex; gap:6px; width:100%; }
    .sidebar-req-actions .button { flex:1; }
    .sidebar-joining-card { display:flex; align-items:center; gap:10px; padding:10px 0; border-top:1px solid var(--line); }
    .sidebar-joining-card:first-of-type { border-top:none; }
    .sidebar-joining-img { width:40px; height:40px; border-radius:10px; object-fit:cover; flex-shrink:0; }
    .sidebar-joining-text { flex:1; min-width:0; display:flex; flex-direction:column; }
    .sidebar-joining-text strong { font-size:12.5px; font-weight:800; color:var(--ink); }
    .sidebar-joining-text span { font-size:11px; color:var(--body); }
    .view-all-link { display:block; width:100%; text-align:center; background:none; border:none; padding:10px 0 0; font-size:12.5px; font-weight:700; color:var(--blue); cursor:pointer; font-family:inherit; }

    @media (max-width:1000px) {
      .mt-page-grid { grid-template-columns:minmax(0,1fr); }
      .requests-sidebar { display:none; }
      .host-stat-row { grid-template-columns:repeat(2, 1fr); }
    }

    /* Layout */
    .trips-layout { display:grid; grid-template-columns:260px 1fr; gap:24px; align-items:start; min-width:0; }
    .side-col { position:sticky; top:90px; display:grid; gap:14px; min-width:0; }
    .main-col { min-width:0; }
    .side-card { background:#fff; border:1px solid var(--line); border-radius:18px; padding:16px; min-width:0; }
    .side-card-head { display:flex; align-items:center; gap:6px; font-size:12.5px; font-weight:800; color:var(--ink); margin-bottom:12px; }
    .head-icon { font-size:13px; }
    .summary-row { display:flex; gap:20px; }
    .summary-item { display:flex; align-items:center; gap:10px; min-width:0; }
    .summary-icon { width:34px; height:34px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:15px; flex-shrink:0; }
    .si-blue { background:#eef4ff; }
    .si-green { background:#e8faf4; }
    .summary-item strong { font-size:18px; font-weight:900; color:var(--ink); display:block; line-height:1.1; }
    .summary-item span { font-size:11px; color:var(--body); font-weight:600; }

    .next-trip-card { background:linear-gradient(135deg,#eefaf3,#f4faff); border-color:#d3f0e0; }
    .next-trip { display:flex; align-items:center; justify-content:space-between; gap:10px; text-decoration:none; color:inherit; }
    .next-trip img { width:56px; height:56px; border-radius:14px; object-fit:cover; flex-shrink:0; }
    .next-trip-hero { display:flex; flex-direction:column; align-items:flex-start; gap:0; }
    .next-trip-hero > span { font-size:11.5px; color:var(--body); font-weight:600; }
    .next-trip-hero strong { font-size:32px; font-weight:900; color:#0b5f4b; line-height:1.05; }
    .in-progress-text { font-size:17px !important; color:#0b5f4b; }
    .next-trip-title { display:block; margin-top:10px; font-size:12px; font-weight:700; color:var(--ink); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }

    .invite-card { background:linear-gradient(135deg,#eef4ff,#f5f0ff); border-color:#dde6fb; }
    .invite-text { margin:0 0 12px; font-size:12px; color:var(--body); line-height:1.5; }
    .invite-btn { width:100%; }

    @media (max-width:1000px) {
      .trips-layout { grid-template-columns:minmax(0,1fr); }
      .side-col { position:static; grid-template-columns:1fr 1fr; display:grid; }
    }

    /* Tabs */
    .tabs { display:flex; align-items:center; gap:0; margin-bottom:28px; border-bottom:2px solid var(--line); }
    .tab { padding:11px 20px; border:none; background:none; font-size:14px; font-weight:700; color:var(--body); cursor:pointer; border-bottom:3px solid transparent; margin-bottom:-2px; border-radius:0; transition:color .15s, border-color .15s; display:flex; align-items:center; gap:8px; white-space:nowrap; }
    .tab:hover { color:var(--ink); }
    .tab.active { color:var(--blue); border-bottom-color:var(--blue); }
    .tab-count { padding:2px 8px; border-radius:999px; background:var(--soft); font-size:11px; font-weight:800; color:var(--body); }
    .tab-count.count-active { background:#dbeafe; color:#1269f3; }
    .tab-controls { margin-left:auto; margin-bottom:10px; display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
    .sort-select { display:flex; align-items:center; gap:6px; font-size:12.5px; font-weight:700; color:var(--body); white-space:nowrap; }
    .sort-select select { border:1px solid var(--line); border-radius:10px; padding:6px 10px; font-size:12.5px; font-weight:700; color:var(--ink); background:#fff; font-family:inherit; }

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
    .host-row { display:flex; align-items:center; gap:6px; margin-bottom:8px; }
    .host-av { display:block; width:20px; height:20px; font-size:10px; flex-shrink:0; }
    .host-name { font-size:12.5px; font-weight:700; color:var(--ink); }
    .host-verified { color:#0b5f4b; font-weight:800; font-size:12px; }
    .host-rating { font-size:12px; font-weight:700; color:#e5930a; }
    .host-review-count { font-size:11.5px; color:var(--body); }
    .members-row { display:flex; align-items:center; gap:10px; margin-bottom:5px; flex-wrap:wrap; }
    .member-avatars { display:flex; }
    .member-av { display:block; width:20px; height:20px; font-size:9.5px; border:2px solid #fff; border-radius:50%; margin-left:-6px; flex-shrink:0; }
    .member-av:first-child { margin-left:0; }
    .member-av-more { background:#e5e9f0 !important; color:var(--body) !important; font-size:8.5px; }
    .trip-metas { display:flex; flex-direction:column; gap:5px; }
    .tmeta { display:flex; align-items:center; gap:5px; font-size:12px; font-weight:600; color:var(--body); }

    /* Actions */
    .trip-actions { display:flex; align-items:center; gap:8px; flex-wrap:wrap; flex-shrink:0; }
    .trip-actions.actions-stack { flex-direction:column; align-items:stretch; min-width:150px; }
    .trip-actions.actions-stack .button { justify-content:center; }
    .action-row { display:flex; align-items:center; gap:6px; }
    .menu-wrap { position:relative; flex-shrink:0; }
    .menu-btn { width:36px; height:36px; border-radius:10px; border:1.5px solid var(--line); background:#fff; color:var(--body); font-size:16px; font-weight:800; cursor:pointer; flex-shrink:0; }
    .menu-btn:hover { background:#f4f7fb; }
    .menu-dropdown { position:absolute; top:calc(100% + 6px); right:0; background:#fff; border:1px solid var(--line); border-radius:12px; box-shadow:0 8px 24px rgba(0,0,0,.12); padding:4px; z-index:5; min-width:140px; }
    .menu-dropdown button { display:block; width:100%; text-align:left; padding:9px 10px; border:none; background:none; font-size:12.5px; font-weight:700; color:var(--ink); border-radius:8px; cursor:pointer; font-family:inherit; }
    .menu-dropdown button:hover { background:#f4f7fb; }
    .danger-outline { border:1.5px solid #f87171; background:transparent; color:#b24331; }
    .danger-outline:hover { background:#fff0ee; }
    .danger { background:#b24331; color:#fff; border-color:#b24331; }
    .danger:disabled { opacity:.6; cursor:not-allowed; }
    .reviewed-tag { font-size:12px; font-weight:700; color:#0b5f4b; white-space:nowrap; }

    /* Trip progress stepper */
    .trip-steps { list-style:none; margin:0; padding:0; display:grid; gap:10px; min-width:150px; }
    .trip-steps li { display:flex; align-items:flex-start; gap:8px; position:relative; }
    .step-dot { width:18px; height:18px; border-radius:50%; background:#eef1f6; color:transparent; font-size:11px; font-weight:800; display:flex; align-items:center; justify-content:center; flex-shrink:0; }
    .step-done .step-dot { background:#0b5f4b; color:#fff; }
    .step-current .step-dot { background:#1269f3; }
    .step-negative .step-dot { background:#b24331; }
    .step-text { display:flex; flex-direction:column; line-height:1.25; }
    .step-text strong { font-size:12px; font-weight:700; color:var(--ink); }
    .step-text span { font-size:11px; color:var(--body); }
    .step-current .step-text span { color:#1269f3; font-weight:700; }
    .step-negative .step-text strong { color:#b24331; }
    .step-pending .step-text strong { color:#94a3b8; }

    /* Hosting sub-tabs */
    .sub-tabs { display:flex; gap:6px; margin-bottom:18px; flex-wrap:wrap; }
    .sub-tab { padding:8px 16px; border-radius:999px; border:1px solid var(--line); background:#fff; font-size:12.5px; font-weight:700; color:var(--body); cursor:pointer; display:flex; align-items:center; gap:6px; }
    .sub-tab.active { background:var(--ink); color:#fff; border-color:var(--ink); }
    .sub-tab .tab-count { background:rgba(255,255,255,.25); color:inherit; }
    .sub-tab:not(.active) .tab-count { background:var(--soft); color:var(--blue); }

    /* Flat requests inbox cards (Hosting → Requests sub-tab) */
    .req-card { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; padding:14px 16px; background:#fff; border:1px solid var(--line); border-radius:16px; margin-bottom:12px; transition:box-shadow .2s, border-color .2s; }
    .req-card-highlighted, .hx-card-highlighted { border-color:#1269f3; box-shadow:0 0 0 3px rgba(18,105,243,.2); }
    .req-left { display:flex; align-items:flex-start; gap:10px; flex:1; min-width:0; }
    .req-text { display:flex; flex-direction:column; min-width:0; }
    .req-trip-label { font-size:10.5px; font-weight:800; color:#a07800; text-transform:uppercase; letter-spacing:.04em; }
    .req-text strong { font-size:13.5px; font-weight:800; color:var(--ink); margin-top:2px; }
    .req-text p { margin:4px 0 0; font-size:12.5px; color:var(--body); line-height:1.5; }
    .req-actions { display:flex; gap:8px; flex-shrink:0; }
    .req-badge { opacity:.85; }

    /* Overview sidebar card (Hosting / Completed / Saved) */
    .overview-card { display:flex; flex-direction:column; }
    .overview-row { display:flex; align-items:center; gap:12px; padding:10px 0; border-bottom:1px solid var(--line); }
    .overview-row:last-of-type { border-bottom:none; }
    .overview-row > div:last-child { display:flex; flex-direction:column; min-width:0; }
    .overview-row strong { font-size:18px; font-weight:900; color:var(--ink); line-height:1.15; }
    .overview-row span { font-size:11.5px; color:var(--body); font-weight:600; }
    .overview-icon { width:36px; height:36px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:16px; flex-shrink:0; }
    .oi-teal   { background:#e8faf4; }
    .oi-blue   { background:#eef4ff; }
    .oi-orange { background:#fff3e0; }
    .oi-green  { background:#e8faf4; }
    .oi-purple { background:#f3eeff; }
    .oi-red    { background:#fff0ee; }
    .overview-btn { margin-top:14px; }

    /* Toolbar: search + view toggle */
    .search-box { display:flex; align-items:center; gap:8px; padding:0 12px; height:38px; border:1px solid var(--line); border-radius:10px; background:#fff; }
    .search-box .search-icon { font-size:12px; opacity:.7; }
    .search-box input { border:none; outline:none; font-size:13px; font-family:inherit; width:150px; background:none; }
    .view-toggle { display:flex; border:1px solid var(--line); border-radius:10px; overflow:hidden; }
    .view-btn { width:36px; height:38px; border:none; background:#fff; color:var(--body); font-size:15px; cursor:pointer; border-left:1px solid var(--line); }
    .view-btn:first-child { border-left:none; }
    .view-btn.active { background:var(--soft); color:var(--blue); }

    .load-more-link { display:block; width:100%; text-align:center; background:none; border:none; padding:16px 0 0; font-size:13.5px; font-weight:700; color:var(--blue); cursor:pointer; font-family:inherit; }
    .load-more-link:hover { text-decoration:underline; }

    /* ── Hosting list cards (hx-) ── */
    .hx-list { gap:12px; }
    .hx-list.hx-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(420px,1fr)); gap:16px; }
    .hx-card { display:flex; gap:16px; background:#fff; border:1px solid var(--line); border-radius:18px; padding:16px; box-shadow:0 4px 20px rgba(20,69,128,.05); }
    .hx-thumb-wrap { position:relative; flex-shrink:0; width:120px; }
    .hx-thumb { width:120px; height:104px; border-radius:14px; object-fit:cover; display:block; }
    .hx-badge { position:absolute; top:8px; left:8px; padding:3px 9px; border-radius:999px; font-size:10px; font-weight:800; }
    .hxb-open     { background:#e8faf4; color:#0b5f4b; }
    .hxb-filling  { background:#fff3e0; color:#c2570a; }
    .hxb-full     { background:#e8f0ff; color:#1269f3; }
    .hxb-draft    { background:rgba(0,0,0,.55); color:#fff; }
    .hxb-cancelled{ background:#fff0ee; color:#b24331; }
    .hxb-awaiting_host, .hxb-pending_verification, .hxb-under_review { background:#fff8e1; color:#a07800; }
    .hxb-host_no_show { background:#fff0ee; color:#b24331; }
    .hxb-outcome_unknown, .hxb-expired { background:#f3f4f6; color:#6b7280; }
    .hx-main { flex:1; min-width:0; display:flex; flex-direction:column; gap:4px; }
    .hx-main h3 { margin:0; font-size:16px; }
    .hx-daterange { font-size:12px; color:var(--body); font-weight:600; }
    .hx-substatus { margin:4px 0 0; font-size:12.5px; font-weight:600; color:var(--body); }
    .hx-substatus-cancelled { color:#b24331; }
    .hx-progress-row { margin-top:4px; }
    .hx-progress-label { font-size:12px; font-weight:700; color:var(--ink); }
    .hx-progress-track { height:7px; border-radius:999px; background:var(--soft); overflow:hidden; margin-top:4px; }
    .hx-progress-fill { height:100%; background:#22c58b; border-radius:999px; }
    .hx-pending-row { display:flex; align-items:center; gap:10px; margin-top:6px; }
    .hx-pending-text { font-size:12px; font-weight:700; color:#a07800; }
    .hx-side { display:flex; flex-direction:column; align-items:flex-end; justify-content:space-between; gap:10px; flex-shrink:0; min-width:130px; }
    .hx-earnings { display:flex; flex-direction:column; align-items:flex-end; line-height:1.2; }
    .hx-earnings strong { font-size:17px; font-weight:900; color:var(--ink); }
    .hx-earnings span { font-size:10.5px; color:var(--body); font-weight:600; }
    .hx-actions { display:flex; flex-direction:column; gap:6px; width:100%; }
    .hx-actions .button { justify-content:center; }

    /* ── Completed grid cards (cx-) ── */
    .cx-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(240px,1fr)); gap:18px; }
    .cx-grid.cx-list-mode { grid-template-columns:1fr; }
    .cx-card { background:#fff; border:1px solid var(--line); border-radius:18px; overflow:hidden; box-shadow:0 4px 20px rgba(20,69,128,.05); display:flex; flex-direction:column; }
    .cx-list-mode .cx-card { flex-direction:row; }
    .cx-thumb-wrap { position:relative; }
    .cx-list-mode .cx-thumb-wrap { width:190px; flex-shrink:0; }
    .cx-thumb { width:100%; height:150px; object-fit:cover; display:block; }
    .cx-list-mode .cx-thumb { height:100%; }
    .cx-badge { position:absolute; top:10px; left:10px; padding:4px 10px; border-radius:999px; font-size:10.5px; font-weight:800; background:#f3eeff; color:#7c5cbf; }
    .cx-badge.cx-badge-host { background:#e8faf4; color:#0b5f4b; }
    .cx-body { padding:16px; display:flex; flex-direction:column; gap:4px; flex:1; min-width:0; }
    .cx-body h3 { margin:0; font-size:15px; }
    .cx-daterange { font-size:12px; color:var(--body); font-weight:600; }
    .cx-price { font-size:13px; font-weight:700; color:var(--ink); margin-top:2px; }
    .cx-rating-row { display:flex; align-items:center; gap:6px; margin-top:2px; }
    .cx-rating { font-size:12.5px; font-weight:700; color:#e5930a; }
    .cx-review-count { font-size:11.5px; color:var(--body); }
    .cx-actions { display:flex; gap:8px; margin-top:8px; }
    .cx-actions .button { flex:1; justify-content:center; }
    .cx-stars { display:flex; gap:3px; margin-top:6px; }
    .cx-star { font-size:16px; color:#d1d5db; }

    /* ── Saved list rows (sx-) ── */
    .sx-list { gap:12px; }
    .sx-list.sx-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(340px,1fr)); gap:16px; }
    .sx-card { display:flex; align-items:center; gap:16px; background:#fff; border:1px solid var(--line); border-radius:18px; padding:14px 18px; box-shadow:0 4px 20px rgba(20,69,128,.05); }
    .sx-link { display:flex; align-items:center; gap:16px; flex:1; min-width:0; text-decoration:none; color:inherit; }
    .sx-thumb-wrap { position:relative; flex-shrink:0; }
    .sx-thumb { width:80px; height:80px; border-radius:14px; object-fit:cover; display:block; }
    .sx-badge { position:absolute; top:-6px; left:-6px; padding:3px 9px; border-radius:999px; font-size:9.5px; font-weight:800; white-space:nowrap; }
    .sxb-new  { background:#e8f0ff; color:#1269f3; }
    .sxb-soon { background:#fff3e0; color:#c2570a; }
    .sxb-low  { background:#fff0ee; color:#b24331; }
    .sx-main { flex:1; min-width:0; display:flex; flex-direction:column; gap:4px; }
    .sx-main h3 { margin:0; font-size:15px; }
    .sx-daterange { font-size:12px; color:var(--body); font-weight:600; }
    .sx-side { display:flex; flex-direction:column; align-items:flex-end; gap:6px; flex-shrink:0; }
    .sx-price { font-size:13px; font-weight:700; color:var(--ink); }
    .sx-chip { padding:3px 10px; border-radius:999px; font-size:10.5px; font-weight:700; }
    .sx-chip-low { background:#fff3e0; color:#c2570a; }
    .sx-chip-soon { background:#e8f0ff; color:#1269f3; }
    .sx-icons { display:flex; align-items:center; gap:6px; margin-top:4px; }
    .sx-bookmark { width:32px; height:32px; border-radius:10px; border:1.5px solid var(--line); background:#fff; font-size:14px; cursor:pointer; }
    .sx-bookmark:hover { background:#f4f7fb; }

    /* Chips */
    .chips-row { display:flex; flex-wrap:wrap; gap:7px; align-items:center; margin-top:8px; }
    .vibe-chip { padding:4px 11px; border-radius:999px; font-size:11.5px; font-weight:700; background:#f0f3ff; color:#4456d4; }
    .seats-chip { padding:4px 11px; border-radius:999px; font-size:11.5px; font-weight:700; background:#f0fdf4; color:#15803d; }
    .seats-chip.seats-low { background:#fff3e0; color:#c2570a; }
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

    /* Status hint */
    .status-hint { display:flex; align-items:center; gap:6px; font-size:12px; color:var(--body); }
    .hint-icon { font-size:12px; }

    @keyframes spin { to { transform:rotate(360deg); } }
    .btn-spinner { display:inline-block; width:13px; height:13px; border:2px solid rgba(255,255,255,.35); border-top-color:#fff; border-radius:50%; animation:spin .6s linear infinite; vertical-align:middle; margin-right:5px; }

    @media (max-width:760px) {
      /* Tab buttons wrap onto their own line instead of horizontally scrolling — the
         search/filter/sort toolbar (.tab-controls) no longer shares that scroll strip, since
         mixing primary nav with secondary controls in one scrolling row pushed the toolbar
         off-screen. It now gets its own full-width row below the tabs instead. */
      .tabs { flex-wrap:wrap; border-bottom:none; position:relative; }
      .tabs::after { content:''; position:absolute; bottom:0; left:0; right:0; height:2px; background:var(--line); }
      .tab-controls { width:100%; margin-left:0; margin-top:10px; }
      .search-box { flex:1 1 100%; }
      .sort-select { flex:1 1 100%; justify-content:space-between; }
      .sort-select select { flex:1; min-width:0; }
      .view-toggle { flex:1 1 100%; justify-content:center; }
      .view-btn { flex:1; }
      .tab { margin-bottom:0; border-bottom:none; position:relative; }
      .tab.active::after { content:''; position:absolute; bottom:0; left:0; right:0; height:3px; background:var(--blue); border-radius:2px 2px 0 0; z-index:1; }
      .tab { padding:10px 14px; font-size:13px; }
      .trip-card { flex-direction:column; }
      .trip-img-col { width:100%; height:160px; }
      .trip-img { min-height:unset; height:160px; }
      .trip-body-top { flex-direction:column; }
      .trip-actions { flex-wrap:wrap; }
      .trip-actions .button { flex:1 1 auto; justify-content:center; }
      .trip-actions.actions-stack { flex-direction:row; min-width:0; }
      .trip-steps { grid-auto-flow:column; grid-template-columns:repeat(5, minmax(0,1fr)); gap:6px; min-width:0; overflow-x:auto; }
      .trip-steps li { flex-direction:column; align-items:center; text-align:center; }
      .trip-steps .step-text { align-items:center; }
      .trip-steps .step-text span { display:none; }
      .side-col { grid-template-columns:1fr; }
      .hx-list.hx-grid { grid-template-columns:1fr; }
      .hx-card { flex-wrap:wrap; }
      .hx-main { min-width:200px; }
      .hx-side { flex-direction:row-reverse; align-items:center; width:100%; justify-content:space-between; min-width:0; }
      .hx-actions { flex-direction:row; width:auto; }
      .cx-grid { grid-template-columns:repeat(auto-fill, minmax(160px,1fr)); }
      .cx-list-mode .cx-card { flex-direction:column; }
      .cx-list-mode .cx-thumb-wrap { width:100%; }
      .sx-card { flex-wrap:wrap; }
      .sx-side { flex-direction:row-reverse; align-items:center; width:100%; justify-content:space-between; }
      .search-box input { width:100%; }
      .host-stat-row { grid-template-columns:1fr 1fr; }
      .req-card { flex-direction:column; }
      .req-actions { width:100%; }
      .req-actions .button { flex:1; }
    }
  `]
})
export class MyTripsPageComponent {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly notifications = inject(NotificationService);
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
  readonly savedTrips = signal<SavedTrip[]>([]);
  readonly activeTab = signal<TabId>('upcoming');
  readonly confirmWithdrawId = signal<number | null>(null);
  readonly withdrawingId = signal<number | null>(null);
  readonly sortOrder = signal<'soonest' | 'latest'>('soonest');
  readonly openMenuId = signal<number | null>(null);
  readonly inviteCopied = signal(false);

  readonly hostingSorts = HOSTING_SORTS;
  readonly hostingSort = signal<HostingSort>('most_requests');
  readonly hostingSearch = signal('');
  readonly hostingView = signal<'list' | 'grid'>('list');
  readonly hostingVisibleCount = signal(4);
  readonly hostingSubTab = signal<HostingSubTab>('active');
  readonly highlightTripId = signal<number | null>(null);

  readonly completedSorts = COMPLETED_SORTS;
  readonly completedSort = signal<CompletedSort>('recent');
  readonly completedSearch = signal('');
  readonly completedView = signal<'list' | 'grid'>('grid');
  readonly completedVisibleCount = signal(8);

  readonly savedSorts = SAVED_SORTS;
  readonly savedSort = signal<SavedSort>('recent');
  readonly savedSearch = signal('');
  readonly savedView = signal<'list' | 'grid'>('list');
  readonly savedVisibleCount = signal(4);

  tabLabel(tab: TabId): string {
    const map: Record<TabId, string> = { upcoming: 'Upcoming', hosting: 'Hosting', completed: 'Completed', saved: 'Saved' };
    return map[tab];
  }

  onSearchChange(value: string): void {
    const tab = this.activeTab();
    if (tab === 'hosting') this.hostingSearch.set(value);
    else if (tab === 'completed') this.completedSearch.set(value);
    else if (tab === 'saved') this.savedSearch.set(value);
  }

  currentView(): 'list' | 'grid' {
    const tab = this.activeTab();
    if (tab === 'hosting') return this.hostingView();
    if (tab === 'completed') return this.completedView();
    return this.savedView();
  }

  setView(mode: 'list' | 'grid'): void {
    const tab = this.activeTab();
    if (tab === 'hosting') this.hostingView.set(mode);
    else if (tab === 'completed') this.completedView.set(mode);
    else if (tab === 'saved') this.savedView.set(mode);
  }

  toggleMenu(id: number): void {
    this.openMenuId.set(this.openMenuId() === id ? null : id);
  }

  shareTrip(tripId: number): void {
    navigator.clipboard?.writeText(`${location.origin}/trips/${tripId}`);
  }

  copyInviteLink(): void {
    navigator.clipboard?.writeText(`${location.origin}/auth`).then(() => {
      this.inviteCopied.set(true);
      setTimeout(() => this.inviteCopied.set(false), 2000);
    });
  }

  private sortByDeparture<T extends { departureDate: string }>(trips: T[]): T[] {
    const dir = this.sortOrder() === 'soonest' ? 1 : -1;
    return trips.sort((a, b) => dir * (new Date(a.departureDate).getTime() - new Date(b.departureDate).getTime()));
  }

  readonly requestedTrips = computed(() =>
    this.sortByDeparture(this.travelerTrips().filter(t => t.status !== 'completed' && t.status !== 'cancelled'))
  );

  readonly upcomingFilters = UPCOMING_FILTERS;
  readonly tripFilter = signal<UpcomingFilter>('all');

  readonly allUpcomingCandidates = computed(() =>
    this.sortByDeparture(this.travelerTrips().filter(t => t.status !== 'completed'))
  );

  readonly filteredUpcomingTrips = computed(() => {
    const filter = this.tripFilter();
    const trips = this.allUpcomingCandidates();
    if (filter === 'all') return trips;
    return trips.filter((t) => this.matchesUpcomingFilter(t, filter));
  });

  private matchesUpcomingFilter(t: TravelerTrip, filter: UpcomingFilter): boolean {
    if (t.status === 'cancelled' || ['rejected', 'withdrawn', 'removed'].includes(t.requestStatus)) {
      return filter === 'cancelled_removed';
    }
    switch (filter) {
      case 'needs_attention': return t.requestStatus === 'pending';
      case 'confirmed': return t.requestStatus === 'approved';
      case 'cancelled_removed': return false;
      default: return true;
    }
  }

  readonly activeHostingTrips = computed(() =>
    this.sortByDeparture(this.hostingTrips().filter(t => t.status !== 'completed' && t.status !== 'cancelled' && t.status !== 'draft'))
  );

  readonly hostingListTrips = computed(() =>
    this.sortByDeparture(this.hostingTrips().filter(t => t.status !== 'completed'))
  );

  readonly hostingFilters = HOSTING_FILTERS;
  readonly hostingFilter = signal<HostingFilter>('all');

  readonly filteredHostingTrips = computed(() => {
    const filter = this.hostingFilter();
    let trips = this.hostingListTrips();
    if (filter !== 'all') trips = trips.filter((t) => this.matchesHostingFilter(t, filter));
    const q = this.hostingSearch().trim().toLowerCase();
    if (q) trips = trips.filter((t) => this.matchesSearch(t, q));
    return this.sortHosting([...trips]);
  });

  readonly hostingSubTabTrips = computed(() => {
    const sub = this.hostingSubTab();
    if (sub === 'draft') return this.filteredHostingTrips().filter(t => t.status === 'draft');
    if (sub === 'completed') return this.sortByDeparture(this.hostingTrips().filter(t => t.status === 'completed'));
    return this.filteredHostingTrips().filter(t => t.status !== 'draft');
  });

  readonly visibleHostingTrips = computed(() => this.hostingSubTabTrips().slice(0, this.hostingVisibleCount()));

  readonly pendingRequestsInbox = computed((): { req: JoinRequest; tripId: number; tripTitle: string }[] => {
    const result: { req: JoinRequest; tripId: number; tripTitle: string }[] = [];
    for (const trip of this.hostingTrips()) {
      for (const req of (trip.requests ?? [])) {
        if (req.status === 'pending') result.push({ req, tripId: trip.id, tripTitle: trip.title });
      }
    }
    return result;
  });

  readonly hostingOpenSeats = computed(() =>
    this.activeHostingTrips().reduce((sum, t) => sum + Number(t.seatsLeft), 0)
  );

  readonly upcomingJoiningPreview = computed(() =>
    this.requestedTrips().filter(t => t.requestStatus === 'approved').slice(0, 3)
  );

  private matchesSearch(t: Trip, q: string): boolean {
    return t.title.toLowerCase().includes(q) || t.destination.toLowerCase().includes(q) || t.origin.toLowerCase().includes(q);
  }

  private sortHosting(trips: Trip[]): Trip[] {
    const sort = this.hostingSort();
    switch (sort) {
      case 'most_requests': return trips.sort((a, b) => this.pendingCount(b) - this.pendingCount(a));
      case 'most_earnings': return trips.sort((a, b) => this.earningsFor(b) - this.earningsFor(a));
      case 'latest': return trips.sort((a, b) => new Date(b.departureDate).getTime() - new Date(a.departureDate).getTime());
      default: return trips.sort((a, b) => new Date(a.departureDate).getTime() - new Date(b.departureDate).getTime());
    }
  }

  loadMoreHosting(): void {
    this.hostingVisibleCount.update((n) => n + 8);
  }

  private matchesHostingFilter(t: Trip, filter: HostingFilter): boolean {
    switch (filter) {
      case 'needs_action': return this.pendingCount(t) > 0;
      case 'filling_up': return t.status === 'open' && t.seatsLeft > 0;
      case 'fully_booked': return t.status === 'open' && t.seatsLeft <= 0;
      case 'draft': return t.status === 'draft';
      case 'starting_soon': return this.daysUntil(t.departureDate) !== null && this.daysUntil(t.departureDate)! <= 7;
      default: return true;
    }
  }

  readonly thisMonthCount = computed(() => {
    const now = new Date();
    return this.requestedTrips().filter(t => {
      const d = new Date(t.departureDate);
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    }).length;
  });

  readonly nextTrip = computed(() =>
    this.requestedTrips().find(t => t.requestStatus === 'approved') ?? this.requestedTrips()[0] ?? null
  );

  readonly hostingTotalSeats = computed(() =>
    this.activeHostingTrips().reduce((sum, t) => sum + Number(t.seatsTotal), 0)
  );

  confirmedSeats(t: Trip): number {
    return Math.max(0, Number(t.seatsTotal) - Number(t.seatsLeft));
  }

  readonly hostingConfirmedSeats = computed(() =>
    this.activeHostingTrips().reduce((sum, t) => sum + this.confirmedSeats(t), 0)
  );

  readonly hostingPendingRequests = computed(() =>
    this.activeHostingTrips().reduce((sum, t) => sum + this.pendingCount(t), 0)
  );

  readonly hostingEstEarnings = computed(() =>
    this.activeHostingTrips().reduce((sum, t) => sum + this.confirmedSeats(t) * Number(t.estimatedSplit), 0)
  );

  tripSteps(trip: TravelerTrip): TripStep[] {
    const now = new Date();
    const dep = new Date(`${trip.departureDate}T${trip.departureTime}`);
    const started = now >= dep;
    // "now past midnight of the end date" treated actual completion as a given — a day trip was
    // shown as completed for essentially its whole departure day, regardless of real status. Use
    // the same derived badge every other completion check on this trip relies on instead.
    const completed = effectiveTripBadge({ status: trip.status, seatsLeft: trip.seatsLeft, outcome: trip.outcome, verificationState: trip.verificationState }) === 'completed';
    const requestedStep: TripStep = { label: 'Requested', date: trip.requestedAt, state: 'done' };

    if (trip.requestStatus === 'pending') {
      return [
        requestedStep,
        { label: 'Approved', state: 'pending' },
        { label: 'Group chat', state: 'pending' },
        { label: 'Trip starts', date: trip.departureDate, state: 'pending' },
        { label: 'Trip completed', date: trip.endDate || trip.departureDate, state: 'pending' }
      ];
    }
    if (trip.requestStatus === 'approved') {
      return [
        requestedStep,
        { label: 'Approved', date: trip.respondedAt, state: 'done' },
        { label: 'Group chat', state: started ? 'done' : 'current' },
        { label: 'Trip starts', date: trip.departureDate, state: started ? 'done' : 'pending' },
        { label: 'Trip completed', date: trip.endDate || trip.departureDate, state: completed ? 'done' : 'pending' }
      ];
    }
    const negLabel = trip.requestStatus === 'rejected' ? 'Declined' : trip.requestStatus === 'withdrawn' ? 'Withdrawn' : 'Removed';
    return [
      requestedStep,
      { label: negLabel, date: trip.respondedAt, state: 'negative' },
      { label: 'Trip starts', date: trip.departureDate, state: 'pending' },
      { label: 'Trip completed', date: trip.endDate || trip.departureDate, state: 'pending' }
    ];
  }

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

  readonly completedFilters = COMPLETED_FILTERS;
  readonly completedFilter = signal<CompletedFilter>('all');

  readonly filteredCompletedTrips = computed(() => {
    const filter = this.completedFilter();
    let entries = this.completedTrips();
    if (filter !== 'all') entries = entries.filter((e) => this.matchesCompletedFilter(e, filter));
    const q = this.completedSearch().trim().toLowerCase();
    if (q) entries = entries.filter((e) => this.matchesSearch(e.trip, q));
    return this.sortCompleted([...entries]);
  });

  readonly visibleCompletedTrips = computed(() => this.filteredCompletedTrips().slice(0, this.completedVisibleCount()));

  private sortCompleted(entries: CompletedEntry[]): CompletedEntry[] {
    const sort = this.completedSort();
    switch (sort) {
      case 'oldest': return entries.sort((a, b) => new Date(a.trip.departureDate).getTime() - new Date(b.trip.departureDate).getTime());
      case 'rating': return entries.sort((a, b) => Number(b.trip.host.rating) - Number(a.trip.host.rating));
      default: return entries.sort((a, b) => new Date(b.trip.departureDate).getTime() - new Date(a.trip.departureDate).getTime());
    }
  }

  loadMoreCompleted(): void {
    this.completedVisibleCount.update((n) => n + 8);
  }

  readonly completedSummary = computed(() => {
    const entries = this.completedTrips();
    const hosted = entries.filter(e => e.role === 'host').length;
    const joined = entries.filter(e => e.role === 'traveler').length;
    const reviewed = entries.filter(e => e.role === 'traveler' && e.trip.hasReviewed).length;
    const ratings = entries.map(e => Number(e.trip.host.rating)).filter(r => r > 0);
    const avg = ratings.length > 0 ? ratings.reduce((s, r) => s + r, 0) / ratings.length : 0;
    return { hosted, joined, reviewed, avg };
  });

  private matchesCompletedFilter(e: CompletedEntry, filter: CompletedFilter): boolean {
    switch (filter) {
      case 'needs_review': return e.role === 'traveler' && !e.trip.hasReviewed;
      case 'hosted': return e.role === 'host';
      case 'joined': return e.role === 'traveler';
      default: return true;
    }
  }

  readonly savedFilters = SAVED_FILTERS;
  readonly savedFilter = signal<SavedFilter>('all');

  readonly filteredSavedTrips = computed(() => {
    const filter = this.savedFilter();
    let trips = this.savedTrips();
    if (filter !== 'all') trips = trips.filter((t) => this.matchesSavedFilter(t, filter));
    const q = this.savedSearch().trim().toLowerCase();
    if (q) trips = trips.filter((t) => this.matchesSearch(t, q));
    return this.sortSaved([...trips]);
  });

  readonly visibleSavedTrips = computed(() => this.filteredSavedTrips().slice(0, this.savedVisibleCount()));

  private sortSaved(trips: SavedTrip[]): SavedTrip[] {
    const sort = this.savedSort();
    switch (sort) {
      case 'starting_soon': return trips.sort((a, b) => (this.daysUntil(a.departureDate) ?? 9999) - (this.daysUntil(b.departureDate) ?? 9999));
      case 'price_low': return trips.sort((a, b) => Number(a.estimatedSplit) - Number(b.estimatedSplit));
      default: return trips.sort((a, b) => new Date(b.savedAt || b.departureDate).getTime() - new Date(a.savedAt || a.departureDate).getTime());
    }
  }

  loadMoreSaved(): void {
    this.savedVisibleCount.update((n) => n + 8);
  }

  readonly savedSummary = computed(() => {
    const trips = this.savedTrips();
    const fewSeats = trips.filter(t => t.seatsLeft > 0 && t.seatsLeft <= 2).length;
    const startingSoon = trips.filter(t => this.daysUntil(t.departureDate) !== null && this.daysUntil(t.departureDate)! <= 14).length;
    return { total: trips.length, fewSeats, startingSoon };
  });

  savedBadge(trip: SavedTrip): { kind: string; label: string } | null {
    if (trip.savedAt && (Date.now() - new Date(trip.savedAt).getTime()) < 3 * 86400000) return { kind: 'new', label: 'Newly Added' };
    const days = this.daysUntil(trip.departureDate);
    if (days !== null && days <= 14) return { kind: 'soon', label: 'Starting Soon' };
    if (trip.seatsLeft > 0 && trip.seatsLeft <= 2) return { kind: 'low', label: `${trip.seatsLeft} Seat${trip.seatsLeft !== 1 ? 's' : ''} Left` };
    return null;
  }

  private matchesSavedFilter(t: Trip, filter: SavedFilter): boolean {
    switch (filter) {
      case 'available': return t.status === 'open' && t.seatsLeft > 0;
      case 'sold_out': return (t.status === 'open' && t.seatsLeft <= 0) || t.status === 'sold_out';
      case 'unbookable': return ['closed', 'cancelled', 'in_progress', 'completed'].includes(t.status);
      default: return true;
    }
  }

  private scrolledToHighlight = false;

  constructor() {
    const params = this.route.snapshot.queryParamMap;
    const tab = params.get('tab');
    const sub = params.get('sub');
    const tripId = params.get('tripId');
    if (tab === 'hosting' || tab === 'upcoming' || tab === 'completed' || tab === 'saved') this.activeTab.set(tab);
    if (sub === 'active' || sub === 'requests' || sub === 'draft' || sub === 'completed') this.hostingSubTab.set(sub);
    if (tripId) this.highlightTripId.set(Number(tripId));

    forkJoin({
      traveler: this.api.getMyTrips().pipe(catchError(() => of([]))),
      hosting: this.api.getMyHostedTrips().pipe(catchError(() => of([]))),
      saved: this.api.getSavedTrips().pipe(catchError(() => of([])))
    }).subscribe({
      next: ({ traveler, hosting, saved }) => {
        this.travelerTrips.set(traveler as TravelerTrip[]);
        this.hostingTrips.set(hosting);
        this.savedTrips.set(saved as SavedTrip[]);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Failed to load your trips. Please try again.');
        this.loading.set(false);
      }
    });

    effect(() => {
      if (this.loading() || !this.highlightTripId() || this.scrolledToHighlight) return;
      this.scrolledToHighlight = true;
      setTimeout(() => {
        document.querySelector(`[data-trip-id="${this.highlightTripId()}"]`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 100);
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

  nextTripLabel(departureDate: string): string {
    const label = this.daysUntilLabel(departureDate);
    if (label) return label;
    const days = this.daysUntil(departureDate);
    if (days === null) return 'Trip in progress';
    return `Starts in ${days} day${days === 1 ? '' : 's'}`;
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

  approvedTravelerNames(trip: Trip): string[] {
    return (trip.requests ?? []).filter(r => r.status === 'approved').map(r => r.travelerName);
  }

  pendingTravelerNames(trip: Trip): string[] {
    return (trip.requests ?? []).filter(r => r.status === 'pending').map(r => r.travelerName);
  }

  seatsFilledPct(trip: Trip): number {
    const total = Number(trip.seatsTotal) || 1;
    return Math.max(0, Math.min(100, Math.round((this.confirmedSeats(trip) / total) * 100)));
  }

  earningsFor(trip: Trip): number {
    return this.confirmedSeats(trip) * Number(trip.estimatedSplit);
  }

  private static readonly EXCEPTION_BADGES = new Set([
    'awaiting_host', 'pending_verification', 'host_no_show', 'under_review', 'outcome_unknown', 'expired'
  ]);

  hostingBadgeKind(trip: Trip): string {
    const shared = effectiveTripBadge({ status: trip.status, seatsLeft: trip.seatsLeft, outcome: trip.outcome, verificationState: trip.verificationState });
    if (MyTripsPageComponent.EXCEPTION_BADGES.has(shared)) return shared;
    if (trip.status === 'draft') return 'draft';
    if (trip.status === 'cancelled') return 'cancelled';
    if (trip.seatsLeft <= 0) return 'full';
    if (trip.seatsLeft <= 2) return 'filling';
    return 'open';
  }

  hostingBadgeLabel(trip: Trip): string {
    const kind = this.hostingBadgeKind(trip);
    if (MyTripsPageComponent.EXCEPTION_BADGES.has(kind)) return sharedTripStatusLabel(kind);
    switch (kind) {
      case 'draft': return 'Draft';
      case 'cancelled': return 'Cancelled';
      case 'full': return 'Fully Booked';
      case 'filling': return 'Filling Fast';
      default: return 'Open';
    }
  }

  // status === 'completed' is also the interim value the no-show/verification pipeline sets
  // before a final verdict — this tells the Completed tab whether a trip is genuinely done vs.
  // still pending verification / resolved as no-show / disputed / unresolved.
  completedExceptionKind(trip: Trip): string | null {
    const kind = this.hostingBadgeKind(trip);
    return MyTripsPageComponent.EXCEPTION_BADGES.has(kind) ? kind : null;
  }

  publishTrip(tripId: number): void {
    this.api.updateTripStatus(tripId, 'open').subscribe(() => {
      this.hostingTrips.update(list => list.map(t => t.id === tripId ? { ...t, status: 'open' } : t));
    });
  }

  respondToRequest(requestId: number, tripId: number, status: 'approved' | 'rejected'): void {
    this.api.updateRequestStatus(requestId, status).subscribe({
      next: () => {
        this.hostingTrips.update(list => list.map(t => t.id === tripId
          ? { ...t, requests: (t.requests ?? []).map(r => r.id === requestId ? { ...r, status } : r) }
          : t));
      },
      error: () => this.error.set('Failed to update request.')
    });
  }

  setTripStatus(tripId: number, status: string): void {
    this.api.updateTripStatus(tripId, status).subscribe({
      next: () => {
        this.hostingTrips.update(list => list.map(t => t.id === tripId ? { ...t, status } : t));
        const body = STATUS_FLASH[status];
        if (body) this.notifications.showToast({ title: 'Trip updated', body });
      },
      error: () => this.error.set('Failed to update trip status.')
    });
  }

  goToHostingRequests(): void {
    this.activeTab.set('hosting');
    this.hostingSubTab.set('requests');
  }

  formatTime(time: string): string {
    if (!time) return '';
    const [h, m] = time.split(':').map(Number);
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 || 12;
    return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
  }

  formatMoney(n: number): string {
    return Number(n).toLocaleString('en-IN');
  }

  dateRange(trip: { departureDate: string; endDate?: string | null }): string {
    if (!trip.endDate) return this.datePipeShort(trip.departureDate);
    return `${this.datePipeShort(trip.departureDate)} – ${this.datePipeShort(trip.endDate)}`;
  }

  private datePipeShort(d: string): string {
    return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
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
    if (trip.customImageUrl) return `${mediaBaseUrl}${trip.customImageUrl}`;
    return travelPhoto(trip.destination, trip.title ?? '', trip.category);
  }

  hostAvatarColor(name: string): string {
    return avatarColor(name);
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
    if (status === 'completed') return 'Completed';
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
