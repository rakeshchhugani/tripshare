import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Trip } from '../models';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';

const AVATAR_COLORS = ['#1269f3', '#0b5f4b', '#b0388a', '#e56c0a', '#7c3aed', '#047857'];

function avatarColor(name: string): string {
  return AVATAR_COLORS[name.charCodeAt(0) % AVATAR_COLORS.length];
}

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

type TabId = 'upcoming' | 'hosting' | 'completed' | 'saved';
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
  { value: 'all', label: 'All Hosted Trips' },
  { value: 'needs_action', label: 'Needs Action' },
  { value: 'filling_up', label: 'Filling Up' },
  { value: 'fully_booked', label: 'Fully Booked' },
  { value: 'draft', label: 'Draft' },
  { value: 'starting_soon', label: 'Starting Soon' }
];

type CompletedFilter = 'all' | 'needs_review' | 'hosted' | 'joined';

const COMPLETED_FILTERS: { value: CompletedFilter; label: string }[] = [
  { value: 'all', label: 'All Completed' },
  { value: 'needs_review', label: 'Needs Review' },
  { value: 'hosted', label: 'Hosted' },
  { value: 'joined', label: 'Joined' }
];

type SavedFilter = 'all' | 'available' | 'sold_out' | 'unbookable';

const SAVED_FILTERS: { value: SavedFilter; label: string }[] = [
  { value: 'all', label: 'All Saved' },
  { value: 'available', label: 'Still Available' },
  { value: 'sold_out', label: 'Sold Out' },
  { value: 'unbookable', label: 'No Longer Bookable' }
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
  travelerNames?: string[];
}

interface CompletedEntry {
  trip: Trip & { hasReviewed?: boolean };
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
  imports: [CommonModule, RouterLink, FormsModule],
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
            <label class="sort-select" *ngIf="activeTab() === 'upcoming' || activeTab() === 'hosting'">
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
              Filter:
              <select [ngModel]="hostingFilter()" (ngModelChange)="hostingFilter.set($event)">
                <option *ngFor="let f of hostingFilters" [value]="f.value">{{ f.label }}</option>
              </select>
            </label>
            <label class="sort-select" *ngIf="activeTab() === 'completed'">
              Filter:
              <select [ngModel]="completedFilter()" (ngModelChange)="completedFilter.set($event)">
                <option *ngFor="let f of completedFilters" [value]="f.value">{{ f.label }}</option>
              </select>
            </label>
            <label class="sort-select" *ngIf="activeTab() === 'saved'">
              Filter:
              <select [ngModel]="savedFilter()" (ngModelChange)="savedFilter.set($event)">
                <option *ngFor="let f of savedFilters" [value]="f.value">{{ f.label }}</option>
              </select>
            </label>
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
                      <span class="host-av" [style.background]="hostAvatarColor(trip.host.name)">{{ trip.host.name[0] }}</span>
                      <span class="host-name">{{ trip.host.name }}</span>
                      <span class="host-verified" *ngIf="trip.host.verified">✓</span>
                      <span class="host-rating">★ {{ trip.host.rating }}</span>
                      <span class="host-review-count" *ngIf="trip.host.reviewCount">({{ trip.host.reviewCount }} review{{ trip.host.reviewCount !== 1 ? 's' : '' }})</span>
                    </div>
                    <div class="members-row" *ngIf="trip.memberCount">
                      <span class="tmeta" [innerHTML]="peopleSvg + ' ' + trip.memberCount + ' Member' + (trip.memberCount !== 1 ? 's' : '')"></span>
                      <span class="member-avatars">
                        <span class="member-av" [style.background]="hostAvatarColor(trip.host.name)">{{ trip.host.name[0] }}</span>
                        <span class="member-av" *ngFor="let n of (trip.travelerNames || []).slice(0, 3)" [style.background]="hostAvatarColor(n)">{{ n[0] }}</span>
                        <span class="member-av member-av-more" *ngIf="(trip.travelerNames || []).length > 3">+{{ (trip.travelerNames || []).length - 3 }}</span>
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
          <div class="empty-state" *ngIf="activeHostingTrips().length === 0 && cancelledHostingTrips().length === 0">
            <div class="empty-icon">🏕️</div>
            <h2>No active trips</h2>
            <p>You're not hosting any active trips right now.</p>
            <a class="button primary" routerLink="/trips/new">Create a trip</a>
          </div>

