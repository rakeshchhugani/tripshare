import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Location } from '@angular/common';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Review, Trip, TripExpense } from '../models';
import { DicebearPipe } from '../pipes/dicebear.pipe';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { NotificationService } from '../services/notification.service';
import { ReadableTimePipe } from '../pipes/readable-time.pipe';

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
  imports: [CommonModule, FormsModule, RouterLink, ReadableTimePipe, DicebearPipe],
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

      <!-- ── Hero ── -->
      <div class="hero">
        <div class="hero-img" [style.backgroundImage]="'url(' + tripImage(trip()!) + ')'"></div>
        <div class="hero-overlay"></div>

        <button class="back-btn" type="button" (click)="goBack()">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
        </button>

        <div class="hero-actions">
          <button class="hero-action-btn" [class.saved]="isSaved()" [class.heart-pop]="heartAnimating()" type="button" aria-label="Save trip" (click)="toggleSave()">
            <svg width="18" height="18" viewBox="0 0 24 24" [attr.fill]="isSaved() ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
          </button>
          <button class="hero-action-btn" type="button" aria-label="Share trip" (click)="shareTrip()">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
          </button>
          <div class="copy-toast" *ngIf="copyToast()">Link copied!</div>
        </div>

        <div class="hero-bottom">
          <div class="hero-badges">
            <span class="hi-badge hi-seats"
                  [class.hi-seats-crit]="urgencyTier() === 'critical'"
                  [class.hi-seats-high]="urgencyTier() === 'high'"
                  *ngIf="trip()!.status === 'open' && trip()!.seatsLeft > 0">
              {{ trip()!.seatsLeft }} seat{{ trip()!.seatsLeft !== 1 ? 's' : '' }} left
            </span>
            <span class="hi-badge hi-status hi-{{ displayStatus(trip()!.status, trip()!.seatsLeft) }}">
              {{ statusLabel(trip()!.status, trip()!.seatsLeft) }}
            </span>
            <span *ngIf="trip()!.category" class="hi-badge hi-cat">{{ categoryLabel(trip()!.category!) }}</span>
          </div>
          <div class="hero-route-line">
            <span class="hero-origin">{{ trip()!.origin }}</span>
            <span class="hero-arrow">→</span>
            <span class="hero-dest">{{ trip()!.destination }}</span>
          </div>
          <h1 class="hero-title">{{ trip()!.title }}</h1>
          <div class="hero-meta-pills">
            <span class="hero-pill">{{ trip()!.travelMode }}</span>
            <span class="hero-pill" *ngIf="trip()!.vibe">{{ trip()!.vibe }}</span>
          </div>
        </div>
      </div>

      <!-- ── Page body: two-column grid ── -->
      <div class="container page-body">

        <!-- LEFT column -->
        <div class="col-main">

          <!-- Stats strip -->
          <div class="stats-strip">
            <div class="stat-cell">
              <span class="stat-label">Departure</span>
              <strong class="stat-val">{{ trip()!.departureDate | date:'EEE, MMM d' }}</strong>
              <span class="stat-sub">{{ trip()!.departureTime | readableTime }}</span>
            </div>
            <div class="stat-cell">
              <span class="stat-label">Duration</span>
              <strong class="stat-val">{{ tripBadge(trip()!) }}</strong>
              <span class="stat-sub" *ngIf="trip()!.endDate">ends {{ trip()!.endDate | date:'MMM d' }}</span>
            </div>
            <div class="stat-cell">
              <span class="stat-label">Est. split</span>
              <strong class="stat-val">₹{{ trip()!.estimatedSplit | number:'1.0-0' }}</strong>
              <span class="stat-sub">per person</span>
            </div>
            <div class="stat-cell">
              <span class="stat-label">Open to</span>
              <strong class="stat-val stat-val-sm">{{ genderShortLabel(trip()!.genderPreference) }}</strong>
              <span class="stat-sub">{{ trip()!.seatsLeft }}/{{ trip()!.seatsTotal }} seats</span>
            </div>
          </div>

          <!-- About -->
          <div class="card about-card">
            <h3>About this trip</h3>
            <p class="desc-text">{{ showFullDesc() ? trip()!.description : (trip()!.description.length > 220 ? (trip()!.description | slice:0:220) + '…' : trip()!.description) }}</p>
            <button class="read-more-btn" *ngIf="!showFullDesc() && trip()!.description.length > 220" (click)="showFullDesc.set(true)">Read more</button>
            <div class="about-chips" *ngIf="trip()!.category || trip()!.vibe">
              <span *ngIf="trip()!.category" class="cat-chip cat-chip-{{ trip()!.category }}">{{ categoryLabel(trip()!.category!) }}</span>
              <span class="eyebrow">{{ trip()!.travelMode }}</span>
              <span *ngIf="trip()!.vibe" class="eyebrow">{{ trip()!.vibe }}</span>
            </div>
            <div class="meeting-point" *ngIf="trip()!.meetingPoint">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="10" r="3"/><path d="M12 2a8 8 0 0 1 0 16c-4.418 0-8-5.373-8-8a8 8 0 0 1 8-8z"/></svg>
              <span>{{ trip()!.meetingPoint }}</span>
            </div>
          </div>

          <!-- Itinerary -->
          <article class="card" *ngIf="(trip()!.itinerary || []).length > 0">
            <h3>Itinerary</h3>
            <ng-container *ngIf="itineraryGroups() as groups">
              <ng-container *ngFor="let group of groups">
                <div class="tl-day-hd">
                  <span class="tl-day-num">Day {{ group.day }}</span>
                  <span class="tl-day-date" *ngIf="dayDate(group.day)">— {{ dayDate(group.day) | date:'EEE, MMM d' }}</span>
                </div>
                <div class="timeline">
                  <div class="timeline-item" *ngFor="let item of group.stops; let last = last">
                    <span class="tl-time">{{ item.time }}</span>
                    <div class="tl-spine">
                      <div class="tl-dot"></div>
                      <div class="tl-line" *ngIf="!last"></div>
                    </div>
                    <div class="tl-body">
                      <strong>{{ item.label }}</strong>
                      <span *ngIf="item.place">{{ item.place }}</span>
                    </div>
                  </div>
                </div>
              </ng-container>
            </ng-container>
            <div class="timeline" *ngIf="!itineraryGroups()">
              <div class="timeline-item" *ngFor="let item of (trip()!.itinerary || []); let last = last">
                <span class="tl-time">{{ item.time }}</span>
                <div class="tl-spine">
                  <div class="tl-dot"></div>
                  <div class="tl-line" *ngIf="!last"></div>
                </div>
                <div class="tl-body">
                  <strong>{{ item.label }}</strong>
                  <span *ngIf="item.place">{{ item.place }}</span>
                </div>
              </div>
            </div>
          </article>

          <!-- Rules -->
          <article class="card" *ngIf="(trip()!.rules || []).length > 0">
            <h3>Trip rules</h3>
            <ul class="rules-list">
              <li *ngFor="let rule of (trip()!.rules || [])">
                <span class="rule-icon">{{ ruleIcon(rule) }}</span>{{ rule }}
              </li>
            </ul>
          </article>

          <!-- Tags -->
          <div class="tags-row" *ngIf="(trip()!.tags || []).length > 0">
            <span class="tag-chip" *ngFor="let tag of (trip()!.tags || [])">{{ tag }}</span>
          </div>

          <!-- Members -->
          <article class="card members-card">
            <div class="members-header">
              <h3>Trip members</h3>
              <span class="seats-badge" [class.seats-badge-full]="isFull()">
                {{ isFull() ? 'Full · ' : '' }}{{ approvedMembers().length }} / {{ trip()!.seatsTotal }} traveler seats
              </span>
            </div>
            <div class="seat-progress-wrap" *ngIf="trip()!.seatsTotal > 0">
              <div class="seat-progress-bar">
                <div class="seat-progress-fill"
                     [style.width.%]="(seatsFilledCount() / (trip()!.seatsTotal + 1)) * 100"
                     [class.fill-full]="isFull()"></div>
              </div>
              <span class="seat-progress-label">{{ seatsFilledCount() }} of {{ trip()!.seatsTotal + 1 }} spots filled (host + travelers)</span>
            </div>
            <div class="members-list">
              <div class="member-row">
                <img class="avatar" [src]="trip()!.host.name | dicebear" [alt]="trip()!.host.name" />
                <div class="member-info">
                  <strong><a class="member-link" [routerLink]="['/users', trip()!.host.id]">{{ trip()!.host.name }}</a></strong>
                  <span class="member-sub">Rating {{ trip()!.host.rating }}{{ trip()!.host.verified ? ' · Verified' : '' }}</span>
                </div>
                <span class="role-badge host-badge">Host</span>
              </div>
              <ng-container *ngFor="let member of approvedMembers()">
                <div class="member-row">
                  <img class="avatar" [src]="member.travelerName | dicebear" [alt]="member.travelerName" />
                  <div class="member-info">
                    <strong><a class="member-link" [routerLink]="['/users', member.travelerId]">{{ member.travelerName }}</a></strong>
                    <span class="member-sub">{{ member.pickupPreference }}</span>
                  </div>
                  <span class="role-badge traveler-badge">Traveler</span>
                  <ng-container *ngIf="trip()!.status === 'completed' && currentUserRole() === 'host'">
                    <button *ngIf="!hasRatedTraveler(member.travelerId) && ratingForTraveler() !== member.travelerId"
                            class="button outline small rate-btn" type="button"
                            (click)="ratingForTraveler.set(member.travelerId); travelerRating = 0; travelerComment = '';">Rate</button>
                    <span *ngIf="hasRatedTraveler(member.travelerId)" class="rated-badge">Rated ✓</span>
                  </ng-container>
                </div>
                <div class="inline-rate-form" *ngIf="ratingForTraveler() === member.travelerId">
                  <p><strong>Rate {{ member.travelerName }}</strong></p>
                  <div class="stars-row">
                    <button *ngFor="let s of starNums" type="button" class="star-btn" [class.star-on]="travelerRating >= s" (click)="travelerRating = s">★</button>
                  </div>
                  <textarea [(ngModel)]="travelerComment" name="travelerComment" rows="2" placeholder="Comment (optional)"></textarea>
                  <p class="request-error" *ngIf="reviewError()">{{ reviewError() }}</p>
                  <div class="inline-rate-actions">
                    <button class="button primary small" type="button" (click)="submitTravelerReview()" [disabled]="submittingReview() || travelerRating === 0">
                      {{ submittingReview() ? 'Submitting...' : 'Submit' }}
                    </button>
                    <button class="button secondary small" type="button" (click)="ratingForTraveler.set(null); reviewError.set('');">Cancel</button>
                  </div>
                </div>
              </ng-container>
              <p class="no-members" *ngIf="approvedMembers().length === 0">No travelers approved yet.</p>
            </div>
          </article>

          <!-- Expenses -->
          <article class="card expense-card" *ngIf="!isUpcomingTrip()">
            <div class="members-header">
              <h3>Expense breakdown</h3>
              <span class="seats-badge" *ngIf="expenses().length > 0">Rs {{ totalExpenses() | number:'1.0-0' }} total</span>
            </div>
            <div class="expense-list" *ngIf="expenses().length > 0">
              <div class="expense-row" *ngFor="let expense of expenses()">
                <span class="type-badge" [style.background]="expenseBadgeBg(expense.expenseType)" [style.color]="expenseBadgeColor(expense.expenseType)">{{ expense.expenseType }}</span>
                <span class="expense-notes">{{ expense.notes }}</span>
                <span class="expense-amount">Rs {{ expense.amount | number:'1.0-0' }}</span>
              </div>
              <div class="split-summary">
                <div class="split-row total-row"><span>Total expenses</span><strong>Rs {{ totalExpenses() | number:'1.0-0' }}</strong></div>
                <div class="split-row"><span>Split among {{ seatsFilledCount() }} {{ seatsFilledCount() === 1 ? 'person' : 'people' }}</span><strong class="per-person">₹{{ perPersonShare() | number:'1.0-2' }} each</strong></div>
              </div>
              <div class="member-splits">
                <h4>Who owes what</h4>
                <div class="split-member-row">
                  <img class="avatar avatar-sm" [src]="trip()!.host.name | dicebear" [alt]="trip()!.host.name" />
                  <span class="split-name">{{ trip()!.host.name }} <em>(Host)</em></span>
                  <span class="split-amount">₹{{ perPersonShare() | number:'1.0-2' }}</span>
                </div>
                <div class="split-member-row" *ngFor="let member of approvedMembers()">
                  <img class="avatar avatar-sm" [src]="member.travelerName | dicebear" [alt]="member.travelerName" />
                  <span class="split-name">{{ member.travelerName }}</span>
                  <span class="split-amount">₹{{ perPersonShare() | number:'1.0-2' }}</span>
                </div>
              </div>
            </div>
            <p class="no-members" *ngIf="expenses().length === 0 && currentUserRole() !== 'host'">No expenses logged yet. The host will add costs once the trip gets going.</p>
            <form class="add-expense-form" *ngIf="currentUserRole() === 'host'" (ngSubmit)="submitExpense()">
              <h4>Add expense</h4>
              <div class="expense-form-grid">
                <select [(ngModel)]="newExpenseType" name="expenseType"><option value="" disabled>Type</option><option *ngFor="let t of expenseTypes" [value]="t">{{ t }}</option></select>
                <input [(ngModel)]="newExpenseAmount" name="expenseAmount" type="number" min="1" placeholder="Amount (Rs)" />
                <input [(ngModel)]="newExpenseNotes" name="expenseNotes" placeholder="Notes (optional)" />
                <button class="button primary" type="submit">Add</button>
              </div>
            </form>
          </article>

          <!-- Reviews -->
          <article class="card reviews-card">
            <div class="members-header">
              <h3>Reviews</h3>
              <span class="seats-badge" *ngIf="reviews().length > 0">{{ reviews().length }} review{{ reviews().length !== 1 ? 's' : '' }}</span>
            </div>
            <div class="reviews-list" *ngIf="reviews().length > 0">
              <div class="review-row" *ngFor="let r of reviews()">
                <img class="avatar" [src]="r.reviewerName | dicebear" [alt]="r.reviewerName" />
                <div class="review-body">
                  <div class="review-top">
                    <strong><a class="member-link" [routerLink]="['/users', r.reviewerUserId]">{{ r.reviewerName }}</a></strong>
                    <span class="stars-display">{{ starDisplay(r.rating) }}</span>
                  </div>
                  <span class="review-sub">reviewed <a class="member-link" [routerLink]="['/users', r.revieweeUserId]">{{ r.revieweeName }}</a></span>
                  <p *ngIf="r.comment" class="review-comment">{{ r.comment }}</p>
                </div>
              </div>
            </div>
            <p class="no-members" *ngIf="reviews().length === 0">
              {{ trip()!.status === 'completed' ? 'No reviews submitted yet.' : 'Reviews will appear here after the trip is completed.' }}
            </p>
          </article>

        </div><!-- /col-main -->

        <!-- RIGHT column (sticky sidebar) -->
        <div class="col-side">

          <!-- Booking / request card -->
          <div class="booking-card card">
            <div class="bk-top">
              <div class="bk-price">
                <strong class="bk-price-val">₹{{ trip()!.estimatedSplit | number:'1.0-0' }}</strong>
                <span class="bk-price-label">per person</span>
              </div>
              <div class="bk-date-col">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                <span>{{ trip()!.departureDate | date:'EEE, MMM d' }}</span>
                <span class="bk-time">{{ trip()!.departureTime | readableTime }}</span>
              </div>
            </div>

            <!-- Seat progress (open trips) -->
            <div class="bk-seat-track" *ngIf="trip()!.status === 'open' && trip()!.seatsTotal > 0">
              <div class="bk-seat-top">
                <span>{{ trip()!.seatsLeft }} of {{ trip()!.seatsTotal }} seats available</span>
              </div>
              <div class="bk-seat-bar">
                <div class="bk-seat-fill"
                     [style.width.%]="((trip()!.seatsTotal - trip()!.seatsLeft) / trip()!.seatsTotal) * 100"
                     [class.fill-warn]="urgencyTier() === 'high'"
                     [class.fill-crit]="urgencyTier() === 'critical'"></div>
              </div>
              <div class="bk-seat-urgency" *ngIf="urgencyTier()"
                   [class.urg-crit]="urgencyTier() === 'critical'"
                   [class.urg-high]="urgencyTier() === 'high'"
                   [class.urg-med]="urgencyTier() === 'medium'">
                <span class="urg-dot"></span>{{ urgencyLabel() }}
              </div>
            </div>

            <!-- Status notice (sold out, closed, etc.) -->
            <div *ngIf="noticeForStatus(trip()!.status, trip()!.seatsLeft) as notice" class="bk-notice" [ngClass]="notice.cls">
              <strong>{{ notice.title }}</strong>
              <p>{{ notice.body }}</p>
            </div>

            <!-- Not logged in -->
            <div *ngIf="trip()!.status === 'open' && !isFull() && !auth.isAuthenticated()" class="bk-notice signin-prompt">
              <strong>Want to join?</strong>
              <p>Sign in to send a request to the host and secure your seat.</p>
              <a class="button primary full" routerLink="/auth">Sign in to request a seat</a>
            </div>

            <!-- Logged in, no role yet -->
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
              <form *ngIf="!genderBlocked() && !genderUnset() && !emailUnverified()" class="bk-join-form request-card" (ngSubmit)="submitRequest()">
                <h3>Request to join</h3>
                <p class="request-error" *ngIf="requestError()">{{ requestError() }}</p>
                <textarea [(ngModel)]="intro" name="intro" rows="3" placeholder="Short intro — who you are and why you want to join"></textarea>
                <input [(ngModel)]="pickupPreference" name="pickupPreference" placeholder="Pickup preference (e.g. Hebbal, or flexible)" />
                <button class="button primary full" type="submit" [disabled]="submittingRequest()">
                  <span *ngIf="submittingRequest()" class="btn-spinner"></span>
                  {{ submittingRequest() ? 'Sending...' : 'Send request' }}
                </button>
              </form>
            </ng-container>

            <!-- Pending -->
            <div *ngIf="currentUserRole() === 'pending'" class="bk-notice pending-state">
              <strong>Request pending</strong>
              <p>Your join request is awaiting approval from the host.</p>
            </div>

            <!-- Rejected -->
            <div *ngIf="currentUserRole() === 'rejected'" class="bk-notice rejected-state">
              <strong>Request not approved</strong>
              <p>The host reviewed your request and decided not to add you to this trip.</p>
            </div>

            <!-- Withdrawn -->
            <ng-container *ngIf="currentUserRole() === 'withdrawn'">
              <div *ngIf="!showRerequestForm()" class="bk-notice withdrawn-state">
                <strong>You withdrew from this trip</strong>
                <p>Your seat was released. Changed your mind?</p>
                <button class="button primary full" *ngIf="trip()!.status === 'open' && !isFull() && isUpcomingTrip()" (click)="showRerequestForm.set(true)">Request to join again</button>
              </div>
              <form *ngIf="showRerequestForm()" class="bk-join-form" (ngSubmit)="submitRequest()">
                <h3>Request to join again</h3>
                <p class="request-error" *ngIf="requestError()">{{ requestError() }}</p>
                <textarea [(ngModel)]="intro" name="intro" rows="3" placeholder="Short intro — who you are and why you want to join"></textarea>
                <input [(ngModel)]="pickupPreference" name="pickupPreference" placeholder="Pickup preference" />
                <div style="display:flex;gap:10px">
                  <button class="button primary" type="submit" [disabled]="submittingRequest()">
                    <span *ngIf="submittingRequest()" class="btn-spinner"></span>
                    {{ submittingRequest() ? 'Sending...' : 'Send request' }}
                  </button>
                  <button class="button secondary" type="button" (click)="showRerequestForm.set(false)">Cancel</button>
                </div>
              </form>
            </ng-container>

            <!-- Approved member -->
            <div *ngIf="currentUserRole() === 'member'" class="bk-notice" [ngClass]="memberCardClass(trip()!.status)">
              <strong>{{ memberCardTitle(trip()!.status) }}</strong>
              <p>{{ memberCardBody(trip()!.status) }}</p>
              <a *ngIf="trip()!.status === 'open' || trip()!.status === 'in_progress'" class="button primary full" [routerLink]="['/trips', trip()!.id, 'chat']">Open chat</a>
              <ng-container *ngIf="trip()!.status === 'open' && isUpcomingTrip()">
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
            </div>

            <!-- Host -->
            <div *ngIf="currentUserRole() === 'host'" class="bk-notice host-actions">
              <strong>Your trip</strong>
              <p>You're hosting this trip. Manage requests and chat with your travelers.</p>
              <a *ngIf="trip()!.status !== 'cancelled'" class="button primary full" [routerLink]="['/trips', trip()!.id, 'chat']">Open chat</a>
              <a class="button secondary full" [routerLink]="['/host/dashboard']">View dashboard</a>
              <a *ngIf="trip()!.status !== 'cancelled' && trip()!.status !== 'completed'" class="button outline full" [routerLink]="['/trips', trip()!.id, 'edit']">Edit trip details</a>
            </div>

            <!-- Review prompt (member, completed) -->
            <div *ngIf="trip()!.status === 'completed' && currentUserRole() === 'member'" class="bk-notice review-prompt">
              <ng-container *ngIf="!hasReviewedHost(); else hostRatedTpl">
                <strong>Rate your experience</strong>
                <p>How was your trip with {{ trip()!.host.name }}?</p>
                <div class="stars-row">
                  <button *ngFor="let s of starNums" type="button" class="star-btn" [class.star-on]="hostRating >= s" (click)="hostRating = s">★</button>
                </div>
                <textarea [(ngModel)]="hostReviewComment" name="hostReviewComment" rows="3" placeholder="Comment (optional)"></textarea>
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

            <!-- Trip meta -->
            <div class="bk-meta">
              <div class="bk-meta-row">
                <span>Trip type</span>
                <strong>{{ { day_trip: 'Day trip', one_way: 'One-way', multi_day: 'Multi-day' }[trip()!.tripType || 'day_trip'] }}</strong>
              </div>
              <div class="bk-meta-row">
                <span>Open to</span>
                <strong [class]="'gender-text gender-' + trip()!.genderPreference">{{ genderLabel(trip()!.genderPreference) }}</strong>
              </div>
              <div class="bk-meta-row" *ngIf="trip()!.meetingPoint">
                <span>Meeting point</span>
                <strong>{{ trip()!.meetingPoint }}</strong>
              </div>
            </div>
          </div><!-- /booking-card -->

          <!-- Host card -->
          <div class="card host-card">
            <span class="eyebrow eyebrow-sm">Hosted by</span>
            <div class="host-name-row">
              <img class="host-avatar" [src]="trip()!.host.name | dicebear" [alt]="trip()!.host.name" />
              <div class="host-info">
                <h3><a class="host-link" [routerLink]="['/users', trip()!.host.id]">{{ trip()!.host.name }}</a></h3>
                <div class="host-badge-row">
                  <span *ngIf="trip()!.host.role" class="role-badge">{{ hostRoleLabel(trip()!.host.role!) }}</span>
                  <span *ngIf="trip()!.host.verified" class="verified-badge">✓ Verified</span>
                </div>
              </div>
            </div>
            <div class="host-stats-grid">
              <div class="host-stat">
                <strong>{{ trip()!.host.tripsCompleted ?? 0 }}</strong>
                <span>Trips</span>
              </div>
              <div class="host-stat">
                <strong>{{ (trip()!.host.reviewCount ?? 0) > 0 ? ('★ ' + trip()!.host.rating) : '—' }}</strong>
                <span>{{ (trip()!.host.reviewCount ?? 0) > 0 ? (trip()!.host.reviewCount + ' reviews') : 'No reviews' }}</span>
              </div>
              <div class="host-stat" *ngIf="trip()!.host.city">
                <strong>{{ trip()!.host.city }}</strong>
                <span>City</span>
              </div>
            </div>
            <p *ngIf="trip()!.host.bio" class="host-bio">{{ trip()!.host.bio }}</p>
            <a class="button secondary full" [routerLink]="['/users', trip()!.host.id]">View profile</a>
          </div>

        </div><!-- /col-side -->

      </div><!-- /page-body -->

      <!-- Mobile sticky CTA -->
      <div class="sticky-bar" *ngIf="stickyCta() as cta">
        <div class="sticky-urg" *ngIf="urgencyTier()"
             [class.surg-crit]="urgencyTier() === 'critical'"
             [class.surg-high]="urgencyTier() === 'high'"
             [class.surg-med]="urgencyTier() === 'medium'">
          <span class="surg-dot"></span>{{ urgencyLabel() }}
        </div>
        <div class="sticky-main">
          <div class="sticky-price" *ngIf="trip()!.estimatedSplit">
            <strong>₹{{ trip()!.estimatedSplit }}</strong>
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
    .hero { position:relative; width:100%; height:52vh; min-height:320px; max-height:580px; overflow:hidden; }
    .hero-img { position:absolute; inset:0; background-size:cover; background-position:center; width:100%; height:100%; }
    .hero-overlay { position:absolute; inset:0; background:linear-gradient(to bottom, rgba(0,0,0,.15) 0%, rgba(0,0,0,.72) 80%); }
    .back-btn { position:absolute; top:18px; left:16px; z-index:2; display:inline-flex; align-items:center; justify-content:center; width:38px; height:38px; border:none; border-radius:50%; background:rgba(0,0,0,.40); backdrop-filter:blur(8px); color:#fff; cursor:pointer; transition:background .15s; }
    .back-btn:hover { background:rgba(0,0,0,.6); }
    .hero-actions { position:absolute; top:14px; right:14px; z-index:2; display:flex; gap:8px; align-items:center; }
    @keyframes heart-pop { 0% { transform:scale(1); } 35% { transform:scale(1.55); } 65% { transform:scale(0.82); } 100% { transform:scale(1); } }
    .heart-pop { animation:heart-pop .38s cubic-bezier(.36,.07,.19,.97) forwards; }
    .hero-action-btn { width:36px; height:36px; border:none; border-radius:50%; background:rgba(0,0,0,.40); backdrop-filter:blur(8px); color:#fff; cursor:pointer; display:flex; align-items:center; justify-content:center; transition:background .15s, transform .12s; }
    .hero-action-btn:hover { background:rgba(0,0,0,.6); }
    .hero-action-btn:active { transform:scale(0.82); }
    .hero-action-btn.saved { color:#f43f5e; }
    .copy-toast { position:absolute; top:46px; right:0; background:#111; color:#fff; font-size:12px; font-weight:700; padding:6px 12px; border-radius:8px; white-space:nowrap; pointer-events:none; }
    .hero-bottom { position:absolute; bottom:0; left:0; right:0; padding:32px; z-index:1; }
    .hero-badges { display:flex; align-items:center; gap:8px; margin-bottom:14px; flex-wrap:wrap; }
    .hi-badge { padding:5px 12px; border-radius:999px; font-size:11px; font-weight:800; backdrop-filter:blur(6px); }
    .hi-status { background:rgba(255,255,255,.2); color:#fff; border:1px solid rgba(255,255,255,.32); }
    .hi-open { background:rgba(16,200,130,.28); color:#fff; border:1px solid rgba(16,200,130,.5); }
    .hi-sold_out { background:rgba(240,197,80,.28); color:#fff; border:1px solid rgba(240,197,80,.5); }
    .hi-in_progress { background:rgba(18,105,243,.32); color:#fff; border:1px solid rgba(18,105,243,.5); }
    .hi-completed { background:rgba(124,92,191,.32); color:#fff; border:1px solid rgba(124,92,191,.5); }
    .hi-cancelled { background:rgba(178,67,49,.32); color:#fff; border:1px solid rgba(178,67,49,.5); }
    .hi-seats { background:rgba(0,0,0,.35); color:#fff; border:1px solid rgba(255,255,255,.22); }
    .hi-seats-high { background:rgba(234,88,12,.9) !important; }
    .hi-seats-crit { background:rgba(225,29,72,.92) !important; animation:seat-pulse 1.2s ease-in-out infinite; }
    @keyframes seat-pulse { 0%,100% { opacity:1; } 50% { opacity:.7; } }
    .hi-cat { background:rgba(255,255,255,.18); color:#fff; border:1px solid rgba(255,255,255,.28); }
    .hero-route-line { display:flex; align-items:center; gap:8px; margin-bottom:8px; }
    .hero-origin { font-size:14px; font-weight:700; color:rgba(255,255,255,.8); }
    .hero-arrow { color:rgba(255,255,255,.55); font-size:14px; }
    .hero-dest { font-size:14px; font-weight:700; color:#fff; }
    .hero-title { margin:0 0 12px; font-family:var(--font-display); font-size:clamp(26px,3.8vw,52px); line-height:1.05; color:#fff; text-shadow:0 2px 16px rgba(0,0,0,.35); }
    .hero-meta-pills { display:flex; gap:8px; flex-wrap:wrap; }
    .hero-pill { padding:4px 10px; border-radius:999px; background:rgba(255,255,255,.14); border:1px solid rgba(255,255,255,.22); color:#fff; font-size:12px; font-weight:600; backdrop-filter:blur(4px); }

    /* ── Page body ── */
    .page-body { display:grid; grid-template-columns:1fr 360px; gap:28px; align-items:start; padding-top:28px; padding-bottom:60px; }

    /* ── Stats strip ── */
    .stats-strip { display:grid; grid-template-columns:repeat(4,1fr); background:#fff; border:1px solid var(--line); border-radius:20px; overflow:hidden; box-shadow:0 4px 16px rgba(20,69,128,.06); margin-bottom:16px; }
    .stat-cell { padding:16px 14px; display:flex; flex-direction:column; gap:3px; border-right:1px solid var(--line); }
    .stat-cell:last-child { border-right:none; }
    .stat-label { font-size:10px; font-weight:800; color:var(--body); text-transform:uppercase; letter-spacing:.06em; }
    .stat-val { font-size:15px; font-weight:800; color:var(--ink); line-height:1.2; }
    .stat-val-sm { font-size:13px; }
    .stat-sub { font-size:11px; color:var(--body); }

    /* ── Cards shared ── */
    .card { background:#fff; border:1px solid var(--line); box-shadow:0 4px 16px rgba(20,69,128,.06); border-radius:20px; padding:20px; margin-bottom:16px; }
    .card h3 { margin:0 0 14px; font-size:17px; }
    .col-side .card { margin-bottom:0; }

    /* ── About ── */
    .about-card h3 { margin-bottom:10px; }
    .desc-text { margin:0 0 8px; color:var(--body); font-size:14px; line-height:1.65; }
    .read-more-btn { background:none; border:none; color:var(--blue); font-size:13px; font-weight:700; cursor:pointer; padding:2px 0; }
    .about-chips { display:flex; gap:8px; flex-wrap:wrap; margin-top:12px; }
    .eyebrow { display:inline-block; padding:5px 10px; color:#0b5f4b; background:#e8faf4; border-radius:999px; font-size:11px; font-weight:800; }
    .eyebrow-sm { display:inline-block; margin-bottom:12px; padding:4px 9px; color:#0b5f4b; background:#e8faf4; border-radius:999px; font-size:11px; font-weight:800; }
    .meeting-point { display:flex; align-items:center; gap:6px; margin-top:12px; font-size:13px; color:var(--body); }
    .meeting-point svg { flex-shrink:0; color:var(--blue); }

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
    .tl-body strong { display:block; font-size:14px; font-weight:700; color:var(--ink); line-height:1.3; }
    .tl-body span { display:block; font-size:13px; color:var(--body); margin-top:2px; }
    .timeline-item:last-child .tl-body { padding-bottom:0; }
    .tl-day-hd { display:flex; align-items:baseline; gap:8px; margin:16px 0 8px; }
    .tl-day-hd:first-of-type { margin-top:0; }
    .tl-day-num { font-size:13px; font-weight:700; color:#16a34a; text-transform:uppercase; letter-spacing:.04em; }
    .tl-day-date { font-size:12px; color:var(--body); }

    /* ── Rules ── */
    .rules-list { list-style:none; padding:0; margin:0; display:flex; flex-direction:column; gap:10px; }
    .rules-list li { display:flex; align-items:center; gap:8px; font-size:14px; line-height:1.5; color:var(--body); }
    .rule-icon { font-size:16px; flex-shrink:0; line-height:1; }

    /* ── Tags ── */
    .tags-row { display:flex; flex-wrap:wrap; gap:8px; margin-bottom:16px; }
    .tag-chip { padding:5px 12px; border-radius:999px; background:#e8f0fe; color:#1269f3; font-size:12px; font-weight:700; }

    /* ── Members ── */
    .members-header { display:flex; align-items:center; gap:12px; margin-bottom:14px; }
    .members-header h3 { margin:0; }
    .seats-badge { padding:4px 12px; border-radius:999px; background:var(--soft); font-size:12px; font-weight:700; color:var(--body); border:1px solid var(--line); }
    .seats-badge-full { background:#fff8e1; color:#a07800; border-color:#f0c550; }
    .seat-progress-wrap { margin-bottom:16px; }
    .seat-progress-bar { height:6px; background:var(--line); border-radius:999px; overflow:hidden; margin-bottom:4px; }
    .seat-progress-fill { height:100%; background:#1269f3; border-radius:999px; transition:width .3s; }
    .seat-progress-fill.fill-full { background:#f0c550; }
    .seat-progress-label { font-size:11px; color:var(--body); }
    .members-list { display:grid; gap:10px; }
    .member-row { display:flex; align-items:center; gap:12px; padding:12px 14px; border-radius:14px; background:var(--soft); }
    .avatar { width:42px; height:42px; border-radius:50%; object-fit:cover; flex-shrink:0; }
    .avatar-sm { width:32px; height:32px; }
    .member-info { flex:1; min-width:0; }
    .member-info strong { display:block; font-size:15px; }
    .member-link, .host-link { color:inherit; text-decoration:none; }
    .member-link:hover, .host-link:hover { color:var(--blue); text-decoration:underline; }
    .member-sub { font-size:12px; color:var(--body); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; display:block; }
    .role-badge { padding:4px 10px; border-radius:999px; font-size:11px; font-weight:800; flex-shrink:0; background:#e8f0ff; color:#1269f3; }
    .host-badge { background:#e8f0ff; color:#1269f3; }
    .traveler-badge { background:#e8faf4; color:#0b5f4b; }
    .rated-badge { padding:4px 10px; border-radius:999px; font-size:11px; font-weight:800; background:#e8faf4; color:#0b5f4b; flex-shrink:0; }
    .rate-btn { flex-shrink:0; }
    .no-members { margin:0; color:var(--body); font-size:14px; text-align:center; padding:20px 0; }
    .inline-rate-form { padding:14px; border-radius:14px; background:#f8fbff; border:1px solid var(--line); display:grid; gap:10px; }
    .inline-rate-form p { margin:0; font-size:14px; }
    .inline-rate-actions { display:flex; gap:10px; }

    /* ── Reviews ── */
    .reviews-list { display:grid; gap:12px; }
    .review-row { display:flex; gap:12px; align-items:flex-start; padding:14px; border-radius:14px; background:var(--soft); }
    .review-body { flex:1; }
    .review-top { display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:4px; }
    .review-top strong { font-size:15px; }
    .stars-display { color:#f5a623; letter-spacing:1px; font-size:16px; }
    .review-sub { font-size:11px; color:var(--body); font-weight:700; display:block; margin-bottom:6px; text-transform:uppercase; letter-spacing:.5px; }
    .review-comment { margin:0; font-size:14px; color:var(--ink); line-height:1.6; }

    /* ── Expenses ── */
    .expense-list { display:grid; gap:10px; }
    .expense-row { display:flex; align-items:center; gap:12px; padding:12px 14px; border-radius:14px; background:var(--soft); }
    .type-badge { padding:4px 10px; border-radius:999px; font-size:11px; font-weight:800; flex-shrink:0; }
    .expense-notes { flex:1; font-size:13px; color:var(--body); }
    .expense-amount { font-weight:700; font-size:14px; flex-shrink:0; }
    .split-summary { margin-top:14px; border-top:1px solid var(--line); padding-top:14px; display:grid; gap:8px; }
    .split-row { display:flex; justify-content:space-between; align-items:center; font-size:14px; color:var(--body); }
    .total-row { font-weight:600; color:var(--ink); }
    .per-person { color:#1269f3; font-size:16px; }
    .member-splits { margin-top:14px; padding:14px; border-radius:14px; background:var(--soft); display:grid; gap:10px; }
    .split-member-row { display:flex; align-items:center; gap:10px; }
    .split-name { flex:1; font-size:14px; }
    .split-name em { color:var(--body); font-style:normal; font-size:12px; }
    .split-amount { font-weight:700; font-size:14px; color:#1269f3; }
    .add-expense-form { margin-top:18px; padding-top:16px; border-top:1px solid var(--line); }
    .expense-form-grid { display:grid; grid-template-columns:120px 1fr 1fr auto; gap:10px; align-items:end; }
    .expense-form-grid button { white-space:nowrap; }
    h4 { margin:0 0 12px; font-size:15px; color:var(--ink); }

    /* ── Right sidebar ── */
    @media (min-width:981px) {
      .col-side { position:sticky; top:90px; align-self:start; }
    }
    .col-side { display:grid; gap:16px; }

    /* ── Booking card ── */
    .bk-top { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; margin-bottom:16px; padding-bottom:16px; border-bottom:1px solid var(--line); }
    .bk-price { display:flex; flex-direction:column; }
    .bk-price-val { font-size:30px; font-weight:900; color:var(--ink); line-height:1; }
    .bk-price-label { font-size:12px; color:var(--body); margin-top:3px; }
    .bk-date-col { display:flex; flex-direction:column; align-items:flex-end; gap:4px; font-size:13px; color:var(--body); text-align:right; }
    .bk-date-col svg { align-self:flex-end; color:var(--body); }
    .bk-time { font-size:12px; }

    /* Seat bar */
    .bk-seat-track { margin-bottom:14px; }
    .bk-seat-top { font-size:12px; color:var(--body); margin-bottom:6px; }
    .bk-seat-bar { height:8px; background:var(--line); border-radius:999px; overflow:hidden; margin-bottom:6px; }
    .bk-seat-fill { height:100%; background:#1269f3; border-radius:999px; transition:width .3s; }
    .bk-seat-fill.fill-warn { background:#f97316; }
    .bk-seat-fill.fill-crit { background:#e11d48; }
    .bk-seat-urgency { display:inline-flex; align-items:center; gap:6px; font-size:12px; font-weight:700; padding:5px 10px; border-radius:10px; }
    .urg-crit { background:#fff1f2; color:#e11d48; }
    .urg-high { background:#fff7ed; color:#c2410c; }
    .urg-med  { background:#fefce8; color:#854d0e; }
    .urg-dot  { width:6px; height:6px; border-radius:50%; background:currentColor; flex-shrink:0; }
    .urg-crit .urg-dot { animation:surg-pulse 1s ease-in-out infinite; }
    @keyframes surg-pulse { 0%,100% { transform:scale(1); opacity:1; } 50% { transform:scale(1.5); opacity:.4; } }

    /* Notice blocks inside booking card */
    .bk-notice { padding:14px; border-radius:14px; background:#fff5ec; margin-bottom:12px; display:grid; gap:10px; }
    .bk-notice:last-of-type { margin-bottom:0; }
    .bk-notice strong { font-size:15px; font-weight:700; display:block; }
    .bk-notice p { margin:0; font-size:13px; color:var(--body); line-height:1.5; }
    .bk-notice.signin-prompt { background:#f0f3ff; border:1px solid #c4cfff; }
    .bk-notice.signin-prompt strong { color:#4456d4; }
    .bk-notice.pending-state { background:#fff8e1; border:1px solid #f0c550; }
    .bk-notice.pending-state strong { color:#f0ad4e; }
    .bk-notice.rejected-state { background:#fff0ee; border:1px solid #f5c5be; }
    .bk-notice.rejected-state strong { color:#b24331; }
    .bk-notice.withdrawn-state { background:#f3f4f6; border:1px solid #d1d5db; }
    .bk-notice.withdrawn-state strong { color:#6b7280; }
    .bk-notice.approved-state { background:#e8faf4; border:1px solid #52c689; }
    .bk-notice.approved-state strong { color:#0b5f4b; }
    .bk-notice.inprogress-member-state { background:#e8f0ff; border:1px solid #7b96ff; }
    .bk-notice.inprogress-member-state strong { color:#1269f3; }
    .bk-notice.completed-member-state { background:#f3eeff; border:1px solid #c4aef5; }
    .bk-notice.completed-member-state strong { color:#7c5cbf; }
    .bk-notice.cancelled-member-state { background:#fff0ee; border:1px solid #f5c5be; }
    .bk-notice.cancelled-member-state strong { color:#b24331; }
    .bk-notice.host-actions { background:#f0f3ff; border:1px solid #7b96ff; }
    .bk-notice.host-actions strong { color:#4456d4; }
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
    .bk-notice.completed-notice { background:#f3eeff; border:1px solid #c4aef5; }
    .bk-notice.completed-notice strong { color:#7c5cbf; }
    .bk-notice.closed-notice { background:#fff8e1; border:1px solid #f0c550; }
    .bk-notice.closed-notice strong { color:#a07800; }
    .bk-notice.cancelled-notice { background:#fff0ee; border:1px solid #f5c5be; }
    .bk-notice.cancelled-notice strong { color:#b24331; }

    /* Join form */
    .bk-join-form { display:grid; gap:12px; margin-bottom:12px; }
    .bk-join-form h3 { margin:0; font-size:17px; }

    /* Trip meta in booking card */
    .bk-meta { margin-top:14px; padding-top:14px; border-top:1px solid var(--line); display:grid; gap:8px; }
    .bk-meta-row { display:flex; justify-content:space-between; align-items:center; font-size:13px; gap:8px; }
    .bk-meta-row span { color:var(--body); flex-shrink:0; }
    .bk-meta-row strong { font-weight:600; text-align:right; }
    .gender-text { font-weight:700; }
    .gender-women_only { color:#b0388a; }
    .gender-men_only { color:#2a5bd7; }
    .gender-mix { color:var(--ink); }

    /* ── Host card ── */
    .host-name-row { display:flex; align-items:center; gap:12px; margin-bottom:14px; }
    .host-avatar { width:48px; height:48px; border-radius:50%; object-fit:cover; flex-shrink:0; }
    .host-info { min-width:0; }
    .host-info h3 { margin:0 0 4px; font-size:17px; }
    .host-badge-row { display:flex; gap:6px; flex-wrap:wrap; }
    .verified-badge { padding:3px 10px; border-radius:999px; font-size:11px; font-weight:800; background:#e8faf4; color:#0b5f4b; }
    .host-stats-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; margin-bottom:14px; }
    .host-stat { display:flex; flex-direction:column; align-items:center; gap:2px; padding:10px 6px; background:var(--soft); border-radius:12px; text-align:center; }
    .host-stat strong { font-size:14px; font-weight:800; color:var(--ink); line-height:1.2; }
    .host-stat span { font-size:10px; color:var(--body); }
    .host-bio { margin:0 0 14px; font-size:13px; color:var(--body); line-height:1.55; }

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

    /* ── Sticky mobile bar ── */
    .sticky-bar { display:none; }

    /* ── Responsive ── */
    @media (max-width:980px) {
      .page-body { grid-template-columns:1fr; gap:0; }
      .stats-strip { grid-template-columns:repeat(2,1fr); }
      .stat-cell:nth-child(2) { border-right:none; }
      .expense-form-grid { grid-template-columns:1fr 1fr; }
      .expense-form-grid select, .expense-form-grid button { grid-column:span 2; }
    }

    @media (max-width:760px) {
      .hero { height:44vh; min-height:260px; }
      .hero-bottom { padding:18px 16px; }
      .hero-title { font-size:clamp(20px,6vw,32px); }
      .page-body { padding-top:14px; padding-bottom:100px; }
      .stats-strip { border-radius:14px; }
      .stat-cell:nth-child(3) { border-right:1px solid var(--line); }
      .card { border-radius:16px; }
      .host-stats-grid { grid-template-columns:repeat(2,1fr); }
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

  readonly trip = signal<Trip | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly expenses = signal<TripExpense[]>([]);
  readonly reviews = signal<Review[]>([]);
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

  readonly genderBlocked = computed(() => {
    const pref = this.trip()?.genderPreference;
    const userGender = this.auth.user()?.gender;
    if (!pref || pref === 'mix') return false;
    if (pref === 'women_only' && userGender === 'male') return true;
    if (pref === 'men_only' && userGender === 'female') return true;
    return false;
  });

  readonly genderUnset = computed(() => {
    const pref = this.trip()?.genderPreference;
    const userGender = this.auth.user()?.gender;
    if (!pref || pref === 'mix') return false;
    return !userGender || userGender === 'prefer_not_to_say';
  });

  readonly emailUnverified = computed(() => this.auth.user()?.emailVerified === false);
  readonly showFullDesc = signal(false);
  readonly confirmWithdraw = signal(false);
  readonly withdrawing = signal(false);
  readonly showRerequestForm = signal(false);
  readonly copyToast = signal(false);

  readonly isSaved = signal(false);
  readonly heartAnimating = signal(false);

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

  intro = '';
  pickupPreference = '';
  newExpenseType = '';
  newExpenseAmount = '';
  newExpenseNotes = '';
  readonly expenseTypes = ['Fuel', 'Tolls', 'Food', 'Stay', 'Other'];

  readonly currentUserRole = computed<'host' | 'member' | 'pending' | 'rejected' | 'withdrawn' | 'none'>(() => {
    const user = this.auth.user();
    const trip = this.trip();
    if (!user || !trip) return 'none';
    if (user.id === (trip.hostId ?? trip.host?.id)) return 'host';
    const req = (trip.requests ?? []).find((r) => r.travelerId === user.id);
    if (req?.status === 'approved') return 'member';
    if (req?.status === 'pending') return 'pending';
    if (req?.status === 'rejected') return 'rejected';
    if (req?.status === 'withdrawn') return 'withdrawn';
    return 'none';
  });

  readonly approvedMembers = computed(() =>
    (this.trip()?.requests ?? []).filter((req) => req.status === 'approved')
  );

  readonly seatsFilledCount = computed(() => 1 + this.approvedMembers().length);

  readonly isFull = computed(() => {
    const trip = this.trip();
    if (!trip) return false;
    return this.approvedMembers().length >= trip.seatsTotal;
  });

  readonly urgencyTier = computed((): 'critical' | 'high' | 'medium' | null => {
    const t = this.trip();
    if (!t || t.status !== 'open' || t.seatsLeft <= 0) return null;
    const pct = t.seatsTotal > 0 ? (t.seatsTotal - t.seatsLeft) / t.seatsTotal : 0;
    const days = Math.ceil((new Date(t.departureDate).getTime() - Date.now()) / 86400000);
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
    const days = Math.ceil((new Date(t.departureDate).getTime() - Date.now()) / 86400000);
    if (tier === 'critical') {
      if (t.seatsLeft === 1) return 'Last seat remaining!';
      if (days <= 3) return `Leaves in ${days} day${days !== 1 ? 's' : ''}`;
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

  readonly hasReviewedHost = computed(() => {
    const user = this.auth.user();
    const trip = this.trip();
    if (!user || !trip) return false;
    return this.reviews().some(r => r.reviewerUserId === user.id && r.revieweeUserId === trip.host.id);
  });

  constructor() {
    effect(() => {
      if (this.stickyCta()) {
        document.body.classList.add('trip-detail-open');
      } else {
        document.body.classList.remove('trip-detail-open');
      }
    });

    this.route.paramMap.subscribe((params) => {
      const id = params.get('id') || '';
      this.loading.set(true);
      this.error.set('');
      this.trip.set(null);
      this.expenses.set([]);
      this.reviews.set([]);

      forkJoin({
        trip: this.api.getTrip(id),
        expenses: this.api.getTripExpenses(id).pipe(catchError(() => of<TripExpense[]>([]))),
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
          if (this.auth.isAuthenticated()) {
            this.api.isTripSaved(trip.id).subscribe(r => this.isSaved.set(r.saved));
          }
        },
        error: () => {
          this.trip.set(null);
          this.loading.set(false);
          this.error.set('We could not load the trip details for this route.');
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
    document.body.classList.remove('trip-detail-open');
  }

  private silentRefresh(id: string): void {
    forkJoin({
      trip: this.api.getTrip(id),
      expenses: this.api.getTripExpenses(id).pipe(catchError(() => of<TripExpense[]>([]))),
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
      error: () => {
        this.submittingRequest.set(false);
        this.requestError.set('Failed to send your request. Please try again.');
      }
    });
  }

  submitExpense(): void {
    const activeTrip = this.trip();
    if (!activeTrip || !this.newExpenseType || !this.newExpenseAmount) return;

    const amount = Number(this.newExpenseAmount);
    if (!amount || amount <= 0) return;

    this.api.addExpense(String(activeTrip.id), {
      expenseType: this.newExpenseType,
      amount,
      notes: this.newExpenseNotes
    }).subscribe((expense) => {
      this.expenses.update((list) => [...list, expense]);
      this.newExpenseType = '';
      this.newExpenseAmount = '';
      this.newExpenseNotes = '';
    });
  }

  displayStatus(status: string, seatsLeft: number): string {
    if (status === 'open' && seatsLeft <= 0) return 'sold_out';
    return status;
  }

  statusLabel(status: string, seatsLeft: number): string {
    return this.displayStatus(status, seatsLeft).replace('_', ' ');
  }

  noticeForStatus(status: string, seatsLeft: number): { title: string; body: string; cls: string } | null {
    const role = this.currentUserRole();
    if (role !== 'none' && role !== 'withdrawn') return null;
    if (status === 'open' && (this.isFull() || seatsLeft <= 0)) return { title: 'Trip full', body: 'All traveler seats are filled. This trip is no longer accepting join requests.', cls: 'sold-out-notice' };
    if (status === 'in_progress') return { title: 'Trip in progress', body: 'This trip has already started and is no longer accepting new members.', cls: 'progress-notice' };
    if (status === 'completed') return { title: 'Trip completed', body: 'This trip has ended.', cls: 'completed-notice' };
    if (status === 'closed') return { title: 'Trip closed', body: 'The host has closed this trip to new requests.', cls: 'closed-notice' };
    if (status === 'cancelled') return { title: 'Trip cancelled', body: 'This trip has been cancelled by the host.', cls: 'cancelled-notice' };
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
    return travelPhoto(trip.destination, trip.title ?? '', trip.category);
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
