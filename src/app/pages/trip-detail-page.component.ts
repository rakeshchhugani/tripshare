import { CommonModule, DOCUMENT } from '@angular/common';
import { ChangeDetectorRef, Component, computed, effect, inject, signal, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Location } from '@angular/common';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Geolocation } from '@capacitor/geolocation';
import { ArrivalConfirmationStatus, CallContact, ExpenseShareStatus, ItineraryStop, JoinRequest, Review, Trip, TripExpense } from '../models';
import { DicebearPipe } from '../pipes/dicebear.pipe';
import { RouteMapComponent } from '../components/route-map.component';
import { BookingFeeSheetComponent } from '../components/booking-fee-sheet.component';
import { BookingFeeService } from '../services/booking-fee.service';
import { SeoService } from '../services/seo.service';
import { ApiService, mediaBaseUrl } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { NotificationService } from '../services/notification.service';
import { TrackingService } from '../services/tracking.service';
import { ReadableTimePipe } from '../pipes/readable-time.pipe';
import { effectiveTripBadge, tripHealthCopy, tripHealthTier, tripStatusLabel } from '../utils/trip-status.util';
import { tripIdFromSlug, tripSlug } from '../utils/trip-slug.util';
import { formatDistance, formatEta, formatCountdown, estimateEtaSeconds, haversineMeters } from '../utils/geo.util';
import { environment } from '../../environments/environment';

interface ExpenseParticipant {
  id: number;
  name: string;
  avatarUrl: string | null;
  isHost: boolean;
}

interface ExpenseBalanceLine {
  expenseId: number;
  notes: string;
  amount: number;
  direction: 'owe' | 'owed';
  status: ExpenseShareStatus;
}

interface ExpenseBalanceGroup {
  counterpartyId: number;
  counterpartyName: string;
  counterpartyAvatarUrl: string | null;
  isHost: boolean;
  net: number;
  lines: ExpenseBalanceLine[];
}

function travelPhoto(destination: string, title = '', category?: string | null): string {
  const t = `${destination} ${title}`.toLowerCase();
  if (/goa|beach|coastal|alibaug|gokarna|varkala|tarkarli/.test(t))
    return 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80';
  if (/manali|spiti|kullu|kasol|kufri|shimla|dharamshala|mcleod/.test(t))
    return 'https://images.unsplash.com/photo-1598091383021-15ddea10925d?auto=format&fit=crop&w=1200&q=80';
  if (/leh|ladakh|pangong|nubra/.test(t))
    return 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1200&q=80';
  if (/rishikesh|haridwar|uttarakhand|kedarnath|badrinath|mussoorie|nainital/.test(t))
    return 'https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&w=1200&q=80';
  if (/coorg|ooty|munnar|kerala|wayanad|kodaikanal|hampi/.test(t))
    return 'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&w=1200&q=80';
  if (/rajasthan|jaipur|jaisalmer|jodhpur|udaipur|pushkar|desert/.test(t))
    return 'https://images.unsplash.com/photo-1524492412937-b28074a5d7da?auto=format&fit=crop&w=1200&q=80';
  if (/agra|varanasi|banaras|lucknow|prayagraj/.test(t))
    return 'https://images.unsplash.com/photo-1548013146-72479768bada?auto=format&fit=crop&w=1200&q=80';
  if (/mumbai|delhi|bangalore|bengaluru|chennai|hyderabad|kolkata|pune/.test(t))
    return 'https://images.unsplash.com/photo-1477959858617-67f85cf4f1df?auto=format&fit=crop&w=1200&q=80';
  const CAT: Record<string, string> = {
    adventure: 'photo-1469521669194-babb45599def',
    beach:     'photo-1507525428034-b723cf961d3e',
    mountains: 'photo-1464822759023-fed622ff2c3b',
    road_trip: 'photo-1469854523086-cc02fe5d8800',
    workation: 'photo-1542621334-a254cf47733d',
  };
  if (category && CAT[category])
    return `https://images.unsplash.com/${CAT[category]}?auto=format&fit=crop&w=1200&q=80`;
  return 'https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=1200&q=80';
}

