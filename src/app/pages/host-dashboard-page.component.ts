import { CommonModule } from '@angular/common';
import { Component, inject, signal, effect, OnDestroy } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { HostDashboard, JoinRequest } from '../models';
import { ApiService, mediaBaseUrl } from '../services/api.service';
import { AvatarComponent } from '../components/avatar.component';
import { AuthService } from '../services/auth.service';
import { ReadableTimePipe } from '../pipes/readable-time.pipe';
import { DicebearPipe } from '../pipes/dicebear.pipe';
import { effectiveTripBadge, tripStatusLabel } from '../utils/trip-status.util';

const AVATAR_COLORS = ['#1269f3','#0b5f4b','#b0388a','#e56c0a','#7c3aed','#047857'];

function getTripImage(trip: { destination: string; title?: string }): string {
  const t = `${trip.destination} ${trip.title ?? ''}`.toLowerCase();
  if (/goa|beach|coastal|alibaug|gokarna/.test(t))
    return 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=600&q=80';
  if (/manali|spiti|kullu|kasol|kufri/.test(t))
    return 'https://images.unsplash.com/photo-1598091383021-15ddea10925d?auto=format&fit=crop&w=600&q=80';
  if (/leh|ladakh/.test(t))
    return 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=600&q=80';
  if (/rishikesh|haridwar|uttarakhand|camp/.test(t))
    return 'https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&w=600&q=80';
  if (/coorg|ooty|munnar|kerala|wayanad/.test(t))
    return 'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&w=600&q=80';
  if (/rajasthan|jaipur|jaisalmer|desert/.test(t))
    return 'https://images.unsplash.com/photo-1524492412937-b28074a5d7da?auto=format&fit=crop&w=600&q=80';
  if (/delhi|agra|taj/.test(t))
    return 'https://images.unsplash.com/photo-1587474260584-136574528ed5?auto=format&fit=crop&w=600&q=80';
  return 'https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=600&q=80';
}

function avatarColor(name: string): string {
  return AVATAR_COLORS[name.charCodeAt(0) % AVATAR_COLORS.length];
}

const STATUS_LABELS: Record<string, string> = {
  open: 'Open', sold_out: 'Sold out', in_progress: 'In progress',
  completed: 'Completed', closed: 'Closed', cancelled: 'Cancelled', draft: 'Draft'
};

