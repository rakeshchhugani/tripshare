import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Location } from '@angular/common';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Review, Trip, TripExpense } from '../models';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { NotificationService } from '../services/notification.service';
import { ReadableTimePipe } from '../pipes/readable-time.pipe';

const EXPENSE_TYPE_COLORS: Record<string, string> = {
  Fuel:  '#1269f3',
  Tolls: '#e07b00',
  Food:  '#11b68c',
  Stay:  '#7c5cbf',
  Other: '#5e697d'
};

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, ReadableTimePipe],
  template: `
    <section class="container section" *ngIf="trip(); else stateTpl">
      <button class="back-btn" type="button" (click)="goBack()">← Back</button>
      <div class="hero-card">
        <div>
          <div class="eyebrow-row">
            <span class="eyebrow">{{ trip()!.travelMode }} | {{ trip()!.vibe }}</span>
            <span class="status-badge status-{{ displayStatus(trip()!.status, trip()!.seatsLeft) }}" *ngIf="displayStatus(trip()!.status, trip()!.seatsLeft) !== 'open'">{{ statusLabel(trip()!.status, trip()!.seatsLeft) }}</span>
          </div>
          <h1>{{ trip()!.title }}</h1>
          <p>{{ trip()!.description }}</p>
          <div class="hero-meta">
            <div><span>Departure</span><strong>{{ trip()!.departureDate | date:'EEE, MMM d, y' }} at {{ trip()!.departureTime | readableTime }}</strong></div>
            <div><span>Meeting point</span><strong>{{ trip()!.meetingPoint }}</strong></div>
            <div><span>Estimated split</span><strong>Rs {{ trip()!.estimatedSplit }}</strong></div>
            <div><span>Open to</span><strong [class]="'gender-text gender-' + trip()!.genderPreference">{{ genderLabel(trip()!.genderPreference) }}</strong></div>
            <div><span>Seats available</span><strong>{{ trip()!.seatsLeft }} of {{ trip()!.seatsTotal }} remaining</strong></div>
            <div><span>Vehicle</span><strong>{{ trip()!.travelMode }}</strong></div>
          </div>
        </div>

        <div class="side-panel">
          <div class="host-card">
            <span class="eyebrow small">Hosted by</span>
            <div class="host-name-row">
              <div class="host-avatar">{{ trip()!.host.name | slice:0:1 }}</div>
              <div class="host-info">
                <h3><a class="host-link" [routerLink]="['/users', trip()!.host.id]">{{ trip()!.host.name }}</a></h3>
                <div class="host-badge-row">
                  <span *ngIf="trip()!.host.role" class="role-badge">{{ hostRoleLabel(trip()!.host.role!) }}</span>
                  <span *ngIf="trip()!.host.verified" class="verified-badge">✓ Verified</span>
                </div>
              </div>
            </div>
            <div class="host-meta-row">
              <span *ngIf="trip()!.host.city" class="host-meta-item">📍 {{ trip()!.host.city }}</span>
              <span *ngIf="trip()!.host.gender && trip()!.host.gender !== 'prefer_not_to_say'" class="host-meta-item">
                {{ hostGenderLabel(trip()!.host.gender!) }}
              </span>
              <span class="host-meta-item">🧳 {{ trip()!.host.tripsCompleted ?? 0 }} {{ (trip()!.host.tripsCompleted ?? 0) === 1 ? 'trip' : 'trips' }} completed</span>
            </div>
            <div class="host-rating-row" *ngIf="(trip()!.host.reviewCount ?? 0) > 0">
              <span class="host-stars">★ {{ trip()!.host.rating }}</span>
              <span class="host-review-count">{{ trip()!.host.reviewCount }} {{ trip()!.host.reviewCount === 1 ? 'review' : 'reviews' }}</span>
            </div>
            <p *ngIf="trip()!.host.bio" class="host-bio">{{ trip()!.host.bio }}</p>
          </div>

          <div *ngIf="noticeForStatus(trip()!.status, trip()!.seatsLeft) as notice" class="request-card" [class]="notice.cls">
            <h3>{{ notice.title }}</h3>
            <p>{{ notice.body }}</p>
          </div>

          <div *ngIf="trip()!.status === 'open' && !isFull() && !auth.isAuthenticated()" class="request-card signin-prompt">
            <h3>Want to join?</h3>
            <p>Sign in to send a request to the host and secure your seat.</p>
            <a class="button primary full" routerLink="/auth">Sign in to request a seat</a>
          </div>

          <ng-container *ngIf="trip()!.status === 'open' && !isFull() && auth.isAuthenticated() && currentUserRole() === 'none'">

            <!-- Gender blocked -->
            <div *ngIf="genderBlocked()" class="request-card gender-blocked-card">
              <h3>{{ trip()!.genderPreference === 'women_only' ? '♀ Women only trip' : '♂ Men only trip' }}</h3>
              <p>{{ genderBlockedMessage() }}</p>
            </div>

            <!-- Gender not set, trip is restricted -->
            <div *ngIf="!genderBlocked() && genderUnset()" class="request-card gender-unset-card">
              <h3>Set your gender to join</h3>
              <p>This trip has a gender preference. Please update your profile with your gender before requesting to join.</p>
              <a class="button primary full" routerLink="/auth">Update profile</a>
            </div>

            <!-- Email not verified -->
            <div *ngIf="!genderBlocked() && !genderUnset() && emailUnverified()" class="request-card verify-email-card">
              <h3>Verify your email first</h3>
              <p>Please verify your email address before requesting to join a trip. Check your inbox for a verification link.</p>
              <a class="button primary full" routerLink="/verify-email">Verify email</a>
            </div>

            <!-- Normal join form -->
            <form *ngIf="!genderBlocked() && !genderUnset() && !emailUnverified()" class="request-card" (ngSubmit)="submitRequest()">
              <h3>Request to join</h3>
              <p class="request-error" *ngIf="requestError()">{{ requestError() }}</p>
              <textarea [(ngModel)]="intro" name="intro" rows="4" placeholder="Share a short intro — who you are, why you want to join"></textarea>
              <input [(ngModel)]="pickupPreference" name="pickupPreference" placeholder="Pickup preference (e.g. Hebbal, or flexible)" />
              <button class="button primary" type="submit" [disabled]="submittingRequest()">
                <span *ngIf="submittingRequest()" class="btn-spinner"></span>
                {{ submittingRequest() ? 'Sending...' : 'Send request' }}
              </button>
            </form>

          </ng-container>

          <div *ngIf="currentUserRole() === 'pending'" class="request-card pending-state">
            <h3>Request pending</h3>
            <p>Your join request is awaiting approval from the host.</p>
          </div>

          <div *ngIf="currentUserRole() === 'rejected'" class="request-card rejected-state">
            <h3>Request not approved</h3>
            <p>The host has reviewed your request and decided not to add you to this trip.</p>
          </div>

          <ng-container *ngIf="currentUserRole() === 'withdrawn'">
            <div *ngIf="!showRerequestForm()" class="request-card withdrawn-state">
              <h3>You withdrew from this trip</h3>
              <p>Your seat was released. Changed your mind? You can request to join again.</p>
              <button class="button primary full" *ngIf="trip()!.status === 'open' && !isFull() && isUpcomingTrip()"
                      (click)="showRerequestForm.set(true)">Request to join again</button>
            </div>
            <form *ngIf="showRerequestForm()" class="request-card" (ngSubmit)="submitRequest()">
              <h3>Request to join again</h3>
              <p class="request-error" *ngIf="requestError()">{{ requestError() }}</p>
              <textarea [(ngModel)]="intro" name="intro" rows="4" placeholder="Share a short intro — who you are, why you want to join"></textarea>
              <input [(ngModel)]="pickupPreference" name="pickupPreference" placeholder="Pickup preference (e.g. Hebbal, or flexible)" />
              <div style="display:flex;gap:10px">
                <button class="button primary" type="submit" [disabled]="submittingRequest()">
                  <span *ngIf="submittingRequest()" class="btn-spinner"></span>
                  {{ submittingRequest() ? 'Sending...' : 'Send request' }}
                </button>
                <button class="button secondary" type="button" (click)="showRerequestForm.set(false)">Cancel</button>
              </div>
            </form>
          </ng-container>

          <div *ngIf="currentUserRole() === 'member'" class="request-card" [ngClass]="memberCardClass(trip()!.status)">
            <h3>{{ memberCardTitle(trip()!.status) }}</h3>
            <p>{{ memberCardBody(trip()!.status) }}</p>
            <a *ngIf="trip()!.status === 'open' || trip()!.status === 'in_progress'"
               class="button primary full" [routerLink]="['/trips', trip()!.id, 'chat']">Open chat</a>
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

          <div *ngIf="currentUserRole() === 'host'" class="request-card host-actions">
            <h3>Your trip</h3>
            <p>You're hosting this trip. Manage requests and chat with your travelers.</p>
            <a class="button primary full" [routerLink]="['/trips', trip()!.id, 'chat']">Open chat</a>
            <a class="button secondary full" [routerLink]="['/host/dashboard']">View dashboard</a>
            <a class="button outline full" [routerLink]="['/trips', trip()!.id, 'edit']">Edit trip details</a>
          </div>

          <!-- Traveler rates host (completed trip) -->
          <div *ngIf="trip()!.status === 'completed' && currentUserRole() === 'member'" class="request-card review-prompt">
            <ng-container *ngIf="!hasReviewedHost(); else hostRatedTpl">
              <h3>Rate your experience</h3>
              <p>How was your trip with {{ trip()!.host.name }}?</p>
              <div class="stars-row">
                <button *ngFor="let s of starNums" type="button" class="star-btn" [class.star-on]="hostRating >= s" (click)="hostRating = s">★</button>
              </div>
              <textarea [(ngModel)]="hostReviewComment" name="hostReviewComment" rows="3" placeholder="Comment (optional)"></textarea>
              <p class="request-error" *ngIf="reviewError()">{{ reviewError() }}</p>
              <button class="button primary" type="button" (click)="submitHostReview()" [disabled]="submittingReview() || hostRating === 0">
                {{ submittingReview() ? 'Submitting...' : 'Submit review' }}
              </button>
            </ng-container>
            <ng-template #hostRatedTpl>
              <h3>Review submitted</h3>
              <p>You've already rated this trip. Thank you for your feedback.</p>
            </ng-template>
          </div>

        </div>
      </div>

      <div class="detail-grid">
        <article class="card">
          <h3>Trip plan</h3>
          <div class="timeline">
            <div class="timeline-item" *ngFor="let item of (trip()!.itinerary || [])">
              <strong>{{ item.label }}</strong>
              <span>{{ item.time }} | {{ item.place }}</span>
            </div>
          </div>
        </article>

        <article class="card">
          <h3>Trip rules</h3>
          <ul>
            <li *ngFor="let rule of (trip()!.rules || [])">{{ rule }}</li>
          </ul>
        </article>
      </div>

      <article class="card members-card">
        <div class="members-header">
          <h3>Trip members</h3>
          <span class="seats-badge" [class.seats-badge-full]="isFull()">
            {{ isFull() ? 'Full · ' : '' }}{{ approvedMembers().length }} / {{ trip()!.seatsTotal }} traveler seats
          </span>
        </div>
        <div class="members-list">
          <div class="member-row">
            <div class="avatar">{{ trip()!.host.name | slice:0:1 }}</div>
            <div class="member-info">
              <strong><a class="member-link" [routerLink]="['/users', trip()!.host.id]">{{ trip()!.host.name }}</a></strong>
              <span class="member-sub">Rating {{ trip()!.host.rating }}{{ trip()!.host.verified ? ' · Verified' : '' }}</span>
            </div>
            <span class="role-badge host-badge">Host</span>
          </div>
          <ng-container *ngFor="let member of approvedMembers()">
            <div class="member-row">
              <div class="avatar traveler-avatar">{{ member.travelerName | slice:0:1 }}</div>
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
            <!-- Inline traveler rating form -->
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
          <p class="no-members" *ngIf="approvedMembers().length === 0">
            No travelers approved yet.
          </p>
        </div>
      </article>

      <article class="card expense-card">
        <div class="members-header">
          <h3>Expense breakdown</h3>
          <span class="seats-badge" *ngIf="expenses().length > 0">
            Rs {{ totalExpenses() | number:'1.0-0' }} total
          </span>
        </div>

        <div class="expense-list" *ngIf="expenses().length > 0">
          <div class="expense-row" *ngFor="let expense of expenses()">
            <span class="type-badge" [style.background]="expenseBadgeBg(expense.expenseType)" [style.color]="expenseBadgeColor(expense.expenseType)">
              {{ expense.expenseType }}
            </span>
            <span class="expense-notes">{{ expense.notes }}</span>
            <span class="expense-amount">Rs {{ expense.amount | number:'1.0-0' }}</span>
          </div>

          <div class="split-summary">
            <div class="split-row total-row">
              <span>Total expenses</span>
              <strong>Rs {{ totalExpenses() | number:'1.0-0' }}</strong>
            </div>
            <div class="split-row">
              <span>Split among {{ seatsFilledCount() }} {{ seatsFilledCount() === 1 ? 'person' : 'people' }} (host + travelers)</span>
              <strong class="per-person">Rs {{ perPersonShare() | number:'1.0-2' }} each</strong>
            </div>
          </div>

          <div class="member-splits">
            <h4>Who owes what</h4>
            <div class="split-member-row">
              <div class="avatar avatar-sm">{{ trip()!.host.name | slice:0:1 }}</div>
              <span class="split-name">{{ trip()!.host.name }} <em>(Host)</em></span>
              <span class="split-amount">Rs {{ perPersonShare() | number:'1.0-2' }}</span>
            </div>
            <div class="split-member-row" *ngFor="let member of approvedMembers()">
              <div class="avatar avatar-sm traveler-avatar">{{ member.travelerName | slice:0:1 }}</div>
              <span class="split-name">{{ member.travelerName }}</span>
              <span class="split-amount">Rs {{ perPersonShare() | number:'1.0-2' }}</span>
            </div>
          </div>
        </div>

        <p class="no-members" *ngIf="expenses().length === 0 && currentUserRole() !== 'host'">
          No expenses logged yet. The host will add costs once the trip gets going.
        </p>

        <form class="add-expense-form" *ngIf="currentUserRole() === 'host'" (ngSubmit)="submitExpense()">
          <h4>Add expense</h4>
          <div class="expense-form-grid">
            <select [(ngModel)]="newExpenseType" name="expenseType">
              <option value="" disabled>Type</option>
              <option *ngFor="let t of expenseTypes" [value]="t">{{ t }}</option>
            </select>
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
            <div class="avatar" [class.traveler-avatar]="r.reviewerUserId !== trip()!.host.id">{{ r.reviewerName | slice:0:1 }}</div>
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

    </section>

    <ng-template #stateTpl>
      <section class="container section">
        <div class="hero-card loading-card">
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
  `,
  styles: [`
    .section { padding:24px 0 50px; }
    .back-btn { display:inline-flex; align-items:center; gap:6px; margin-bottom:16px; padding:8px 14px; border:1.5px solid var(--line); border-radius:999px; background:#fff; font-size:13px; font-weight:700; color:var(--body); cursor:pointer; transition:border-color .15s, color .15s; }
    .back-btn:hover { border-color:var(--blue); color:var(--blue); }
    .hero-card { display:grid; grid-template-columns:minmax(320px,1fr) 360px; gap:20px; padding:28px; border-radius:30px; background:#fff; border:1px solid var(--line); box-shadow:0 16px 36px rgba(20,69,128,.07); }
    .loading-card { grid-template-columns:1fr; }
    .state-actions { display:flex; gap:12px; margin-top:20px; flex-wrap:wrap; }
    .gender-text { font-weight:700; }
    .gender-women_only { color:#b0388a; }
    .gender-men_only { color:#2a5bd7; }
    .gender-mix { color:var(--ink); }
    .eyebrow-row { display:flex; align-items:center; gap:10px; margin-bottom:16px; }
    .eyebrow { display:inline-block; padding:8px 12px; color:#0b5f4b; background:#e8faf4; border-radius:999px; font-size:12px; font-weight:800; }
    .eyebrow.small { margin-bottom:10px; }
    .status-badge { padding:7px 12px; border-radius:999px; font-size:12px; font-weight:800; text-transform:capitalize; }
    .status-open { background:#e8faf4; color:#0b5f4b; }
    .status-sold_out { background:#fff8e1; color:#a07800; }
    .status-in_progress { background:#e8f0ff; color:#1269f3; }
    .status-completed { background:#f3eeff; color:#7c5cbf; }
    .status-closed { background:#f3f7fc; color:var(--body); }
    .status-cancelled { background:#fff0ee; color:#b24331; }
    .sold-out-notice { background:#fff8e1; border:1px solid #f0c550; }
    .sold-out-notice h3 { color:#a07800; }
    .progress-notice { background:#e8f0ff; border:1px solid #7b96ff; }
    .progress-notice h3 { color:#1269f3; }
    .completed-notice { background:#f3eeff; border:1px solid #c4aef5; }
    .completed-notice h3 { color:#7c5cbf; }
    .closed-notice { background:#fff8e1; border:1px solid #f0c550; }
    .closed-notice h3 { color:#a07800; }
    .cancelled-notice { background:#fff0ee; border:1px solid #f5c5be; }
    .cancelled-notice h3 { color:#b24331; }
    h1 { margin:0 0 14px; font-family:var(--font-display); font-size:clamp(34px,5vw,56px); line-height:1.02; }
    p { margin:0; color:var(--body); line-height:1.6; }
    .hero-meta { margin-top:20px; display:grid; grid-template-columns:repeat(2,1fr); gap:10px; }
    .hero-meta div, .host-card, .request-card, .card { padding:18px; border-radius:22px; background:var(--soft); }
    .hero-meta span { display:block; color:var(--body); font-size:11px; font-weight:800; }
    .hero-meta strong { display:block; margin-top:4px; }
    .side-panel { display:grid; gap:14px; }
    .host-name-row { display:flex; align-items:center; gap:12px; margin-bottom:10px; }
    .host-avatar { width:44px; height:44px; border-radius:50%; background:#1269f3; color:#fff; font-weight:800; font-size:18px; display:flex; align-items:center; justify-content:center; text-transform:uppercase; flex-shrink:0; }
    .host-info { min-width:0; }
    .host-card h3 { margin:0 0 4px; font-size:17px; }
    .host-badge-row { display:flex; gap:6px; flex-wrap:wrap; }
    .role-badge { padding:3px 10px; border-radius:999px; font-size:11px; font-weight:800; background:#e8f0ff; color:#1269f3; }
    .verified-badge { padding:3px 10px; border-radius:999px; font-size:11px; font-weight:800; background:#e8faf4; color:#0b5f4b; }
    .host-meta-row { display:flex; gap:14px; flex-wrap:wrap; margin-bottom:8px; }
    .host-meta-item { font-size:13px; color:var(--body); }
    .host-rating-row { display:flex; align-items:center; gap:8px; margin-bottom:8px; }
    .host-stars { font-size:14px; font-weight:800; color:#f5a623; }
    .host-review-count { font-size:12px; color:var(--body); }
    .host-bio { margin:8px 0 0; font-size:13px; color:var(--body); line-height:1.55; }
    .request-card { display:grid; gap:12px; background:#fff5ec; }
    .signin-prompt { background:#f0f3ff; border:1px solid #c4cfff; }
    .signin-prompt h3 { color:#4456d4; }
    .request-card.pending-state { background:#fff8e1; border:1px solid #f0c550; }
    .request-card.pending-state h3 { color:#f0ad4e; }
    .request-card.rejected-state { background:#fff0ee; border:1px solid #f5c5be; }
    .request-card.rejected-state h3 { color:#b24331; }
    .request-card.withdrawn-state { background:#f3f4f6; border:1px solid #d1d5db; }
    .request-card.withdrawn-state h3 { color:#6b7280; }
    .request-card.approved-state { background:#e8faf4; border:1px solid #52c689; }
    .request-card.approved-state h3 { color:#0b5f4b; }
    .request-card.inprogress-member-state { background:#e8f0ff; border:1px solid #7b96ff; }
    .request-card.inprogress-member-state h3 { color:#1269f3; }
    .request-card.completed-member-state { background:#f3eeff; border:1px solid #c4aef5; }
    .request-card.completed-member-state h3 { color:#7c5cbf; }
    .request-card.cancelled-member-state { background:#fff0ee; border:1px solid #f5c5be; }
    .request-card.cancelled-member-state h3 { color:#b24331; }
    .request-card.host-actions { background:#f0f3ff; border:1px solid #7b96ff; }
    .request-card.host-actions h3 { color:#4456d4; }
    .request-card.review-prompt { background:#fff8e1; border:1px solid #f0c550; }
    .request-card.review-prompt h3 { color:#a07800; }
    .request-card p { margin:0 0 12px; font-size:14px; }
    h3 { margin:0; font-size:22px; }
    h4 { margin:0 0 12px; font-size:15px; color:var(--ink); }
    .request-error { margin:0; padding:10px 12px; border-radius:12px; background:#fff0ee; color:#b24331; font-size:13px; font-weight:600; }
    .gender-blocked-card { background:#fff0f8; border:1px solid #f5bce3; }
    .gender-blocked-card h3 { color:#b0388a; }
    .gender-unset-card { background:#fff8e1; border:1px solid #f0c550; }
    .gender-unset-card h3 { color:#a07800; }
    .verify-email-card { background:#f0f5ff; border:1px solid #c7d9ff; }
    .verify-email-card h3 { color:#1269f3; }
    @keyframes spin { to { transform:rotate(360deg); } }
    .btn-spinner { display:inline-block; width:14px; height:14px; border:2px solid rgba(255,255,255,.35); border-top-color:#fff; border-radius:50%; animation:spin .6s linear infinite; vertical-align:middle; margin-right:6px; }
    textarea, input, select { width:100%; padding:12px 14px; border:1px solid var(--line); border-radius:14px; background:#fff; font-size:14px; }
    .full { width:100%; }
    .detail-grid { margin-top:20px; display:grid; grid-template-columns:2fr 1fr; gap:18px; }
    .card { background:#fff; border:1px solid var(--line); box-shadow:0 14px 34px rgba(20,69,128,.06); }
    .timeline { display:grid; gap:14px; margin-top:18px; }
    .timeline-item { padding:14px; border-radius:16px; background:var(--soft); }
    .timeline-item strong { display:block; margin-bottom:4px; }
    .timeline-item span, li { color:var(--body); }
    ul { padding-left:20px; line-height:1.8; }
    .members-card { margin-top:20px; }
    .members-header { display:flex; align-items:center; gap:12px; margin-bottom:18px; }
    .members-header h3 { margin:0; }
    .seats-badge { padding:4px 12px; border-radius:999px; background:var(--soft); font-size:12px; font-weight:700; color:var(--body); border:1px solid var(--line); }
    .seats-badge-full { background:#fff8e1; color:#a07800; border-color:#f0c550; }
    .members-list { display:grid; gap:12px; }
    .member-row { display:flex; align-items:center; gap:14px; padding:14px 16px; border-radius:16px; background:var(--soft); }
    .avatar { width:42px; height:42px; border-radius:50%; background:#1269f3; color:#fff; font-weight:800; font-size:18px; display:flex; align-items:center; justify-content:center; flex-shrink:0; text-transform:uppercase; }
    .avatar-sm { width:32px; height:32px; font-size:13px; }
    .traveler-avatar { background:#11b68c; }
    .member-info { flex:1; min-width:0; }
    .member-info strong { display:block; font-size:15px; }
    .host-link, .member-link { color:inherit; text-decoration:none; }
    .host-link:hover, .member-link:hover { color:var(--blue); text-decoration:underline; }
    .member-sub { font-size:12px; color:var(--body); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; display:block; }
    .role-badge { padding:4px 10px; border-radius:999px; font-size:11px; font-weight:800; flex-shrink:0; }
    .host-badge { background:#e8f0ff; color:#1269f3; }
    .traveler-badge { background:#e8faf4; color:#0b5f4b; }
    .rated-badge { padding:4px 10px; border-radius:999px; font-size:11px; font-weight:800; background:#e8faf4; color:#0b5f4b; flex-shrink:0; }
    .rate-btn { flex-shrink:0; }
    .no-members { margin:0; color:var(--body); font-size:14px; text-align:center; padding:20px 0; }
    .inline-rate-form { padding:16px; border-radius:16px; background:#f8fbff; border:1px solid var(--line); display:grid; gap:10px; }
    .inline-rate-form p { margin:0; font-size:14px; }
    .inline-rate-actions { display:flex; gap:10px; }
    .stars-row { display:flex; gap:2px; }
    .star-btn { background:none; border:none; font-size:28px; color:#ddd; cursor:pointer; padding:0 2px; line-height:1; min-height:auto; transition:color .1s; }
    .star-btn.star-on { color:#f5a623; }
    .star-btn:hover { color:#f5a623; }
    .expense-card { margin-top:20px; }
    .expense-list { display:grid; gap:10px; }
    .expense-row { display:flex; align-items:center; gap:12px; padding:12px 14px; border-radius:14px; background:var(--soft); }
    .type-badge { padding:4px 10px; border-radius:999px; font-size:11px; font-weight:800; flex-shrink:0; }
    .expense-notes { flex:1; font-size:13px; color:var(--body); }
    .expense-amount { font-weight:700; font-size:14px; flex-shrink:0; }
    .split-summary { margin-top:16px; border-top:1px solid var(--line); padding-top:16px; display:grid; gap:8px; }
    .split-row { display:flex; justify-content:space-between; align-items:center; font-size:14px; color:var(--body); }
    .total-row { font-weight:600; color:var(--ink); }
    .per-person { color:#1269f3; font-size:16px; }
    .member-splits { margin-top:18px; padding:16px; border-radius:16px; background:var(--soft); display:grid; gap:10px; }
    .split-member-row { display:flex; align-items:center; gap:10px; }
    .split-name { flex:1; font-size:14px; }
    .split-name em { color:var(--body); font-style:normal; font-size:12px; }
    .split-amount { font-weight:700; font-size:14px; color:#1269f3; }
    .add-expense-form { margin-top:20px; padding-top:18px; border-top:1px solid var(--line); }
    .expense-form-grid { display:grid; grid-template-columns:120px 1fr 1fr auto; gap:10px; align-items:end; }
    .expense-form-grid button { white-space:nowrap; }
    .reviews-card { margin-top:20px; }
    .reviews-list { display:grid; gap:14px; }
    .review-row { display:flex; gap:14px; align-items:flex-start; padding:16px; border-radius:16px; background:var(--soft); }
    .review-body { flex:1; }
    .review-top { display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:4px; }
    .review-top strong { font-size:15px; }
    .stars-display { color:#f5a623; letter-spacing:1px; font-size:16px; }
    .review-sub { font-size:11px; color:var(--body); font-weight:700; display:block; margin-bottom:6px; text-transform:uppercase; letter-spacing:.5px; }
    .review-comment { margin:0; font-size:14px; color:var(--ink); line-height:1.6; }
    .withdraw-row { margin-top:10px; }
    .withdraw-confirm { margin-top:10px; display:grid; gap:10px; }
    .withdraw-warn { margin:0; font-size:13px; color:#b24331; font-weight:600; }
    .withdraw-btns { display:flex; gap:10px; }
    .danger-outline { border:1.5px solid #f87171; background:transparent; color:#b24331; }
    .danger-outline:hover { background:#fff0ee; }
    .danger { background:#b24331; color:#fff; border-color:#b24331; }
    .danger:disabled { opacity:.6; cursor:not-allowed; }
    @media (max-width:980px) {
      .hero-card, .hero-meta, .detail-grid { grid-template-columns:1fr; }
      .expense-form-grid { grid-template-columns:1fr 1fr; }
      .expense-form-grid select, .expense-form-grid button { grid-column:span 2; }
    }
  `]
})
export class TripDetailPageComponent {
  private readonly route = inject(ActivatedRoute);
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
  readonly confirmWithdraw = signal(false);
  readonly withdrawing = signal(false);
  readonly showRerequestForm = signal(false);
  readonly isUpcomingTrip = computed(() => {
    const d = this.trip()?.departureDate;
    return d ? new Date(d) > new Date() : false;
  });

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