const EXPENSE_TYPE_COLORS: Record<string, string> = {
  Fuel:  '#1269f3',
  Tolls: '#e07b00',
  Food:  '#11b68c',
  Stay:  '#7c5cbf',
  Other: '#5e697d'
};

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, ReadableTimePipe, DicebearPipe, RouteMapComponent, BookingFeeSheetComponent],
  template: `
    <ng-template #stateTpl>
      <section class="container section">
        <div class="card loading-card">
          <div>
            <span class="eyebrow">{{ loading() ? 'Loading trip' : 'Trip unavailable' }}</span>
            <h1>{{ loading() ? 'Fetching trip details...' : 'This trip could not be found' }}</h1>
            <p>{{ loading() ? "Please wait while we load the route, host profile, and planning details." : "The trip you're looking for may have been removed or the link may be incorrect." }}</p>
            <div class="state-actions" *ngIf="!loading()">
              <a class="button primary" routerLink="/discover">Browse all trips</a>
              <a class="button secondary" routerLink="/">Go to home</a>
            </div>
          </div>
        </div>
      </section>
    </ng-template>

    <ng-container *ngIf="trip(); else stateTpl">

      <!-- ── Page body: two-column grid ── -->
      <div class="container page-body">

        <!-- LEFT column -->
        <div class="col-main">
          <div class="main-panel">

            <!-- ── Hero: flush, no padding ── -->
            <div class="hero">
              <div class="hero-img" [style.backgroundImage]="'url(' + tripImage(trip()!) + ')'"></div>
              <div class="hero-overlay"></div>
              <div class="hero-top-bar">
                <div class="hero-top-left">
                  <button class="back-btn" type="button" (click)="goBack()">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
                  </button>
                  <div class="hero-top-chips">
                    <span class="hi-chip">{{ trip()!.travelMode }}</span>
                    <span class="hi-chip" *ngIf="trip()!.vibe">{{ trip()!.vibe }}</span>
                    <span class="hi-chip" *ngIf="trip()!.category">{{ categoryLabel(trip()!.category!) }}</span>
                    <span class="hi-chip hi-chip-gender" [class.hi-chip-women]="trip()!.genderPreference === 'women_only'" [class.hi-chip-men]="trip()!.genderPreference === 'men_only'" *ngIf="trip()!.genderPreference === 'women_only' || trip()!.genderPreference === 'men_only'">
                      {{ trip()!.genderPreference === 'women_only' ? '♀ Women only' : '♂ Men only' }}
                    </span>
                  </div>
                </div>
                <div class="hero-top-right">
                  <button class="hero-action-btn" [class.saved]="isSaved()" [class.heart-pop]="heartAnimating()" type="button" aria-label="Save trip" (click)="toggleSave()">
                    <svg width="18" height="18" viewBox="0 0 24 24" [attr.fill]="isSaved() ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
                  </button>
                  <button class="hero-action-btn" type="button" aria-label="Share trip" (click)="shareTrip()">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
                  </button>
                  <button *ngIf="currentUserRole() === 'host'" class="hero-action-btn" type="button" aria-label="Change trip photo" [disabled]="tripImageUploading()" (click)="tripImageInput.click()">
                    <span *ngIf="!tripImageUploading()">📷</span>
                    <span *ngIf="tripImageUploading()" class="btn-spinner"></span>
                  </button>
                  <input #tripImageInput type="file" accept="image/*" style="display:none" (change)="onTripImageSelected($event)" />
                  <div class="copy-toast" *ngIf="copyToast()">Link copied!</div>
                </div>
              </div>
              <div class="hero-bottom">
                <span class="pending-photo-badge" *ngIf="trip()!.pendingImageUrl">📷 New trip photo pending review</span>
                <h1 class="hero-title">{{ trip()!.title }}</h1>
                <div class="hero-route-row">
                  <span>{{ trip()!.origin }}</span>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
                  <span>{{ trip()!.destination }}</span>
                </div>
                <div class="hero-date-row">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                  <span>{{ trip()!.departureDate | date:'EEE, d MMM' }}<ng-container *ngIf="trip()!.endDate"> – {{ trip()!.endDate | date:'EEE, d MMM yyyy' }}</ng-container></span>
                </div>
                <div class="hero-badges">
                  <span class="hi-badge hi-seats" [class.hi-seats-crit]="urgencyTier() === 'critical'" [class.hi-seats-high]="urgencyTier() === 'high'" *ngIf="trip()!.status === 'open' && trip()!.seatsLeft > 0">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>
                    {{ trip()!.seatsLeft }} Seats Left
                  </span>
                  <span class="hi-badge hi-price" *ngIf="effectiveSplitCost() && trip()!.status === 'open'">₹{{ effectiveSplitCost() | number:'1.0-0' }} / person</span>
                  <span class="hi-badge hi-status hi-{{ displayStatus(trip()!.status, trip()!.seatsLeft) }}">{{ statusLabel(trip()!.status, trip()!.seatsLeft) }}</span>
                </div>
              </div>
            </div>

            <!-- ── Stats strip: boxed sub-section ── -->
            <div class="mp-section mp-divider">
              <div class="stats-strip">
                <div class="stat-cell">
                  <div class="stat-icon">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M19 3h-1V1h-2v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11zM7 10h5v5H7z"/></svg>
                  </div>
                  <div class="stat-text">
                    <span class="stat-label">Departure</span>
                    <strong class="stat-val">{{ trip()!.departureDate | date:'MMM d' }}</strong>
                    <span class="stat-sub">{{ trip()!.departureDate | date:'EEE' }}, {{ trip()!.departureTime | readableTime }}</span>
                  </div>
                </div>
                <div class="stat-cell">
                  <div class="stat-icon">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                  </div>
                  <div class="stat-text">
                    <span class="stat-label">Returns</span>
                    <strong class="stat-val">{{ trip()!.endDate ? (trip()!.endDate | date:'MMM d') : 'Same day' }}</strong>
                    <span class="stat-sub">{{ tripBadge(trip()!) }}</span>
                  </div>
                </div>
                <div class="stat-cell">
                  <div class="stat-icon">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M11.8 10.9c-2.27-.59-3-1.2-3-2.15 0-1.09 1.01-1.85 2.7-1.85 1.78 0 2.44.85 2.5 2.1h2.21c-.07-1.72-1.12-3.3-3.21-3.81V3h-3v2.16c-1.94.42-3.5 1.68-3.5 3.61 0 2.31 1.91 3.46 4.7 4.13 2.5.6 3 1.48 3 2.41 0 .69-.49 1.79-2.7 1.79-2.06 0-2.87-.92-2.98-2.1h-2.2c.12 2.19 1.76 3.42 3.68 3.83V21h3v-2.15c1.95-.37 3.5-1.5 3.5-3.55 0-2.84-2.43-3.81-4.7-4.4z"/></svg>
                  </div>
                  <div class="stat-text">
                    <span class="stat-label">Est. Split</span>
                    <strong class="stat-val">₹{{ effectiveSplitCost() | number:'1.0-0' }}</strong>
                    <span class="stat-sub">per person</span>
                  </div>
                </div>
                <div class="stat-cell">
                  <div class="stat-icon">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z"/></svg>
                  </div>
                  <div class="stat-text">
                    <span class="stat-label">Travel</span>
                    <strong class="stat-val">{{ trip()!.travelMode }}</strong>
                    <span class="stat-sub">{{ genderShortLabel(trip()!.genderPreference) }}{{ trip()!.genderPreference === 'mix' || !trip()!.genderPreference ? ' — all welcome' : '' }}</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- ── About: plain section ── -->
            <div class="mp-section mp-divider about-card">
              <h3>About this trip</h3>
              <p class="desc-text">{{ showFullDesc() ? trip()!.description : ((trip()!.description?.length ?? 0) > 280 ? (trip()!.description | slice:0:280) + '…' : trip()!.description) }}</p>
              <button class="read-more-btn" *ngIf="!showFullDesc() && (trip()!.description?.length ?? 0) > 280" (click)="showFullDesc.set(true)">Read more</button>
              <!-- Amenity / feature badges -->
              <div class="tag-badges-row" *ngIf="tripTagBadges().length > 0">
                <div class="tag-badge" *ngFor="let badge of tripTagBadges()">
                  <span class="tag-badge-icon" [style.color]="badge.color">
                    <ng-container [ngSwitch]="badge.icon">
                      <svg *ngSwitchCase="'shield'" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z"/></svg>
                      <svg *ngSwitchCase="'id'" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm-8 2.75c1.24 0 2.25 1.01 2.25 2.25S13.24 11.25 12 11.25 9.75 10.24 9.75 9 10.76 6.75 12 6.75zM17 17H7v-1.5c0-1.67 3.33-2.5 5-2.5s5 .83 5 2.5V17z"/></svg>
                      <svg *ngSwitchCase="'woman'" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M13.49 5.48c0 1.38-1.11 2.5-2.49 2.5-1.38 0-2.49-1.12-2.49-2.5S9.62 2.98 11 2.98c1.38 0 2.49 1.12 2.49 2.5zm-3.99 13v-6H7.5L11 4h.02l3.48 8.5H12.5v6h-3z"/></svg>
                      <svg *ngSwitchCase="'man'" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M13.49 5.48c0 1.38-1.11 2.5-2.49 2.5-1.38 0-2.49-1.12-2.49-2.5S9.62 2.98 11 2.98c1.38 0 2.49 1.12 2.49 2.5zm-4.5 7v9h5v-9h1.5l-3-7.5h-2l-3 7.5h1.5z"/></svg>
                      <svg *ngSwitchCase="'no-smoking'" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M2 6l2.5 2.5c-.55.51-1 1.09-1 1.5H2v2h4.5V10H5c0-.3.34-.7.79-1.07L8 11.15V12h1.85l9 9L20 19.85 3.15 3 2 4.15zm7 6H7v2h2v-2zm12-1h-1.23c.01-.17.23-.33.23-.5 0-.55-.45-1-1-1V8c1.66 0 3 1.34 3 3v.5c0 .28-.22.5-.5.5H21zm-3 0h-1.5c0-.83.67-1.5 1.5-1.5V8c-1.93 0-3.5 1.57-3.5 3.5v.5H12v2h7v-2h-1z"/></svg>
                      <svg *ngSwitchCase="'music'" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></svg>
                      <svg *ngSwitchCase="'first-aid'" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M19 3H5c-1.1 0-1.99.9-1.99 2L3 19c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-1 11h-4v4h-4v-4H6v-4h4V6h4v4h4v4z"/></svg>
                      <svg *ngSwitchCase="'paw'" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M4.5 9.5C3.12 9.5 2 8.38 2 7s1.12-2.5 2.5-2.5S7 5.62 7 7 5.88 9.5 4.5 9.5zm5-5C8.12 4.5 7 3.38 7 2s1.12-2.5 2.5-2.5S12 .62 12 2 10.88 4.5 9.5 4.5zm5 0C13.12 4.5 12 3.38 12 2s1.12-2.5 2.5-2.5S17 .62 17 2s-1.12 2.5-2.5 2.5zm5 5C18.12 9.5 17 8.38 17 7s1.12-2.5 2.5-2.5S22 5.62 22 7s-1.12 2.5-2.5 2.5zm-6.5 10c-2.5 0-8 1.25-8 3.75V21h16v-2.75C21 12.75 15.5 14.5 13 14.5z"/></svg>
                      <svg *ngSwitchCase="'family'" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>
                      <svg *ngSwitchDefault width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M21.41 11.58l-9-9C12.05 2.22 11.55 2 11 2H4c-1.1 0-2 .9-2 2v7c0 .55.22 1.05.59 1.42l9 9c.36.36.86.58 1.41.58.55 0 1.05-.22 1.41-.59l7-7c.37-.36.59-.86.59-1.41s-.22-1.05-.59-1.41zM5.5 7C4.67 7 4 6.33 4 5.5S4.67 4 5.5 4 7 4.67 7 5.5 6.33 7 5.5 7z"/></svg>
                    </ng-container>
                  </span>
                  <span class="tag-badge-label">{{ badge.label }}</span>
                </div>
              </div>
            </div>

            <!-- ── Journey Progress ── -->
            <div class="mp-section mp-divider jp-section" *ngIf="journeyStops() as stops">
              <h3>Journey Progress</h3>

              <!-- Desktop: unchanged milestone track + separate completed/current/upcoming panels -->
              <div class="jp-desktop-only">
                <!-- Milestone track -->
                <div class="jp-track">
                  <ng-container *ngFor="let stop of stops; let i = index; let last = last">
                    <button type="button" class="jp-node"
                            [class.jp-node-done]="stopStatus(stop) === 'completed'"
                            [class.jp-node-active]="stopStatus(stop) === 'in_progress'"
                            (click)="toggleExpandedStop(i)">
                      <div class="jp-dot">
                        <ng-container [ngSwitch]="stopStatus(stop)">
                          <svg *ngSwitchCase="'completed'" width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>
                          <span *ngSwitchCase="'in_progress'" class="jp-pulse-ring"></span>
                        </ng-container>
                      </div>
                      <div class="jp-node-text">
                        <span class="jp-city">{{ stop.stopName }}</span>
                        <span class="jp-days">Day {{ stop.startDay }}{{ stop.startDay !== stop.endDay ? '–' + stop.endDay : '' }}</span>
                        <span class="jp-lbl jp-lbl-done" *ngIf="stopStatus(stop) === 'completed'">Completed</span>
                        <span class="jp-lbl jp-lbl-active" *ngIf="stopStatus(stop) === 'in_progress'">In Progress</span>
                        <span class="jp-lbl jp-lbl-up" *ngIf="stopStatus(stop) === 'upcoming'">Upcoming</span>
                      </div>
                    </button>
                    <div class="jp-connector" *ngIf="!last"
                         [class.jp-conn-done]="stopStatus(stop) === 'completed'"
                         [class.jp-conn-active]="stopStatus(stop) === 'in_progress'"></div>
                  </ng-container>
                </div>

                <!-- Completed stops (collapsible on click) -->
                <ng-container *ngFor="let stop of stops; let i = index">
                  <div class="jp-upcoming-detail jp-completed-detail" *ngIf="stopStatus(stop) === 'completed' && expandedStopIdx() === i && stop.activities?.length">
                    <div class="jp-completed-detail-hd">{{ stop.stopName }}</div>
                    <div class="jp-act" *ngFor="let act of stop.activities; let last = last">
                      <span class="jp-act-time">{{ act.time }}</span>
                      <div class="jp-act-spine">
                        <div class="jp-act-dot"></div>
                        <div class="jp-act-line" *ngIf="!last"></div>
                      </div>
                      <span class="jp-act-label">{{ act.label }}</span>
                    </div>
                  </div>
                </ng-container>

                <!-- Current stop panel (in_progress) -->
                <ng-container *ngFor="let stop of stops; let i = index">
                  <div class="jp-panel jp-panel-active"
                       *ngIf="stopStatus(stop) === 'in_progress'">
                    <div class="jp-panel-body">
                      <div class="jp-panel-text">
                        <span class="jp-panel-eyebrow">Current Stop · Day {{ stop.startDay }}{{ stop.startDay !== stop.endDay ? '–' + stop.endDay : '' }}</span>
                        <h4 class="jp-panel-city">{{ stop.stopName }}</h4>
                        <div class="jp-acts" *ngIf="stop.activities?.length">
                          <div class="jp-act" *ngFor="let act of stop.activities; let last = last">
                            <span class="jp-act-time">{{ act.time }}</span>
                            <div class="jp-act-spine">
                              <div class="jp-act-dot"></div>
                              <div class="jp-act-line" *ngIf="!last"></div>
                            </div>
                            <span class="jp-act-label">{{ act.label }}</span>
                          </div>
                        </div>
                      </div>
                      <img class="jp-panel-photo" [src]="stopPhoto(stop.stopName)" [alt]="stop.stopName" />
                    </div>
                  </div>
                </ng-container>

                <!-- Upcoming stops (collapsible) -->
                <ng-container *ngFor="let stop of stops; let i = index">
                  <ng-container *ngIf="stopStatus(stop) === 'upcoming'">
                    <button type="button" class="jp-upcoming-row" (click)="toggleExpandedStop(i)"
                            [class.jp-upcoming-open]="expandedStopIdx() === i">
                      <div class="jp-upcoming-icon">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 14.5v-9l6 4.5-6 4.5z"/></svg>
                      </div>
                      <div class="jp-upcoming-info">
                        <span class="jp-upcoming-city">{{ stop.stopName }}</span>
                        <span class="jp-upcoming-days">Day {{ stop.startDay }}{{ stop.startDay !== stop.endDay ? '–' + stop.endDay : '' }}</span>
                      </div>
                      <svg class="jp-chevron" [class.jp-chevron-open]="expandedStopIdx() === i"
                           width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M16.59 8.59L12 13.17 7.41 8.59 6 10l6 6 6-6z"/></svg>
                    </button>
                    <div class="jp-upcoming-detail" *ngIf="expandedStopIdx() === i && stop.activities?.length">
                      <div class="jp-act" *ngFor="let act of stop.activities; let last = last">
                        <span class="jp-act-time">{{ act.time }}</span>
                        <div class="jp-act-spine">
                          <div class="jp-act-dot jp-act-dot-up"></div>
                          <div class="jp-act-line" *ngIf="!last"></div>
                        </div>
                        <span class="jp-act-label">{{ act.label }}</span>
                      </div>
                    </div>
                  </ng-container>
                </ng-container>
              </div>

              <!-- Mobile: compact stepper + one unified expandable list -->
              <div class="jp-mobile-only">

              <!-- Compact stepper: at-a-glance overview, no text (so it never duplicates the list below) -->
              <div class="jp-stepper-wrap">
                <div class="jp-stepper-caption">{{ journeyCaption() }}</div>
                <div class="jp-stepper-row">
                  <ng-container *ngFor="let stop of stops; let i = index; let last = last">
                    <div class="jp-step-dot" [class.jp-step-done]="stopStatus(stop) === 'completed'" [class.jp-step-active]="stopStatus(stop) === 'in_progress'">
                      <ng-container [ngSwitch]="stopStatus(stop)">
                        <svg *ngSwitchCase="'completed'" width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>
                        <span *ngSwitchCase="'in_progress'" class="jp-pulse-ring"></span>
                      </ng-container>
                    </div>
                    <div class="jp-step-line" *ngIf="!last" [class.jp-step-line-done]="stopStatus(stop) === 'completed'"></div>
                  </ng-container>
                </div>
              </div>

              <!-- One unified list: every stop, regardless of status, same interaction -->
              <div class="jp-list">
                <ng-container *ngFor="let stop of stops; let i = index">
                  <div class="jp-row" [class.jp-row-active]="stopStatus(stop) === 'in_progress'">
                    <button type="button" class="jp-row-head" (click)="toggleExpandedStop(i)">
                      <div class="jp-row-icon" [ngClass]="'jp-icon-' + stopStatus(stop)">
                        <ng-container [ngSwitch]="stopStatus(stop)">
                          <svg *ngSwitchCase="'completed'" width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>
                          <svg *ngSwitchCase="'in_progress'" width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="7"/></svg>
                          <svg *ngSwitchDefault width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/></svg>
                        </ng-container>
                      </div>
                      <div class="jp-row-info">
                        <strong>{{ stop.stopName }}</strong>
                        <span class="jp-row-meta">
                          Day {{ stop.startDay }}{{ stop.startDay !== stop.endDay ? '–' + stop.endDay : '' }}
                          <span class="jp-row-badge" [ngClass]="'jp-badge-' + stopStatus(stop)">{{ stopStatus(stop) === 'completed' ? 'Completed' : stopStatus(stop) === 'in_progress' ? 'In Progress' : 'Upcoming' }}</span>
                        </span>
                      </div>
                      <svg class="jp-chevron" [class.jp-chevron-open]="stopStatus(stop) === 'in_progress' || expandedStopIdx() === i"
                           width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M16.59 8.59L12 13.17 7.41 8.59 6 10l6 6 6-6z"/></svg>
                    </button>
                    <img class="jp-row-photo" *ngIf="stopStatus(stop) === 'in_progress'" [src]="stopPhoto(stop.stopName)" [alt]="stop.stopName" />
                    <div class="jp-row-acts" *ngIf="(stopStatus(stop) === 'in_progress' || expandedStopIdx() === i) && stop.activities?.length">
                      <div class="jp-act" *ngFor="let act of stop.activities; let last = last">
                        <span class="jp-act-time">{{ act.time }}</span>
                        <div class="jp-act-spine">
                          <div class="jp-act-dot"></div>
                          <div class="jp-act-line" *ngIf="!last"></div>
                        </div>
                        <span class="jp-act-label">{{ act.label }}</span>
                      </div>
                    </div>
                  </div>
                </ng-container>
              </div>
              </div>
            </div>

            <!-- ── Timeline: legacy flat/day format ── -->
            <div class="mp-section mp-divider" *ngIf="(trip()!.itinerary || []).length > 0 && !journeyStops()">
              <h3>Trip Timeline</h3>
              <div class="sub-box">
                <ng-container *ngIf="itineraryGroups() as groups">
                  <ng-container *ngFor="let group of groups">
                    <div class="tl-day-hd">
                      <span class="tl-day-num">Day {{ group.day }}</span>
                      <span class="tl-day-date" *ngIf="dayDate(group.day)">— {{ dayDate(group.day) | date:'EEE, MMM d' }}</span>
                    </div>
                    <div class="timeline">
                      <div class="timeline-item" *ngFor="let item of group.stops; let last = last">
                        <span class="tl-time">{{ item.time }}</span>
                        <div class="tl-spine"><div class="tl-dot"></div><div class="tl-line" *ngIf="!last"></div></div>
                        <div class="tl-body"><strong>{{ item.label }}</strong><span *ngIf="item.place">{{ item.place }}</span></div>
                      </div>
                    </div>
                  </ng-container>
                </ng-container>
                <div class="timeline" *ngIf="!itineraryGroups()">
                  <div class="timeline-item" *ngFor="let item of (trip()!.itinerary || []); let last = last">
                    <span class="tl-time">{{ item.time }}</span>
                    <div class="tl-spine"><div class="tl-dot"></div><div class="tl-line" *ngIf="!last"></div></div>
                    <div class="tl-body"><strong>{{ item.label }}</strong><span *ngIf="item.place">{{ item.place }}</span></div>
                  </div>
                </div>
              </div>
            </div>

            <!-- ── Rules: plain section ── -->
            <div class="mp-section mp-divider" *ngIf="(trip()!.rules || []).length > 0">
              <h3>Trip Rules</h3>
              <ul class="rules-list">
                <li *ngFor="let rule of (trip()!.rules || [])"><span class="rule-icon">{{ ruleIcon(rule) }}</span>{{ rule }}</li>
              </ul>
            </div>

            <!-- ── Route: map with pickup / stops / drop-off ── -->
            <div class="mp-section mp-divider" *ngIf="(trip()!.routePoints || []).length > 1">
              <h3>Route</h3>
              <app-route-map [points]="trip()!.routePoints!" [livePosition]="tracking.hostPosition()" [focusMode]="tracking.focusMode()"></app-route-map>
            </div>

            <!-- ── Members: redesigned ── -->
            <div class="mp-section mp-divider members-card">
              <div class="members-header">
                <h3>Trip Members</h3>
                <span class="seats-badge" [class.seats-badge-full]="isFull()">
                  <ng-container *ngIf="trip()!.status === 'completed' || trip()!.status === 'in_progress'">{{ approvedMembers().length + 1 }} traveler{{ approvedMembers().length + 1 !== 1 ? 's' : '' }}</ng-container>
                  <ng-container *ngIf="trip()!.status !== 'completed' && trip()!.status !== 'in_progress'">{{ approvedMembers().length }} / {{ trip()!.seatsTotal }} seats taken</ng-container>
                </span>
              </div>
              <div class="members-row">
                <!-- Host -->
                <div class="member-item">
                  <div class="member-avatar-wrap">
                    <img class="member-avatar" [src]="avatarSrc(trip()!.host.name, trip()!.host.avatarUrl)" [alt]="trip()!.host.name" />
                  </div>
                  <div class="member-details">
                    <a class="member-name" [routerLink]="['/users', trip()!.host.id]">{{ trip()!.host.name }}</a>
                    <span class="member-role-lbl">Host</span>
                    <span class="member-verified-badge" *ngIf="trip()!.host.verified">
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>
                      Verified
                    </span>
                  </div>
                </div>
                <!-- Approved travelers -->
                <ng-container *ngFor="let member of approvedMembers()">
                  <div class="member-item">
                    <div class="member-avatar-wrap">
                      <img class="member-avatar" [src]="avatarSrc(member.travelerName, member.travelerAvatarUrl)" [alt]="member.travelerName" />
                      <span class="member-check-icon">
                        <svg width="9" height="9" viewBox="0 0 24 24" fill="#fff"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>
                      </span>
                    </div>
                    <div class="member-details">
                      <a class="member-name" [routerLink]="['/users', member.travelerId]">{{ member.travelerName }}</a>
                      <span class="member-role-lbl">Traveler</span>
                      <ng-container *ngIf="currentTripBadge() === 'completed' && currentUserRole() === 'host'">
                        <button *ngIf="!hasRatedTraveler(member.travelerId) && ratingForTraveler() !== member.travelerId" class="button outline small rate-btn" type="button" (click)="ratingForTraveler.set(member.travelerId); travelerRating = 0; travelerComment = '';">Rate</button>
                        <span *ngIf="hasRatedTraveler(member.travelerId)" class="rated-badge">Rated ✓</span>
                      </ng-container>
                      <ng-container *ngIf="(trip()!.status === 'open' || trip()!.status === 'in_progress') && currentUserRole() === 'host'">
                        <button *ngIf="confirmRemoveId() !== member.travelerId" class="button danger-outline small rate-btn" type="button" (click)="confirmRemoveId.set(member.travelerId)">Remove</button>
                        <ng-container *ngIf="confirmRemoveId() === member.travelerId">
                          <button class="button danger small" type="button" [disabled]="removingTravelerId() === member.travelerId" (click)="removeTraveler(member)">
                            {{ removingTravelerId() === member.travelerId ? 'Removing…' : 'Yes, remove' }}
                          </button>
                          <button class="button secondary small" type="button" (click)="confirmRemoveId.set(null)">Cancel</button>
                        </ng-container>
                      </ng-container>
                      <div class="member-tracking-row" *ngIf="currentUserRole() === 'host' && (tracking.session()?.status === 'active' || tracking.session()?.status === 'paused') && travelerDistanceLabel(member.travelerId) as d">
                        📍 {{ d }} away
                        <a *ngIf="callContactFor(member.travelerId) as c" [href]="'tel:' + c.phone" class="member-call-link">📞 Call</a>
                      </div>
                    </div>
                  </div>
                  <div class="inline-rate-form" *ngIf="ratingForTraveler() === member.travelerId">
                    <p><strong>Rate {{ member.travelerName }}</strong></p>
                    <div class="stars-row">
                      <button *ngFor="let s of starNums" type="button" class="star-btn" [class.star-on]="travelerRating >= s" (click)="travelerRating = s">★</button>
                    </div>
                    <textarea [(ngModel)]="travelerComment" name="travelerComment" rows="2" maxlength="2000" placeholder="Comment (optional)"></textarea>
                    <p class="request-error" *ngIf="reviewError()">{{ reviewError() }}</p>
                    <div class="inline-rate-actions">
                      <button class="button primary small" type="button" (click)="submitTravelerReview()" [disabled]="submittingReview() || travelerRating === 0">{{ submittingReview() ? 'Submitting...' : 'Submit' }}</button>
                      <button class="button secondary small" type="button" (click)="ratingForTraveler.set(null); reviewError.set('');">Cancel</button>
                    </div>
                  </div>
                </ng-container>
                <!-- Empty seats -->
                <div class="empty-seats-group" *ngIf="trip()!.seatsLeft > 0 && trip()!.status !== 'completed' && trip()!.status !== 'in_progress'">
                  <div class="empty-circles">
                    <div class="member-avatar-empty" *ngFor="let _ of emptySeats()"></div>
                    <div class="member-avatar-empty member-avatar-overflow" *ngIf="emptySeatsOverflow() > 0">+{{ emptySeatsOverflow() }}</div>
                  </div>
                  <span class="seats-left-text">{{ trip()!.seatsLeft }} Seat{{ trip()!.seatsLeft !== 1 ? 's' : '' }} Left</span>
                </div>
              </div>
            </div>

            <!-- ── Expenses: balances + itemized list ── -->
            <div class="mp-section mp-divider expense-card" *ngIf="expenseSplittingEnabled && !isUpcomingTrip()">
              <div class="expense-card-head">
                <h3>Trip Expenses</h3>
                <button class="button primary small" type="button" *ngIf="currentUserRole() === 'host' || currentUserRole() === 'member'" (click)="openAddExpenseModal()">+ Add expense</button>
              </div>

              <ng-container *ngIf="currentUserRole() === 'host' || currentUserRole() === 'member'; else expenseSignedOutTpl">

                <!-- Balance summary -->
                <div class="expense-balances" *ngIf="expenseBalances().length > 0">
                  <div class="eb-person" *ngFor="let g of expenseBalances()">
                    <div class="eb-head">
                      <img class="eb-avatar" [src]="avatarSrc(g.counterpartyName, g.counterpartyAvatarUrl)" [alt]="g.counterpartyName" />
                      <span class="eb-name">{{ g.counterpartyName }}<span class="eb-host-tag" *ngIf="g.isHost"> · Host</span></span>
                      <span class="eb-net" [class.eb-net-owe]="g.net < -0.5" [class.eb-net-owed]="g.net > 0.5" [class.eb-net-settled]="g.net >= -0.5 && g.net <= 0.5">
                        <ng-container *ngIf="g.net > 0.5">Owes you ₹{{ g.net | number:'1.0-0' }}</ng-container>
                        <ng-container *ngIf="g.net < -0.5">You owe ₹{{ -g.net | number:'1.0-0' }}</ng-container>
                        <ng-container *ngIf="g.net >= -0.5 && g.net <= 0.5">Settled up</ng-container>
                      </span>
                    </div>
                    <div class="eb-lines">
                      <div class="eb-line" *ngFor="let l of g.lines">
                        <span class="eb-line-text">
                          <ng-container *ngIf="l.direction === 'owe'">You owe {{ participantFirstName(g.counterpartyId) }}</ng-container>
                          <ng-container *ngIf="l.direction === 'owed'">{{ participantFirstName(g.counterpartyId) }} owes you</ng-container>
                          <strong>₹{{ l.amount | number:'1.0-0' }}</strong> · {{ l.notes }}
                        </span>
                        <ng-container [ngSwitch]="lineActionType(l)">
                          <button *ngSwitchCase="'mark_paid'" class="eb-btn eb-btn-primary" type="button" (click)="markSharePaid(l.expenseId)">Mark as paid</button>
                          <span *ngSwitchCase="'waiting'" class="eb-btn eb-btn-disabled">Waiting for {{ participantFirstName(g.counterpartyId) }}</span>
                          <span *ngSwitchCase="'settled'" class="eb-status eb-status-settled">Settled</span>
                          <span *ngSwitchCase="'disputed'" class="eb-status eb-status-disputed">Disputed</span>
                          <button *ngSwitchCase="'remind'" class="eb-btn eb-btn-ghost" type="button" (click)="remindBalance(g.counterpartyId)">Remind</button>
                          <span *ngSwitchCase="'pending_readonly'" class="eb-btn eb-btn-disabled">Pending</span>
                          <button *ngSwitchCase="'confirm'" class="eb-btn eb-btn-primary" type="button" (click)="confirmShareReceived(l.expenseId, g.counterpartyId)">Confirm received</button>
                        </ng-container>
                      </div>
                    </div>
                  </div>
                </div>
                <p class="eb-all-settled" *ngIf="expenses().length > 0 && expenseBalances().length === 0">You're all settled up</p>
                <p class="request-error" *ngIf="expenseActionError()">{{ expenseActionError() }}</p>

                <!-- Itemized list -->
                <div class="expense-list" *ngIf="expenses().length > 0">
                  <div class="expense-row" *ngFor="let e of expenses()">
                    <div class="er-top">
                      <div class="er-icon" [style.background]="expenseBadgeBg(e.expenseType)" [style.color]="expenseBadgeColor(e.expenseType)">
                        <ng-container [ngSwitch]="e.expenseType">
                          <svg *ngSwitchCase="'Fuel'" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M19.77 7.23l.01-.01-3.72-3.72L15 4.56l2.11 2.11c-.94.36-1.61 1.26-1.61 2.33 0 1.38 1.12 2.5 2.5 2.5.36 0 .69-.08 1-.21v7.21c0 .55-.45 1-1 1s-1-.45-1-1V14c0-1.1-.9-2-2-2h-1V5c0-1.1-.9-2-2-2H6c-1.1 0-2 .9-2 2v16h10v-7.5h1.5v5c0 1.38 1.12 2.5 2.5 2.5s2.5-1.12 2.5-2.5V9c0-.69-.28-1.32-.73-1.77zM18 10c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zM8 18v-4.5H6V18H4V5h8v13H8z"/></svg>
                          <svg *ngSwitchCase="'Tolls'" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-14c-3.31 0-6 2.69-6 6s2.69 6 6 6 6-2.69 6-6-2.69-6-6-6zm0 10c-2.21 0-4-1.79-4-4s1.79-4 4-4 4 1.79 4 4-1.79 4-4 4z"/></svg>
                          <svg *ngSwitchCase="'Food'" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
                          <svg *ngSwitchCase="'Stay'" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M2.5 19h19v2h-19v-2zm19.57-9.36c-.21-.8-1.04-1.28-1.84-1.06L14.92 10l-6.9-6.43-1.93.51 4.14 7.17-4.97 1.33-1.97-1.54-1.45.39 2.59 4.49 16.09-4.31c.81-.22 1.28-1.04 1.07-1.97z"/></svg>
                          <svg *ngSwitchDefault width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M20 3H4v10c0 2.21 1.79 4 4 4h6c2.21 0 4-1.79 4-4v-3h2c1.11 0 2-.89 2-2V5c0-1.11-.89-2-2-2zm0 5h-2V5h2v3zM4 19h16v2H4z"/></svg>
                        </ng-container>
                      </div>
                      <div class="er-body">
                        <p class="er-title">{{ e.notes || e.expenseType }}</p>
                        <div class="er-meta">{{ participantName(e.paidBy) }} paid · {{ e.expenseType }}</div>
                      </div>
                      <div class="er-amt"><span class="er-val">₹{{ e.amount | number:'1.0-0' }}</span><span class="er-cnt">{{ e.shares.length }} people</span></div>
                      <div class="er-actions">
                        <button class="icon-btn" *ngIf="canDisputeExpense(e)" type="button" title="Dispute your share" (click)="disputeShare(e.id)">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M14.4 6L14 4H5v17h2v-7h5.6l.4 2h7V6z"/></svg>
                        </button>
                        <button class="icon-btn" *ngIf="canModifyExpense(e)" type="button" title="Edit" (click)="editExpense(e)">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                        </button>
                        <button *ngIf="canModifyExpense(e) && confirmDeleteExpenseId() !== e.id" class="icon-btn icon-btn-danger" type="button" title="Delete" (click)="confirmDeleteExpenseId.set(e.id)">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
                        </button>
                        <button *ngIf="confirmDeleteExpenseId() === e.id" class="button danger small" type="button" [disabled]="deletingExpenseId() === e.id" (click)="deleteExpense(e)">
                          {{ deletingExpenseId() === e.id ? 'Deleting…' : 'Confirm?' }}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
                <p class="no-members" *ngIf="expenses().length === 0">
                  <ng-container *ngIf="trip()!.status === 'completed'">No expenses were logged for this trip.</ng-container>
                  <ng-container *ngIf="trip()!.status !== 'completed'">No expenses logged yet. Add one once costs start coming in.</ng-container>
                </p>
              </ng-container>
              <ng-template #expenseSignedOutTpl>
                <p class="no-members">Join this trip to view and log shared expenses.</p>
              </ng-template>
            </div>

            <!-- ── Reviews ── -->
            <div class="mp-section mp-divider reviews-card">
              <div class="rv-header">
                <div class="rv-title-row">
                  <h3>Reviews</h3>
                  <span class="rv-count-badge" *ngIf="hostReviews().length > 0">{{ hostReviews().length }} Reviews</span>
                </div>
                <a class="rv-view-all" *ngIf="hostReviews().length > 0" [routerLink]="['/users', trip()!.host.id, 'reviews']">View all</a>
              </div>
              <div class="rv-list" *ngIf="hostReviews().length > 0">
                <div class="rv-row" *ngFor="let r of hostReviews()">
                  <div class="rv-left">
                    <img class="rv-avatar" [src]="avatarSrc(r.reviewerName, r.reviewerAvatarUrl)" [alt]="r.reviewerName" />
                    <div class="rv-person">
                      <a class="rv-name member-link" [routerLink]="['/users', r.reviewerUserId]">{{ r.reviewerName }}</a>
                      <span class="rv-trips-with" *ngIf="r.tripsWithHost">{{ r.tripsWithHost }} trip{{ r.tripsWithHost !== 1 ? 's' : '' }} with {{ trip()!.host.name.split(' ')[0] }}</span>
                      <span class="rv-stars">{{ starDisplay(r.rating) }}</span>
                    </div>
                  </div>
                  <div class="rv-right">
                    <span class="rv-date">{{ r.createdAt | date:'d MMM yyyy' }}</span>
                    <p class="rv-comment" *ngIf="r.comment">{{ r.comment }}</p>
                  </div>
                </div>
              </div>
              <p class="no-members" *ngIf="hostReviews().length === 0">
                {{ trip()!.status === 'completed' ? 'No reviews submitted yet.' : 'Reviews will appear here after the trip is completed.' }}
              </p>
            </div>

          </div><!-- /main-panel -->
        </div><!-- /col-main -->

        <!-- RIGHT column (sticky sidebar) -->
        <div class="col-side">

          <!-- Booking / request card -->
          <div class="booking-card card">

            <!-- Price + Seats -->
            <div class="bk-head">
              <div class="bk-co-status" *ngIf="currentUserRole() === 'host' || currentUserRole() === 'member'" [class.bk-co-host]="currentUserRole() === 'host'">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>
                {{ currentUserRole() === 'host' ? "You're hosting this trip" : "You're on this trip" }}
              </div>
              <div class="bk-gender-badge" *ngIf="trip()!.genderPreference === 'women_only' || trip()!.genderPreference === 'men_only'" [class.bk-gender-women]="trip()!.genderPreference === 'women_only'" [class.bk-gender-men]="trip()!.genderPreference === 'men_only'">
                {{ trip()!.genderPreference === 'women_only' ? '♀ Women-only trip' : '♂ Men-only trip' }}
              </div>
              <div class="bk-price-row" *ngIf="trip()!.status === 'open' || trip()!.status === 'in_progress' || trip()!.status === 'completed'">
                <span class="bk-big-price">₹{{ effectiveSplitCost() | number:'1.0-0' }}</span>
                <span class="bk-per-person">/ person</span>
              </div>
              <div class="bk-seats-left"
                   *ngIf="trip()!.status === 'open' && trip()!.seatsLeft > 0">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>
                {{ trip()!.seatsLeft }} Seats Left
              </div>
            </div>

            <div class="bk-sep"></div>

            <!-- Departure + Pickup -->
            <div class="bk-info-section">
              <div class="bk-info-item">
                <span class="bk-info-label">Departure</span>
                <strong class="bk-info-val">{{ trip()!.departureDate | date:'EEE, d MMM yyyy' }}</strong>
                <span class="bk-info-sub" *ngIf="trip()!.departureTime">{{ trip()!.departureTime | readableTime }}</span>
              </div>
              <div class="bk-info-item" *ngIf="trip()!.meetingPoint">
                <span class="bk-info-label">Pickup Point</span>
                <strong class="bk-info-val">{{ trip()!.meetingPoint }}</strong>
              </div>
            </div>

            <div class="bk-sep"></div>

            <!-- CTA section -->
            <div class="bk-cta-section">

              <!-- Urgency -->
              <div class="bk-urgency" *ngIf="urgencyTier() && trip()!.status === 'open'"
                   [class.urg-crit]="urgencyTier() === 'critical'"
                   [class.urg-high]="urgencyTier() === 'high'"
                   [class.urg-med]="urgencyTier() === 'medium'">
                <span class="urg-dot"></span>{{ urgencyLabel() }}
              </div>

              <!-- Trip Health card: visible to host + members whenever the trip is in an exception state -->
              <div class="trip-health-card" *ngIf="tripHealth() as health" [class]="'th-' + currentTripBadge()">
                <div class="th-body">
                  <strong>{{ health.title }}</strong>
                  <p>{{ health.body }}</p>
                </div>
                <div class="bk-overdue-actions" *ngIf="currentTripBadge() === 'awaiting_host' && currentUserRole() === 'host'">
                  <button class="bk-overdue-btn bk-overdue-start" (click)="updateTripStatus('in_progress')">Mark as Started</button>
                  <button class="bk-overdue-btn bk-overdue-cancel" (click)="updateTripStatus('cancelled')">Cancel Trip</button>
                </div>
              </div>

              <!-- Verification Response card: approved travelers confirm whether the host arrived -->
              <div class="bk-notice review-prompt" *ngIf="showArrivalPrompt()">
                <ng-container *ngIf="!arrivalConfirmation()?.myResponse; else votedTpl">
                  <strong>Has the host arrived?</strong>
                  <p>Please let us know so we can confirm what happened with this trip.</p>
                  <p class="request-error" *ngIf="arrivalError()">{{ arrivalError() }}</p>
                  <div class="arrival-vote-row">
                    <button type="button" class="button primary small" [disabled]="submittingArrival()" (click)="submitArrivalResponse('arrived')">Yes, host arrived</button>
                    <button type="button" class="button danger-outline small" [disabled]="submittingArrival()" (click)="submitArrivalResponse('no_show')">No, host didn't arrive</button>
                  </div>
                </ng-container>
                <ng-template #votedTpl>
                  <strong>Thanks for confirming</strong>
                  <p>You said the host {{ arrivalConfirmation()!.myResponse === 'arrived' ? 'arrived' : 'did not arrive' }}. We'll notify everyone once this is resolved.</p>
                </ng-template>
                <p class="arrival-tally" *ngIf="arrivalConfirmation() as ac">{{ ac.arrivedCount + ac.noShowCount }} of {{ ac.minRequired }} needed responses so far.</p>
              </div>

              <!-- No-show reason picker: host explains / disputes a Host No-show verdict -->
              <div class="bk-notice review-prompt" *ngIf="showNoShowReasonForm()">
                <strong>What happened?</strong>
                <p>Participants reported you didn't arrive for this trip. Submitting a reason moves this to Under Review.</p>
                <select [(ngModel)]="noShowReason" name="noShowReason">
                  <option value="" disabled>Select a reason</option>
                  <option value="vehicle_breakdown">Vehicle breakdown</option>
                  <option value="medical_emergency">Medical emergency</option>
                  <option value="weather_issue">Weather issue</option>
                  <option value="accident">Accident</option>
                  <option value="cancelled_forgot_update">Cancelled but forgot to update</option>
                  <option value="other">Other</option>
                </select>
                <textarea [(ngModel)]="noShowDetails" name="noShowDetails" rows="3" maxlength="500" placeholder="Add any details (optional)"></textarea>
                <p class="request-error" *ngIf="noShowReasonError()">{{ noShowReasonError() }}</p>
                <button class="button primary full" type="button" [disabled]="submittingNoShowReason() || !noShowReason" (click)="submitNoShowReasonForm()">
                  {{ submittingNoShowReason() ? 'Submitting...' : 'Submit' }}
                </button>
              </div>

              <!-- Status notices (sold out, in progress, completed, cancelled) -->
              <div *ngIf="noticeForStatus(trip()!.status, trip()!.seatsLeft) as notice" class="bk-notice" [ngClass]="notice.cls">
                <strong>{{ notice.title }}</strong>
                <p>{{ notice.body }}</p>
                <a class="bk-browse-link" routerLink="/discover"
                   *ngIf="trip()!.status === 'in_progress' || trip()!.status === 'completed' || trip()!.status === 'cancelled'">
                  Browse similar trips →
                </a>
              </div>

              <!-- Live tracking (in-progress trips, participants only) -->
              <div class="tracking-block" *ngIf="trip()!.status === 'in_progress' && currentUserRole() === 'host'">
                <ng-container *ngIf="!tracking.session() || tracking.session()!.status === 'completed' || tracking.session()!.status === 'cancelled'; else hostSharingTpl">
                  <button type="button" class="tracking-start-btn" [disabled]="startingJourney()" (click)="startJourney()">
                    {{ startingJourney() ? 'Starting…' : '🚗 Start Journey — share live location' }}
                  </button>
                </ng-container>
                <ng-template #hostSharingTpl>
                  <ng-container *ngIf="tracking.session()!.status === 'paused'; else hostActiveTpl">
                    <div class="tracking-pause-row">
                      <div>
                        <strong>⏸ {{ tracking.session()!.pauseReason || 'Rest stop' }}</strong>
                        <span class="tracking-meta" *ngIf="pauseCountdownLabel() as c">{{ c }} remaining</span>
                      </div>
                      <button type="button" class="tracking-stop-btn" [disabled]="resumingJourney()" (click)="resumeJourney()">
                        {{ resumingJourney() ? 'Resuming…' : 'Resume journey' }}
                      </button>
                    </div>
                  </ng-container>
                  <ng-template #hostActiveTpl>
                    <div class="tracking-live-row">
                      <span class="tracking-live-dot"></span> Sharing your live location
                      <button type="button" class="tracking-pause-btn" [disabled]="pausingJourney()" (click)="pauseJourney()">
                        {{ pausingJourney() ? 'Starting stop…' : 'Stop here' }}
                      </button>
                      <button type="button" class="tracking-stop-btn" [disabled]="stoppingJourney()" (click)="stopJourney()">
                        {{ stoppingJourney() ? 'Stopping…' : 'Stop sharing' }}
                      </button>
                    </div>
                  </ng-template>
                </ng-template>
              </div>

              <div class="tracking-block" *ngIf="trip()!.status === 'in_progress' && currentUserRole() === 'member' && tracking.session() && tracking.session()!.status !== 'completed' && tracking.session()!.status !== 'cancelled'">
                <ng-container *ngIf="tracking.session()!.status === 'paused'; else memberActiveTpl">
                  <div class="tracking-pause-row">
                    <div>
                      <strong>⏸ Host stopped — {{ tracking.session()!.pauseReason || 'Rest stop' }}</strong>
                      <span class="tracking-meta" *ngIf="pauseCountdownLabel() as c">Resuming in {{ c }}</span>
                    </div>
                  </div>
                </ng-container>
                <ng-template #memberActiveTpl>
                  <div class="tracking-live-row" [class.tracking-offline]="tracking.hostOffline()">
                    <span class="tracking-live-dot" [class.tracking-dot-offline]="tracking.hostOffline()"></span>
                    <ng-container *ngIf="!tracking.hostOffline(); else hostOfflineTpl">
                      Host is on the way
                      <span class="tracking-meta" *ngIf="hostDistanceLabel() as d">— {{ d }} away{{ hostEtaLabel() ? ', ETA ' + hostEtaLabel() : '' }}</span>
                    </ng-container>
                    <ng-template #hostOfflineTpl>Host's location signal is stale — last update a moment ago</ng-template>
                  </div>
                </ng-template>
                <button type="button" class="tracking-share-btn" *ngIf="!tracking.arrivedPickup()" (click)="toggleMySharing()">
                  {{ tracking.sharing() ? '✓ Sharing your location with host' : "I'm leaving — share my location" }}
                </button>
              </div>

              <!-- SOS (in-progress trips, participants only) -->
              <div class="sos-block" *ngIf="trip()!.status === 'in_progress' && (currentUserRole() === 'host' || currentUserRole() === 'member')">
                <button type="button" class="sos-btn" (click)="openSos()">🆘 Emergency SOS</button>
              </div>

              <!-- Not logged in -->
              <ng-container *ngIf="trip()!.status === 'open' && !isFull() && !auth.isAuthenticated()">
                <a class="bk-join-btn" routerLink="/auth">Join This Trip</a>
                <p class="bk-status-line">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>
                  Trip is Open
                </p>
              </ng-container>

              <!-- Logged in, can join -->
              <ng-container *ngIf="trip()!.status === 'open' && !isFull() && auth.isAuthenticated() && currentUserRole() === 'none'">
                <div *ngIf="genderBlocked()" class="bk-notice gender-blocked-card">
                  <strong>{{ trip()!.genderPreference === 'women_only' ? '♀ Women only trip' : '♂ Men only trip' }}</strong>
                  <p>{{ genderBlockedMessage() }}</p>
                </div>
                <div *ngIf="!genderBlocked() && genderUnset()" class="bk-notice gender-unset-card">
                  <strong>Set your gender to join</strong>
                  <p>This trip has a gender preference. Please update your profile before requesting to join.</p>
                  <a class="button primary full" routerLink="/auth">Update profile</a>
                </div>
                <div *ngIf="!genderBlocked() && !genderUnset() && emailUnverified()" class="bk-notice verify-email-card">
                  <strong>Verify your email first</strong>
                  <p>Please verify your email address before requesting to join a trip.</p>
                  <a class="button primary full" routerLink="/verify-email">Verify email</a>
                </div>
                <ng-container *ngIf="!genderBlocked() && !genderUnset() && !emailUnverified()">
                  <form class="bk-join-form request-card" (ngSubmit)="submitRequest()">
                    <p class="bk-join-heading">Request to join</p>
                    <p class="request-error" *ngIf="requestError()">{{ requestError() }}</p>
                    <textarea [(ngModel)]="intro" name="intro" rows="3" maxlength="2000" placeholder="Short intro — who you are and why you want to join"></textarea>
                    <input [(ngModel)]="pickupPreference" name="pickupPreference" maxlength="180" placeholder="Pickup preference (e.g. Hebbal, or flexible)" />
                    <button class="bk-join-btn" type="submit" [disabled]="submittingRequest()">
                      <span *ngIf="submittingRequest()" class="btn-spinner"></span>
                      {{ submittingRequest() ? 'Sending...' : 'Join This Trip' }}
                    </button>
                  </form>
                  <p class="bk-fee-note" *ngIf="bookingFees.enabled()">Free to request. If the host approves you, a one-time ₹{{ bookingFees.fee() }} booking fee confirms your seat.</p>
                  <p class="bk-status-line">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>
                    Trip is Open
                  </p>
                </ng-container>
              </ng-container>

              <!-- Pending -->
              <div *ngIf="currentUserRole() === 'pending'" class="bk-notice pending-state">
                <strong>Request pending</strong>
                <p>Your join request is awaiting approval from the host.</p>
              </div>

              <!-- Approved, booking fee unpaid — seat is held until the deadline -->
              <div *ngIf="currentUserRole() === 'awaiting_payment'" class="bk-notice pay-state">
                <strong>🎉 You're approved! Confirm your seat</strong>
                <p>Pay the one-time ₹{{ bookingFees.fee() }} booking fee to confirm your seat and unlock the group chat and host's contact.</p>
                <p class="pay-deadline" *ngIf="paymentTimeLeft()">⏳ Seat held for {{ paymentTimeLeft() }} more</p>
                <button class="bk-join-btn" type="button" (click)="feeSheetMode.set('seat')">Pay ₹{{ bookingFees.fee() }} to confirm seat</button>
              </div>

              <!-- Rejected -->
              <div *ngIf="currentUserRole() === 'rejected'" class="bk-notice rejected-state">
                <strong>Request not approved</strong>
                <p>The host reviewed your request and decided not to add you to this trip.</p>
              </div>

              <!-- Withdrawn -->
              <ng-container *ngIf="currentUserRole() === 'withdrawn' || currentUserRole() === 'expired'">
                <div *ngIf="!showRerequestForm()" class="bk-notice withdrawn-state">
                  <strong>{{ currentUserRole() === 'expired' ? 'Your seat was released' : 'You withdrew from this trip' }}</strong>
                  <p>{{ currentUserRole() === 'expired' ? 'The booking fee wasn\'t paid in time. Still want to go?' : 'Your seat was released. Changed your mind?' }}</p>
                  <button class="bk-join-btn" *ngIf="trip()!.status === 'open' && !isFull() && isUpcomingTrip()" (click)="showRerequestForm.set(true)">Request to join again</button>
                </div>
                <form *ngIf="showRerequestForm()" class="bk-join-form" (ngSubmit)="submitRequest()">
                  <p class="bk-join-heading">Request to join again</p>
                  <p class="request-error" *ngIf="requestError()">{{ requestError() }}</p>
                  <textarea [(ngModel)]="intro" name="intro" rows="3" maxlength="2000" placeholder="Short intro — who you are and why you want to join"></textarea>
                  <input [(ngModel)]="pickupPreference" name="pickupPreference" maxlength="180" placeholder="Pickup preference" />
                  <div style="display:flex;gap:10px">
                    <button class="bk-join-btn" type="submit" style="flex:1" [disabled]="submittingRequest()">
                      <span *ngIf="submittingRequest()" class="btn-spinner"></span>
                      {{ submittingRequest() ? 'Sending...' : 'Send request' }}
                    </button>
                    <button class="button secondary" type="button" (click)="showRerequestForm.set(false)">Cancel</button>
                  </div>
                </form>
              </ng-container>

              <!-- Removed by host -->
              <div *ngIf="currentUserRole() === 'removed'" class="bk-notice rejected-state">
                <strong>You were removed from this trip</strong>
                <p>The host removed you from this trip and your seat was released.</p>
              </div>

              <!-- Member withdraw (open trip) -->
              <ng-container *ngIf="currentUserRole() === 'member' && trip()!.status === 'open' && isUpcomingTrip()">
                <div class="withdraw-row" *ngIf="!confirmWithdraw()">
                  <button class="button danger-outline full" (click)="confirmWithdraw.set(true)">Withdraw from trip</button>
                </div>
                <div class="withdraw-confirm" *ngIf="confirmWithdraw()">
                  <p class="withdraw-warn">Are you sure? Your seat will open up for other travelers.</p>
                  <div class="withdraw-btns">
                    <button class="button danger" [disabled]="withdrawing()" (click)="submitWithdraw()">
                      <span *ngIf="withdrawing()" class="btn-spinner"></span>
                      {{ withdrawing() ? 'Withdrawing…' : 'Yes, withdraw' }}
                    </button>
                    <button class="button secondary" (click)="confirmWithdraw.set(false)">Cancel</button>
                  </div>
                </div>
              </ng-container>

              <!-- Host actions -->
              <ng-container *ngIf="currentUserRole() === 'host'">
                <p class="bk-status-line" style="color:var(--blue)">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>
                  Your trip
                </p>
                <a *ngIf="trip()!.status !== 'cancelled' && trip()!.status !== 'completed'" class="button outline small full" [routerLink]="['/trips', trip()!.id, 'edit']">Edit trip details</a>
                <button *ngIf="trip()!.status === 'in_progress'" class="button primary small full" (click)="updateTripStatus('completed')">Mark as Completed</button>
                <a *ngIf="trip()!.status !== 'cancelled' && trip()!.status !== 'completed'" class="button secondary small full" [routerLink]="['/trips', trip()!.id, 'requests']">View Requests</a>
              </ng-container>

              <!-- Review prompt (member, genuinely completed — not mid-verification/no-show/disputed) -->
              <div *ngIf="currentTripBadge() === 'completed' && currentUserRole() === 'member'" class="bk-notice review-prompt">
                <ng-container *ngIf="!hasReviewedHost(); else hostRatedTpl">
                  <strong>Rate your experience</strong>
                  <p>How was your trip with {{ trip()!.host.name }}?</p>
                  <div class="stars-row">
                    <button *ngFor="let s of starNums" type="button" class="star-btn" [class.star-on]="hostRating >= s" (click)="hostRating = s">★</button>
                  </div>
                  <textarea [(ngModel)]="hostReviewComment" name="hostReviewComment" rows="3" maxlength="2000" placeholder="Comment (optional)"></textarea>
                  <p class="request-error" *ngIf="reviewError()">{{ reviewError() }}</p>
                  <button class="button primary full" type="button" (click)="submitHostReview()" [disabled]="submittingReview() || hostRating === 0">
                    {{ submittingReview() ? 'Submitting...' : 'Submit review' }}
                  </button>
                </ng-container>
                <ng-template #hostRatedTpl>
                  <strong>Review submitted</strong>
                  <p>You've already rated this trip. Thank you for your feedback.</p>
                </ng-template>
              </div>

            </div><!-- /bk-cta-section -->

            <!-- Chat row (member or host, active trip) -->
            <ng-container *ngIf="(currentUserRole() === 'member' || currentUserRole() === 'host') && (trip()!.status === 'open' || trip()!.status === 'in_progress')">
              <div class="bk-sep"></div>
              <div class="bk-chat-row">
                <div class="bk-chat-info">
                  <span class="bk-chat-label">Trip chat</span>
                  <strong class="bk-chat-title">Open Group Chat</strong>
                </div>
                <a class="bk-chat-btn" [routerLink]="['/trips', trip()!.id, 'chat']" aria-label="Open group chat">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/></svg>
                </a>
              </div>
              <div class="bk-call-row" *ngFor="let c of callContacts()">
                <div class="bk-chat-info">
                  <span class="bk-chat-label">{{ c.isHost ? 'Call host' : 'Call traveler' }}</span>
                  <strong class="bk-chat-title">{{ c.name }}</strong>
                </div>
                <a class="bk-call-btn" [href]="'tel:' + c.phone" [attr.aria-label]="'Call ' + c.name">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.24.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/></svg>
                </a>
              </div>
            </ng-container>

            <div class="bk-sep"></div>

            <!-- Save + Share -->
            <div class="bk-actions-row">
              <button class="bk-action-btn" type="button" (click)="toggleSave()">
                <svg width="15" height="15" viewBox="0 0 24 24" [attr.fill]="isSaved() ? '#f43f5e' : 'none'" [attr.stroke]="isSaved() ? '#f43f5e' : 'currentColor'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
                Save Trip
              </button>
              <div class="bk-action-sep"></div>
              <button class="bk-action-btn" type="button" (click)="shareTrip()">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
                Share Trip
              </button>
            </div>

          </div><!-- /booking-card -->

          <!-- Host card — Social Profile Card (Type 2) -->
          <div class="card hc2-card">

            <!-- Cover + avatar -->
            <div class="hc2-cover">
              <img class="hc2-cover-img" [src]="tripImage(trip()!)" alt="cover" />
              <div class="hc2-cover-overlay"></div>
              <span class="hc2-hosted-badge">
                <svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor"><path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z"/></svg>
                Hosted by
              </span>
            </div>
            <div class="hc2-avatar-wrap">
              <img class="hc2-avatar" [src]="avatarSrc(trip()!.host.name, trip()!.host.avatarUrl)" [alt]="trip()!.host.name" />
              <span class="hc2-verified-dot" *ngIf="trip()!.host.verified">
                <svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>
              </span>
            </div>

            <!-- Body -->
            <div class="hc2-body">
              <a class="hc2-name host-link" [routerLink]="['/users', trip()!.host.id]">{{ trip()!.host.name }}</a>
              <span class="member-verified-badge hc2-verified-badge" *ngIf="trip()!.host.verified">
                <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>
                Verified Host
              </span>
              <div class="hc2-role-row">
                <span class="hc2-role" *ngIf="trip()!.host.role">{{ hostRoleLabel(trip()!.host.role!) }}</span>
                <span class="hc2-gender-dot" *ngIf="trip()!.host.gender && trip()!.host.gender !== 'prefer_not_to_say'">·</span>
                <span class="hc2-gender" *ngIf="trip()!.host.gender && trip()!.host.gender !== 'prefer_not_to_say'">{{ hostGenderLabel(trip()!.host.gender!) }}</span>
              </div>
              <p class="hc2-bio" *ngIf="trip()!.host.bio">{{ trip()!.host.bio }}</p>

              <!-- Stats -->
              <div class="hc2-stats">
                <div class="hc2-stat">
                  <strong>{{ trip()!.host.tripsCompleted ?? 0 }}</strong>
                  <span>Trips</span>
                </div>
                <div class="hc2-stat">
                  <strong *ngIf="(trip()!.host.reviewCount ?? 0) > 0">★ {{ trip()!.host.rating }}</strong>
                  <strong *ngIf="!(trip()!.host.reviewCount ?? 0)">New</strong>
                  <span>Rating</span>
                </div>
                <div class="hc2-stat">
                  <strong>{{ trip()!.host.reviewCount ?? 0 }}</strong>
                  <span>Reviews</span>
                </div>
              </div>

              <!-- Interests -->
              <div class="hc2-tags" *ngIf="(trip()!.host.interests ?? []).length > 0">
                <span class="hc2-tag" *ngFor="let i of (trip()!.host.interests ?? []).slice(0,4)">{{ i }}</span>
              </div>

              <!-- City · Languages · Member since -->
              <div class="hc2-meta">
                <span class="hc2-meta-item" *ngIf="trip()!.host.city">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>
                  {{ trip()!.host.city }}
                </span>
                <span class="hc2-meta-item" *ngIf="(trip()!.host.languages ?? []).length > 0">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M12.87 15.07l-2.54-2.51.03-.03A17.52 17.52 0 0 0 14.07 6H17V4h-7V2H8v2H1v2h11.17C11.5 7.92 10.44 9.75 9 11.35 8.07 10.32 7.3 9.19 6.69 8h-2c.73 1.63 1.73 3.17 2.98 4.56l-5.09 5.02L4 19l5-5 3.11 3.11.76-2.04zM18.5 10h-2L12 22h2l1.12-3h4.75L21 22h2l-4.5-12zm-2.62 7l1.62-4.33L19.12 17h-3.24z"/></svg>
                  {{ (trip()!.host.languages ?? []).join(', ') }}
                </span>
                <span class="hc2-meta-item" *ngIf="trip()!.host.memberSince">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M17 12h-5v5h5v-5zM16 1v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2h-1V1h-2zm3 18H5V8h14v11z"/></svg>
                  Joined {{ trip()!.host.memberSince | date:'MMM yyyy' }}
                </span>
                <span class="hc2-meta-item" *ngIf="trip()!.host.vehicleInfo">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16C5.67 16 5 15.33 5 14.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z"/></svg>
                  {{ trip()!.host.vehicleInfo }}
                </span>
              </div>

              <!-- Response info -->
              <div class="hc2-response" *ngIf="trip()!.host.responseRate || trip()!.host.responseTime">
                <span class="hc2-response-dot"></span>
                <span class="hc2-response-text">
                  <ng-container *ngIf="trip()!.host.responseRate">{{ trip()!.host.responseRate }}% response rate</ng-container>
                  <ng-container *ngIf="trip()!.host.responseRate && trip()!.host.responseTime"> · </ng-container>
                  <ng-container *ngIf="trip()!.host.responseTime">{{ trip()!.host.responseTime }}</ng-container>
                </span>
              </div>

              <!-- Actions -->
              <div class="hc2-actions">
                <a class="hc2-btn-primary" [routerLink]="['/users', trip()!.host.id]">View Profile</a>
                <a class="hc2-btn-secondary" *ngIf="currentUserRole() === 'member' || currentUserRole() === 'host'" [routerLink]="['/trips', trip()!.id, 'chat']">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/></svg>
                  Group chat
                </a>
                <button type="button" class="hc2-btn-secondary" *ngIf="currentUserRole() !== 'member' && currentUserRole() !== 'host'" [disabled]="messagingHost()" (click)="messageHost()">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/></svg>
                  {{ messagingHost() ? 'Opening…' : 'Message host' }}
                </button>
              </div>
            </div>
          </div>

          <!-- Why travel with us -->
          <div class="card wtw-card">
            <h3 class="wtw-heading">Why travel with us?</h3>
            <ul class="wtw-list">
              <li class="wtw-item">
                <svg class="wtw-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2L4 6v6c0 5.25 3.5 10.15 8 11.35C16.5 22.15 20 17.25 20 12V6L12 2z"/><path d="M9 12l2 2 4-4"/></svg>
                <span>Verified &amp; trusted members</span>
              </li>
              <li class="wtw-item">
                <svg class="wtw-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2L4 6v6c0 5.25 3.5 10.15 8 11.35C16.5 22.15 20 17.25 20 12V6L12 2z"/></svg>
                <span>Safe &amp; secure travel</span>
              </li>
              <li class="wtw-item">
                <svg class="wtw-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 12a8 8 0 0 1 8-8"/><path d="M20 12a8 8 0 0 1-8 8"/><polyline points="1 4 4 4 4 7"/><polyline points="23 20 20 20 20 17"/></svg>
                <span>Flexible plans</span>
              </li>
              <li class="wtw-item">
                <svg class="wtw-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                <span>24/7 support</span>
              </li>
            </ul>
          </div>

          <!-- You may also like -->
          <div class="card similar-card" *ngIf="relatedTrips().length > 0">
            <h3>You may also like</h3>
            <div class="similar-list">
              <a class="similar-item" *ngFor="let t of relatedTrips()" [routerLink]="['/trips', tripSlug(t.origin, t.destination, t.id)]">
                <img class="similar-img" [src]="tripImage(t)" [alt]="t.title" />
                <div class="similar-info">
                  <span class="similar-title" [title]="t.title">{{ t.title }}</span>
                  <span class="similar-dates">{{ t.departureDate | date:'d' }}<ng-container *ngIf="t.endDate"> - {{ t.endDate | date:'d' }}</ng-container> {{ t.departureDate | date:'MMM' }}</span>
                  <span class="similar-price">₹{{ t.estimatedSplit | number:'1.0-0' }} / person</span>
                  <span class="similar-seats">{{ t.seatsLeft }} seat{{ t.seatsLeft !== 1 ? 's' : '' }} left</span>
                </div>
              </a>
            </div>
            <a class="similar-explore" routerLink="/discover">Explore more trips →</a>
          </div>

        </div><!-- /col-side -->

      </div><!-- /page-body -->

      <!-- SOS modal (top-level, outside col-side's sticky stacking context) -->
      <div class="sos-overlay" *ngIf="showSosPanel()" (click)="closeSos()">
        <div class="sos-panel" (click)="$event.stopPropagation()">
          <ng-container *ngIf="!sosSent(); else sosSentTpl">
            <h3>🆘 Emergency SOS</h3>
            <p>If you're in immediate danger, call emergency services first.</p>
            <a href="tel:112" class="sos-call-btn">📞 Call 112</a>
            <button type="button" class="sos-alert-btn" [disabled]="sendingSos()" (click)="sendSos()">
              {{ sendingSos() ? 'Alerting…' : 'Also alert CoRoute support' }}
            </button>
            <p class="sos-error" *ngIf="sosError()">Couldn't reach support right now — please retry, or call 112 above if this is urgent.</p>
            <button type="button" class="sos-cancel-btn" (click)="closeSos()">Cancel</button>
          </ng-container>
          <ng-template #sosSentTpl>
            <h3>Support has been alerted</h3>
            <p>We've recorded your SOS with this trip's details{{ sosHasLocation() ? ' and your current location' : '' }}. If you're still in danger, call 112 now.</p>
            <p class="sos-followup">If someone on this trip made you feel unsafe, you can block or report them from their profile once you're safe.</p>
            <button type="button" class="sos-close-btn" (click)="closeSos()">Close</button>
          </ng-template>
        </div>
      </div>

      <!-- Booking fee pay sheet -->
      <app-booking-fee-sheet
        *ngIf="feeSheetMode() && trip()"
        [tripId]="trip()!.id"
        [tripTitle]="trip()!.title"
        [hostName]="trip()!.host.name"
        [mode]="feeSheetMode()!"
        (paid)="onBookingFeePaid()"
        (closed)="feeSheetMode.set(null)"></app-booking-fee-sheet>

      <!-- Add / edit expense modal -->
      <div class="exp-modal-overlay" *ngIf="expenseModalOpen()" (click)="closeExpenseModal()">
        <div class="exp-modal" (click)="$event.stopPropagation()" role="dialog" aria-modal="true">
          <div class="exp-modal-head">
            <h2>{{ editingExpenseId() ? 'Edit expense' : 'Add expense' }}</h2>
            <button class="close-btn" type="button" aria-label="Close" (click)="closeExpenseModal()">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
          <div class="exp-modal-body">
            <div class="exp-amount-row">
              <span class="exp-cur">₹</span>
              <input type="number" min="1" max="100000" [(ngModel)]="expenseAmount" name="expenseAmount" placeholder="0" />
            </div>
            <div>
              <span class="field-label">Category</span>
              <div class="exp-cat-row">
                <button *ngFor="let t of expenseTypes" type="button" class="exp-cat-chip" [class.active]="expenseCategory === t" (click)="expenseCategory = t">{{ t }}</button>
              </div>
            </div>
            <div>
              <span class="field-label">Notes <span class="field-label-optional">(optional)</span></span>
              <input class="notes-input" [(ngModel)]="expenseNotes" name="expenseNotes" maxlength="255" placeholder="e.g. Petrol at Kushalnagar" />
            </div>
            <div>
              <span class="field-label">Paid by</span>
              <div class="exp-payer-row">
                <button *ngFor="let p of tripParticipants()" type="button" class="exp-payer-chip" [class.active]="expensePayerId() === p.id" (click)="expensePayerId.set(p.id)">
                  <img class="exp-avatar-sm" [src]="avatarSrc(p.name, p.avatarUrl)" [alt]="p.name" />
                  {{ p.id === auth.user()?.id ? 'You' : p.name.split(' ')[0] }}
                </button>
              </div>
            </div>
            <div>
              <div class="exp-split-head">
                <span class="field-label">Split between</span>
                <button class="exp-toggle-all" type="button" (click)="toggleExpenseSelectAll()">{{ expenseSelectedIds().size === tripParticipants().length ? 'Clear all' : 'Select all' }}</button>
              </div>
              <div class="exp-participant-list">
                <div class="exp-participant-row" *ngFor="let p of tripParticipants()" [class.checked]="expenseSelectedIds().has(p.id)" (click)="toggleExpenseParticipant(p.id)">
                  <span class="exp-check">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>
                  </span>
                  <img class="exp-avatar-sm" [src]="avatarSrc(p.name, p.avatarUrl)" [alt]="p.name" />
                  <span class="exp-p-name">{{ p.id === auth.user()?.id ? 'You' : p.name }}<span>{{ p.isHost ? 'Host' : 'Traveler' }}</span></span>
                  <span class="exp-p-share">{{ expenseSelectedIds().has(p.id) ? ('₹' + (expensePreviewShare() | number:'1.0-0')) : '—' }}</span>
                </div>
              </div>
            </div>
            <p class="request-error" *ngIf="expenseError()">{{ expenseError() }}</p>
          </div>
          <div class="exp-modal-foot">
            <button class="button primary full" type="button" [disabled]="savingExpense()" (click)="saveExpenseModal()">
              {{ savingExpense() ? 'Saving…' : (editingExpenseId() ? 'Save changes' : 'Save expense') }}
            </button>
          </div>
        </div>
      </div>

      <!-- Mobile sticky CTA -->
      <div class="sticky-bar" *ngIf="stickyCta() as cta">
        <div class="sticky-urg" *ngIf="urgencyTier()"
             [class.surg-crit]="urgencyTier() === 'critical'"
             [class.surg-high]="urgencyTier() === 'high'"
             [class.surg-med]="urgencyTier() === 'medium'">
          <span class="surg-dot"></span>{{ urgencyLabel() }}
        </div>
        <div class="sticky-main">
          <div class="sticky-price" *ngIf="effectiveSplitCost()">
            <strong>₹{{ effectiveSplitCost() | number:'1.0-0' }}</strong>
            <span>per person</span>
          </div>
          <div class="sticky-cta-wrap">
            <a *ngIf="cta.href" class="button primary sticky-btn" [routerLink]="cta.href">{{ cta.label }}</a>
            <button *ngIf="!cta.href" class="button primary sticky-btn" (click)="cta.action && cta.action()">{{ cta.label }}</button>
            <span *ngIf="cta.sub" class="sticky-sub">{{ cta.sub }}</span>
          </div>
        </div>
      </div>

    </ng-container>
  `,
  styles: [`
    /* ── Hero ── */
    .hero { position:relative; width:100%; height:420px; border-radius:20px; overflow:hidden; margin-bottom:20px; }
    .hero-img { position:absolute; inset:0; background-size:cover; background-position:center; width:100%; height:100%; }
    .hero-overlay { position:absolute; inset:0; background:linear-gradient(to bottom, rgba(0,0,0,.08) 0%, rgba(0,0,0,.18) 40%, rgba(0,0,0,.78) 100%); }

    /* top bar */
    .hero-top-bar { position:absolute; top:0; left:0; right:0; z-index:2; padding:14px 16px; display:flex; align-items:center; justify-content:space-between; gap:10px; }
    .hero-top-left { display:flex; align-items:center; gap:10px; min-width:0; }
    .hero-top-right { position:relative; display:flex; align-items:center; gap:8px; flex-shrink:0; }
    .hero-top-chips { display:flex; gap:7px; flex-wrap:wrap; }
    .hi-chip { padding:5px 13px; border-radius:999px; font-size:12px; font-weight:700; background:rgba(255,255,255,.25); border:1px solid rgba(255,255,255,.45); color:#fff; backdrop-filter:blur(8px); white-space:nowrap; text-shadow:0 1px 4px rgba(0,0,0,.3); }
    .hi-chip-gender { font-weight:800; }
    .hi-chip-women { background:rgba(219,39,119,.85); border-color:rgba(255,255,255,.55); }
    .hi-chip-men { background:rgba(29,78,216,.85); border-color:rgba(255,255,255,.55); }
    .back-btn { display:inline-flex; align-items:center; justify-content:center; width:34px; height:34px; flex-shrink:0; border:none; border-radius:50%; background:rgba(0,0,0,.38); backdrop-filter:blur(8px); color:#fff; cursor:pointer; transition:background .15s; }
    .back-btn:hover { background:rgba(0,0,0,.6); }
    @keyframes heart-pop { 0% { transform:scale(1); } 35% { transform:scale(1.55); } 65% { transform:scale(0.82); } 100% { transform:scale(1); } }
    .heart-pop { animation:heart-pop .38s cubic-bezier(.36,.07,.19,.97) forwards; }
    .hero-action-btn { width:34px; height:34px; border:none; border-radius:50%; background:rgba(0,0,0,.38); backdrop-filter:blur(8px); color:#fff; cursor:pointer; display:flex; align-items:center; justify-content:center; transition:background .15s, transform .12s; }
    .hero-action-btn:hover { background:rgba(0,0,0,.6); }
    .hero-action-btn:active { transform:scale(0.82); }
    .hero-action-btn.saved { color:#f43f5e; }
    .copy-toast { position:absolute; top:calc(100% + 8px); right:0; background:#111; color:#fff; font-size:12px; font-weight:700; padding:6px 12px; border-radius:8px; white-space:nowrap; pointer-events:none; }

    /* bottom */
    .hero-bottom { position:absolute; bottom:0; left:0; right:0; padding:20px 24px 24px; z-index:1; }
    .pending-photo-badge { display:inline-block; margin-bottom:8px; padding:3px 10px; border-radius:999px; background:rgba(255,255,255,.92); color:#a07800; font-size:11px; font-weight:800; }
    .hero-title { margin:0 0 10px; font-family:var(--font-display); font-size:clamp(20px,2.6vw,34px); line-height:1.1; color:#fff; text-shadow:0 2px 12px rgba(0,0,0,.4); }
    .hero-route-row { display:flex; align-items:center; gap:8px; margin-bottom:10px; color:#fff; font-size:15px; font-weight:800; text-shadow:0 1px 8px rgba(0,0,0,.4); }
    .hero-route-row svg { flex-shrink:0; opacity:.85; }
    .hero-date-row { display:flex; align-items:center; gap:7px; margin-bottom:14px; color:rgba(255,255,255,.88); font-size:13px; font-weight:600; }
    .hero-date-row svg { flex-shrink:0; opacity:.85; }
    .hero-badges { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
    .hi-badge { display:inline-flex; align-items:center; gap:5px; padding:5px 12px; border-radius:999px; font-size:11px; font-weight:800; backdrop-filter:blur(6px); }
    .hi-seats { background:rgba(22,163,74,.9); color:#fff; border:none; font-size:13px; padding:7px 16px; }
    .hi-seats-high { background:rgba(234,88,12,.9) !important; }
    .hi-seats-crit { background:rgba(225,29,72,.92) !important; animation:seat-pulse 1.2s ease-in-out infinite; }
    @keyframes seat-pulse { 0%,100% { opacity:1; } 50% { opacity:.7; } }
    .hi-price { background:rgba(0,0,0,.48); color:#fff; border:1px solid rgba(255,255,255,.2); font-size:13px; padding:7px 16px; }
    .hi-status { background:rgba(255,255,255,.16); color:#fff; border:1px solid rgba(255,255,255,.3); }
    .hi-open { background:rgba(16,200,130,.3); color:#fff; border:1px solid rgba(16,200,130,.55); }
    .hi-sold_out { background:rgba(240,197,80,.3); color:#fff; border:1px solid rgba(240,197,80,.55); }
    .hi-in_progress { background:rgba(18,105,243,.35); color:#fff; border:1px solid rgba(18,105,243,.55); }
    .hi-completed { background:rgba(124,92,191,.35); color:#fff; border:1px solid rgba(124,92,191,.55); }
    .hi-cancelled { background:rgba(178,67,49,.35); color:#fff; border:1px solid rgba(178,67,49,.55); }
    .hi-awaiting_host { background:rgba(240,197,80,.35); color:#fff; border:1px solid rgba(240,197,80,.6); }
    .hi-pending_verification { background:rgba(240,197,80,.35); color:#fff; border:1px solid rgba(240,197,80,.6); }
    .hi-host_no_show { background:rgba(178,67,49,.4); color:#fff; border:1px solid rgba(178,67,49,.6); }
    .hi-under_review { background:rgba(240,197,80,.35); color:#fff; border:1px solid rgba(240,197,80,.6); }
    .hi-outcome_unknown { background:rgba(148,163,184,.35); color:#fff; border:1px solid rgba(148,163,184,.55); }
    .hi-expired { background:rgba(148,163,184,.35); color:#fff; border:1px solid rgba(148,163,184,.55); }

    /* ── Page body ── */
    .page-body { display:grid; grid-template-columns:minmax(0,1fr) 300px; gap:24px; align-items:start; padding-top:24px; padding-bottom:60px; }
    .col-main, .col-side { min-width:0; }

    /* ── Main panel container ── */
    .main-panel { background:#fff; border-radius:20px; overflow:hidden; border:1px solid var(--line); box-shadow:0 4px 20px rgba(20,69,128,.08); }
    .main-panel .hero { border-radius:0; margin:0; }

    /* ── Section layout inside main-panel ── */
    .mp-section { padding:22px 24px; }
    .mp-divider { border-top:none; position:relative; }
    .mp-divider::before { content:''; display:block; position:absolute; top:0; left:24px; right:24px; height:1px; background:var(--line); }
    .mp-tags { display:flex; flex-wrap:wrap; gap:8px; padding:0 24px 18px; }

    /* ── Sub-box: bordered box for Timeline, Expenses ── */
    .sub-box { border:1px solid var(--line); border-radius:16px; overflow:hidden; padding:16px 18px; margin-top:14px; }
    .sub-box .tl-day-hd:first-child { margin-top:0; }
    .sub-box .expense-list { padding:0; }

    /* h3 inside mp-section */
    .mp-section h3 { margin:0 0 4px; font-size:18px; font-weight:800; color:var(--ink); font-family:var(--font-display); letter-spacing:-.01em; }
    .mp-section .members-header h3 { margin:0; }

    /* ── Stats strip ── */
    .stats-strip { display:grid; grid-template-columns:repeat(4,1fr); background:#f7faff; border:1px solid var(--line); border-radius:14px; overflow:hidden; }
    .stat-cell { padding:18px 18px; display:flex; flex-direction:row; align-items:flex-start; justify-content:flex-start; gap:12px; border-right:1px solid var(--line); }
    .stat-cell:last-child { border-right:none; }
    .stat-icon { color:var(--ink); flex-shrink:0; margin-top:3px; opacity:.75; }
    .stat-text { display:flex; flex-direction:column; gap:2px; }
    .stat-label { font-size:10px; font-weight:700; color:var(--body); text-transform:uppercase; letter-spacing:.08em; }
    .stat-val { font-size:18px; font-weight:900; color:var(--ink); line-height:1.15; font-family:var(--font-display); letter-spacing:-.02em; }
    .stat-sub { font-size:11px; color:var(--body); font-weight:500; line-height:1.4; }

    /* ── Cards (sidebar only) ── */
    .card { background:#fff; border:1px solid var(--line); box-shadow:0 4px 16px rgba(20,69,128,.06); border-radius:20px; padding:20px; margin-bottom:20px; }
    .card h3 { margin:0 0 16px; font-size:18px; font-weight:800; color:var(--ink); font-family:var(--font-display); letter-spacing:-.01em; }
    .col-side .card { margin-bottom:0; }

    /* ── About ── */
    .about-card h3 { margin-bottom:12px; }
    .desc-text { margin:0 0 14px; color:var(--ink); font-size:14px; line-height:1.75; opacity:.8; white-space:pre-line; }
    .read-more-btn { background:none; border:none; color:var(--blue); font-size:13px; font-weight:700; cursor:pointer; padding:2px 0; margin-bottom:14px; display:block; }
    /* Amenity badge row */
    .tag-badges-row { display:flex; flex-wrap:wrap; gap:8px; margin-top:4px; }
    .tag-badge { display:inline-flex; align-items:center; gap:7px; border:1.5px solid var(--line); border-radius:999px; background:#fff; padding:7px 14px; }
    .tag-badge-icon { display:flex; align-items:center; justify-content:center; flex-shrink:0; }
    .tag-badge-label { font-size:13px; font-weight:600; color:var(--ink); white-space:nowrap; }

    /* ── Category chips ── */
    .cat-chip { padding:5px 10px; border-radius:999px; font-size:11px; font-weight:800; }
    .cat-chip-adventure { background:#fff3e0; color:#e65100; }
    .cat-chip-beach { background:#e0f7fa; color:#00666b; }
    .cat-chip-mountains { background:#e8f5e9; color:#1b5e20; }
    .cat-chip-road_trip { background:#f3e5f5; color:#5e2d91; }
    .cat-chip-workation { background:#e8eaf6; color:#1a237e; }

    /* ── Timeline ── */
    .timeline { display:flex; flex-direction:column; margin-bottom:4px; }
    .timeline-item { display:flex; gap:12px; align-items:flex-start; }
    .tl-time { width:68px; flex-shrink:0; font-size:12px; font-weight:700; color:var(--body); padding-top:2px; text-align:right; line-height:1.3; }
    .tl-spine { display:flex; flex-direction:column; align-items:center; flex-shrink:0; }
    .tl-dot { width:12px; height:12px; border-radius:50%; background:#16a34a; border:2px solid #fff; box-shadow:0 0 0 2px #16a34a; flex-shrink:0; margin-top:2px; }
    .tl-line { width:2px; flex:1; min-height:28px; background:#d1fae5; margin:4px 0; }
    .tl-body { flex:1; padding-bottom:20px; }
    .tl-body strong { display:block; font-size:14px; font-weight:800; color:var(--ink); line-height:1.3; }
    .tl-body span { display:block; font-size:13px; color:var(--body); margin-top:2px; font-weight:500; }
    .timeline-item:last-child .tl-body { padding-bottom:0; }
    .tl-day-hd { display:flex; align-items:baseline; gap:8px; margin:20px 0 10px; }
    .tl-day-hd:first-of-type { margin-top:0; }
    .tl-day-num { font-size:12px; font-weight:800; color:#16a34a; text-transform:uppercase; letter-spacing:.06em; }
    .tl-day-date { font-size:12px; color:var(--body); font-weight:500; }

    /* ── Journey Progress ── */
    .jp-section h3 { margin-bottom:20px; }
    .jp-mobile-only { display:none; }

    /* Track */
    .jp-track { display:flex; align-items:flex-start; overflow-x:auto; padding:4px 0 8px; gap:0; }
    .jp-node { display:flex; flex-direction:column; align-items:center; flex:1; min-width:72px; max-width:110px; gap:6px; padding:0; background:none; border:none; cursor:pointer; text-align:center; }
    .jp-dot { width:36px; height:36px; border-radius:50%; border:2px solid var(--line); background:#fff; display:flex; align-items:center; justify-content:center; flex-shrink:0; position:relative; transition:border-color .2s, background .2s; }
    .jp-node-done .jp-dot { background:#16a34a; border-color:#16a34a; color:#fff; }
    .jp-node-active .jp-dot { background:var(--blue); border-color:var(--blue); color:#fff; box-shadow:0 0 0 5px rgba(18,105,243,.15); }
    .jp-pulse-ring { width:10px; height:10px; background:#fff; border-radius:50%; }
    .jp-city { font-size:12px; font-weight:800; color:var(--ink); line-height:1.2; }
    .jp-days { font-size:11px; color:var(--body); font-weight:500; }
    .jp-lbl { font-size:10px; font-weight:700; letter-spacing:.04em; text-transform:uppercase; }
    .jp-lbl-done { color:#16a34a; }
    .jp-lbl-active { color:var(--blue); }
    .jp-lbl-up { color:#94a3b8; }
    .jp-connector { flex:1; height:2px; background:var(--line); margin-top:17px; min-width:12px; }
    .jp-conn-done { background:#16a34a; }
    .jp-conn-active { background:linear-gradient(90deg,#16a34a 60%,var(--line) 100%); }

    /* Current stop panel */
    .jp-panel { margin-top:16px; border-radius:16px; border:1px solid var(--line); overflow:hidden; }
    .jp-panel-active { border-color:var(--blue); box-shadow:0 2px 12px rgba(18,105,243,.1); }
    .jp-panel-body { display:flex; gap:0; }
    .jp-panel-text { flex:1; padding:18px 20px; min-width:0; }
    .jp-panel-eyebrow { display:block; font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:.06em; color:var(--blue); margin-bottom:4px; }
    .jp-panel-city { margin:0 0 14px; font-size:20px; font-weight:900; color:var(--ink); font-family:var(--font-display); letter-spacing:-.01em; }
    .jp-panel-photo { width:140px; min-width:140px; height:100%; object-fit:cover; display:block; }

    /* Activities */
    .jp-acts { display:flex; flex-direction:column; }
    .jp-act { display:flex; align-items:flex-start; gap:10px; }
    .jp-act-time { width:52px; flex-shrink:0; font-size:11px; font-weight:700; color:var(--body); padding-top:2px; text-align:right; }
    .jp-act-spine { display:flex; flex-direction:column; align-items:center; flex-shrink:0; }
    .jp-act-dot { width:10px; height:10px; border-radius:50%; background:var(--blue); flex-shrink:0; margin-top:3px; }
    .jp-act-dot-up { background:#94a3b8; }
    .jp-act-line { width:2px; flex:1; min-height:20px; background:#dbeafe; margin:3px 0; }
    .jp-act-label { font-size:13px; color:var(--ink); font-weight:500; padding-bottom:16px; line-height:1.4; }
    .jp-act:last-child .jp-act-label { padding-bottom:0; }

    /* Upcoming stop rows */
    .jp-upcoming-row { display:flex; align-items:center; gap:12px; padding:12px 16px; margin-top:8px; border-radius:12px; border:1px solid var(--line); background:#fff; width:100%; cursor:pointer; text-align:left; transition:border-color .15s; }
    .jp-upcoming-row:hover { border-color:var(--blue); }
    .jp-upcoming-open { border-color:var(--blue); background:#f0f5ff; }
    .jp-upcoming-icon { width:30px; height:30px; border-radius:50%; background:#f1f5f9; display:flex; align-items:center; justify-content:center; flex-shrink:0; color:#94a3b8; }
    .jp-upcoming-info { flex:1; display:flex; flex-direction:column; gap:1px; }
    .jp-upcoming-city { font-size:14px; font-weight:800; color:var(--ink); }
    .jp-upcoming-days { font-size:12px; color:var(--body); font-weight:500; }
    .jp-chevron { color:var(--body); transition:transform .2s; }
    .jp-chevron-open { transform:rotate(180deg); }
    .jp-upcoming-detail { padding:12px 16px 4px 16px; }
    .jp-completed-detail-hd { font-size:13px; font-weight:700; color:#16a34a; margin-bottom:8px; }

    /* ── Journey Progress: mobile-only compact stepper + unified list ── */
    .jp-stepper-wrap { margin-bottom:18px; }
    .jp-stepper-caption { font-size:13px; font-weight:800; color:var(--ink); margin-bottom:10px; }
    .jp-stepper-row { display:flex; align-items:center; }
    .jp-step-dot { width:24px; height:24px; border-radius:50%; border:2px solid var(--line); background:#fff; display:flex; align-items:center; justify-content:center; flex-shrink:0; }
    .jp-step-done { background:#16a34a; border-color:#16a34a; color:#fff; }
    .jp-step-active { background:var(--blue); border-color:var(--blue); box-shadow:0 0 0 4px rgba(18,105,243,.15); }
    .jp-step-active .jp-pulse-ring { width:7px; height:7px; }
    .jp-step-line { flex:1; height:2.5px; background:var(--line); min-width:16px; }
    .jp-step-line-done { background:#16a34a; }

    .jp-list { display:flex; flex-direction:column; gap:8px; }
    .jp-row { border-radius:14px; border:1px solid var(--line); background:#fff; overflow:hidden; }
    .jp-row-active { border-color:var(--blue); }
    .jp-row-head { display:flex; align-items:center; gap:12px; padding:12px 14px; width:100%; background:none; border:none; cursor:pointer; text-align:left; font-family:inherit; }
    .jp-row-icon { width:28px; height:28px; border-radius:50%; display:flex; align-items:center; justify-content:center; flex-shrink:0; }
    .jp-icon-completed { background:#e8faf4; color:#16a34a; }
    .jp-icon-in_progress { background:var(--soft); color:var(--blue); }
    .jp-icon-upcoming { background:#f1f5f9; color:#94a3b8; }
    .jp-row-info { flex:1; min-width:0; }
    .jp-row-info strong { display:block; font-size:14px; font-weight:800; color:var(--ink); }
    .jp-row-meta { display:flex; align-items:center; gap:6px; font-size:11.5px; color:var(--body); font-weight:600; margin-top:1px; }
    .jp-row-badge { font-size:10px; font-weight:800; text-transform:uppercase; letter-spacing:.04em; padding:2px 7px; border-radius:999px; }
    .jp-badge-completed { color:#16a34a; background:#e8faf4; }
    .jp-badge-in_progress { color:var(--blue); background:var(--soft); }
    .jp-badge-upcoming { color:#94a3b8; background:#f1f5f9; }
    .jp-row-photo { width:100%; height:110px; object-fit:cover; display:block; }
    .jp-row-acts { padding:0 16px 14px; }

    /* ── Rules ── */
    .rules-list { list-style:none; padding:0; margin:0; display:flex; flex-direction:column; gap:10px; }
    .rules-list li { display:flex; align-items:center; gap:8px; font-size:14px; line-height:1.5; color:var(--body); }
    .rule-icon { font-size:16px; flex-shrink:0; line-height:1; }


    /* ── Members ── */
    .members-header { display:flex; align-items:center; gap:12px; margin-bottom:18px; }
    .members-header h3 { margin:0; }
    .seats-badge { padding:4px 12px; border-radius:999px; background:var(--soft); font-size:12px; font-weight:700; color:var(--body); border:1px solid var(--line); }
    .seats-badge-full { background:#fff8e1; color:#a07800; border-color:#f0c550; }
    /* horizontal avatar row */
    .members-row { display:flex; flex-wrap:wrap; align-items:flex-start; gap:20px; }
    .member-item { display:flex; flex-direction:row; align-items:flex-start; gap:12px; }
    .member-avatar-wrap { position:relative; flex-shrink:0; }
    .member-avatar { width:52px; height:52px; border-radius:50%; object-fit:cover; display:block; }
    .member-check-icon { position:absolute; bottom:0; right:0; width:18px; height:18px; background:#16a34a; border-radius:50%; border:2px solid #fff; display:flex; align-items:center; justify-content:center; }
    .member-details { display:flex; flex-direction:column; gap:3px; padding-top:3px; }
    .member-name { font-size:14px; font-weight:700; color:var(--ink); text-decoration:none; line-height:1.2; }
    .member-name:hover { color:var(--blue); text-decoration:underline; }
    .member-role-lbl { font-size:12px; color:var(--body); font-weight:500; }
    .member-tracking-row { display:flex; align-items:center; gap:8px; margin-top:4px; font-size:11.5px; font-weight:700; color:#15803d; }
    .member-call-link { color:var(--blue-deep); text-decoration:none; }
    .member-verified-badge { display:inline-flex; align-items:center; gap:4px; margin-top:2px; padding:2px 8px 2px 6px; border-radius:999px; background:#dcfce7; color:#15803d; font-size:11px; font-weight:700; border:1px solid #bbf7d0; width:fit-content; }
    /* empty seats */
    .empty-seats-group { display:flex; flex-direction:column; align-items:center; gap:6px; }
    .empty-circles { display:flex; gap:10px; }
    .member-avatar-empty { width:52px; height:52px; border-radius:50%; border:2px dashed var(--line); }
    .member-avatar-overflow { display:flex; align-items:center; justify-content:center; border-style:solid; background:var(--soft); color:var(--body); font-size:13px; font-weight:800; }
    .seats-left-text { font-size:12px; font-weight:700; color:var(--blue); text-align:center; }
    /* rate form */
    .rated-badge { padding:3px 8px; border-radius:999px; font-size:11px; font-weight:700; background:#e8faf4; color:#0b5f4b; }
    .rate-btn { flex-shrink:0; }
    .inline-rate-form { padding:14px; border-radius:14px; background:#f8fbff; border:1px solid var(--line); display:grid; gap:10px; width:100%; }
    .inline-rate-form p { margin:0; font-size:14px; }
    .inline-rate-actions { display:flex; gap:10px; }
    /* kept for shared sections (split costs, etc) */
    .avatar { width:42px; height:42px; border-radius:50%; object-fit:cover; flex-shrink:0; }
    .avatar-sm { width:32px; height:32px; }
    .member-link, .host-link { color:inherit; text-decoration:none; }
    .member-link:hover, .host-link:hover { color:var(--blue); text-decoration:underline; }

    /* ── Reviews ── */
    .rv-header { display:flex; align-items:center; justify-content:space-between; margin-bottom:18px; }
    .rv-title-row { display:flex; align-items:center; gap:8px; }
    .rv-title-row h3 { margin:0; }
    .rv-count-badge { background:#eef2ff; color:var(--blue); font-size:12px; font-weight:700; padding:2px 10px; border-radius:999px; }
    .rv-view-all { font-size:13px; font-weight:700; color:var(--blue); text-decoration:none; }
    .rv-view-all:hover { text-decoration:underline; }
    .rv-list { display:flex; flex-direction:column; gap:12px; }
    .rv-row { display:flex; gap:14px; padding:16px; border:1px solid var(--line); border-radius:14px; align-items:flex-start; }
    .rv-left { display:flex; flex-direction:row; align-items:flex-start; gap:10px; width:150px; flex-shrink:0; }
    .rv-avatar { width:44px; height:44px; border-radius:50%; object-fit:cover; flex-shrink:0; }
    .rv-person { display:flex; flex-direction:column; gap:3px; }
    .rv-name { font-size:13px; font-weight:800; color:var(--ink); text-decoration:none; line-height:1.3; }
    .rv-name:hover { text-decoration:underline; }
    .rv-trips-with { font-size:11px; color:var(--body); line-height:1.3; }
    .rv-stars { font-size:13px; color:#f5a623; letter-spacing:1px; }
    .rv-right { flex:1; min-width:0; }
    .rv-date { display:block; font-size:11px; color:#6b9bd2; font-weight:500; text-align:right; margin-bottom:6px; }
    .rv-comment { margin:0; font-size:13px; color:var(--body); line-height:1.65; }

    /* ── Expenses: balances + itemized list ── */
    .expense-card-head { display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:16px; }
    .expense-card-head h3 { margin:0; }
    .field-label { font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:.08em; color:var(--body); margin-bottom:10px; display:block; }
    .field-label-optional { text-transform:none; font-weight:600; letter-spacing:0; }

    /* Balance summary */
    .expense-balances { display:flex; flex-direction:column; border:1px solid var(--line); border-radius:14px; overflow:hidden; margin-bottom:16px; }
    .eb-person { padding:14px 16px; border-bottom:1px solid var(--line); }
    .eb-person:last-child { border-bottom:none; }
    .eb-head { display:flex; align-items:center; gap:10px; }
    .eb-avatar { width:30px; height:30px; border-radius:50%; object-fit:cover; flex-shrink:0; }
    .eb-name { font-size:14px; font-weight:800; color:var(--ink); flex:1; }
    .eb-host-tag { font-weight:600; color:var(--body); }
    .eb-net { font-size:13px; font-weight:800; font-variant-numeric:tabular-nums; white-space:nowrap; }
    .eb-net-owe { color:#c2410c; }
    .eb-net-owed { color:#16a34a; }
    .eb-net-settled { color:var(--body); font-weight:700; }
    .eb-lines { display:flex; flex-direction:column; gap:8px; margin-top:10px; padding-left:40px; }
    .eb-line { display:flex; align-items:center; justify-content:space-between; gap:10px; font-size:12.5px; color:var(--body); }
    .eb-line strong { color:var(--ink); font-weight:800; font-variant-numeric:tabular-nums; margin-left:4px; }
    .eb-btn { border:none; border-radius:999px; padding:6px 13px; font-size:11.5px; font-weight:800; cursor:pointer; white-space:nowrap; flex-shrink:0; }
    .eb-btn-primary { background:var(--blue); color:#fff; }
    .eb-btn-ghost { background:var(--soft); color:var(--ink); }
    .eb-btn-disabled { background:none; color:var(--body); opacity:.7; padding:6px 0; }
    .eb-status { font-size:11.5px; font-weight:700; flex-shrink:0; }
    .eb-status-settled { color:#16a34a; }
    .eb-status-disputed { color:#b24331; }
    .eb-all-settled { text-align:center; padding:16px; color:#16a34a; font-size:13px; font-weight:700; background:#e8faf4; border-radius:14px; margin-bottom:16px; }

    /* Itemized expense list */
    .expense-list { display:flex; flex-direction:column; gap:10px; }
    .expense-row { border:1px solid var(--line); border-radius:14px; padding:13px 14px; }
    .er-top { display:flex; align-items:flex-start; gap:12px; }
    .er-icon { width:36px; height:36px; border-radius:10px; display:flex; align-items:center; justify-content:center; flex-shrink:0; }
    .er-body { flex:1; min-width:0; }
    .er-title { font-size:14px; font-weight:800; color:var(--ink); margin:0 0 2px; }
    .er-meta { font-size:12px; color:var(--body); }
    .er-amt { text-align:right; flex-shrink:0; }
    .er-val { font-size:14px; font-weight:800; color:var(--ink); font-variant-numeric:tabular-nums; display:block; }
    .er-cnt { font-size:11px; color:var(--body); font-weight:600; }
    .er-actions { display:flex; align-items:center; gap:4px; margin-left:4px; flex-shrink:0; }
    .icon-btn { width:28px; height:28px; border-radius:9px; border:none; background:var(--soft); color:var(--body); display:flex; align-items:center; justify-content:center; cursor:pointer; transition:background .15s, color .15s; }
    .icon-btn:hover { background:var(--line); color:var(--ink); }
    .icon-btn-danger:hover { background:#fff0ee; color:#b24331; }

    /* Add/edit expense modal */
    .exp-modal-overlay { position:fixed; inset:0; background:rgba(15,23,42,.5); z-index:220; display:flex; align-items:center; justify-content:center; padding:20px; }
    .exp-modal { width:100%; max-width:440px; max-height:88vh; background:#fff; border-radius:24px; box-shadow:0 24px 60px rgba(15,23,42,.28); display:flex; flex-direction:column; overflow:hidden; }
    .exp-modal-head { display:flex; align-items:center; justify-content:space-between; padding:18px 20px; border-bottom:1px solid var(--line); flex-shrink:0; }
    .exp-modal-head h2 { margin:0; font-family:var(--font-display); font-size:17px; font-weight:800; letter-spacing:-.01em; }
    .close-btn { width:32px; height:32px; border-radius:50%; border:none; background:var(--soft); color:var(--body); display:flex; align-items:center; justify-content:center; cursor:pointer; flex-shrink:0; }
    .close-btn:hover { background:var(--line); }
    .exp-modal-body { padding:20px; overflow-y:auto; display:flex; flex-direction:column; gap:20px; }
    .exp-amount-row { display:flex; align-items:baseline; justify-content:center; gap:6px; padding:4px 0; }
    .exp-cur { font-family:var(--font-display); font-size:26px; font-weight:800; color:var(--body); }
    .exp-amount-row input { width:auto; max-width:220px; border:none; background:none; outline:none; font-family:var(--font-display); font-size:40px; font-weight:900; letter-spacing:-.02em; color:var(--ink); text-align:center; }
    .exp-cat-row { display:flex; gap:8px; overflow-x:auto; padding-bottom:2px; }
    .exp-cat-chip { flex-shrink:0; border:1.5px solid var(--line); background:#fff; border-radius:14px; padding:9px 15px; cursor:pointer; color:var(--body); font-size:12px; font-weight:700; }
    .exp-cat-chip.active { border-color:var(--blue); background:var(--soft); color:var(--blue); }
    .exp-payer-row { display:flex; gap:8px; overflow-x:auto; padding-bottom:2px; }
    .exp-payer-chip { flex-shrink:0; display:flex; align-items:center; gap:8px; border:1.5px solid var(--line); background:#fff; border-radius:999px; padding:6px 14px 6px 6px; cursor:pointer; font-size:13px; font-weight:700; color:var(--ink); }
    .exp-payer-chip.active { border-color:var(--blue); background:var(--soft); color:var(--blue); }
    .exp-avatar-sm { width:22px; height:22px; border-radius:50%; object-fit:cover; flex-shrink:0; }
    .exp-split-head { display:flex; align-items:center; justify-content:space-between; margin-bottom:10px; }
    .exp-split-head .field-label { margin-bottom:0; }
    .exp-toggle-all { font-size:12px; font-weight:700; color:var(--blue); background:none; border:none; cursor:pointer; }
    .exp-participant-list { display:flex; flex-direction:column; gap:2px; }
    .exp-participant-row { display:flex; align-items:center; gap:12px; padding:9px 4px; border-radius:12px; cursor:pointer; }
    .exp-participant-row:hover { background:var(--soft); }
    .exp-check { width:20px; height:20px; border-radius:6px; border:1.5px solid var(--line); flex-shrink:0; display:flex; align-items:center; justify-content:center; }
    .exp-check svg { opacity:0; color:#fff; }
    .exp-participant-row.checked .exp-check { background:var(--blue); border-color:var(--blue); }
    .exp-participant-row.checked .exp-check svg { opacity:1; }
    .exp-p-name { flex:1; font-size:14px; font-weight:700; color:var(--ink); }
    .exp-p-name span { display:block; font-size:11px; font-weight:600; color:var(--body); margin-top:1px; }
    .exp-p-share { font-size:13px; font-weight:800; color:var(--ink); font-variant-numeric:tabular-nums; }
    .exp-participant-row:not(.checked) .exp-p-share { color:var(--body); opacity:.4; }
    .exp-modal-foot { border-top:1px solid var(--line); padding:14px 20px calc(14px + env(safe-area-inset-bottom)); flex-shrink:0; }
    h4 { margin:0 0 12px; font-size:15px; color:var(--ink); }

    /* ── Right sidebar ── */
    @media (min-width:981px) {
      .col-side { position:sticky; top:90px; align-self:start; }
    }
    .col-side { display:grid; gap:12px; }

    /* ── Booking card ── */
    .booking-card { padding:0 !important; overflow:hidden; }
    .bk-head { padding:16px 16px 14px; }
    .bk-co-status { display:inline-flex; align-items:center; gap:6px; font-size:12px; font-weight:800; color:#16a34a; background:#e8faf4; border:1px solid #a7f3d0; border-radius:999px; padding:5px 12px; margin-bottom:12px; }
    .bk-co-host { color:#1269f3; background:#eef4ff; border-color:#c7d9ff; }
    .bk-gender-badge { display:inline-flex; align-items:center; gap:6px; font-size:12.5px; font-weight:800; border-radius:999px; padding:6px 13px; margin-bottom:12px; }
    .bk-gender-women { color:#b0388a; background:#fdf0f9; border:1px solid #f5bce3; }
    .bk-gender-men { color:#1d4ed8; background:#eef4ff; border:1px solid #c7d9ff; }
    .bk-price-row { display:flex; align-items:baseline; gap:5px; margin-bottom:6px; }
    .bk-big-price { font-size:26px; font-weight:900; color:var(--ink); line-height:1; font-family:var(--font-display); letter-spacing:-.02em; }
    .bk-per-person { font-size:12px; color:var(--body); font-weight:500; }
    .bk-seats-left { display:inline-flex; align-items:center; gap:5px; font-size:12px; font-weight:700; color:#16a34a; }
    .bk-seats-crit { color:#e11d48 !important; }
    .bk-seats-high { color:#ea580c !important; }

    .bk-sep { height:1px; background:var(--line); }

    .bk-info-section { padding:12px 16px; display:grid; gap:10px; }
    .bk-info-item { display:flex; flex-direction:column; gap:2px; }
    .bk-info-label { font-size:9px; font-weight:700; color:var(--body); text-transform:uppercase; letter-spacing:.08em; }
    .bk-info-val { font-size:13px; font-weight:800; color:var(--ink); line-height:1.3; font-family:var(--font-display); }
    .bk-info-sub { font-size:11px; color:var(--body); font-weight:500; }

    .bk-cta-section { padding:12px 16px; display:grid; gap:10px; }

    /* Urgency chip */
    .bk-urgency { display:inline-flex; align-items:center; gap:6px; font-size:12px; font-weight:700; padding:6px 12px; border-radius:10px; width:fit-content; }
    .urg-crit { background:#fff1f2; color:#e11d48; }
    .urg-high { background:#fff7ed; color:#c2410c; }
    .urg-med  { background:#fefce8; color:#854d0e; }
    .urg-dot  { width:6px; height:6px; border-radius:50%; background:currentColor; flex-shrink:0; }
    .urg-crit .urg-dot { animation:surg-pulse 1s ease-in-out infinite; }
    @keyframes surg-pulse { 0%,100% { transform:scale(1); opacity:1; } 50% { transform:scale(1.5); opacity:.4; } }

    /* Big green CTA button */
    .bk-join-btn { display:flex; align-items:center; justify-content:center; gap:8px; width:100%; padding:12px 16px; background:#1269f3; color:#fff !important; border:none; border-radius:999px; font-size:14px; font-weight:800; cursor:pointer; text-decoration:none; transition:background .15s, box-shadow .15s; box-sizing:border-box; box-shadow:0 4px 14px rgba(18,105,243,.3); }
    .bk-join-btn:hover:not(:disabled) { background:#0d55cc; box-shadow:0 6px 18px rgba(18,105,243,.4); }
    .bk-join-btn:disabled { opacity:.7; cursor:not-allowed; }

    /* Status confirmation line */
    .bk-status-line { display:flex; align-items:center; justify-content:center; gap:5px; font-size:12px; font-weight:600; color:#16a34a; margin:0; }

    .bk-join-heading { margin:0; font-size:13px; font-weight:800; color:var(--ink); }

    /* Notice blocks inside booking card */
    .bk-overdue-banner { display:flex; gap:10px; padding:12px; border-radius:12px; background:#fff8e1; border:1.5px solid #f0c550; }
    .bk-overdue-icon { flex-shrink:0; width:18px; height:18px; color:#a07800; margin-top:1px; }
    .bk-overdue-icon svg { fill:currentColor; }
    .bk-overdue-body { flex:1; min-width:0; }
    .bk-overdue-body strong { font-size:13px; font-weight:700; color:#a07800; display:block; margin-bottom:3px; }
    .bk-overdue-body p { margin:0 0 10px; font-size:12px; color:var(--body); line-height:1.5; }
    .bk-overdue-actions { display:flex; gap:7px; }
    .bk-overdue-btn { flex:1; padding:7px 8px; border-radius:8px; font-size:11px; font-weight:700; cursor:pointer; border:none; transition:opacity .15s; }
    .bk-overdue-start { background:var(--blue); color:#fff; }
    .bk-overdue-cancel { background:#fff0ee; color:#b24331; border:1.5px solid #f5c5be; }
    .bk-overdue-btn:hover { opacity:.85; }

    /* Trip Health card — visible to host + members whenever the trip is in an exception state */
    .trip-health-card { padding:12px; border-radius:12px; display:grid; gap:10px; border:1.5px solid; }
    .trip-health-card .th-body strong { font-size:13px; font-weight:700; display:block; margin-bottom:3px; }
    .trip-health-card .th-body p { margin:0; font-size:12px; color:var(--body); line-height:1.5; }
    .trip-health-card.th-awaiting_host, .trip-health-card.th-pending_verification, .trip-health-card.th-under_review { background:#fff8e1; border-color:#f0c550; }
    .trip-health-card.th-awaiting_host .th-body strong, .trip-health-card.th-pending_verification .th-body strong, .trip-health-card.th-under_review .th-body strong { color:#a07800; }
    .trip-health-card.th-host_no_show { background:#fff0ee; border-color:#f5c5be; }
    .trip-health-card.th-host_no_show .th-body strong { color:#b24331; }
    .trip-health-card.th-outcome_unknown, .trip-health-card.th-expired { background:#f3f4f6; border-color:#d1d5db; }
    .trip-health-card.th-outcome_unknown .th-body strong, .trip-health-card.th-expired .th-body strong { color:#6b7280; }
    .arrival-vote-row { display:flex; gap:8px; }
    .arrival-vote-row .button { flex:1; }
    .arrival-tally { margin:0; font-size:11px; color:var(--body); }

    .bk-notice { padding:12px; border-radius:12px; background:#fff5ec; display:grid; gap:8px; }
    .bk-notice strong { font-size:13px; font-weight:700; display:block; }
    .bk-notice p { margin:0; font-size:12px; color:var(--body); line-height:1.5; }
    .bk-notice.signin-prompt { background:#f0f3ff; border:1px solid #c4cfff; }
    .bk-notice.signin-prompt strong { color:#4456d4; }
    .bk-notice.pending-state { background:#fff8e1; border:1px solid #f0c550; }
    .bk-notice.pay-state { background:#eef6ff; border:1px solid #9cc3ff; }
    .bk-notice.pay-state .bk-join-btn { margin-top:10px; width:100%; }
    .pay-deadline { margin:6px 0 0; font-weight:700; color:#1d4ed8; font-size:13px; }
    .bk-fee-note { margin:8px 0 0; color:var(--body); font-size:12.5px; line-height:1.5; }
    .bk-notice.pending-state strong { color:#f0ad4e; }
    .bk-notice.overdue-notice { background:#fff8e1; border:1px solid #f0c550; }
    .bk-notice.overdue-notice strong { color:#a06600; }
    .bk-notice.awaiting_host-notice, .bk-notice.pending_verification-notice, .bk-notice.under_review-notice { background:#fff8e1; border:1px solid #f0c550; }
    .bk-notice.awaiting_host-notice strong, .bk-notice.pending_verification-notice strong, .bk-notice.under_review-notice strong { color:#a06600; }
    .bk-notice.host_no_show-notice { background:#fff0ee; border:1px solid #f5c5be; }
    .bk-notice.host_no_show-notice strong { color:#b24331; }
    .bk-notice.outcome_unknown-notice, .bk-notice.expired-notice { background:#f3f4f6; border:1px solid #d1d5db; }
    .bk-notice.outcome_unknown-notice strong, .bk-notice.expired-notice strong { color:#6b7280; }
    .bk-notice.rejected-state { background:#fff0ee; border:1px solid #f5c5be; }
    .bk-notice.rejected-state strong { color:#b24331; }
    .bk-notice.withdrawn-state { background:#f3f4f6; border:1px solid #d1d5db; }
    .bk-notice.withdrawn-state strong { color:#6b7280; }
    .bk-notice.approved-state { background:#e8faf4; border:1px solid #52c689; }
    .bk-notice.approved-state strong { color:#0b5f4b; }
    .bk-notice.inprogress-member-state { background:#e8f0ff; border:1px solid #7b96ff; }
    .bk-notice.inprogress-member-state strong { color:#1269f3; }

    .tracking-block { display:flex; margin-bottom:10px; }
    .tracking-start-btn {
      width:100%; padding:12px; border-radius:12px; border:1.5px solid var(--blue);
      background:var(--soft); color:var(--blue-deep); font-size:14px; font-weight:800; cursor:pointer;
    }
    .tracking-start-btn:disabled { opacity:.6; cursor:not-allowed; }
    .tracking-live-row {
      width:100%; display:flex; align-items:center; gap:8px; flex-wrap:wrap;
      padding:10px 12px; border-radius:12px; border:1.5px solid #bbf7d0; background:#f0fdf4;
      font-size:13px; font-weight:700; color:#15803d;
    }
    .tracking-live-row.tracking-offline { border-color:var(--line); background:var(--soft); color:var(--body); }
    .tracking-meta { font-weight:600; color:var(--body); }
    .tracking-live-dot { width:9px; height:9px; border-radius:50%; background:#22c55e; flex-shrink:0; animation:tracking-pulse 1.6s infinite; }
    .tracking-live-dot.tracking-dot-offline { background:#94a3b8; animation:none; }
    @keyframes tracking-pulse { 0%,100% { opacity:1; } 50% { opacity:.35; } }
    .tracking-stop-btn {
      margin-left:auto; padding:6px 12px; border-radius:10px; border:1.5px solid var(--line);
      background:#fff; color:var(--body); font-size:12.5px; font-weight:700; cursor:pointer;
    }
    .tracking-stop-btn:disabled, .tracking-pause-btn:disabled { opacity:.6; cursor:not-allowed; }
    .tracking-pause-btn {
      padding:6px 12px; border-radius:10px; border:1.5px solid #bae6fd;
      background:#f0f9ff; color:#0369a1; font-size:12.5px; font-weight:700; cursor:pointer;
    }
    .tracking-pause-row {
      width:100%; display:flex; align-items:center; justify-content:space-between; gap:10px;
      padding:10px 12px; border-radius:12px; border:1.5px solid #fde68a; background:#fffbeb;
    }
    .tracking-pause-row strong { display:block; font-size:13px; color:#92400e; }
    .tracking-pause-row .tracking-meta { color:#92400e; opacity:.85; }
    .tracking-share-btn {
      width:100%; margin-top:8px; padding:9px; border-radius:10px; border:1.5px dashed var(--line);
      background:#fff; color:var(--blue-deep); font-size:12.5px; font-weight:700; cursor:pointer;
    }

    .sos-block { display:flex; }
    .sos-btn {
      width:100%; padding:12px; border-radius:12px; border:1.5px solid #fecaca;
      background:#fef2f2; color:#b91c1c; font-size:14px; font-weight:800; cursor:pointer;
      transition:background .15s;
    }
    .sos-btn:hover { background:#fee2e2; }
    .sos-overlay {
      position:fixed; inset:0; background:rgba(15,23,42,.5); z-index:200;
      display:flex; align-items:center; justify-content:center; padding:20px;
    }
    .sos-panel {
      background:#fff; border-radius:20px; padding:28px; max-width:400px; width:100%;
      box-shadow:0 20px 60px rgba(0,0,0,.25); display:grid; gap:12px; text-align:center;
    }
    .sos-panel h3 { margin:0; color:#b91c1c; }
    .sos-panel p { margin:0; color:var(--body); font-size:13px; line-height:1.6; }
    .sos-call-btn {
      display:block; padding:14px; border-radius:12px; background:#b91c1c; color:#fff;
      font-size:16px; font-weight:800; text-decoration:none;
    }
    .sos-alert-btn {
      padding:12px; border-radius:12px; border:1.5px solid var(--line); background:#fff;
      color:var(--ink); font-size:14px; font-weight:700; cursor:pointer;
    }
    .sos-alert-btn:disabled { opacity:.6; cursor:not-allowed; }
    .sos-cancel-btn, .sos-close-btn {
      padding:10px; border-radius:12px; border:none; background:transparent;
      color:var(--body); font-size:13px; font-weight:700; cursor:pointer;
    }
    .sos-error { color:#b91c1c; }
    .sos-followup { font-size:12px !important; color:#94a3b8 !important; }
    .bk-notice.completed-member-state { background:#f3eeff; border:1px solid #c4aef5; }
    .bk-notice.completed-member-state strong { color:#7c5cbf; }
    .bk-notice.cancelled-member-state { background:#fff0ee; border:1px solid #f5c5be; }
    .bk-notice.cancelled-member-state strong { color:#b24331; }
    .bk-notice.review-prompt { background:#fff8e1; border:1px solid #f0c550; }
    .bk-notice.review-prompt strong { color:#a07800; }
    .bk-notice.gender-blocked-card { background:#fff0f8; border:1px solid #f5bce3; }
    .bk-notice.gender-blocked-card strong { color:#b0388a; }
    .bk-notice.gender-unset-card { background:#fff8e1; border:1px solid #f0c550; }
    .bk-notice.gender-unset-card strong { color:#a07800; }
    .bk-notice.verify-email-card { background:#f0f5ff; border:1px solid #c7d9ff; }
    .bk-notice.verify-email-card strong { color:#1269f3; }
    .bk-notice.sold-out-notice { background:#fff8e1; border:1px solid #f0c550; }
    .bk-notice.sold-out-notice strong { color:#a07800; }
    .bk-notice.progress-notice { background:#e8f0ff; border:1px solid #7b96ff; }
    .bk-notice.progress-notice strong { color:#1269f3; }
    .bk-notice.progress-notice .bk-browse-link { color:#1269f3; }
    .bk-notice.completed-notice { background:#f3eeff; border:1px solid #c4aef5; }
    .bk-notice.completed-notice strong { color:#7c5cbf; }
    .bk-notice.completed-notice .bk-browse-link { color:#7c5cbf; }
    .bk-notice.closed-notice { background:#fff8e1; border:1px solid #f0c550; }
    .bk-notice.closed-notice strong { color:#a07800; }
    .bk-notice.cancelled-notice { background:#fff0ee; border:1px solid #f5c5be; }
    .bk-notice.cancelled-notice strong { color:#b24331; }
    .bk-notice.cancelled-notice .bk-browse-link { color:#b24331; }
    .bk-browse-link { font-size:12px; font-weight:700; text-decoration:none; display:inline-block; }
    .bk-browse-link:hover { text-decoration:underline; }

    /* Join form */
    .bk-join-form { display:grid; gap:12px; }
    .bk-join-form p { margin:0; font-size:15px; font-weight:800; color:var(--ink); }

    /* Chat row */
    .bk-chat-row { padding:12px 16px; display:flex; align-items:center; justify-content:space-between; gap:10px; }
    .bk-chat-info { display:flex; flex-direction:column; gap:2px; }
    .bk-chat-label { font-size:11px; color:var(--body); }
    .bk-chat-title { font-size:13px; font-weight:800; color:var(--ink); }
    .bk-chat-btn { width:36px; height:36px; flex-shrink:0; border-radius:50%; background:#16a34a; color:#fff; display:flex; align-items:center; justify-content:center; text-decoration:none; transition:background .15s; }
    .bk-chat-btn:hover { background:#15803d; }
    .bk-call-row { padding:8px 16px 12px; display:flex; align-items:center; justify-content:space-between; gap:10px; }
    .bk-call-btn { width:36px; height:36px; flex-shrink:0; border-radius:50%; background:#1269f3; color:#fff; display:flex; align-items:center; justify-content:center; text-decoration:none; transition:background .15s; }
    .bk-call-btn:hover { background:#0d55c9; }

    /* Save + Share row */
    .bk-actions-row { padding:10px 16px; display:flex; align-items:center; }
    .bk-action-btn { flex:1; display:flex; align-items:center; justify-content:center; gap:6px; background:none; border:none; font-size:12px; font-weight:700; color:var(--body); cursor:pointer; padding:6px; transition:color .15s; }
    .bk-action-btn:hover { color:var(--ink); }
    .bk-action-sep { width:1px; height:22px; background:var(--line); flex-shrink:0; }

    .gender-text { font-weight:700; }
    .gender-women_only { color:#b0388a; }
    .gender-men_only { color:#2a5bd7; }
    .gender-mix { color:var(--ink); }

    /* ── Host card — Social Profile Card (Type 2) ── */
    .hc2-card { padding:0 !important; overflow:hidden; }
    .hc2-cover { position:relative; height:100px; overflow:hidden; flex-shrink:0; }
    .hc2-cover-img { width:100%; height:100%; object-fit:cover; display:block; }
    .hc2-cover-overlay { position:absolute; inset:0; background:linear-gradient(to bottom, rgba(0,0,0,.25) 0%, rgba(0,0,0,.55) 100%); }
    .hc2-hosted-badge { position:absolute; top:10px; left:12px; display:inline-flex; align-items:center; gap:4px; background:rgba(0,0,0,.48); backdrop-filter:blur(6px); border:1px solid rgba(255,255,255,.18); color:#fff; font-size:9px; font-weight:700; text-transform:uppercase; letter-spacing:.1em; padding:3px 9px 3px 7px; border-radius:999px; }
    .hc2-hosted-badge svg { opacity:.85; }
    .hc2-avatar-wrap { position:relative; width:68px; margin:-34px auto 0; z-index:1; }
    .hc2-avatar { width:68px; height:68px; border-radius:50%; object-fit:cover; border:3px solid #fff; display:block; box-shadow:0 2px 10px rgba(0,0,0,.18); }
    .hc2-verified-dot { position:absolute; bottom:2px; right:2px; width:19px; height:19px; border-radius:50%; background:#16a34a; border:2px solid #fff; display:flex; align-items:center; justify-content:center; }
    .hc2-verified-dot svg { fill:#fff; }
    .hc2-body { padding:10px 16px 16px; text-align:center; }
    .hc2-name { display:block; font-size:16px; font-weight:800; color:var(--ink); text-decoration:none; font-family:var(--font-display); margin-bottom:3px; line-height:1.2; }
    .hc2-name:hover { color:var(--blue); }
    .hc2-verified-badge { margin:2px auto 6px; }
    .hc2-role-row { display:flex; align-items:center; justify-content:center; gap:4px; margin-bottom:8px; }
    .hc2-role { font-size:11.5px; color:var(--body); font-weight:500; }
    .hc2-gender-dot { font-size:11.5px; color:var(--body); }
    .hc2-gender { font-size:11.5px; color:var(--body); }
    .hc2-bio { font-size:12px; color:var(--body); line-height:1.6; margin:0 0 12px; display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; }
    .hc2-stats { display:grid; grid-template-columns:repeat(3,1fr); border-top:1px solid var(--line); border-bottom:1px solid var(--line); margin-bottom:12px; }
    .hc2-stat { padding:10px 4px; display:flex; flex-direction:column; align-items:center; gap:2px; }
    .hc2-stat:not(:last-child) { border-right:1px solid var(--line); }
    .hc2-stat strong { font-size:14px; font-weight:800; color:var(--ink); line-height:1.2; }
    .hc2-stat span { font-size:9px; color:var(--body); text-transform:uppercase; letter-spacing:.05em; font-weight:600; }
    .hc2-tags { display:flex; flex-wrap:wrap; gap:5px; justify-content:center; margin-bottom:10px; }
    .hc2-tag { padding:3px 10px; border-radius:999px; background:var(--soft); color:var(--ink); font-size:11px; font-weight:600; border:1px solid var(--line); }
    .hc2-meta { display:flex; flex-wrap:wrap; gap:8px; justify-content:center; margin-bottom:10px; }
    .hc2-meta-item { display:inline-flex; align-items:center; gap:3px; font-size:11px; color:var(--body); font-weight:500; }
    .hc2-response { display:flex; align-items:center; justify-content:center; gap:5px; margin-bottom:14px; }
    .hc2-response-dot { width:7px; height:7px; border-radius:50%; background:#16a34a; flex-shrink:0; }
    .hc2-response-text { font-size:11px; color:var(--body); font-weight:500; }
    .hc2-actions { display:flex; gap:8px; }
    .hc2-btn-primary { flex:1; padding:9px 10px; border-radius:10px; background:var(--blue); color:#fff; font-size:12px; font-weight:700; text-align:center; text-decoration:none; transition:opacity .15s; }
    .hc2-btn-primary:hover { opacity:.88; }
    .hc2-btn-secondary { flex:1; padding:9px 10px; border-radius:10px; border:1.5px solid var(--line); color:var(--ink); font-size:12px; font-weight:700; text-align:center; text-decoration:none; display:flex; align-items:center; justify-content:center; gap:5px; transition:border-color .15s; }
    .hc2-btn-secondary:hover { border-color:var(--blue); color:var(--blue); }

    /* ── Form elements ── */
    textarea, input, select { width:100%; padding:11px 13px; border:1px solid var(--line); border-radius:12px; background:#fff; font-size:14px; }
    .full { width:100%; }
    .request-error { margin:0; padding:10px 12px; border-radius:12px; background:#fff0ee; color:#b24331; font-size:13px; font-weight:600; }
    @keyframes spin { to { transform:rotate(360deg); } }
    .btn-spinner { display:inline-block; width:14px; height:14px; border:2px solid rgba(255,255,255,.35); border-top-color:#fff; border-radius:50%; animation:spin .6s linear infinite; vertical-align:middle; margin-right:6px; }
    .stars-row { display:flex; gap:2px; }
    .star-btn { background:none; border:none; font-size:28px; color:#ddd; cursor:pointer; padding:0 2px; line-height:1; min-height:auto; transition:color .1s; }
    .star-btn.star-on, .star-btn:hover { color:#f5a623; }
    .withdraw-row { margin-top:8px; }
    .withdraw-confirm { margin-top:8px; display:grid; gap:10px; }
    .withdraw-warn { margin:0; font-size:13px; color:#b24331; font-weight:600; }
    .withdraw-btns { display:flex; gap:10px; }
    .danger-outline { border:1.5px solid #f87171; background:transparent; color:#b24331; }
    .danger-outline:hover { background:#fff0ee; }
    .danger { background:#b24331; color:#fff; border-color:#b24331; }
    .danger:disabled { opacity:.6; cursor:not-allowed; }

    /* ── Loading state ── */
    p { margin:0; color:var(--body); line-height:1.6; }
    h1 { margin:0; }
    .loading-card > div { padding:40px 32px; }
    .loading-card h1 { font-family:var(--font-display); font-size:clamp(28px,4vw,48px); margin-bottom:12px; color:var(--ink); }
    .state-actions { display:flex; gap:12px; margin-top:20px; flex-wrap:wrap; }

    /* ── Why travel with us ── */
    .wtw-card { padding:16px !important; background:#e8faf4 !important; border-color:#cdeee2 !important; }
    .wtw-heading { margin:0 0 14px; font-size:14px; font-weight:800; color:var(--ink); }
    .wtw-list { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:12px; }
    .wtw-item { display:flex; align-items:center; gap:10px; font-size:13px; color:var(--ink); font-weight:500; }
    .wtw-icon { width:20px; height:20px; flex-shrink:0; color:#6b7280; stroke-width:1.8; }

    /* ── You may also like ── */
    .similar-card { padding:16px !important; min-width:0; }
    .similar-card h3 { margin-bottom:14px; font-size:14px; }
    .similar-list { display:flex; flex-direction:column; gap:12px; }
    .similar-item { display:flex; gap:10px; text-decoration:none; align-items:flex-start; transition:opacity .15s; min-width:0; }
    .similar-item:hover { opacity:.82; }
    .similar-img { width:60px; height:48px; border-radius:8px; object-fit:cover; flex-shrink:0; }
    .similar-info { display:flex; flex-direction:column; gap:2px; flex:1; min-width:0; }
    .similar-title { font-size:12px; font-weight:700; color:var(--ink); line-height:1.3; display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; text-decoration:underline dotted; text-decoration-color:var(--line); text-underline-offset:3px; }
    .similar-dates { font-size:11px; color:var(--body); font-weight:500; }
    .similar-price { font-size:12px; font-weight:600; color:var(--ink); }
    .similar-seats { font-size:11px; font-weight:700; color:#16a34a; }
    .similar-explore { display:block; margin-top:14px; font-size:13px; font-weight:700; color:var(--blue); text-decoration:none; text-align:center; }
    .similar-explore:hover { text-decoration:underline; }

    /* ── jp-node-text: transparent on desktop, stacking column on mobile ── */
    .jp-node-text { display:contents; }

    /* ── Sticky mobile bar ── */
    .sticky-bar { display:none; }

    /* ── Responsive: tablet ── */
    @media (max-width:980px) {
      .page-body { grid-template-columns:minmax(0,1fr); gap:0; }
      .stats-strip { grid-template-columns:repeat(2,1fr); }
      .stat-cell:nth-child(2) { border-right:none; }

      /* Reorder: Hero → Booking essentials → Host → trip content → why-travel → related trips */
      .col-main, .col-side, .main-panel { display:contents; }
      .hero { order:1; }
      .booking-card { order:2; }
      .hc2-card { order:3; }
      .mp-section { order:4; background:#fff; border:1px solid var(--line); box-shadow:0 4px 16px rgba(20,69,128,.06); margin-bottom:16px; }
      .mp-divider::before { display:none; }
      .main-panel .hero { border-radius:20px; margin:0 0 16px; }
      .wtw-card { order:5; }
      .similar-card { order:6; }
      .col-side .card { margin-bottom:16px; }
    }

    /* ── Responsive: mobile ── */
    @media (max-width:760px) {
      /* Hero */
      .hero { height:280px; border-radius:14px; }
      .main-panel .hero { border-radius:14px; }
      .hero-bottom { padding:16px 16px 18px; }
      .hero-title { font-size:clamp(17px,5.5vw,24px); margin-bottom:6px; }
      .hero-route-row { font-size:13px; margin-bottom:6px; }
      .hero-date-row { font-size:12px; margin-bottom:10px; }
      .hi-chip { font-size:10px; padding:3px 9px; }

      /* Page layout */
      .page-body { padding-top:12px; padding-bottom:100px; }
      .main-panel { border-radius:14px; }
      .card, .mp-section { border-radius:14px; }

      /* Sections */
      .mp-section { padding:16px 14px; }
      .mp-section h3 { font-size:16px; }

      /* Stats strip — compact 2×2 */
      .stats-strip { grid-template-columns:repeat(2,1fr); border-radius:12px; }
      .stat-cell { padding:12px 10px; gap:8px; }
      .stat-cell:nth-child(2) { border-right:none; }
      .stat-cell:nth-child(3) { border-right:1px solid var(--line); border-top:1px solid var(--line); }
      .stat-cell:nth-child(4) { border-top:1px solid var(--line); }
      .stat-val { font-size:15px; }
      .stat-label { font-size:9px; }
      .stat-icon svg { width:16px; height:16px; }

      /* Journey Progress — swap to the compact stepper + unified list on mobile;
         desktop's track + separate completed/current/upcoming panels stay untouched above this breakpoint. */
      .jp-desktop-only { display:none; }
      .jp-mobile-only { display:block; }

      /* Expense modal */
      .exp-modal { max-width:none; border-radius:20px 20px 0 0; }
      .exp-modal-overlay { align-items:flex-end; padding:0; }

      /* Members */
      .members-row { gap:14px; }

      /* Host stats */
      .host-stats-grid { grid-template-columns:repeat(2,1fr); }

      /* Sticky bar */
      .sticky-bar { display:flex; flex-direction:column; position:fixed; bottom:0; left:0; right:0; z-index:100; background:#fff; border-top:1px solid var(--line); box-shadow:0 -4px 20px rgba(20,69,128,.1); }
      .sticky-urg { display:flex; align-items:center; gap:6px; padding:6px 16px; font-size:.74rem; font-weight:700; border-bottom:1px solid rgba(0,0,0,.06); }
      .surg-crit { background:#fff1f2; color:#e11d48; }
      .surg-high { background:#fff7ed; color:#c2410c; }
      .surg-med  { background:#fefce8; color:#854d0e; }
      .surg-dot  { width:7px; height:7px; border-radius:50%; background:currentColor; flex-shrink:0; }
      .surg-crit .surg-dot { animation:surg-pulse 1s ease-in-out infinite; }
      .sticky-main { display:flex; align-items:center; gap:12px; padding:12px 16px calc(12px + env(safe-area-inset-bottom)); }
      .sticky-price { display:flex; flex-direction:column; gap:1px; flex-shrink:0; }
      .sticky-price strong { font-size:17px; font-weight:800; color:var(--ink); line-height:1.1; }
      .sticky-price span { font-size:11px; color:var(--body); font-weight:500; }
      .sticky-cta-wrap { flex:1; display:flex; flex-direction:column; align-items:stretch; gap:4px; }
      .sticky-btn { width:100%; padding:13px; font-size:15px; font-weight:800; border-radius:14px; }
      .sticky-sub { text-align:center; font-size:11px; color:var(--body); }
    }
  `]
})
export class TripDetailPageComponent implements OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);
  private readonly notif = inject(NotificationService);
  protected readonly tracking = inject(TrackingService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly seo = inject(SeoService);
  private readonly document = inject(DOCUMENT);
  readonly tripSlug = tripSlug;
  private expenseEventSource: EventSource | null = null;

  readonly trip = signal<Trip | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly expenses = signal<TripExpense[]>([]);
  readonly reviews = signal<Review[]>([]);
  readonly relatedTrips = signal<Trip[]>([]);
  readonly callContacts = signal<CallContact[]>([]);
  readonly submittingRequest = signal(false);
  readonly requestError = signal('');
  readonly submittingReview = signal(false);
  readonly reviewError = signal('');
  readonly ratingForTraveler = signal<number | null>(null);

  readonly starNums = [1, 2, 3, 4, 5];
  hostRating = 0;
  hostReviewComment = '';
  travelerRating = 0;
  travelerComment = '';

  readonly arrivalConfirmation = signal<ArrivalConfirmationStatus | null>(null);
  readonly submittingArrival = signal(false);
  readonly arrivalError = signal('');
  readonly submittingNoShowReason = signal(false);
  readonly noShowReasonError = signal('');
  noShowReason = '';
  noShowDetails = '';

  readonly currentTripBadge = computed(() => this.deriveTripBadge(this.trip()?.status ?? '', this.trip()?.seatsLeft ?? 0));
  readonly tripHealth = computed(() => tripHealthCopy(this.currentTripBadge()));
  readonly showArrivalPrompt = computed(() => this.currentTripBadge() === 'pending_verification' && this.currentUserRole() === 'member');
  readonly showNoShowReasonForm = computed(() =>
    this.currentTripBadge() === 'host_no_show' && this.currentUserRole() === 'host' && !this.trip()?.noShowReasonSubmittedAt
  );

  readonly genderBlocked = computed(() => {
    const pref = this.trip()?.genderPreference;
    const userGender = this.auth.user()?.gender;
    if (!pref || pref === 'mix') return false;
    // 'prefer_not_to_say' is blocked too (server enforces the same) — gender can't be changed
    // once set, so sending them to 'update profile' wouldn't help.
    if (!userGender) return false;
    if (pref === 'women_only') return userGender !== 'female';
    if (pref === 'men_only') return userGender !== 'male';
    return false;
  });

  readonly genderUnset = computed(() => {
    const pref = this.trip()?.genderPreference;
    const userGender = this.auth.user()?.gender;
    if (!pref || pref === 'mix') return false;
    return !userGender;
  });

  readonly emailUnverified = computed(() => this.auth.user()?.emailVerified === false);
  readonly showFullDesc = signal(false);
  readonly confirmWithdraw = signal(false);
  readonly withdrawing = signal(false);
  readonly showRerequestForm = signal(false);
  readonly copyToast = signal(false);
  readonly confirmRemoveId = signal<number | null>(null);
  readonly removingTravelerId = signal<number | null>(null);

  readonly isSaved = signal(false);
  readonly heartAnimating = signal(false);

  readonly tripImageUploading = signal(false);

  onTripImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const t = this.trip();
    if (!file || !t) return;
    if (file.size > 5 * 1024 * 1024) {
      input.value = '';
      return;
    }
    this.tripImageUploading.set(true);
    this.api.uploadTripImage(t.id, file).subscribe({
      next: ({ pendingImageUrl }) => {
        this.tripImageUploading.set(false);
        this.trip.set({ ...t, pendingImageUrl });
        input.value = '';
      },
      error: () => {
        this.tripImageUploading.set(false);
        input.value = '';
      }
    });
  }

  // ── Live trip tracking ─────────────────────────────────────────────────────
  readonly startingJourney = signal(false);
  readonly stoppingJourney = signal(false);
  readonly myPosition = signal<{ lat: number; lng: number } | null>(null);

  readonly trackingFocusPoint = computed(() => {
    const trip = this.trip();
    if (!trip?.routePoints?.length) return null;
    return trip.routePoints.find(p => p.kind === 'pickup') ?? trip.routePoints[0];
  });

  readonly hostDistanceMeters = computed(() => {
    const host = this.tracking.hostPosition();
    const me = this.myPosition();
    if (!host || !me) return null;
    return haversineMeters({ lat: host.lat, lng: host.lng }, me);
  });

  readonly hostDistanceLabel = computed(() => {
    const m = this.hostDistanceMeters();
    return m === null ? null : formatDistance(m);
  });

  readonly hostEtaLabel = computed(() => {
    const m = this.hostDistanceMeters();
    if (m === null) return null;
    return formatEta(estimateEtaSeconds(m, this.tracking.hostPosition()?.speedKmh ?? null));
  });

  async startJourney(): Promise<void> {
    const trip = this.trip();
    if (!trip || this.startingJourney()) return;
    if (trip.status !== 'in_progress') {
      alert('Set the trip status to "In progress" before starting live tracking.');
      return;
    }
    if (!confirm('Start sharing your live location with travelers on this trip?')) return;
    this.startingJourney.set(true);
    this.api.startTracking(trip.id).subscribe({
      next: async () => {
        this.tracking.connect(trip.id);
        try { await this.tracking.startSharing(trip.id); } catch { /* permission denied — session still exists, user can retry */ }
        this.startingJourney.set(false);
      },
      error: () => this.startingJourney.set(false)
    });
  }

  stopJourney(): void {
    const trip = this.trip();
    if (!trip || this.stoppingJourney()) return;
    this.stoppingJourney.set(true);
    this.tracking.stopSharing();
    this.api.stopTracking(trip.id).subscribe({
      next: () => this.stoppingJourney.set(false),
      error: () => this.stoppingJourney.set(false)
    });
  }

  readonly pausingJourney = signal(false);
  readonly resumingJourney = signal(false);

  readonly pauseCountdownLabel = computed(() => {
    const secs = this.tracking.pauseRemainingSeconds();
    return secs === null ? null : formatCountdown(secs);
  });

  pauseJourney(): void {
    const trip = this.trip();
    if (!trip || this.pausingJourney()) return;
    const reason = prompt('What kind of stop is this? (e.g. Tea break, Fuel stop)', 'Tea break');
    if (reason === null) return;
    const minutesStr = prompt('Expected duration, in minutes?', '15');
    if (minutesStr === null) return;
    const expectedMinutes = Math.max(1, parseInt(minutesStr, 10) || 15);
    this.pausingJourney.set(true);
    this.api.pauseTracking(trip.id, reason || 'Rest stop', expectedMinutes).subscribe({
      next: () => this.pausingJourney.set(false),
      error: () => this.pausingJourney.set(false)
    });
  }

  resumeJourney(): void {
    const trip = this.trip();
    if (!trip || this.resumingJourney()) return;
    this.resumingJourney.set(true);
    this.api.resumeTracking(trip.id).subscribe({
      next: () => this.resumingJourney.set(false),
      error: () => this.resumingJourney.set(false)
    });
  }

  // Host-side: distance from the host's own live position to a sharing traveler's, and their
  // call contact — both reuse data that's already loaded (tracking.travelerPositions,
  // callContacts from getTripCallContacts), no new fetch needed.
  travelerDistanceLabel(travelerId: number): string | null {
    const host = this.tracking.hostPosition();
    const t = this.tracking.travelerPositions().get(travelerId);
    if (!host || !t) return null;
    return formatDistance(haversineMeters({ lat: host.lat, lng: host.lng }, { lat: t.lat, lng: t.lng }));
  }

  callContactFor(userId: number): CallContact | undefined {
    return this.callContacts().find((c) => c.id === userId);
  }

  toggleMySharing(): void {
    const trip = this.trip();
    if (!trip) return;
    this.tracking.toggleTravelerSharing(trip.id, !this.tracking.sharing());
  }

  private refreshMyPosition(): void {
    Geolocation.getCurrentPosition({ timeout: 8000 }).then((position) => {
      this.myPosition.set({ lat: position.coords.latitude, lng: position.coords.longitude });
    }).catch(() => { /* no permission / unavailable — distance/ETA just won't show */ });
  }

  readonly showSosPanel = signal(false);
  readonly sendingSos = signal(false);
  readonly sosSent = signal(false);
  readonly sosHasLocation = signal(false);
  readonly sosError = signal(false);

  openSos(): void {
    this.sendingSos.set(false);
    this.sosSent.set(false);
    this.sosHasLocation.set(false);
    this.sosError.set(false);
    this.showSosPanel.set(true);
  }

  closeSos(): void {
    this.showSosPanel.set(false);
  }

  async sendSos(): Promise<void> {
    if (this.sendingSos()) return;
    this.sendingSos.set(true);
    const trip = this.trip();
    if (!trip) { this.sendingSos.set(false); return; }

    let latitude: number | undefined;
    let longitude: number | undefined;
    try {
      const position = await Geolocation.getCurrentPosition({ timeout: 8000 });
      latitude = position.coords.latitude;
      longitude = position.coords.longitude;
    } catch {
      // No location permission or unavailable — SOS still sends without coordinates.
    }

    this.api.triggerSos(trip.id, latitude, longitude).subscribe({
      next: () => {
        this.sendingSos.set(false);
        this.sosSent.set(true);
        this.sosHasLocation.set(latitude !== undefined && longitude !== undefined);
      },
      error: () => {
        this.sendingSos.set(false);
        this.sosError.set(true);
      }
    });
  }

  toggleSave() {
    const trip = this.trip();
    if (!trip) return;
    if (!this.auth.isAuthenticated()) {
      this.router.navigate(['/auth']);
      return;
    }
    this.heartAnimating.set(false);
    setTimeout(() => {
      this.heartAnimating.set(true);
      setTimeout(() => this.heartAnimating.set(false), 400);
    });
    if (this.isSaved()) {
      this.api.unsaveTrip(trip.id).subscribe(() => this.isSaved.set(false));
    } else {
      this.api.saveTrip(trip.id).subscribe(() => this.isSaved.set(true));
    }
  }

  async shareTrip() {
    const trip = this.trip();
    const url = window.location.href;
    const title = trip ? `${trip.origin} → ${trip.destination}` : 'Check out this trip on CoRoute';
    if (navigator.share) {
      try { await navigator.share({ title, url }); } catch {}
    } else {
      await navigator.clipboard.writeText(url);
      this.copyToast.set(true);
      setTimeout(() => this.copyToast.set(false), 2500);
    }
  }

  readonly messagingHost = signal(false);

  messageHost(): void {
    const trip = this.trip();
    if (!trip) return;
    if (!this.auth.isAuthenticated()) {
      this.router.navigate(['/auth']);
      return;
    }
    this.messagingHost.set(true);
    this.api.startConversation(trip.host.id, trip.id).subscribe({
      next: (conversation) => {
        this.messagingHost.set(false);
        this.router.navigate(['/messages', conversation.id]);
      },
      error: (err) => {
        this.messagingHost.set(false);
        // Booking fee on and no trip connection yet — offer to book, then open the chat.
        if (err?.status === 402 && err?.error?.code === 'BOOKING_FEE_REQUIRED') {
          this.feeSheetMode.set(this.currentUserRole() === 'awaiting_payment' ? 'seat' : 'chat');
        }
      }
    });
  }
  readonly isUpcomingTrip = computed(() => {
    const d = this.trip()?.departureDate;
    return d ? new Date(d) > new Date() : false;
  });

  readonly itineraryGroups = computed(() => {
    const items = (this.trip()?.itinerary ?? []) as any[];
    if (!items.some(i => i.day)) return null;
    const byDay = new Map<number, any[]>();
    for (const item of items) {
      const d = item.day || 1;
      if (!byDay.has(d)) byDay.set(d, []);
      byDay.get(d)!.push(item);
    }
    return [...byDay.entries()]
      .sort(([a], [b]) => a - b)
      .map(([day, stops]) => ({ day, stops }));
  });

  dayDate(dayNum: number): Date | null {
    const dep = this.trip()?.departureDate;
    if (!dep) return null;
    const d = new Date(dep);
    d.setDate(d.getDate() + dayNum - 1);
    return d;
  }

  // ── Journey Progress (Bonus) ──────────────────────────────────────────────

  readonly journeyStops = computed<ItineraryStop[] | null>(() => {
    const items = this.trip()?.itinerary ?? [];
    if (!items.length || !(items[0] as any).stopName) return null;
    return items as unknown as ItineraryStop[];
  });

  readonly journeyCaption = computed(() => {
    const stops = this.journeyStops();
    if (!stops) return '';
    const current = stops.find(s => this.stopStatus(s) === 'in_progress');
    if (current) return `Day ${this.currentTripDay()} — currently in ${current.stopName}`;
    if (stops.every(s => this.stopStatus(s) === 'completed')) return 'Trip completed';
    return 'Not started yet';
  });

  readonly currentTripDay = computed(() => {
    const dep = this.trip()?.departureDate;
    if (!dep) return 0;
    const d = new Date(dep);
    d.setHours(0, 0, 0, 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Math.floor((today.getTime() - d.getTime()) / 86400000) + 1;
  });

  readonly expandedStopIdx = signal<number | null>(null);

  stopStatus(stop: ItineraryStop): 'completed' | 'in_progress' | 'upcoming' {
    const trip = this.trip();
    if (!trip) return 'upcoming';
    if (trip.status === 'completed') return 'completed';
    if (trip.status !== 'in_progress') return 'upcoming';
    const day = this.currentTripDay();
    if (day > stop.endDay) return 'completed';
    if (day >= stop.startDay) return 'in_progress';
    return 'upcoming';
  }

  stopPhoto(stopName: string): string {
    return travelPhoto(stopName);
  }

  toggleExpandedStop(idx: number): void {
    this.expandedStopIdx.update(cur => cur === idx ? null : idx);
  }

  // ─────────────────────────────────────────────────────────────────────────

  intro = '';
  pickupPreference = '';
  readonly expenseTypes = ['Fuel', 'Tolls', 'Food', 'Stay', 'Other'];
  readonly expenseError = signal('');
  readonly expenseActionError = signal('');

  readonly expenseModalOpen = signal(false);
  readonly editingExpenseId = signal<number | null>(null);
  readonly savingExpense = signal(false);
  expenseAmount = '';
  expenseCategory = 'Fuel';
  expenseNotes = '';
  readonly expensePayerId = signal<number | null>(null);
  readonly expenseSelectedIds = signal<Set<number>>(new Set());
  readonly confirmDeleteExpenseId = signal<number | null>(null);
  readonly deletingExpenseId = signal<number | null>(null);

  readonly currentUserRole = computed<'host' | 'member' | 'pending' | 'rejected' | 'withdrawn' | 'removed' | 'awaiting_payment' | 'expired' | 'none'>(() => {
    const user = this.auth.user();
    const trip = this.trip();
    if (!user || !trip) return 'none';
    if (user.id === (trip.hostId ?? trip.host?.id)) return 'host';
    const req = (trip.requests ?? []).find((r) => r.travelerId === user.id);
    if (req?.status === 'approved') return 'member';
    if (req?.status === 'pending') return 'pending';
    if (req?.status === 'rejected') return 'rejected';
    if (req?.status === 'withdrawn') return 'withdrawn';
    if (req?.status === 'removed') return 'removed';
    if (req?.status === 'awaiting_payment') return 'awaiting_payment';
    if (req?.status === 'expired') return 'expired';
    return 'none';
  });

  // ── Booking fee ──
  readonly expenseSplittingEnabled = environment.features.expenseSplitting;
  protected readonly bookingFees = inject(BookingFeeService);
  /** Open pay sheet: 'seat' = confirm an approved seat, 'chat' = book up front to message the host. */
  readonly feeSheetMode = signal<'seat' | 'chat' | null>(null);
  private readonly nowTick = signal(Date.now());
  private readonly nowTimer = typeof window !== 'undefined' ? setInterval(() => this.nowTick.set(Date.now()), 60_000) : null;

  /** "23 h" / "45 min" left to pay before the held seat is released. */
  readonly paymentTimeLeft = computed(() => {
    const me = this.auth.user()?.id;
    const due = (this.trip()?.requests ?? []).find((r) => r.travelerId === me)?.paymentDueAt;
    if (!due) return '';
    const minutes = Math.max(0, Math.round((new Date(due).getTime() - this.nowTick()) / 60000));
    return minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`;
  });

  onBookingFeePaid(): void {
    const mode = this.feeSheetMode();
    this.feeSheetMode.set(null);
    const trip = this.trip();
    if (!trip) return;
    if (mode === 'chat') {
      this.messageHost();
    } else {
      this.silentRefresh(String(trip.id));
    }
  }

  readonly approvedMembers = computed(() =>
    (this.trip()?.requests ?? []).filter((req) => req.status === 'approved')
  );

  readonly seatsFilledCount = computed(() => 1 + this.approvedMembers().length);

  readonly isFull = computed(() => {
    const trip = this.trip();
    if (!trip) return false;
    return this.approvedMembers().length >= trip.seatsTotal;
  });

  private readonly MAX_EMPTY_SEAT_CIRCLES = 6;

  readonly emptySeatsOverflow = computed(() => {
    const left = this.trip()?.seatsLeft ?? 0;
    return Math.max(0, left - this.MAX_EMPTY_SEAT_CIRCLES);
  });

  readonly emptySeats = computed(() => {
    const left = Math.max(0, this.trip()?.seatsLeft ?? 0);
    const visible = this.emptySeatsOverflow() > 0 ? this.MAX_EMPTY_SEAT_CIRCLES - 1 : Math.min(left, this.MAX_EMPTY_SEAT_CIRCLES);
    return Array(visible).fill(0);
  });

  readonly daysUntilDeparture = computed((): number => {
    const t = this.trip();
    if (!t?.departureDate) return 0;
    return Math.ceil((new Date(t.departureDate).getTime() - Date.now()) / 86400000);
  });

  readonly isDepartureOverdue = computed((): boolean => {
    const t = this.trip();
    if (!t || t.status !== 'open' || !t.departureDate) return false;
    // Compare the full departure moment (date + time), not just the calendar date —
    // daysUntilDeparture() is day-granularity and would miss a trip that departed
    // earlier today (same calendar date, but the scheduled time has already passed).
    const departureMoment = new Date(`${t.departureDate}T${t.departureTime || '00:00:00'}`).getTime();
    return departureMoment < Date.now();
  });

  readonly urgencyTier = computed((): 'critical' | 'high' | 'medium' | null => {
    const t = this.trip();
    if (!t || t.status !== 'open' || t.seatsLeft <= 0) return null;
    const pct = t.seatsTotal > 0 ? (t.seatsTotal - t.seatsLeft) / t.seatsTotal : 0;
    const days = this.daysUntilDeparture();
    if (days < 0) return 'critical';
    if (t.seatsLeft === 1) return 'critical';
    if (days <= 3 && t.seatsLeft <= 3) return 'critical';
    if (t.seatsLeft <= 3 || pct >= 0.6) return 'high';
    if (pct >= 0.3 || days <= 10) return 'medium';
    return null;
  });

  readonly urgencyLabel = computed((): string => {
    const t = this.trip();
    const tier = this.urgencyTier();
    if (!t || !tier) return '';
    const days = this.daysUntilDeparture();
    if (tier === 'critical') {
      if (t.seatsLeft === 1) return 'Last seat remaining!';
      if (days < 0) return 'Departure date passed';
      if (days === 0) return 'Leaves today!';
      if (days === 1) return 'Leaves tomorrow';
      if (days <= 3) return `Leaves in ${days} days`;
      return `Almost full · ${t.seatsLeft} seats left`;
    }
    if (tier === 'high') return `Only ${t.seatsLeft} seats left`;
    return 'Filling fast';
  });

  readonly stickyCta = computed((): { label: string; href?: string[]; action?: () => void; sub?: string } | null => {
    const trip = this.trip();
    if (!trip) return null;
    if (this.currentUserRole() === 'none' && trip.status === 'open' && !this.isFull() && !this.genderBlocked() && !this.genderUnset()) {
      if (!this.auth.isAuthenticated()) {
        return { label: 'Join Trip', href: ['/auth'], sub: 'Login required to join' };
      }
      return { label: 'Join Trip', action: () => document.querySelector('.request-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), sub: 'Fill in your intro below' };
    }
    return null;
  });

  readonly totalExpenses = computed(() =>
    this.expenses().reduce((sum, e) => sum + e.amount, 0)
  );

  readonly perPersonShare = computed(() =>
    this.seatsFilledCount() > 0 ? this.totalExpenses() / this.seatsFilledCount() : 0
  );

  readonly effectiveSplitCost = computed(() =>
    this.expenses().length > 0 ? this.perPersonShare() : (this.trip()?.estimatedSplit ?? 0)
  );

  readonly tripParticipants = computed<ExpenseParticipant[]>(() => {
    const trip = this.trip();
    if (!trip) return [];
    const host: ExpenseParticipant = { id: trip.host.id, name: trip.host.name, avatarUrl: trip.host.avatarUrl ?? null, isHost: true };
    const members: ExpenseParticipant[] = this.approvedMembers().map((m) => ({
      id: m.travelerId, name: m.travelerName, avatarUrl: m.travelerAvatarUrl ?? null, isHost: false
    }));
    return [host, ...members];
  });

  readonly expenseBalances = computed<ExpenseBalanceGroup[]>(() => {
    const viewer = this.auth.user()?.id;
    if (!viewer) return [];
    const rel = new Map<number, ExpenseBalanceLine[]>();
    for (const e of this.expenses()) {
      if (Number(e.paidBy) === Number(viewer)) {
        for (const s of e.shares) {
          if (Number(s.userId) === Number(viewer) || s.status === 'self') continue;
          const list = rel.get(s.userId) ?? [];
          list.push({ expenseId: e.id, notes: e.notes || e.expenseType, amount: s.amount, direction: 'owed', status: s.status });
          rel.set(s.userId, list);
        }
      } else {
        const mine = e.shares.find((s) => Number(s.userId) === Number(viewer));
        if (mine && mine.status !== 'self') {
          const list = rel.get(e.paidBy) ?? [];
          list.push({ expenseId: e.id, notes: e.notes || e.expenseType, amount: mine.amount, direction: 'owe', status: mine.status });
          rel.set(e.paidBy, list);
        }
      }
    }
    const groups: ExpenseBalanceGroup[] = [];
    for (const [counterpartyId, lines] of rel.entries()) {
      const p = this.tripParticipants().find((x) => x.id === counterpartyId);
      const net = lines.reduce((sum, l) => sum + (l.status === 'settled' || l.status === 'disputed' ? 0 : (l.direction === 'owed' ? l.amount : -l.amount)), 0);
      groups.push({
        counterpartyId,
        counterpartyName: p?.name ?? 'Unknown',
        counterpartyAvatarUrl: p?.avatarUrl ?? null,
        isHost: p?.isHost ?? false,
        net,
        lines
      });
    }
    return groups;
  });

  readonly hostReviews = computed(() => {
    const trip = this.trip();
    if (!trip) return [];
    return this.reviews().filter(r => r.revieweeUserId === trip.host.id);
  });

  readonly hasReviewedHost = computed(() => {
    const user = this.auth.user();
    const trip = this.trip();
    if (!user || !trip) return false;
    return this.reviews().some(r => r.reviewerUserId === user.id && r.revieweeUserId === trip.host.id);
  });

  constructor() {
    effect(() => {
      if (this.stickyCta()) {
        this.document.body.classList.add('trip-detail-open');
      } else {
        this.document.body.classList.remove('trip-detail-open');
      }
    });

    effect(() => {
      const trip = this.trip();
      if (!trip) return;
      const canonicalSlug = tripSlug(trip.origin, trip.destination, trip.id);
      const priceLine = trip.estimatedSplit ? ` — ₹${Math.round(trip.estimatedSplit)}/person` : '';
      this.seo.set({
        title: `${trip.title}${priceLine}`,
        description: trip.description || `${trip.origin} to ${trip.destination} — join this shared trip on CoRoute.`,
        image: this.tripImage(trip),
        path: `/trips/${canonicalSlug}`
      });
      const pickup = trip.routePoints?.find(p => p.kind === 'pickup');
      const reviews = this.reviews();
      const avgRating = reviews.length ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : null;
      const tripUrl = `https://coroute.in/trips/${canonicalSlug}`;
      this.seo.setJsonLd({
        '@graph': [
          {
            '@type': 'Event',
            name: trip.title,
            startDate: `${trip.departureDate}T${trip.departureTime}+05:30`,
            ...(trip.endDate ? { endDate: trip.endDate } : {}),
            eventStatus: trip.status === 'cancelled' ? 'https://schema.org/EventCancelled' : 'https://schema.org/EventScheduled',
            eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
            image: [this.tripImage(trip)],
            description: trip.description || `${trip.origin} to ${trip.destination} — join this shared trip on CoRoute.`,
            ...(avgRating ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: avgRating.toFixed(1), reviewCount: reviews.length } } : {}),
            location: {
              '@type': 'Place',
              name: trip.origin,
              address: trip.meetingPoint || trip.origin,
              ...(pickup ? { geo: { '@type': 'GeoCoordinates', latitude: pickup.lat, longitude: pickup.lng } } : {})
            },
            organizer: { '@type': 'Person', name: trip.host?.name || 'CoRoute host' },
            offers: {
              '@type': 'Offer',
              price: trip.estimatedSplit,
              priceCurrency: 'INR',
              availability: trip.status === 'open' && trip.seatsLeft > 0 ? 'https://schema.org/InStock' : 'https://schema.org/SoldOut',
              url: tripUrl
            }
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://coroute.in/' },
              { '@type': 'ListItem', position: 2, name: 'Discover', item: 'https://coroute.in/discover' },
              { '@type': 'ListItem', position: 3, name: trip.title, item: tripUrl }
            ]
          }
        ]
      });
      // Silently upgrade a bare "/trips/103" (old link, bookmark, or already-indexed URL) to the
      // pretty slug once trip data loads. Location.replaceState only rewrites the address bar —
      // going through router.navigate here would re-trigger paramMap and refetch everything.
      if (this.route.snapshot.paramMap.get('slug') !== canonicalSlug) {
        this.location.replaceState(`/trips/${canonicalSlug}`);
      }
    });

    this.route.paramMap.subscribe((params) => {
      const id = tripIdFromSlug(params.get('slug') || '');
      this.loading.set(true);
      this.error.set('');
      this.trip.set(null);
      this.expenses.set([]);
      this.reviews.set([]);
      this.callContacts.set([]);
      this.expenseEventSource?.close();
      this.expenseEventSource = null;
      this.tracking.reset();

      forkJoin({
        trip: this.api.getTrip(id),
        expenses: this.expenseSplittingEnabled
          ? this.api.getTripExpenses(id).pipe(catchError(() => of<TripExpense[]>([])))
          : of<TripExpense[]>([]),
        reviews: this.api.getReviews(id).pipe(catchError(() => of<Review[]>([])))
      }).subscribe({
        next: ({ trip, expenses, reviews }) => {
          this.trip.set({
            ...trip,
            host: trip.host ?? { id: 0, name: 'Trip host', rating: 0, verified: false },
            rules: trip.rules ?? [],
            tags: trip.tags ?? [],
            itinerary: trip.itinerary ?? [],
            requests: trip.requests ?? [],
            messages: trip.messages ?? []
          });
          this.expenses.set(expenses);
          this.reviews.set(reviews);
          this.loading.set(false);
          this.connectExpenseSse(id);
          if (this.auth.isAuthenticated()) {
            this.api.isTripSaved(trip.id).subscribe(r => this.isSaved.set(r.saved));
            if (trip.verificationState === 'waiting' && Number(trip.host?.id) !== Number(this.auth.user()?.id)) {
              this.api.getArrivalConfirmationStatus(trip.id).subscribe({
                next: (status) => this.arrivalConfirmation.set(status),
                error: () => {}
              });
            }
            const role = this.currentUserRole();
            if (role === 'host' || role === 'member') {
              this.api.getTripCallContacts(id).subscribe({
                next: (contacts) => this.callContacts.set(contacts),
                error: () => {}
              });
              if (trip.status === 'in_progress') {
                this.tracking.connect(id);
                if (role === 'member') this.refreshMyPosition();
              }
            }
          }
          this.api.getTrips().pipe(catchError(() => of<Trip[]>([]))).subscribe(all => {
            const related = all
              .filter(t => t.id !== trip.id && t.status === 'open' && t.seatsLeft > 0)
              .sort((a, b) => {
                const sameCategory = (b.category === trip.category ? 1 : 0) - (a.category === trip.category ? 1 : 0);
                const sameDest = (b.destination === trip.destination ? 1 : 0) - (a.destination === trip.destination ? 1 : 0);
                return sameCategory || sameDest;
              })
              .slice(0, 3);
            this.relatedTrips.set(related);
          });
        },
        error: () => {
          this.trip.set(null);
          this.loading.set(false);
          this.error.set('We could not load the trip details for this route.');
          this.seo.set({ title: 'Trip not found', noindex: true });
        }
      });
    });

    effect(() => {
      const refreshId = this.notif.tapRefreshId();
      const currentId = this.route.snapshot.paramMap.get('id');
      if (refreshId && refreshId === currentId && this.trip() !== null) {
        this.notif.tapRefreshId.set(null);
        this.silentRefresh(refreshId);
      }
    });
  }

  ngOnDestroy(): void {
    if (this.nowTimer) clearInterval(this.nowTimer);
    this.document.body.classList.remove('trip-detail-open');
    this.expenseEventSource?.close();
    this.tracking.reset();
  }

  private connectExpenseSse(tripId: string): void {
    this.expenseEventSource?.close();
    this.expenseEventSource = null;
    if (!this.expenseSplittingEnabled || !this.auth.isAuthenticated()) return;
    const role = this.currentUserRole();
    if (role !== 'host' && role !== 'member') return;
    const url = `${environment.apiUrl}/trips/${tripId}/expenses/stream?token=${this.auth.token()}`;
    this.expenseEventSource = new EventSource(url);
    this.expenseEventSource.addEventListener('message', () => {
      this.refetchExpenses();
    });
  }

  private silentRefresh(id: string): void {
    forkJoin({
      trip: this.api.getTrip(id),
      expenses: this.expenseSplittingEnabled
        ? this.api.getTripExpenses(id).pipe(catchError(() => of<TripExpense[]>([])))
        : of<TripExpense[]>([]),
      reviews: this.api.getReviews(id).pipe(catchError(() => of<Review[]>([])))
    }).subscribe({
      next: ({ trip, expenses, reviews }) => {
        this.trip.set({
          ...trip,
          host: trip.host ?? { id: 0, name: 'Trip host', rating: 0, verified: false },
          rules: trip.rules ?? [],
          tags: trip.tags ?? [],
          itinerary: trip.itinerary ?? [],
          requests: trip.requests ?? [],
          messages: trip.messages ?? []
        });
        this.expenses.set(expenses);
        this.reviews.set(reviews);
        // Just became a member (e.g. paid the booking fee) — load the contacts members get.
        if (this.currentUserRole() === 'member' && this.callContacts().length === 0) {
          this.api.getTripCallContacts(id).subscribe({ next: (c) => this.callContacts.set(c), error: () => {} });
        }
      },
      error: () => {}
    });
  }

  hasRatedTraveler(travelerId: number): boolean {
    const user = this.auth.user();
    if (!user) return false;
    return this.reviews().some(r => r.reviewerUserId === user.id && r.revieweeUserId === travelerId);
  }

  starDisplay(rating: number): string {
    return '★'.repeat(rating) + '☆'.repeat(5 - rating);
  }

  submitHostReview(): void {
    const trip = this.trip();
    if (!trip || this.hostRating === 0) return;
    this.submittingReview.set(true);
    this.reviewError.set('');
    this.api.submitReview(String(trip.id), {
      revieweeUserId: trip.host.id,
      rating: this.hostRating,
      comment: this.hostReviewComment || undefined
    }).subscribe({
      next: () => {
        this.submittingReview.set(false);
        this.hostRating = 0;
        this.hostReviewComment = '';
        this.loadReviews(String(trip.id));
      },
      error: (err) => {
        this.submittingReview.set(false);
        this.reviewError.set(err?.error?.message || 'Failed to submit review.');
      }
    });
  }

  submitTravelerReview(): void {
    const trip = this.trip();
    const travelerId = this.ratingForTraveler();
    if (!trip || travelerId === null || this.travelerRating === 0) return;
    this.submittingReview.set(true);
    this.reviewError.set('');
    this.api.submitReview(String(trip.id), {
      revieweeUserId: travelerId,
      rating: this.travelerRating,
      comment: this.travelerComment || undefined
    }).subscribe({
      next: () => {
        this.submittingReview.set(false);
        this.ratingForTraveler.set(null);
        this.travelerRating = 0;
        this.travelerComment = '';
        this.loadReviews(String(trip.id));
      },
      error: (err) => {
        this.submittingReview.set(false);
        this.reviewError.set(err?.error?.message || 'Failed to submit review.');
      }
    });
  }

  private loadReviews(tripId: string): void {
    this.api.getReviews(tripId).subscribe({
      next: (reviews) => this.reviews.set(reviews),
      error: () => {}
    });
  }

  removeTraveler(member: JoinRequest): void {
    const trip = this.trip();
    if (!trip) return;
    this.removingTravelerId.set(member.travelerId);
    this.api.updateRequestStatus(member.id, 'removed').subscribe({
      next: () => {
        this.removingTravelerId.set(null);
        this.confirmRemoveId.set(null);
        // Reload trip to reflect the freed-up seat and updated member list
        this.api.getTrip(String(trip.id)).subscribe(updated => this.trip.set(updated));
      },
      error: () => this.removingTravelerId.set(null)
    });
  }

  submitWithdraw(): void {
    const trip = this.trip();
    if (!trip) return;
    const myRequest = trip.requests?.find(r => r.travelerId === this.auth.user()?.id);
    if (!myRequest) return;
    this.withdrawing.set(true);
    this.api.withdrawRequest(myRequest.id).subscribe({
      next: () => {
        this.withdrawing.set(false);
        this.confirmWithdraw.set(false);
        // Reload trip to reflect new seat count and request status
        this.api.getTrip(String(trip.id)).subscribe(updated => this.trip.set(updated));
      },
      error: () => this.withdrawing.set(false)
    });
  }

  private showRequestConfirmToast(): void {
    const el = document.createElement('div');
    el.style.cssText = [
      'position:fixed', 'top:80px', 'left:50%',
      'transform:translateX(-50%) translateY(-12px)',
      'z-index:99999', 'width:min(440px,calc(100% - 32px))',
      'display:flex', 'align-items:center', 'gap:12px',
      'padding:14px 18px', 'border-radius:14px',
      'font-size:14px', 'font-weight:600', 'line-height:1.4',
      'box-shadow:0 8px 28px rgba(0,0,0,.18)',
      'background:#e8faf4', 'color:#0b5f4b', 'border:1px solid #a7f3d0',
      'opacity:0', 'transition:opacity .22s ease,transform .22s ease',
    ].join(';');
    el.innerHTML =
      `<span style="font-size:20px;flex-shrink:0">✅</span>` +
      `<span style="flex:1">Request sent! Track it in ` +
      `<a href="/my-trips" style="color:#0b5f4b;font-weight:800;text-decoration:underline">My Trips → Requested</a></span>`;
    document.body.appendChild(el);
    requestAnimationFrame(() => {
      el.style.opacity = '1';
      el.style.transform = 'translateX(-50%) translateY(0)';
    });
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateX(-50%) translateY(-12px)';
      setTimeout(() => el.remove(), 230);
    }, 5000);
  }

  submitRequest(): void {
    const activeTrip = this.trip();
    if (!activeTrip) return;
    if (!this.intro.trim() || !this.pickupPreference.trim()) {
      this.requestError.set('Please fill in both the intro and your pickup preference.');
      return;
    }
    this.requestError.set('');
    this.submittingRequest.set(true);
    this.api.createJoinRequest(String(activeTrip.id), {
      intro: this.intro,
      pickupPreference: this.pickupPreference
    }).subscribe({
      next: () => {
        this.submittingRequest.set(false);
        this.showRequestConfirmToast();
        this.intro = '';
        this.pickupPreference = '';
        this.showRerequestForm.set(false);
        const id = String(activeTrip.id);
        this.loading.set(true);
        this.api.getTrip(id).subscribe({
          next: (trip) => {
            this.trip.set({ ...trip, rules: trip.rules ?? [], tags: trip.tags ?? [], itinerary: trip.itinerary ?? [], requests: trip.requests ?? [], messages: trip.messages ?? [] });
            this.loading.set(false);
          },
          error: () => this.loading.set(false)
        });
      },
      error: (err) => {
        this.submittingRequest.set(false);
        this.requestError.set(err?.error?.message || 'Failed to send your request. Please try again.');
      }
    });
  }

  participantName(id: number): string {
    if (Number(id) === Number(this.auth.user()?.id)) return 'You';
    return this.tripParticipants().find((p) => p.id === id)?.name ?? 'Unknown';
  }

  participantFirstName(id: number): string {
    if (Number(id) === Number(this.auth.user()?.id)) return 'You';
    const name = this.tripParticipants().find((p) => p.id === id)?.name ?? 'Unknown';
    return name.split(' ')[0];
  }

  lineActionType(line: ExpenseBalanceLine): string {
    const isHost = this.currentUserRole() === 'host';
    if (line.direction === 'owe') {
      if (line.status === 'pending') return 'mark_paid';
      if (line.status === 'pending_confirmation') return 'waiting';
      if (line.status === 'settled') return 'settled';
      if (line.status === 'disputed') return 'disputed';
    } else {
      if (line.status === 'pending') return isHost ? 'remind' : 'pending_readonly';
      if (line.status === 'pending_confirmation') return 'confirm';
      if (line.status === 'settled') return 'settled';
      if (line.status === 'disputed') return 'disputed';
    }
    return 'settled';
  }

  canModifyExpense(expense: TripExpense): boolean {
    const me = this.auth.user()?.id;
    return me != null && (Number(expense.paidBy) === Number(me) || this.currentUserRole() === 'host');
  }

  canDisputeExpense(expense: TripExpense): boolean {
    const me = this.auth.user()?.id;
    const mine = expense.shares.find((s) => Number(s.userId) === Number(me));
    return !!mine && mine.status !== 'self' && mine.status !== 'settled' && mine.status !== 'disputed';
  }

  private refetchExpenses(): void {
    const trip = this.trip();
    if (!trip) return;
    this.api.getTripExpenses(String(trip.id)).subscribe({
      next: (expenses) => { this.expenses.set(expenses); this.cdr.detectChanges(); },
      error: () => {}
    });
  }

  openAddExpenseModal(): void {
    this.editingExpenseId.set(null);
    this.expenseAmount = '';
    this.expenseCategory = 'Fuel';
    this.expenseNotes = '';
    this.expenseError.set('');
    this.expensePayerId.set(this.auth.user()?.id ?? null);
    this.expenseSelectedIds.set(new Set(this.tripParticipants().map((p) => p.id)));
    this.expenseModalOpen.set(true);
  }

  editExpense(expense: TripExpense): void {
    this.editingExpenseId.set(expense.id);
    this.expenseAmount = String(expense.amount);
    this.expenseCategory = expense.expenseType;
    this.expenseNotes = expense.notes;
    this.expenseError.set('');
    this.expensePayerId.set(expense.paidBy);
    this.expenseSelectedIds.set(new Set(expense.shares.map((s) => s.userId)));
    this.expenseModalOpen.set(true);
  }

  closeExpenseModal(): void {
    this.expenseModalOpen.set(false);
  }

  toggleExpenseParticipant(id: number): void {
    this.expenseSelectedIds.update((set) => {
      const next = new Set(set);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  toggleExpenseSelectAll(): void {
    const all = this.tripParticipants().map((p) => p.id);
    this.expenseSelectedIds.update((set) => set.size === all.length ? new Set() : new Set(all));
  }

  expensePreviewShare(): number {
    const amount = Number(this.expenseAmount) || 0;
    const n = this.expenseSelectedIds().size;
    return n > 0 ? amount / n : 0;
  }

  saveExpenseModal(): void {
    const trip = this.trip();
    this.expenseError.set('');
    if (!trip) return;
    const amount = Number(this.expenseAmount);
    if (!amount || amount <= 0 || amount > 100000) {
      this.expenseError.set('Amount must be a positive number up to ₹1,00,000.');
      return;
    }
    const splitWith = [...this.expenseSelectedIds()];
    if (splitWith.length === 0) {
      this.expenseError.set('Select at least one person to split with.');
      return;
    }
    const paidBy = this.expensePayerId();
    if (paidBy == null) {
      this.expenseError.set('Choose who paid.');
      return;
    }
    this.savingExpense.set(true);
    const payload = { expenseType: this.expenseCategory, amount, notes: this.expenseNotes, paidBy, splitWith };
    const editingId = this.editingExpenseId();
    const req = editingId
      ? this.api.updateExpense(String(trip.id), editingId, payload)
      : this.api.addExpense(String(trip.id), payload);
    req.subscribe({
      next: () => {
        this.savingExpense.set(false);
        this.expenseModalOpen.set(false);
        this.refetchExpenses();
      },
      error: (err) => {
        this.savingExpense.set(false);
        this.expenseError.set(err?.error?.message || 'Failed to save expense.');
      }
    });
  }

  deleteExpense(expense: TripExpense): void {
    const trip = this.trip();
    if (!trip) return;
    this.deletingExpenseId.set(expense.id);
    this.api.deleteExpense(String(trip.id), expense.id).subscribe({
      next: () => {
        this.deletingExpenseId.set(null);
        this.confirmDeleteExpenseId.set(null);
        this.refetchExpenses();
      },
      error: () => this.deletingExpenseId.set(null)
    });
  }

  markSharePaid(expenseId: number): void {
    const trip = this.trip();
    if (!trip) return;
    this.expenseActionError.set('');
    this.api.markExpenseSharePaid(String(trip.id), expenseId).subscribe({
      next: () => this.refetchExpenses(),
      error: (err) => this.expenseActionError.set(err?.error?.message || 'Failed to update.')
    });
  }

  confirmShareReceived(expenseId: number, debtorId: number): void {
    const trip = this.trip();
    if (!trip) return;
    this.expenseActionError.set('');
    this.api.confirmExpenseShareReceived(String(trip.id), expenseId, debtorId).subscribe({
      next: () => this.refetchExpenses(),
      error: (err) => this.expenseActionError.set(err?.error?.message || 'Failed to confirm.')
    });
  }

  disputeShare(expenseId: number): void {
    const trip = this.trip();
    if (!trip) return;
    this.expenseActionError.set('');
    this.api.disputeExpenseShare(String(trip.id), expenseId).subscribe({
      next: () => this.refetchExpenses(),
      error: (err) => this.expenseActionError.set(err?.error?.message || 'Failed to flag your share.')
    });
  }

  remindBalance(counterpartyId: number): void {
    const trip = this.trip();
    if (!trip) return;
    this.expenseActionError.set('');
    this.api.remindExpenseBalance(String(trip.id), counterpartyId).subscribe({ next: () => {}, error: () => {} });
  }

  updateTripStatus(status: 'in_progress' | 'cancelled' | 'completed'): void {
    const trip = this.trip();
    if (!trip) return;
    this.api.updateTripStatus(trip.id, status).subscribe({
      next: updated => this.trip.set(updated),
      error: () => {}
    });
  }

  submitArrivalResponse(response: 'arrived' | 'no_show'): void {
    const trip = this.trip();
    if (!trip) return;
    this.submittingArrival.set(true);
    this.arrivalError.set('');
    this.api.submitArrivalConfirmation(trip.id, response).subscribe({
      next: (result) => {
        this.submittingArrival.set(false);
        // Refetch the full trip rather than merging the response — the confirmation endpoint
        // only returns verificationState/outcome, not status, and status is what actually
        // changes here (e.g. resumes to in_progress once arrival is confirmed).
        this.api.getTrip(String(trip.id)).subscribe({
          next: (updated) => this.trip.set(updated),
          error: () => this.trip.update((t) => t ? { ...t, verificationState: result.verificationState, outcome: result.outcome } : t)
        });
        this.api.getArrivalConfirmationStatus(trip.id).subscribe({
          next: (status) => this.arrivalConfirmation.set(status),
          error: () => {}
        });
      },
      error: (err) => {
        this.submittingArrival.set(false);
        this.arrivalError.set(err?.error?.message || 'Failed to submit your response.');
      }
    });
  }

  submitNoShowReasonForm(): void {
    const trip = this.trip();
    if (!trip || !this.noShowReason) return;
    this.submittingNoShowReason.set(true);
    this.noShowReasonError.set('');
    this.api.submitNoShowReason(trip.id, { reason: this.noShowReason, details: this.noShowDetails }).subscribe({
      next: () => {
        this.submittingNoShowReason.set(false);
        this.trip.update((t) => t ? { ...t, noShowReasonSubmittedAt: new Date().toISOString(), outcome: 'under_review' } : t);
      },
      error: (err) => {
        this.submittingNoShowReason.set(false);
        this.noShowReasonError.set(err?.error?.message || 'Failed to submit reason.');
      }
    });
  }

  private deriveTripBadge(status: string, seatsLeft: number): string {
    return effectiveTripBadge({
      status,
      seatsLeft,
      outcome: this.trip()?.outcome,
      verificationState: this.trip()?.verificationState,
      isDepartureOverdue: this.isDepartureOverdue(),
    });
  }

  displayStatus(status: string, seatsLeft: number): string {
    return this.deriveTripBadge(status, seatsLeft);
  }

  statusLabel(status: string, seatsLeft: number): string {
    return tripStatusLabel(this.deriveTripBadge(status, seatsLeft));
  }

  noticeForStatus(status: string, seatsLeft: number): { title: string; body: string; cls: string } | null {
    const role = this.currentUserRole();
    if (role !== 'none' && role !== 'withdrawn') return null;
    // Lifecycle states (awaiting_host, pending_verification, host_no_show, etc.) are already
    // surfaced by the Trip Health card above for every viewer — checking the derived badge
    // instead of raw status keeps this from repeating stale/contradictory copy for those cases.
    const badge = this.deriveTripBadge(status, seatsLeft);
    if (badge === 'sold_out') return { title: 'Trip full', body: 'All traveler seats are filled. This trip is no longer accepting join requests.', cls: 'sold-out-notice' };
    if (badge === 'in_progress') return { title: 'Trip in progress', body: 'This trip has already started and is no longer accepting new members.', cls: 'progress-notice' };
    if (badge === 'completed') return { title: 'Trip completed', body: 'This trip has ended.', cls: 'completed-notice' };
    if (badge === 'closed') return { title: 'Trip closed', body: 'The host has closed this trip to new requests.', cls: 'closed-notice' };
    if (badge === 'cancelled') return { title: 'Trip cancelled', body: 'This trip has been cancelled by the host.', cls: 'cancelled-notice' };
    return null;
  }

  goBack(): void {
    if (history.length > 1) {
      this.location.back();
    } else {
      this.location.go('/discover');
    }
  }

  memberCardClass(status: string): string {
    if (status === 'in_progress') return 'inprogress-member-state';
    if (status === 'completed') return 'completed-member-state';
    if (status === 'cancelled') return 'cancelled-member-state';
    return 'approved-state';
  }

  memberCardTitle(status: string): string {
    if (status === 'in_progress') return 'Trip is underway!';
    if (status === 'completed') return 'Journey complete';
    if (status === 'cancelled') return 'Trip cancelled';
    return "You're in this trip!";
  }

  memberCardBody(status: string): string {
    if (status === 'in_progress') return 'The trip has started. Stay connected via the group chat.';
    if (status === 'completed') return 'This trip has ended. Hope you had a great journey! Leave a review below to share your experience.';
    if (status === 'cancelled') return 'This trip was cancelled by the host. Your approved seat has been voided.';
    return "You've been approved. Join the chat to coordinate with other travelers.";
  }

  genderLabel(pref: string): string {
    if (pref === 'women_only') return '♀ Women only';
    if (pref === 'men_only') return '♂ Men only';
    return '👥 Mix — everyone welcome';
  }

  genderShortLabel(pref: string): string {
    if (pref === 'women_only') return '♀ Women';
    if (pref === 'men_only') return '♂ Men';
    return 'Mix';
  }

  hostGenderLabel(gender: string): string {
    if (gender === 'female') return '♀ Female';
    if (gender === 'male') return '♂ Male';
    return '';
  }

  hostRoleLabel(role: string): string {
    if (role === 'host') return 'Host';
    if (role === 'traveler') return 'Traveler';
    if (role === 'both') return 'Host & Traveler';
    return role;
  }

  tripImage(trip: Trip): string {
    if (trip.customImageUrl) return `${mediaBaseUrl}${trip.customImageUrl}`;
    return travelPhoto(trip.destination, trip.title ?? '', trip.category);
  }

  private readonly dicebear = new DicebearPipe();

  avatarSrc(name: string, url?: string | null): string {
    if (url) return `${mediaBaseUrl}${url}`;
    return this.dicebear.transform(name);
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

  ruleIcon(rule: string): string {
    const r = rule.toLowerCase();
    if (/smok/.test(r)) return '🚭';
    if (/alcohol|drink|beer|wine|liquor/.test(r)) return '🍺';
    if (/time|punctual|late|on time/.test(r)) return '⏰';
    if (/pet|dog|cat/.test(r)) return '🐾';
    if (/music|noise|loud/.test(r)) return '🎵';
    if (/respect|behavior|rude/.test(r)) return '🤝';
    if (/id|identif|passport|document|aadhaar/.test(r)) return '🪪';
    if (/pay|payment|fee|cost|money|refund/.test(r)) return '💰';
    if (/cancel|cancellation/.test(r)) return '❌';
    if (/photo|camera|picture|selfie/.test(r)) return '📸';
    if (/clean|litter|garbage|trash|waste/.test(r)) return '🧹';
    if (/food|eat|meal|veg|non-veg/.test(r)) return '🍽️';
    if (/mask|covid|health|sanitiz/.test(r)) return '😷';
    if (/seat|seating/.test(r)) return '💺';
    if (/luggage|bag|baggage/.test(r)) return '🧳';
    if (/phone|call|silent/.test(r)) return '📵';
    if (/child|kid|minor/.test(r)) return '👶';
    return '📌';
  }

  tripBadge(trip: Trip): string {
    if (trip.endDate) {
      const nights = Math.round((new Date(trip.endDate).getTime() - new Date(trip.departureDate).getTime()) / 86400000);
      if (nights > 0) return `${nights + 1}D · ${nights}N`;
    }
    const labels: Record<string, string> = { day_trip: 'Day trip', one_way: 'One-way', multi_day: 'Multi-day' };
    return labels[trip.tripType || 'day_trip'] || 'Day trip';
  }

  readonly tripTagBadges = computed(() => {
    const t = this.trip();
    if (!t) return [];
    type Badge = { label: string; icon: string; color: string; bg: string };
    const badges: Badge[] = [];
    if (t.host?.verified) badges.push({ label: 'Verified Host', icon: 'shield', color: '#16a34a', bg: '#dcfce7' });
    const tagMap: Record<string, Badge> = {
      'verified host':    { label: 'Verified Host',  icon: 'shield',     color: '#16a34a', bg: '#dcfce7' },
      'id verified':      { label: 'ID Verified',    icon: 'id',         color: '#2563eb', bg: '#dbeafe' },
      'women friendly':   { label: 'Women Friendly', icon: 'woman',      color: '#9333ea', bg: '#f3e8ff' },
      'men friendly':     { label: 'Men Friendly',   icon: 'man',        color: '#2563eb', bg: '#dbeafe' },
      'no smoking':       { label: 'No Smoking',     icon: 'no-smoking', color: '#dc2626', bg: '#fee2e2' },
      'music allowed':    { label: 'Music Allowed',  icon: 'music',      color: '#16a34a', bg: '#dcfce7' },
      'first aid kit':    { label: 'First Aid Kit',  icon: 'first-aid',  color: '#ea580c', bg: '#ffedd5' },
      'pet friendly':     { label: 'Pet Friendly',   icon: 'paw',        color: '#0891b2', bg: '#cffafe' },
      'family friendly':  { label: 'Family Friendly',icon: 'family',     color: '#7c3aed', bg: '#ede9fe' },
    };
    for (const tag of (t.tags || [])) {
      const key = tag.toLowerCase().replace(/_/g, ' ');
      const cfg = tagMap[key];
      if (cfg && !badges.find(b => b.label === cfg.label)) {
        badges.push(cfg);
      } else if (!cfg) {
        badges.push({ label: tag, icon: 'tag', color: '#6366f1', bg: '#eef2ff' });
      }
    }
    return badges;
  });

  genderBlockedMessage(): string {
    const pref = this.trip()?.genderPreference;
    if (pref === 'women_only') return 'This trip is for female travelers only. The host has created this group for women traveling together.';
    if (pref === 'men_only') return 'This trip is for male travelers only. The host has created this group for men traveling together.';
    return '';
  }

  expenseBadgeColor(type: string): string {
    return EXPENSE_TYPE_COLORS[type] ?? '#5e697d';
  }

  expenseBadgeBg(type: string): string {
    return this.expenseBadgeColor(type) + '22';
  }
}