const STATUS_FLASH: Record<string, { icon: string; text: string; type: 'success' | 'info' | 'warn' }> = {
  in_progress: { icon: '🚗', text: 'Trip started — have a great journey!',                type: 'info'    },
  completed:   { icon: '✅', text: 'Trip marked as completed.',                            type: 'success' },
  cancelled:   { icon: '❌', text: 'Trip has been cancelled.',                             type: 'warn'    },
  closed:      { icon: '🔒', text: 'Trip closed — no new join requests will be accepted.', type: 'info'   },
  open:        { icon: '🟢', text: 'Trip reopened and accepting join requests.',           type: 'success' },
};

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink, ReadableTimePipe, DicebearPipe, AvatarComponent],
  template: `
    <!-- ── LOADING ── -->
    <div class="container dash-section" *ngIf="loading()">
      <div class="sk shimmer sk-header"></div>
      <div class="sk shimmer sk-card" *ngFor="let i of [1,2]"></div>
    </div>

    <!-- ── ERROR ── -->
    <div class="container dash-section" *ngIf="!loading() && error()">
      <div class="empty-box">
        <div class="empty-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="40" height="40"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
        </div>
        <h2>Something went wrong</h2>
        <p>{{ error() }}</p>
        <button class="button primary" (click)="load()">Try again</button>
      </div>
    </div>

    <!-- ── DASHBOARD ── -->
    <div class="container dash-section" *ngIf="!loading() && !error() && dashboard() as dash">

      <!-- ── HEADER CARD ── -->
      <div class="dash-header">
        <div class="dh-left">
          <img class="host-av" [src]="avatarSrc(dash.host?.name || 'Host', dash.host?.avatarUrl)" [alt]="dash.host?.name || 'Host'" />
          <div class="host-info">
            <span class="dh-eyebrow">Host dashboard</span>
            <h1 class="dh-name">{{ dash.host?.name }}</h1>
            <div class="host-meta">
              <span class="verified-pill" *ngIf="dash.host?.verified">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="11" height="11"><polyline points="20 6 9 17 4 12"/></svg>
                Verified Host
              </span>
              <span class="meta-dot" *ngIf="dash.host?.verified && dash.host?.city">·</span>
              <span class="meta-text" *ngIf="dash.host?.city">{{ dash.host?.city }}</span>
              <span class="meta-dot" *ngIf="dash.host?.rating">·</span>
              <span class="meta-rating" *ngIf="dash.host?.rating">
                <svg viewBox="0 0 24 24" fill="#fcd34d" width="11" height="11"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                {{ dash.host?.rating | number:'1.1-1' }}
              </span>
            </div>
          </div>
        </div>
        <div class="dh-stats">
          <div class="dh-stat">
            <span class="ds-ic ic-blue">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/></svg>
            </span>
            <div>
              <strong>{{ dash.stats.tripsHosted }}</strong>
              <span>Trips hosted</span>
            </div>
          </div>
          <div class="dh-div"></div>
          <div class="dh-stat">
            <span class="ds-ic ic-amber">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
            </span>
            <div>
              <strong>{{ dash.stats.pendingRequests }}</strong>
              <span>Pending</span>
            </div>
          </div>
          <div class="dh-div"></div>
          <div class="dh-stat">
            <span class="ds-ic ic-green">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>
            </span>
            <div>
              <strong>{{ dash.stats.seatsLeft }}</strong>
              <span>Open seats</span>
            </div>
          </div>
        </div>
      </div>

      <!-- ── NEEDS ATTENTION ── -->
      <div class="attn-section" *ngIf="pendingAll(dash.trips).length > 0">
        <div class="attn-hd">
          <div class="attn-hd-left">
            <span class="attn-icon-wrap">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="16" height="16"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
            </span>
            <h2>Needs attention</h2>
            <span class="attn-badge">{{ pendingAll(dash.trips).length }} pending</span>
          </div>
        </div>
        <div class="attn-cards">
          <div class="attn-card" [class.attn-card-highlighted]="highlightTripId() === item.tripId" [attr.data-trip-id]="item.tripId" *ngFor="let item of pendingAll(dash.trips)">
            <div class="attn-trip-label">
              <svg viewBox="0 0 24 24" fill="currentColor" width="10" height="10" style="color:#92400e;flex-shrink:0"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/></svg>
              {{ item.tripTitle }}
            </div>
            <div class="attn-body">
              <app-avatar class="req-av" [name]="item.req.travelerName" [url]="item.req.travelerAvatarUrl" [size]="36"></app-avatar>
              <div class="attn-text">
                <strong>{{ item.req.travelerName }}</strong>
                <p>{{ item.req.intro }}</p>
              </div>
            </div>
            <div class="attn-actions">
              <button class="button primary small" (click)="updateRequest(item.req.id, 'approved')">Approve</button>
              <button class="button secondary small" (click)="updateRequest(item.req.id, 'rejected')">Reject</button>
            </div>
          </div>
        </div>
      </div>

      <!-- ── DRAFTS ── -->
      <div class="list-section" *ngIf="drafts(dash.trips).length > 0">
        <div class="list-hd">
          <div class="list-hd-left">
            <h2>Drafts</h2>
            <span class="count-badge">{{ drafts(dash.trips).length }}</span>
          </div>
        </div>
        <article class="trip-card draft-card" *ngFor="let trip of drafts(dash.trips)">
          <div class="trip-img-col">
            <img class="trip-img" [src]="tripImg(trip)" [alt]="trip.title"/>
            <span class="tc-status status-draft">Draft</span>
          </div>
          <div class="trip-body">
            <h3>{{ trip.title }}</h3>
            <p class="trip-route">
              <svg viewBox="0 0 24 24" fill="currentColor" width="12" height="12" style="color:#e11d48;flex-shrink:0"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/></svg>
              {{ trip.origin }} → {{ trip.destination }}
            </p>
            <div class="trip-actions">
              <a class="button outline small" [routerLink]="['/trips', trip.id, 'edit']">Edit</a>
              <button class="button primary small" (click)="setTripStatus(trip.id, 'open')">Publish</button>
              <button class="btn-danger-link" (click)="setTripStatus(trip.id, 'cancelled')">Discard</button>
            </div>
          </div>
        </article>
      </div>

      <!-- ── ACTIVE TRIPS ── -->
      <div class="list-section">
        <div class="list-hd">
          <div class="list-hd-left">
            <h2>Active trips</h2>
            <span class="count-badge">{{ activePublished(dash.trips).length }}</span>
          </div>
          <a routerLink="/host/create" class="button primary small new-trip-btn">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="14" height="14"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            New trip
          </a>
        </div>

        <div class="empty-trips" *ngIf="activePublished(dash.trips).length === 0">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="36" height="36" style="color:var(--body)"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
          <p>No active trips yet.</p>
          <a routerLink="/host/create" class="button primary small">Create your first trip</a>
        </div>

        <article class="trip-card" *ngFor="let trip of activePublished(dash.trips)">
          <div class="trip-img-col">
            <img class="trip-img" [src]="tripImg(trip)" [alt]="trip.title"/>
            <span class="tc-status" [class]="'status-' + displayStatus(trip)">{{ statusLabel(trip) }}</span>
          </div>
          <div class="trip-body">
            <div class="trip-body-top">
              <div class="trip-info">
                <h3>{{ trip.title }}</h3>
                <div class="trip-metas">
                  <span class="tmeta">
                    <svg viewBox="0 0 24 24" fill="currentColor" width="11" height="11" style="color:#e11d48;flex-shrink:0"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/></svg>
                    {{ trip.origin }} → {{ trip.destination }}
                  </span>
                  <span class="tmeta">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="11" height="11"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                    {{ trip.departureDate | date:'EEE, MMM d, y' }} · {{ trip.departureTime | readableTime }}
                    <span [class]="tripBadgeClass(trip.endDate, trip.tripType)">{{ tripBadge(trip.departureDate, trip.endDate, trip.tripType) }}</span>
                  </span>
                  <span class="tmeta">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="11" height="11"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
                    {{ trip.seatsLeft }}/{{ trip.seatsTotal }} seats left
                  </span>
                  <span class="gender-chip gender-{{ trip.genderPreference }}" *ngIf="trip.genderPreference && trip.genderPreference !== 'mix'">
                    {{ trip.genderPreference === 'women_only' ? '♀ Women only' : '♂ Men only' }}
                  </span>
                </div>
              </div>

              <!-- Restructured action buttons: 1 primary + secondary + danger link -->
              <div class="trip-actions-col">
                <div class="trip-actions-primary">
                  <!-- Primary action per status -->
                  <button *ngIf="trip.status === 'open'" class="button primary small" (click)="setTripStatus(trip.id, 'in_progress')">Start trip</button>
                  <button *ngIf="trip.status === 'closed'" class="button primary small" (click)="setTripStatus(trip.id, 'open')">Reopen</button>
                  <button *ngIf="trip.status === 'in_progress'" class="button success small" (click)="setTripStatus(trip.id, 'completed')">Mark complete</button>
                  <!-- Always available -->
                  <a class="button secondary small" [routerLink]="['/trips', trip.id]">View</a>
                  <a *ngIf="trip.status !== 'in_progress'" class="button outline small" [routerLink]="['/trips', trip.id, 'edit']">Edit</a>
                </div>
                <div class="trip-actions-secondary">
                  <button *ngIf="trip.status === 'open'" class="button outline small" (click)="setTripStatus(trip.id, 'closed')">Close</button>
                  <button *ngIf="trip.status === 'open' || trip.status === 'closed'" class="btn-danger-link" (click)="setTripStatus(trip.id, 'cancelled')">Cancel trip</button>
                </div>
              </div>
            </div>

            <!-- Approved travelers (crew list) -->
            <div class="reqs-wrap" *ngIf="approvedRequests(trip).length > 0">
              <div class="reqs-hd">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                Approved crew
                <span class="req-count-badge">{{ approvedRequests(trip).length }}</span>
              </div>
              <div class="req-card" *ngFor="let req of approvedRequests(trip)">
                <div class="req-left">
                  <app-avatar class="req-av" [name]="req.travelerName" [url]="req.travelerAvatarUrl" [size]="36"></app-avatar>
                  <div class="req-text">
                    <strong>{{ req.travelerName }}</strong>
                    <p *ngIf="req.pickupPreference">{{ req.pickupPreference }}</p>
                  </div>
                </div>
                <span class="req-chip req-approved">Approved</span>
              </div>
            </div>
          </div>
        </article>
      </div>

      <!-- ── PAST TRIPS ── -->
      <div class="list-section" *ngIf="pastTrips(dash.trips).length > 0">
        <div class="list-hd">
          <div class="list-hd-left">
            <h2>Past trips</h2>
            <span class="count-badge">{{ pastTrips(dash.trips).length }}</span>
          </div>
          <button class="btn-toggle" (click)="showPast.set(!showPast())">
            {{ showPast() ? 'Hide' : 'Show' }}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="12" height="12"
                 [style.transform]="showPast() ? 'rotate(180deg)' : ''" style="transition:transform .2s"><polyline points="6 9 12 15 18 9"/></svg>
          </button>
        </div>
        <ng-container *ngIf="showPast()">
          <article class="trip-card past-card" *ngFor="let trip of pastTrips(dash.trips)">
            <div class="trip-img-col">
              <img class="trip-img" [src]="tripImg(trip)" [alt]="trip.title"/>
              <span class="tc-status" [class]="'status-' + displayStatus(trip)">{{ statusLabel(trip) }}</span>
            </div>
            <div class="trip-body">
              <div class="trip-body-top">
                <div class="trip-info">
                  <h3>{{ trip.title }}</h3>
                  <div class="trip-metas">
                    <span class="tmeta">
                      <svg viewBox="0 0 24 24" fill="currentColor" width="11" height="11" style="color:#e11d48;flex-shrink:0"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/></svg>
                      {{ trip.origin }} → {{ trip.destination }}
                    </span>
                    <span class="tmeta">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="11" height="11"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                      {{ trip.departureDate | date:'EEE, MMM d, y' }}
                      <span [class]="tripBadgeClass(trip.endDate, trip.tripType)">{{ tripBadge(trip.departureDate, trip.endDate, trip.tripType) }}</span>
                    </span>
                  </div>
                </div>
                <div class="trip-actions-col">
                  <div class="trip-actions-primary">
                    <a class="button secondary small" [routerLink]="['/trips', trip.id]">View</a>
                  </div>
                </div>
              </div>
            </div>
          </article>
        </ng-container>
      </div>

    </div>

    <!-- ── NO DASHBOARD (not a host) ── -->
    <div class="container dash-section" *ngIf="!loading() && !error() && !dashboard()">
      <div class="empty-box">
        <div class="empty-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="40" height="40"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
        </div>
        <h2>No trips yet</h2>
        <p>Create your first trip to start hosting travelers.</p>
        <a class="button primary" routerLink="/host/create">Create first trip</a>
      </div>
    </div>
  `,
  styles: [`
    .dash-section { padding: 24px 0 80px; }

    /* ── SHIMMER SKELETON ── */
    @keyframes shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
    .sk { border-radius: 20px; background: linear-gradient(90deg,#f0f0f0 25%,#e4e4e4 50%,#f0f0f0 75%); background-size: 200% 100%; animation: shimmer 1.4s infinite; }
    .sk-header { height: 140px; margin-bottom: 20px; }
    .sk-card { height: 180px; margin-bottom: 16px; }

    /* ── EMPTY / ERROR ── */
    .empty-box { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 12px; padding: 60px 24px; background: #fff; border: 1px solid var(--line); border-radius: 24px; }
    .empty-icon { width: 72px; height: 72px; border-radius: 50%; background: var(--soft); display: flex; align-items: center; justify-content: center; color: var(--body); }
    .empty-box h2 { margin: 0; font-size: 20px; font-weight: 900; color: var(--ink); }
    .empty-box p { margin: 0; color: var(--body); font-size: 14px; max-width: 360px; }
    .empty-trips { display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 36px 20px; color: var(--body); font-size: 14px; }

    /* ── HEADER CARD ── */
    .dash-header {
      display: flex; align-items: center; gap: 24px;
      background: linear-gradient(135deg, #0d1b3e 0%, #1269f3 100%);
      border-radius: 24px; padding: 28px 32px;
      margin-bottom: 24px;
    }
    .dh-left { display: flex; align-items: center; gap: 18px; flex: 1; min-width: 0; }
    .host-av { width: 64px; height: 64px; border-radius: 50%; flex-shrink: 0; object-fit: cover; display: block; border: 3px solid rgba(255,255,255,.3); }
    .host-info { min-width: 0; }
    .dh-eyebrow { display: block; font-size: 11px; font-weight: 800; color: rgba(255,255,255,.65); text-transform: uppercase; letter-spacing: .08em; margin-bottom: 4px; }
    .dh-name { margin: 0 0 8px; font-size: clamp(20px,4vw,30px); font-weight: 900; color: #fff; line-height: 1.1; }
    .host-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .verified-pill { display: inline-flex; align-items: center; gap: 5px; background: rgba(255,255,255,.15); color: #fff; font-size: 11px; font-weight: 800; padding: 4px 10px; border-radius: 999px; }
    .meta-dot { color: rgba(255,255,255,.4); }
    .meta-text { font-size: 12px; font-weight: 600; color: rgba(255,255,255,.7); }
    .meta-rating { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 700; color: rgba(255,255,255,.85); }

    .dh-stats { display: flex; align-items: center; gap: 0; background: rgba(255,255,255,.12); border-radius: 16px; padding: 16px 20px; flex-shrink: 0; }
    .dh-stat { display: flex; align-items: center; gap: 10px; padding: 0 16px; }
    .dh-stat:first-child { padding-left: 0; }
    .dh-stat:last-child { padding-right: 0; }
    .dh-div { width: 1px; height: 32px; background: rgba(255,255,255,.2); }
    .dh-stat div { display: flex; flex-direction: column; gap: 2px; }
    .dh-stat strong { font-size: 22px; font-weight: 900; color: #fff; line-height: 1; }
    .dh-stat span { font-size: 10px; font-weight: 700; color: rgba(255,255,255,.65); white-space: nowrap; }
    .ds-ic { width: 36px; height: 36px; border-radius: 10px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .ic-blue  { background: rgba(96,165,250,.25); color: #93c5fd; }
    .ic-amber { background: rgba(251,191,36,.2); color: #fcd34d; }
    .ic-green { background: rgba(52,211,153,.2); color: #6ee7b7; }

    /* ── NEEDS ATTENTION ── */
    .attn-section {
      background: #fffbeb; border: 1.5px solid #fde68a;
      border-radius: 20px; padding: 20px 24px; margin-bottom: 28px;
    }
    .attn-hd { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; }
    .attn-hd-left { display: flex; align-items: center; gap: 10px; }
    .attn-hd-left h2 { margin: 0; font-size: 17px; font-weight: 900; color: #92400e; }
    .attn-icon-wrap { width: 32px; height: 32px; border-radius: 50%; background: #fef3c7; display: flex; align-items: center; justify-content: center; color: #d97706; flex-shrink: 0; }
    .attn-badge { background: #d97706; color: #fff; font-size: 11px; font-weight: 800; padding: 3px 10px; border-radius: 999px; }
    .attn-cards { display: flex; flex-direction: column; gap: 12px; }
    .attn-card { background: #fff; border-radius: 14px; padding: 14px 16px; border: 1px solid #fde68a; display: flex; flex-direction: column; gap: 10px; transition: box-shadow .3s ease, border-color .3s ease; }
    .attn-card-highlighted { border-color: #1269f3; box-shadow: 0 0 0 3px rgba(18,105,243,.25); }
    .attn-trip-label { display: flex; align-items: center; gap: 5px; font-size: 10.5px; font-weight: 800; color: #92400e; text-transform: uppercase; letter-spacing: .05em; }
    .attn-body { display: flex; align-items: flex-start; gap: 12px; }
    .attn-text strong { display: block; font-size: 13px; font-weight: 800; color: var(--ink); }
    .attn-text p { margin: 3px 0 0; font-size: 12px; color: #555; line-height: 1.5; }
    .attn-actions { display: flex; gap: 8px; }

    /* ── SECTION HEADERS ── */
    .list-section { margin-bottom: 32px; }
    .list-hd { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }
    .list-hd-left { display: flex; align-items: center; gap: 10px; }
    .list-hd h2 { margin: 0; font-size: 18px; font-weight: 900; color: var(--ink); }
    .count-badge { background: var(--soft); color: var(--blue); font-size: 11px; font-weight: 800; padding: 3px 9px; border-radius: 999px; }
    .new-trip-btn { display: inline-flex; align-items: center; gap: 6px; }
    .btn-toggle { background: none; border: 1px solid var(--line); border-radius: 999px; padding: 5px 14px; font-size: 12px; font-weight: 700; color: var(--body); cursor: pointer; display: flex; align-items: center; gap: 6px; transition: background .14s; }
    .btn-toggle:hover { background: var(--soft); }

    /* ── TRIP CARDS ── */
    .trip-card {
      display: flex; gap: 0; border-radius: 20px; overflow: hidden;
      background: #fff; border: 1px solid var(--line);
      box-shadow: 0 4px 20px rgba(20,69,128,.06);
      margin-bottom: 16px; transition: box-shadow .18s;
    }
    .trip-card:hover { box-shadow: 0 8px 32px rgba(20,69,128,.12); }
    .past-card { opacity: 0.72; }
    .past-card:hover { opacity: 1; }

    .trip-img-col { position: relative; width: 200px; flex-shrink: 0; }
    .trip-img { width: 100%; height: 100%; object-fit: cover; display: block; min-height: 180px; }
    .tc-status { position: absolute; top: 12px; left: 12px; padding: 4px 10px; border-radius: 999px; font-size: 10.5px; font-weight: 800; }
    .draft-card { border: 1.5px dashed var(--line); background: #fafafa; }
    .draft-card .trip-img { opacity: .75; filter: grayscale(20%); }

    .trip-body { flex: 1; padding: 20px 22px; display: flex; flex-direction: column; gap: 14px; min-width: 0; }
    .trip-body-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap; }
    .trip-info { flex: 1; min-width: 0; }
    h3 { margin: 0 0 8px; font-size: 17px; font-weight: 900; color: var(--ink); }
    .trip-metas { display: flex; flex-direction: column; gap: 5px; }
    .tmeta { display: flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 600; color: var(--body); }
    .trip-route { display: flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 600; color: var(--body); margin: 6px 0 12px; }
    .gender-chip { padding: 3px 9px; border-radius: 999px; font-size: 10.5px; font-weight: 800; }
    .dur-chip { font-size:10.5px; font-weight:800; padding:1px 7px; border-radius:999px; white-space:nowrap; }
    .dur-duration { background:#f0fdf4; color:#15803d; }
    .dur-day      { background:#eff6ff; color:#1d4ed8; }
    .dur-oneway   { background:#f5f3ff; color:#7c3aed; }
    .dur-multi    { background:#f0fdf4; color:#15803d; }
    .gender-women_only { background: #fdf0f8; color: #b0388a; }
    .gender-men_only   { background: #eef3ff; color: #2a5bd7; }

    /* Action buttons — column layout: primary row + secondary/danger row */
    .trip-actions-col { display: flex; flex-direction: column; gap: 8px; flex-shrink: 0; align-items: flex-end; }
    .trip-actions-primary { display: flex; gap: 8px; align-items: center; }
    .trip-actions-secondary { display: flex; gap: 8px; align-items: center; justify-content: flex-end; }
    .btn-danger-link { background: none; border: none; cursor: pointer; font-size: 12px; font-weight: 700; color: #dc2626; padding: 0; text-decoration: none; }
    .btn-danger-link:hover { text-decoration: underline; color: #b91c1c; }

    /* ── STATUS CHIPS ── */
    .status-open        { background: #e8faf4; color: #0b5f4b; }
    .status-sold_out    { background: #fff8e1; color: #a07800; }
    .status-in_progress { background: #e8f0ff; color: #1269f3; }
    .status-completed   { background: #f3eeff; color: #7c5cbf; }
    .status-closed      { background: #f3f7fc; color: var(--body); }
    .status-cancelled   { background: #fff0ee; color: #b24331; }
    .status-draft       { background: rgba(0,0,0,.45); color: #fff; }
    .status-approved    { background: #e8faf4; color: #0b5f4b; }
    .status-pending     { background: #fff8e1; color: #a07800; }
    .status-awaiting_host, .status-pending_verification, .status-under_review { background: #fff8e1; color: #a07800; }
    .status-host_no_show { background: #fff0ee; color: #b24331; }
    .status-outcome_unknown, .status-expired { background: #f3f7fc; color: var(--body); }

    /* ── SUCCESS BUTTON ── */
    .button.success { background: #0b5f4b; color: #fff; }
    .button.success:hover { background: #065f46; }

    /* ── REQUESTS / CREW ── */
    .reqs-wrap { border-top: 1px solid var(--line); padding-top: 14px; display: flex; flex-direction: column; gap: 10px; }
    .reqs-hd { display: flex; align-items: center; gap: 8px; font-size: 12px; font-weight: 800; color: var(--body); text-transform: uppercase; letter-spacing: .05em; }
    .req-count-badge { background: #fef3c7; color: #92400e; font-size: 10px; font-weight: 800; padding: 2px 7px; border-radius: 999px; }
    .req-card { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 12px 14px; background: #f8fbff; border-radius: 14px; border: 1px solid var(--line); }
    .req-left { display: flex; align-items: flex-start; gap: 10px; flex: 1; min-width: 0; }
    .req-av { display: block; width: 36px; height: 36px; font-size: 13px; flex-shrink: 0; }
    .req-text strong { display: block; font-size: 13px; font-weight: 800; color: var(--ink); }
    .req-text p { margin: 3px 0 0; font-size: 12px; color: var(--body); line-height: 1.5; }
    .req-right { display: flex; gap: 8px; flex-shrink: 0; align-items: center; }
    .req-chip { padding: 5px 12px; border-radius: 999px; font-size: 11px; font-weight: 800; text-transform: capitalize; }
    .req-approved { background: #e8faf4; color: #0b5f4b; }
    .req-rejected  { background: #fff0ee; color: #b24331; }
    .req-pending   { background: #fff8e1; color: #a07800; }

    /* ── MOBILE ── */
    @media (max-width: 760px) {
      .dash-header { flex-direction: column; align-items: stretch; padding: 22px 20px; gap: 18px; }
      .dh-stats { justify-content: space-around; padding: 14px 12px; }
      .dh-stat { padding: 0 8px; }
      .dh-stat strong { font-size: 18px; }
      .trip-card { flex-direction: column; }
      .trip-img-col { width: 100%; height: 180px; }
      .trip-img { min-height: unset; height: 180px; }
      .trip-body-top { flex-direction: column; }
      .trip-actions-col { align-items: flex-start; }
      .trip-actions-primary { flex-wrap: wrap; }
      .trip-actions-primary .button { flex: 1 1 auto; justify-content: center; }
      .req-card { flex-direction: column; }
      .req-right { margin-top: 4px; }
      .attn-section { padding: 16px; }
    }

    @media (max-width: 480px) {
      .dh-stats { gap: 0; }
      .dh-stat { padding: 0 6px; }
      .ds-ic { display: none; }
    }
  `]
})
export class HostDashboardPageComponent implements OnDestroy {
  private readonly api    = inject(ApiService);
  private readonly router = inject(Router);
  private readonly auth   = inject(AuthService);
  private flashEl:    HTMLElement | null = null;
  private flashTimer: ReturnType<typeof setTimeout> | null = null;