          <div class="hosting-stats" *ngIf="activeHostingTrips().length > 0">
            <div class="hstat"><div class="hstat-icon hi-blue">🎒</div><div><strong>{{ activeHostingTrips().length }}</strong><span>Trips hosting</span></div></div>
            <div class="hstat"><div class="hstat-icon hi-green">✅</div><div><strong>{{ hostingConfirmedSeats() }}/{{ hostingTotalSeats() }}</strong><span>Confirmed</span></div></div>
            <div class="hstat"><div class="hstat-icon hi-orange">⏰</div><div><strong>{{ hostingPendingRequests() }}</strong><span>Pending requests</span></div></div>
            <div class="hstat"><div class="hstat-icon hi-gold">💰</div><div><strong>₹{{ hostingEstEarnings() | number }}</strong><span>Est. earnings</span></div></div>
          </div>

          <div class="empty-state" *ngIf="activeHostingTrips().length > 0 && filteredHostingTrips().length === 0">
            <div class="empty-icon">🔍</div>
            <h2>No trips match this filter</h2>
            <p>Try a different filter to see more of your hosted trips.</p>
            <button type="button" class="button primary" (click)="hostingFilter.set('all')">Clear filter</button>
          </div>

          <div class="trip-list host-list" *ngIf="filteredHostingTrips().length > 0">
            <article class="host-card" *ngFor="let trip of filteredHostingTrips()">
              <img class="host-thumb" [src]="tripImage(trip)" [alt]="trip.title" />
              <div class="host-main">
                <h3>{{ trip.title }}</h3>
                <span class="host-daterange">{{ dateRange(trip) }}</span>
                <div class="host-mid-row">
                  <span class="status-chip" [class]="'sc-' + trip.status">{{ tripStatusLabel(trip.status, trip.seatsLeft) }}</span>
                  <span class="seats-text">{{ confirmedSeats(trip) }}/{{ trip.seatsTotal }} Seats</span>
                </div>
                <div class="member-avatars" *ngIf="approvedTravelerNames(trip).length > 0">
                  <span class="member-av" *ngFor="let n of approvedTravelerNames(trip).slice(0, 3)" [style.background]="hostAvatarColor(n)">{{ n[0] }}</span>
                  <span class="member-av member-av-more" *ngIf="approvedTravelerNames(trip).length > 3">+{{ approvedTravelerNames(trip).length - 3 }}</span>
                </div>
              </div>
              <div class="host-side">
                <div class="pending-stat" [class.pending-stat-zero]="pendingCount(trip) === 0">
                  <span class="star-icon" *ngIf="pendingCount(trip) > 0">⭐</span>
                  <strong>{{ pendingCount(trip) }}</strong>
                  <span>Pending Request{{ pendingCount(trip) !== 1 ? 's' : '' }}</span>
                </div>
                <div class="host-actions">
                  <ng-container *ngIf="trip.status === 'draft'; else normalHostActions">
                    <button type="button" class="button primary small" style="flex:1" (click)="publishTrip(trip.id)">Publish</button>
                    <button type="button" class="menu-btn" title="More options" routerLink="/host/dashboard">⋮</button>
                  </ng-container>
                  <ng-template #normalHostActions>
                    <a class="button outline small" style="flex:1" routerLink="/host/dashboard">Manage</a>
                    <a class="button primary small" style="flex:1" [routerLink]="['/trips', trip.id, 'chat']">💬 Chat</a>
                  </ng-template>
                </div>
              </div>
            </article>
          </div>

          <a class="view-all-link" *ngIf="filteredHostingTrips().length > 0" routerLink="/host/dashboard">View all hosting trips →</a>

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

          <div class="empty-state" *ngIf="completedTrips().length > 0 && filteredCompletedTrips().length === 0">
            <div class="empty-icon">🔍</div>
            <h2>No trips match this filter</h2>
            <p>Try a different filter to see more of your completed trips.</p>
            <button type="button" class="button primary" (click)="completedFilter.set('all')">Clear filter</button>
          </div>

          <div class="trip-list" *ngIf="filteredCompletedTrips().length > 0">
            <article class="trip-card card-completed" *ngFor="let entry of filteredCompletedTrips()">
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
                      <span class="tmeta" [innerHTML]="moneySvg + ' ₹' + formatMoney(entry.trip.estimatedSplit) + ' / person'"></span>
                    </div>
                    <div class="chips-row">
                      <span class="vibe-chip">{{ entry.trip.vibe }}</span>
                      <span *ngIf="entry.trip.category" class="cat-chip cat-{{ entry.trip.category }}">{{ categoryLabel(entry.trip.category) }}</span>
                      <span [class]="tripBadgeClass(entry.trip.endDate, entry.trip.tripType)">{{ tripBadge(entry.trip.departureDate, entry.trip.endDate, entry.trip.tripType) }}</span>
                    </div>
                  </div>
                  <div class="trip-actions actions-stack">
                    <a *ngIf="entry.role === 'traveler' && !entry.trip.hasReviewed" class="button primary small" [routerLink]="['/trips', entry.trip.id]">Leave review</a>
                    <a class="button secondary small" [routerLink]="['/trips', entry.trip.id]">View trip</a>
                    <span *ngIf="entry.role === 'traveler' && entry.trip.hasReviewed" class="reviewed-tag">✓ Reviewed</span>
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

          <div class="empty-state" *ngIf="savedTrips().length > 0 && filteredSavedTrips().length === 0">
            <div class="empty-icon">🔍</div>
            <h2>No trips match this filter</h2>
            <p>Try a different filter to see more of your saved trips.</p>
            <button type="button" class="button primary" (click)="savedFilter.set('all')">Clear filter</button>
          </div>