  readonly STATUS_LABELS = STATUS_LABELS;

  dashboard = signal<HostDashboard | null>(null);
  loading   = signal(true);
  error     = signal('');
  showPast  = signal(false);

  tripImg(trip: { destination: string; title?: string; customImageUrl?: string | null }): string {
    if (trip.customImageUrl) return `${mediaBaseUrl}${trip.customImageUrl}`;
    return getTripImage(trip);
  }
  readonly avColor = avatarColor;

  private readonly dicebear = new DicebearPipe();

  avatarSrc(name: string, url?: string | null): string {
    if (url) return `${mediaBaseUrl}${url}`;
    return this.dicebear.transform(name);
  }

  private readonly route = inject(ActivatedRoute);
  readonly highlightTripId = signal<number | null>(null);
  private scrolledToHighlight = false;

  constructor() {
    const tripIdParam = this.route.snapshot.queryParamMap.get('tripId');
    if (tripIdParam) this.highlightTripId.set(Number(tripIdParam));

    effect(() => {
      if (!this.auth.isAuthenticated()) { this.router.navigate(['/auth']); return; }
      const user = this.auth.user();
      if (user && this.dashboard() === null && !this.error()) this.load();
    });

    effect(() => {
      if (!this.dashboard() || !this.highlightTripId() || this.scrolledToHighlight) return;
      this.scrolledToHighlight = true;
      setTimeout(() => {
        document.querySelector(`[data-trip-id="${this.highlightTripId()}"]`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 100);
    });
  }

  load(): void {
    const user = this.auth.user();
    if (!user) { this.loading.set(false); return; }
    this.loading.set(true);
    this.error.set('');
    this.api.getHostDashboard(user.id).subscribe({
      next: dash => { this.dashboard.set(dash); this.loading.set(false); },
      error: err => { this.error.set('Failed to load dashboard. Please try again.'); this.loading.set(false); console.error(err); }
    });
  }

  updateRequest(id: number, status: string): void {
    this.api.updateRequestStatus(id, status).subscribe({ next: () => this.load(), error: () => this.error.set('Failed to update request.') });
  }

  setTripStatus(id: number, status: string): void {
    this.api.updateTripStatus(id, status).subscribe({
      next: () => {
        const f = STATUS_FLASH[status];
        if (f) this.showToast(f);
        setTimeout(() => this.load(), 0);
      },
      error: (e) => { console.error(e); this.error.set('Failed to update trip status.'); }
    });
  }

  private showToast(f: { icon: string; text: string; type: string }): void {
    if (this.flashEl) { this.flashEl.remove(); this.flashEl = null; }
    if (this.flashTimer) clearTimeout(this.flashTimer);
    const palette: Record<string, string> = {
      success: 'background:#e8faf4;color:#0b5f4b;border:1px solid #a7f3d0',
      info:    'background:#e8f0ff;color:#1269f3;border:1px solid #bfdbfe',
      warn:    'background:#fff0ee;color:#b24331;border:1px solid #fca5a5',
    };
    const el = document.createElement('div');
    el.style.cssText = [
      'position:fixed','top:80px','left:50%',
      'transform:translateX(-50%) translateY(-10px)',
      'z-index:99999','width:min(480px,calc(100% - 32px))',
      'display:flex','align-items:center','gap:10px',
      'padding:14px 18px','border-radius:14px',
      'font-size:14px','font-weight:700',
      'box-shadow:0 8px 28px rgba(0,0,0,.18)',
      'opacity:0','transition:opacity .22s ease,transform .22s ease',
      palette[f.type] ?? 'background:#eee;color:#333',
    ].join(';');
    el.innerHTML = `<span style="font-size:18px;flex-shrink:0">${f.icon}</span><span style="flex:1">${f.text}</span>`;
    document.body.appendChild(el);
    this.flashEl = el;
    requestAnimationFrame(() => { el.style.opacity = '1'; el.style.transform = 'translateX(-50%) translateY(0)'; });
    this.flashTimer = setTimeout(() => {
      el.style.opacity = '0'; el.style.transform = 'translateX(-50%) translateY(-10px)';
      setTimeout(() => { el.remove(); this.flashEl = null; }, 230);
    }, 4000);
  }

  ngOnDestroy(): void {
    if (this.flashEl) { this.flashEl.remove(); this.flashEl = null; }
    if (this.flashTimer) clearTimeout(this.flashTimer);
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

  drafts(trips: any[]): any[]           { return (trips || []).filter(t => t.status === 'draft'); }
  activePublished(trips: any[]): any[]  { return (trips || []).filter(t => !['draft','completed','cancelled'].includes(t.status)); }
  pastTrips(trips: any[]): any[]        { return (trips || []).filter(t => ['completed','cancelled'].includes(t.status)); }
  approvedRequests(trip: any): any[]    { return (trip.requests || []).filter((r: any) => r.status === 'approved'); }

  pendingAll(trips: any[]): { req: any; tripId: number; tripTitle: string }[] {
    const result: { req: any; tripId: number; tripTitle: string }[] = [];
    for (const trip of (trips || [])) {
      for (const req of (trip.requests || [])) {
        if (req.status === 'pending') result.push({ req, tripId: trip.id, tripTitle: trip.title });
      }
    }
    return result;
  }

  displayStatus(trip: { status: string; seatsLeft: number; outcome?: string | null; verificationState?: string }): string {
    return effectiveTripBadge({ status: trip.status, seatsLeft: trip.seatsLeft, outcome: trip.outcome, verificationState: trip.verificationState });
  }

  statusLabel(trip: { status: string; seatsLeft: number; outcome?: string | null; verificationState?: string }): string {
    const badge = this.displayStatus(trip);
    return STATUS_LABELS[badge] ?? tripStatusLabel(badge);
  }
}