          <div class="trip-list" *ngIf="filteredSavedTrips().length > 0">
            <article class="trip-card card-saved" *ngFor="let trip of filteredSavedTrips()">
              <div class="trip-img-col">
                <img class="trip-img" [src]="tripImage(trip)" [alt]="trip.title"/>
                <span class="tc-status status-{{ trip.status }}">{{ tripStatusLabel(trip.status, trip.seatsLeft) }}</span>
              </div>
              <div class="trip-body">
                <div class="trip-body-top">
                  <div class="trip-info">
                    <p class="trip-route" [innerHTML]="pinSvg + ' ' + trip.origin + ' → ' + trip.destination"></p>
                    <h3>{{ trip.title }}</h3>
                    <div class="host-row">
                      <span class="host-av" [style.background]="hostAvatarColor(trip.host.name)">{{ trip.host.name[0] }}</span>
                      <span class="host-name">Hosted by {{ trip.host.name }}</span>
                      <span class="host-rating">★ {{ trip.host.rating }}</span>
                    </div>
                    <div class="trip-metas">
                      <span class="tmeta" [innerHTML]="calSvg + ' ' + (trip.departureDate | date:'EEE, MMM d, y')"></span>
                      <span class="tmeta" [innerHTML]="moneySvg + ' ₹' + formatMoney(trip.estimatedSplit) + ' / person'"></span>
                    </div>
                    <div class="chips-row">
                      <span class="vibe-chip">{{ trip.vibe }}</span>
                      <span *ngIf="trip.category" class="cat-chip cat-{{ trip.category }}">{{ categoryLabel(trip.category) }}</span>
                      <span [class]="tripBadgeClass(trip.endDate, trip.tripType)">{{ tripBadge(trip.departureDate, trip.endDate, trip.tripType) }}</span>
                      <span class="seats-chip" [class.seats-low]="trip.seatsLeft <= 2">{{ trip.seatsLeft }} seat{{ trip.seatsLeft !== 1 ? 's' : '' }} left</span>
                      <span *ngIf="daysUntil(trip.departureDate) !== null" class="days-chip" [class.days-soon]="daysUntil(trip.departureDate)! <= 3">
                        {{ daysUntilLabel(trip.departureDate) }}
                      </span>
                    </div>
                  </div>
                  <div class="trip-actions actions-stack">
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
    .host-av { width:20px; height:20px; border-radius:50%; color:#fff; font-size:10px; font-weight:800; display:flex; align-items:center; justify-content:center; text-transform:uppercase; flex-shrink:0; }
    .host-name { font-size:12.5px; font-weight:700; color:var(--ink); }
    .host-verified { color:#0b5f4b; font-weight:800; font-size:12px; }
    .host-rating { font-size:12px; font-weight:700; color:#e5930a; }
    .host-review-count { font-size:11.5px; color:var(--body); }
    .members-row { display:flex; align-items:center; gap:10px; margin-bottom:5px; flex-wrap:wrap; }
    .member-avatars { display:flex; }
    .member-av { width:20px; height:20px; border-radius:50%; color:#fff; font-size:9.5px; font-weight:800; display:flex; align-items:center; justify-content:center; text-transform:uppercase; border:2px solid #fff; margin-left:-6px; flex-shrink:0; }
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

    /* Hosting stats */
    .hosting-stats { display:flex; gap:0; background:#fff; border:1px solid var(--line); border-radius:16px; padding:16px 20px; margin:0 0 16px; max-width:900px; flex-wrap:wrap; }
    .hstat { display:flex; align-items:center; gap:10px; padding:0 20px; border-right:1px solid var(--line); }
    .hstat:last-child { border-right:none; }
    .hstat:first-child { padding-left:0; }
    .hstat strong { font-size:20px; font-weight:900; color:var(--ink); display:block; }
    .hstat span { font-size:11px; color:var(--body); font-weight:600; }
    .hstat-icon { width:34px; height:34px; border-radius:12px; display:flex; align-items:center; justify-content:center; font-size:16px; flex-shrink:0; }
    .hi-blue { background:#e8faf4; }
    .hi-green { background:#e8faf4; }
    .hi-orange { background:#fff3e0; }
    .hi-gold { background:#e8faf4; }

    /* Compact hosting cards */
    .host-list { gap:12px; max-width:900px; }
    .host-card { display:flex; align-items:center; gap:16px; background:#fff; border:1px solid var(--line); border-radius:16px; padding:14px 18px; }
    .host-thumb { width:64px; height:64px; border-radius:12px; object-fit:cover; flex-shrink:0; }
    .host-main { flex:1; min-width:0; display:flex; flex-direction:column; gap:5px; }
    .host-main h3 { margin:0; font-size:15px; }
    .host-daterange { font-size:12px; color:var(--body); font-weight:600; }
    .host-mid-row { display:flex; align-items:center; gap:10px; }
    .status-chip { padding:3px 10px; border-radius:999px; font-size:11px; font-weight:800; }
    .sc-open, .sc-in_progress { background:#e8faf4; color:#0b5f4b; }
    .sc-draft { background:#fff3e0; color:#a15c00; }
    .sc-closed, .sc-sold_out { background:#f3f7fc; color:var(--body); }
    .seats-text { font-size:12px; color:var(--body); font-weight:600; }
    .host-side { display:flex; flex-direction:column; align-items:flex-end; gap:8px; flex-shrink:0; }
    .pending-stat { display:flex; flex-direction:column; align-items:flex-end; line-height:1.2; }
    .pending-stat strong { font-size:16px; font-weight:900; color:var(--ink); }
    .pending-stat span { font-size:10.5px; color:var(--body); font-weight:600; white-space:nowrap; }
    .pending-stat-zero strong, .pending-stat-zero span { color:#c3c9d4; }
    .star-icon { font-size:12px; }
    .host-actions { display:flex; gap:6px; }
    .host-actions .button { min-width:80px; }
    .view-all-link { display:block; text-align:center; max-width:900px; margin:16px 0 0; font-size:13.5px; font-weight:700; color:var(--blue); text-decoration:none; }
    .view-all-link:hover { text-decoration:underline; }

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
      .trip-actions.actions-stack { flex-direction:row; min-width:0; }
      .trip-steps { grid-auto-flow:column; grid-template-columns:repeat(5, minmax(0,1fr)); gap:6px; min-width:0; overflow-x:auto; }
      .trip-steps li { flex-direction:column; align-items:center; text-align:center; }
      .trip-steps .step-text { align-items:center; }
      .trip-steps .step-text span { display:none; }
      .host-card { flex-wrap:wrap; }
      .host-main { min-width:200px; }
      .host-side { flex-direction:row-reverse; align-items:center; width:100%; justify-content:space-between; }
      .host-actions { flex:1; }
      .pending-stat { align-items:flex-start; }
      .side-col { grid-template-columns:1fr; }
      .hosting-stats { gap:12px; }
      .hstat { padding:0 12px; }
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
  readonly activeTab = signal<TabId>('upcoming');
  readonly confirmWithdrawId = signal<number | null>(null);
  readonly withdrawingId = signal<number | null>(null);
  readonly sortOrder = signal<'soonest' | 'latest'>('soonest');
  readonly openMenuId = signal<number | null>(null);
  readonly inviteCopied = signal(false);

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
    this.sortByDeparture(this.hostingTrips().filter(t => t.status !== 'completed' && t.status !== 'cancelled'))
  );

  readonly hostingFilters = HOSTING_FILTERS;
  readonly hostingFilter = signal<HostingFilter>('all');

  readonly filteredHostingTrips = computed(() => {
    const filter = this.hostingFilter();
    const trips = this.activeHostingTrips();
    if (filter === 'all') return trips;
    return trips.filter((t) => this.matchesHostingFilter(t, filter));
  });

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
    const dep = new Date(trip.departureDate);
    const end = trip.endDate ? new Date(trip.endDate) : dep;
    const started = now >= dep;
    const completed = trip.status === 'completed' || now > end;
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

  readonly completedFilters = COMPLETED_FILTERS;
  readonly completedFilter = signal<CompletedFilter>('all');

  readonly filteredCompletedTrips = computed(() => {
    const filter = this.completedFilter();
    const entries = this.completedTrips();
    if (filter === 'all') return entries;
    return entries.filter((e) => this.matchesCompletedFilter(e, filter));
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
    const trips = this.savedTrips();
    if (filter === 'all') return trips;
    return trips.filter((t) => this.matchesSavedFilter(t, filter));
  });

  private matchesSavedFilter(t: Trip, filter: SavedFilter): boolean {
    switch (filter) {
      case 'available': return t.status === 'open' && t.seatsLeft > 0;
      case 'sold_out': return (t.status === 'open' && t.seatsLeft <= 0) || t.status === 'sold_out';
      case 'unbookable': return ['closed', 'cancelled', 'in_progress', 'completed'].includes(t.status);
      default: return true;
    }
  }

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

  publishTrip(tripId: number): void {
    this.api.updateTripStatus(tripId, 'open').subscribe(() => {
      this.hostingTrips.update(list => list.map(t => t.id === tripId ? { ...t, status: 'open' } : t));
    });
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
