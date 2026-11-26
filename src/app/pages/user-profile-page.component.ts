import { CommonModule } from '@angular/common';
import { Component, inject, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Location } from '@angular/common';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { HostReliability, PublicUser, UserReview, Trip } from '../models';
import { ApiService, mediaBaseUrl } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { SeoService } from '../services/seo.service';
import { AvatarComponent } from '../components/avatar.component';
import { tripSlug } from '../utils/trip-slug.util';

const AVATAR_COLORS = ['#1269f3','#0b5f4b','#b0388a','#e56c0a','#7c3aed','#047857'];

function avatarColor(name: string): string {
  return AVATAR_COLORS[name.charCodeAt(0) % AVATAR_COLORS.length];
}

function tripImage(trip: { destination: string; title?: string; category?: string | null }): string {
  const t = `${trip.destination} ${trip.title ?? ''}`.toLowerCase();
  if (/goa|beach|coastal|alibaug|gokarna|varkala|tarkarli/.test(t))
    return 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=600&q=80';
  if (/manali|spiti|kullu|kasol|kufri|shimla|dharamshala|mcleod/.test(t))
    return 'https://images.unsplash.com/photo-1598091383021-15ddea10925d?auto=format&fit=crop&w=600&q=80';
  if (/leh|ladakh|pangong|nubra/.test(t))
    return 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=600&q=80';
  if (/rishikesh|haridwar|uttarakhand|kedarnath|badrinath|mussoorie|nainital/.test(t))
    return 'https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&w=600&q=80';
  if (/coorg|ooty|munnar|kerala|wayanad|kodaikanal|hampi/.test(t))
    return 'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&w=600&q=80';
  if (/rajasthan|jaipur|jaisalmer|jodhpur|udaipur|pushkar|desert/.test(t))
    return 'https://images.unsplash.com/photo-1524492412937-b28074a5d7da?auto=format&fit=crop&w=600&q=80';
  if (/agra|varanasi|banaras|lucknow|prayagraj/.test(t))
    return 'https://images.unsplash.com/photo-1548013146-72479768bada?auto=format&fit=crop&w=600&q=80';
  if (/mumbai|delhi|bangalore|bengaluru|chennai|hyderabad|kolkata|pune/.test(t))
    return 'https://images.unsplash.com/photo-1477959858617-67f85cf4f1df?auto=format&fit=crop&w=600&q=80';
  const CAT: Record<string, string> = {
    adventure: 'photo-1469521669194-babb45599def',
    beach:     'photo-1507525428034-b723cf961d3e',
    mountains: 'photo-1464822759023-fed622ff2c3b',
    road_trip: 'photo-1469854523086-cc02fe5d8800',
    workation: 'photo-1542621334-a254cf47733d',
  };
  if (trip.category && CAT[trip.category])
    return `https://images.unsplash.com/${CAT[trip.category]}?auto=format&fit=crop&w=600&q=80`;
  return 'https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=600&q=80';
}

const STATUS_LABEL: Record<string, string> = {
  open: 'Open', in_progress: 'In progress', completed: 'Completed', closed: 'Closed'
};

const TRUSTED_THRESHOLD = 80;

const MOBILE_SECTIONS: { id: string; segment: string; icon: string; color: string; title: string; desc: string }[] = [
  { id: 'about', segment: 'about', icon: '👤', color: 'green', title: 'About Me', desc: 'Bio, language, work and more' },
  { id: 'verification', segment: 'verification', icon: '🛡️', color: 'blue', title: 'Trust & Verification', desc: 'Verified info that builds trust' },
  { id: 'reviews', segment: 'reviews', icon: '⭐', color: 'gold', title: 'Reviews', desc: 'What co-travelers say' },
  { id: 'trips', segment: 'trips', icon: '💼', color: 'orange', title: 'Trips', desc: 'Past trips and experiences' },
  { id: 'vehicle', segment: 'vehicle', icon: '🚗', color: 'purple', title: 'Vehicles', desc: 'Vehicle details' },
  { id: 'preferences', segment: 'preferences', icon: '🧭', color: 'teal', title: 'Travel Preferences', desc: 'Interests, styles and habits' },
  { id: 'gallery', segment: 'gallery', icon: '🖼️', color: 'pink', title: 'Travel Gallery', desc: 'Photos from adventures' }
];

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule, AvatarComponent],
  template: `
    <!-- Loading / error state -->
    <ng-container *ngIf="loading() || (!profile() && !loading())">
      <section class="container section">
        <div class="state-card">
          <span class="eyebrow">{{ loading() ? 'Loading' : 'Not found' }}</span>
          <h1>{{ loading() ? 'Loading profile...' : 'User not found' }}</h1>
          <p>{{ loading() ? 'Please wait.' : 'This profile may have been removed.' }}</p>
          <div class="state-actions" *ngIf="!loading()">
            <a class="button primary" routerLink="/discover">Browse trips</a>
          </div>
        </div>
      </section>
    </ng-container>

    <!-- Profile -->
    <ng-container *ngIf="!loading() && profile() as p">

      <!-- ── COVER + AVATAR ── -->
      <div class="cover" [style.backgroundImage]="'url(' + bannerImg() + ')'">
        <div class="cover-tint"></div>
        <div class="container cover-inner">
          <button class="back-btn" type="button" (click)="goBack()">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
            Back
          </button>
        </div>
      </div>

      <div class="container">
        <!-- Avatar overlapping cover -->
        <div class="avatar-wrap">
          <app-avatar class="avatar" [class.avatar-clickable]="p.avatarUrl" [name]="p.name" [url]="p.avatarUrl" [size]="88" (click)="openAvatarPreview(p.avatarUrl)"></app-avatar>
          <span class="avatar-verified-badge" *ngIf="p.verified" title="Verified">✓</span>
        </div>

        <!-- Name + badges — fully below cover -->
        <div class="name-block">
          <h1 class="profile-name">{{ p.name }}</h1>
          <div class="badge-row">
            <span class="role-badge role-{{ p.role }}">{{ roleLabel(p.role) }}</span>
            <span class="verified-badge" *ngIf="p.verified">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
              Verified
            </span>
          </div>
          <div class="profile-actions" *ngIf="canMessage()">
            <button type="button" class="message-btn" [disabled]="messaging() || isBlocked()" (click)="messageUser()">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/></svg>
              {{ messaging() ? 'Opening…' : 'Message' }}
            </button>
            <p class="needs-booking" *ngIf="messageNeedsBooking()">To message {{ p.name.split(' ')[0] }}, open one of their <a [routerLink]="['/users', p.id, 'trips']">trips</a> and book a seat.</p>
            <button type="button" class="safety-btn" [disabled]="blockBusy()" (click)="toggleBlock()">
              {{ isBlocked() ? 'Unblock' : 'Block' }}
            </button>
            <button type="button" class="safety-btn safety-report" (click)="openReport()">
              Report
            </button>
          </div>
        </div>

        <!-- ── REPORT PANEL ── -->
        <div class="report-overlay" *ngIf="showReportPanel()" (click)="closeReport()">
          <div class="report-panel" (click)="$event.stopPropagation()">
            <ng-container *ngIf="!reportSubmitted(); else reportDone">
              <h3>Report {{ profile()?.name }}</h3>
              <label class="report-label">Reason</label>
              <select class="report-select" [ngModel]="reportReason()" (ngModelChange)="reportReason.set($event)">
                <option value="" disabled>Select a reason</option>
                <option *ngFor="let r of reportReasons" [value]="r.value">{{ r.label }}</option>
              </select>
              <label class="report-label">Details (optional)</label>
              <textarea class="report-textarea" rows="3" maxlength="1000" [ngModel]="reportDetails()" (ngModelChange)="reportDetails.set($event)" placeholder="Anything else we should know?"></textarea>
              <label class="report-checkbox">
                <input type="checkbox" [ngModel]="reportAlsoBlock()" (ngModelChange)="reportAlsoBlock.set($event)">
                Also block this user
              </label>
              <div class="report-actions">
                <button type="button" class="btn-ghost" (click)="closeReport()">Cancel</button>
                <button type="button" class="btn-primary" [disabled]="!reportReason() || submittingReport()" (click)="submitReport()">
                  {{ submittingReport() ? 'Submitting…' : 'Submit report' }}
                </button>
              </div>
            </ng-container>
            <ng-template #reportDone>
              <h3>Report submitted</h3>
              <p>Thanks — we'll review this. Reports are confidential; {{ profile()?.name }} won't be notified.</p>
              <div class="report-actions">
                <button type="button" class="btn-primary" (click)="closeReport()">Done</button>
              </div>
            </ng-template>
          </div>
        </div>

        <!-- ── DESKTOP PROFILE (hidden below 760px — see .desktop-profile CSS) ── -->
        <div class="desktop-profile">
        <!-- ── STATS STRIP ── -->
        <div class="stats-strip">
          <div class="stat-item">
            <div class="stat-icon si-orange">🚗</div>
            <strong>{{ hostedTrips().length }}</strong>
            <span>Trips hosted</span>
          </div>
          <div class="stat-item">
            <div class="stat-icon si-blue">🧳</div>
            <strong>{{ traveledCount() }}</strong>
            <span>Trips traveled</span>
          </div>
          <div class="stat-item">
            <div class="stat-icon si-purple">💬</div>
            <strong>{{ p.reviewCount }}</strong>
            <span>Reviews</span>
          </div>
          <div class="stat-item" *ngIf="p.reviewCount > 0">
            <div class="stat-icon si-gold">⭐</div>
            <strong class="rating-val">{{ p.rating | number:'1.1-1' }}</strong>
            <span>{{ starDisplay(p.rating) }}</span>
          </div>
          <div class="stat-item" *ngIf="reliability() as rel" [title]="rel.verifiedNoShows > 0 ? rel.verifiedNoShows + ' verified no-show(s)' : 'No verified no-shows'">
            <div class="stat-icon si-green">✅</div>
            <strong>{{ rel.reliabilityScore }}%</strong>
            <span>Reliability</span>
          </div>
        </div>

        <!-- ── META ── -->
        <div class="meta-row" *ngIf="p.city || p.gender">
          <span class="meta-item" *ngIf="p.city">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/></svg>
            {{ p.city }}
          </span>
          <span class="meta-item" *ngIf="p.gender && p.gender !== 'prefer_not_to_say'">{{ genderLabel(p.gender) }}</span>
        </div>

        <p class="bio" *ngIf="p.bio">{{ p.bio }}</p>
        <p class="bio muted" *ngIf="!p.bio">No bio added yet.</p>

        <!-- ── TRAVEL PREFERENCES ── -->
        <div class="section-block" *ngIf="(p.languages ?? []).length > 0 || (p.interests ?? []).length > 0 || p.vehicleInfo">
          <div class="sec-hd"><h2 class="sec-ttl">Travel preferences</h2></div>
          <div class="pref-card">
            <div class="pref-block" *ngIf="(p.languages ?? []).length > 0">
              <span class="pref-label">Languages</span>
              <div class="chip-row"><span class="chip" *ngFor="let l of p.languages">{{ l }}</span></div>
            </div>
            <div class="pref-block" *ngIf="(p.interests ?? []).length > 0">
              <span class="pref-label">Interests</span>
              <div class="chip-row"><span class="chip" *ngFor="let i of p.interests">{{ i }}</span></div>
            </div>
            <div class="pref-block" *ngIf="p.vehicleInfo">
              <span class="pref-label">Vehicle</span>
              <p class="vehicle-text">🚗 {{ p.vehicleInfo }}</p>
            </div>
          </div>
        </div>

        <!-- ── HOSTED TRIPS ── -->
        <div class="section-block" *ngIf="hostedTrips().length > 0">
          <div class="sec-hd">
            <h2 class="sec-ttl">Trips hosted</h2>
            <span class="trip-cnt">{{ hostedTrips().length }}</span>
          </div>
          <div class="trips-grid">
            <a *ngFor="let t of hostedTrips()" class="trip-card" [routerLink]="['/trips', tripSlug(t.origin, t.destination, t.id)]">
              <div class="tc-img" [style.backgroundImage]="'url(' + getImg(t) + ')'">
                <div class="tc-img-ov"></div>
                <span class="tc-status-chip" [class]="'st-' + t.status">{{ STATUS_LABEL[t.status] || t.status }}</span>
              </div>
              <div class="tc-body">
                <h3 class="tc-title">{{ t.title }}</h3>
                <p class="tc-route">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" style="opacity:.5;flex-shrink:0"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/></svg>
                  {{ t.origin }} → {{ t.destination }}
                </p>
                <p class="tc-date">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="opacity:.45;flex-shrink:0"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                  {{ t.departureDate | date:'EEE, MMM d, y' }}
                  <span [class]="tripBadgeClass(t.endDate, t.tripType)">{{ tripBadge(t.departureDate, t.endDate, t.tripType) }}</span>
                </p>
                <div class="tc-foot">
                  <span class="tc-price">₹{{ t.estimatedSplit | number }}<span class="tc-pp">/pp</span></span>
                  <span class="tc-seats">{{ t.seatsLeft }}/{{ t.seatsTotal }} seats</span>
                </div>
              </div>
            </a>
          </div>
        </div>

        <!-- Traveled stat blurb if no hosted trips -->
        <div class="traveled-blurb" *ngIf="hostedTrips().length === 0 && traveledCount() > 0">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0"/><path d="M12 8v4l3 3"/></svg>
          <span>Has traveled on {{ traveledCount() }} completed {{ traveledCount() === 1 ? 'trip' : 'trips' }}</span>
        </div>

        <!-- ── REVIEWS ── -->
        <div class="section-block">
          <div class="sec-hd">
            <h2 class="sec-ttl">What people say about {{ p.name.split(' ')[0] }}</h2>
            <span class="trip-cnt" *ngIf="reviews().length > 0">{{ reviews().length }}</span>
          </div>

          <div class="reviews-list" *ngIf="reviews().length > 0">
            <div class="review-row" *ngFor="let r of reviews()">
              <app-avatar class="rev-av" [name]="r.reviewerName" [url]="r.reviewerAvatarUrl" [size]="38"></app-avatar>
              <div class="rev-body">
                <div class="rev-top">
                  <a class="rev-name" [routerLink]="['/users', r.reviewerUserId]">{{ r.reviewerName }}</a>
                  <span class="stars-sm stars-review">{{ starDisplay(r.rating) }}</span>
                </div>
                <a class="rev-trip" [routerLink]="['/trips', r.tripId]">{{ r.tripTitle }}</a>
                <p *ngIf="r.comment" class="rev-comment">{{ r.comment }}</p>
                <span class="rev-date">{{ r.createdAt | date:'MMM d, y' }}</span>
              </div>
            </div>
          </div>

          <p class="no-content" *ngIf="reviews().length === 0">No reviews received yet.</p>
        </div>
        </div>
        <!-- ── /DESKTOP PROFILE ── -->

        <!-- ── MOBILE PROFILE (below 760px — see .mobile-profile CSS) ── -->
        <div class="mobile-profile">
          <div class="mp-stats-row">
            <div class="mp-stat-tile">
              <span class="mp-stat-icon mpi-green">👥</span>
              <strong>{{ hostedTrips().length + traveledCount() }}</strong>
              <span class="mp-stat-label">Trips</span>
            </div>
            <div class="mp-stat-tile" *ngIf="p.reviewCount > 0">
              <span class="mp-stat-icon mpi-blue">⭐</span>
              <strong>{{ p.rating | number:'1.1-1' }}</strong>
              <span class="mp-stat-label">Rating</span>
            </div>
            <div class="mp-stat-tile">
              <span class="mp-stat-icon mpi-purple">🛡️</span>
              <strong>{{ p.verified ? '✓' : '—' }}</strong>
              <span class="mp-stat-label">Verified Identity</span>
            </div>
            <div class="mp-stat-tile">
              <span class="mp-stat-icon mpi-pink">❤️</span>
              <strong>{{ reliability() ? reliability()!.reliabilityScore + '%' : '—' }}</strong>
              <span class="mp-stat-label">Reliability</span>
            </div>
          </div>

          <a class="mp-trusted-banner" *ngIf="isTrustedCoTraveler()" [routerLink]="['/users', p.id, 'verification']">
            <span class="mp-trusted-icon">✓</span>
            <div class="mp-trusted-body">
              <strong>Trusted CoTraveler</strong>
              <span>Verified · Reviewed · Experienced</span>
            </div>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
          </a>

          <div class="mp-about" *ngIf="p.bio">
            <h2>About {{ p.name.split(' ')[0] }}</h2>
            <p>{{ p.bio }}</p>
          </div>

          <div class="mp-section-head"><h2>Profile Sections</h2></div>
          <div class="mp-card-list">
            <a class="mp-card" *ngFor="let s of mobileSections" [routerLink]="['/users', p.id, s.segment]">
              <span class="mp-card-icon" [class]="'mpi-' + s.color">{{ s.icon }}</span>
              <div class="mp-card-body">
                <strong>{{ s.title }}</strong>
                <span>{{ s.desc }}</span>
              </div>
              <span class="mp-card-inline" *ngIf="s.id === 'verification' && p.verified">Verified</span>
              <span class="mp-card-inline" *ngIf="s.id === 'reviews' && p.reviewCount > 0">★ {{ p.rating | number:'1.1-1' }}</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
            </a>
          </div>

          <div class="mp-footer-cta" *ngIf="canMessage()">
            <strong>Want to travel together?</strong>
            <span>Send a message to {{ p.name.split(' ')[0] }}.</span>
            <button type="button" class="mp-message-btn" [disabled]="messaging() || isBlocked()" (click)="messageUser()">
              {{ messaging() ? 'Opening…' : 'Message' }}
            </button>
            <p class="needs-booking" *ngIf="messageNeedsBooking()">To message {{ p.name.split(' ')[0] }}, open one of their <a [routerLink]="['/users', p.id, 'trips']">trips</a> and book a seat.</p>
          </div>
        </div>
      </div>

      <div style="height:60px"></div>

      <!-- ── AVATAR PREVIEW OVERLAY ── -->
      <div class="avatar-preview-overlay" *ngIf="avatarPreviewUrl()" (click)="closeAvatarPreview()">
        <button type="button" class="avatar-preview-close" (click)="closeAvatarPreview()" aria-label="Close">✕</button>
        <img class="avatar-preview-img" [src]="avatarPreviewUrl()" [alt]="p.name" (click)="$event.stopPropagation()" />
      </div>
    </ng-container>
  `,
  styles: [`
    .needs-booking { flex-basis:100%; margin:8px 0 0; color:var(--body); font-size:13px; }
    .needs-booking a { color:var(--blue); font-weight:700; }
    /* ── COVER ── */
    .cover { height: 160px; position: relative; background-size: cover; background-position: center; }
    .cover-tint { position: absolute; inset: 0; background: linear-gradient(to bottom, rgba(0,0,0,.15), rgba(0,0,0,.4)); }
    .cover-inner { position: relative; height: 100%; display: flex; align-items: flex-start; padding-top: 16px; }
    .back-btn {
      display: inline-flex; align-items: center; gap: 5px;
      padding: 8px 14px; border-radius: 999px;
      background: rgba(255,255,255,.22); backdrop-filter: blur(8px);
      border: 1px solid rgba(255,255,255,.35); color: #fff;
      font-size: 13px; font-weight: 700; cursor: pointer; transition: background .15s;
    }
    .back-btn:hover { background: rgba(255,255,255,.34); }

    /* ── AVATAR + NAME ── */
    .avatar-wrap { margin-top: -44px; margin-bottom: 12px; position: relative; z-index: 1; width: fit-content; }
    .avatar {
      display: block; width: 96px; height: 96px;
      font-size: 34px; border: 4px solid #fff; border-radius: 50%;
      box-shadow: 0 4px 16px rgba(0,0,0,.15);
    }
    .avatar-clickable { cursor: pointer; }
    .avatar-preview-overlay { position: fixed; inset: 0; background: rgba(15,23,42,.86); z-index: 320; display: flex; align-items: center; justify-content: center; padding: 32px; }
    .avatar-preview-close { position: absolute; top: 20px; right: 20px; width: 40px; height: 40px; border-radius: 50%; border: none; background: rgba(255,255,255,.15); color: #fff; font-size: 16px; cursor: pointer; display: flex; align-items: center; justify-content: center; }
    .avatar-preview-close:hover { background: rgba(255,255,255,.28); }
    .avatar-preview-img { max-width: min(480px, 100%); max-height: 80vh; border-radius: 20px; box-shadow: 0 20px 60px rgba(0,0,0,.5); object-fit: contain; }
    .name-block { margin-bottom: 14px; }
    .profile-name { margin: 0 0 8px; font-size: clamp(22px,4vw,32px); font-weight: 900; color: var(--ink); line-height: 1.1; }
    .badge-row { display: flex; gap: 6px; flex-wrap: wrap; }
    .role-badge { padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 800; }
    .role-host { background: #e8f0ff; color: #1269f3; }
    .role-traveler { background: #f0fdf4; color: #166534; }
    .role-both { background: #f5f3ff; color: #7c3aed; }
    .verified-badge {
      display: inline-flex; align-items: center; gap: 4px;
      padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 800;
      background: #e8faf4; color: #0b5f4b;
    }
    .profile-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
    .message-btn {
      display: inline-flex; align-items: center; gap: 6px;
      padding: 9px 16px; border-radius: 999px; border: 1.5px solid var(--blue);
      background: #fff; color: var(--blue); font-size: 13px; font-weight: 800; cursor: pointer;
      transition: background .15s;
    }
    .message-btn:hover { background: #eef4ff; }
    .message-btn:disabled { opacity: .6; cursor: not-allowed; }
    .safety-btn {
      display: inline-flex; align-items: center; padding: 9px 16px; border-radius: 999px;
      border: 1.5px solid var(--line); background: #fff; color: var(--body);
      font-size: 13px; font-weight: 800; cursor: pointer; transition: background .15s;
    }
    .safety-btn:hover { background: #f4f4f5; }
    .safety-btn:disabled { opacity: .6; cursor: not-allowed; }
    .safety-report { color: #b91c1c; border-color: #fecaca; }
    .safety-report:hover { background: #fef2f2; }

    /* ── REPORT PANEL ── */
    .report-overlay {
      position: fixed; inset: 0; background: rgba(15,23,42,.5); z-index: 100;
      display: flex; align-items: center; justify-content: center; padding: 20px;
    }
    .report-panel {
      background: #fff; border-radius: 20px; padding: 28px; max-width: 420px; width: 100%;
      box-shadow: 0 20px 60px rgba(0,0,0,.25);
    }
    .report-panel h3 { margin: 0 0 16px; color: var(--ink); }
    .report-panel p { color: var(--body); line-height: 1.6; }
    .report-label { display: block; font-size: 12px; font-weight: 800; color: var(--body); margin: 14px 0 6px; }
    .report-select, .report-textarea {
      width: 100%; padding: 10px 12px; border-radius: 10px; border: 1.5px solid var(--line);
      font-size: 14px; font-family: inherit; color: var(--ink);
    }
    .report-checkbox { display: flex; align-items: center; gap: 8px; margin-top: 14px; font-size: 13px; color: var(--body); }
    .report-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px; }
    .report-actions .btn-ghost, .report-actions .btn-primary {
      padding: 10px 18px; border-radius: 999px; font-size: 13px; font-weight: 800; cursor: pointer;
    }
    .report-actions .btn-ghost { background: #fff; border: 1.5px solid var(--line); color: var(--body); }
    .report-actions .btn-ghost:hover { background: #f4f4f5; }
    .report-actions .btn-primary { background: var(--blue); border: none; color: #fff; }
    .report-actions .btn-primary:hover { background: #0e5bd6; }
    .report-actions .btn-primary:disabled { opacity: .6; cursor: not-allowed; }

    /* ── STATS STRIP ── */
    .stats-strip {
      display: flex; align-items: center; gap: 0;
      background: #fff; border: 1px solid var(--line); border-radius: 16px;
      padding: 14px 20px; margin-bottom: 16px; flex-wrap: wrap; gap: 0;
    }
    .stat-item { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 0 20px; }
    .stat-item:first-child { padding-left: 0; }
    .stat-icon { width: 34px; height: 34px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 16px; margin-bottom: 2px; }
    .si-blue { background: #eef4ff; }
    .si-orange { background: #fff3e0; }
    .si-purple { background: #f3eeff; }
    .si-gold { background: #fff8e1; }
    .si-green { background: #e8faf4; }
    .stat-item strong { font-size: 20px; font-weight: 900; color: var(--ink); line-height: 1; }
    .stat-item span { font-size: 11px; color: var(--body); font-weight: 600; white-space: nowrap; }
    .rating-val { color: #e5930a !important; }
    .stars-sm { color: #f5a623; font-size: 12px; letter-spacing: 1px; }

    /* ── META + BIO ── */
    .meta-row { display: flex; gap: 16px; flex-wrap: wrap; margin-bottom: 10px; }
    .meta-item { font-size: 13px; color: var(--body); display: flex; align-items: center; gap: 4px; }
    .bio { margin: 0 0 20px; font-size: 14px; color: var(--body); line-height: 1.6; max-width: 640px; }
    .bio.muted { color: #bbb; font-style: italic; }

    /* ── TRAVEL PREFERENCES ── */
    .pref-card { background: #fff; border: 1px solid var(--line); border-radius: 16px; padding: 16px 18px; display: grid; gap: 14px; }
    .pref-block { display: grid; gap: 8px; }
    .pref-label { font-size: 11px; font-weight: 800; color: var(--body); text-transform: uppercase; letter-spacing: .04em; }
    .chip-row { display: flex; flex-wrap: wrap; gap: 8px; }
    .chip { padding: 5px 12px; border-radius: 999px; background: #f4f7fb; color: var(--ink); font-size: 12.5px; font-weight: 700; }
    .vehicle-text { margin: 0; font-size: 13.5px; color: var(--ink); font-weight: 600; }

    /* ── SECTION BLOCK ── */
    .section-block { margin-bottom: 28px; }
    .sec-hd { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; }
    .sec-ttl { margin: 0; font-size: 17px; font-weight: 800; color: var(--ink); }
    .trip-cnt {
      padding: 3px 10px; border-radius: 999px;
      background: var(--soft); border: 1px solid var(--line);
      font-size: 12px; font-weight: 700; color: var(--body);
    }

    /* ── TRIPS GRID ── */
    .trips-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 14px; }
    .trip-card {
      border-radius: 16px; overflow: hidden; background: #fff;
      border: 1px solid var(--line); box-shadow: 0 2px 10px rgba(0,0,0,.06);
      text-decoration: none; color: inherit; display: flex; flex-direction: column;
      transition: box-shadow .15s, transform .15s;
    }
    .trip-card:hover { box-shadow: 0 6px 22px rgba(18,105,243,.13); transform: translateY(-2px); }
    .tc-img {
      position: relative; height: 150px;
      background: #c4d0e8 center/cover no-repeat;
    }
    .tc-img-ov { position: absolute; inset: 0; background: linear-gradient(to bottom, transparent 40%, rgba(0,0,0,.45) 100%); }
    .tc-status-chip {
      position: absolute; bottom: 8px; left: 8px;
      font-size: .66rem; font-weight: 700; padding: 3px 8px; border-radius: 50px; z-index: 2;
    }
    .st-open { background: rgba(18,105,243,.88); color: #fff; }
    .st-in_progress { background: rgba(124,92,191,.9); color: #fff; }
    .st-completed { background: rgba(11,95,75,.88); color: #fff; }
    .st-closed { background: rgba(0,0,0,.6); color: #fff; }

    .tc-body { padding: 12px 14px 14px; display: flex; flex-direction: column; gap: 4px; flex: 1; }
    .tc-title { font-size: .88rem; font-weight: 700; margin: 0; color: var(--ink); line-height: 1.3; }
    .tc-route, .tc-date { font-size: .73rem; color: var(--body); margin: 0; display: flex; align-items: center; gap: 4px; }
    .tc-foot { display: flex; justify-content: space-between; align-items: center; margin-top: 6px; }
    .tc-price { font-size: .88rem; font-weight: 800; color: var(--ink); }
    .tc-pp { font-size: .72rem; color: #888; font-weight: 400; margin-left: 2px; }
    .tc-seats { font-size: .72rem; color: var(--body); }
    .dur-chip { font-size:10px; font-weight:800; padding:1px 6px; border-radius:999px; white-space:nowrap; }
    .dur-duration { background:#f0fdf4; color:#15803d; }
    .dur-day      { background:#eff6ff; color:#1d4ed8; }
    .dur-oneway   { background:#f5f3ff; color:#7c3aed; }
    .dur-multi    { background:#f0fdf4; color:#15803d; }

    /* ── TRAVELED BLURB ── */
    .traveled-blurb {
      display: flex; align-items: center; gap: 10px; padding: 14px 18px;
      background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 14px;
      font-size: 14px; color: #166534; font-weight: 600; margin-bottom: 24px;
    }

    /* ── REVIEWS ── */
    .reviews-list { display: grid; gap: 12px; }
    .review-row {
      display: flex; gap: 12px; align-items: flex-start;
      padding: 14px 16px; border-radius: 14px; background: var(--soft);
      border: 1px solid var(--line);
    }
    .rev-av { display: block; width: 38px; height: 38px; font-size: 15px; flex-shrink: 0; }
    .rev-body { flex: 1; }
    .rev-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 3px; }
    .rev-name { font-weight: 700; font-size: 14px; color: var(--ink); text-decoration: none; }
    .rev-name:hover { color: var(--blue); text-decoration: underline; }
    .stars-review { font-size: 13px; }
    .rev-trip {
      display: block; font-size: 11px; color: var(--body); font-weight: 700;
      text-transform: uppercase; letter-spacing: .5px; margin-bottom: 5px; text-decoration: none;
    }
    .rev-trip:hover { color: var(--blue); }
    .rev-comment { margin: 0 0 5px; font-size: 13px; color: var(--ink); line-height: 1.6; }
    .rev-date { font-size: 11px; color: #aaa; }

    .no-content { margin: 0; text-align: center; padding: 24px 0; color: var(--body); font-size: 14px; }

    /* ── STATE ── */
    .section { padding: 24px 0 60px; }
    .state-card { padding: 40px 28px; border-radius: 30px; background: #fff; border: 1px solid var(--line); }
    .eyebrow { display: inline-block; padding: 8px 12px; color: #0b5f4b; background: #e8faf4; border-radius: 999px; font-size: 12px; font-weight: 800; margin-bottom: 16px; }
    h1 { margin: 0 0 8px; }
    p { margin: 0; color: var(--body); }
    .state-actions { display: flex; gap: 12px; margin-top: 20px; }

    @media (max-width: 600px) {
      .stats-strip { gap: 12px; }
      .stat-item { padding: 0 12px; }
      .trips-grid { grid-template-columns: 1fr; }
    }

    /* Mobile-only profile (hidden by default — shown only under the 760px breakpoint below) */
    .mobile-profile { display: none; }
    .avatar-verified-badge { position: absolute; bottom: 2px; right: 2px; width: 26px; height: 26px; border-radius: 50%; background: #0b5f4b; color: #fff; border: 3px solid #fff; font-size: 13px; font-weight: 900; display: flex; align-items: center; justify-content: center; }
    .mp-stats-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 14px; }
    .mp-stat-tile { background: #fff; border: 1px solid var(--line); border-radius: 14px; padding: 14px 6px 12px; text-align: center; display: grid; gap: 5px; justify-items: center; }
    .mp-stat-tile strong { font-size: 17px; font-weight: 900; color: var(--ink); }
    .mp-stat-label { font-size: 10px; color: var(--body); font-weight: 700; }
    .mp-stat-icon { width: 30px; height: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 14px; }

    /* Shared color-badge palette for stat icons and section-card icons */
    .mpi-green  { background: #dcfce7; }
    .mpi-blue   { background: #dbeafe; }
    .mpi-purple { background: #ede9fe; }
    .mpi-pink   { background: #fce7f3; }
    .mpi-gold   { background: #fff8e1; }
    .mpi-orange { background: #ffedd5; }
    .mpi-teal   { background: #ccfbf1; }

    .mp-trusted-banner { display: flex; align-items: center; gap: 12px; background: #e8faf4; border: 1px solid #a7f3d0; border-radius: 16px; padding: 14px 16px; margin-bottom: 18px; text-decoration: none; }
    .mp-trusted-icon { width: 34px; height: 34px; border-radius: 50%; background: #0b5f4b; color: #fff; font-size: 16px; font-weight: 900; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .mp-trusted-body { flex: 1; min-width: 0; }
    .mp-trusted-banner strong { display: block; color: #0b5f4b; font-size: 14px; }
    .mp-trusted-banner span { font-size: 12px; color: #0b5f4b; opacity: .85; }
    .mp-trusted-banner svg { color: #0b5f4b; opacity: .6; flex-shrink: 0; }
    .mp-about { margin-bottom: 18px; }
    .mp-about h2 { margin: 0 0 6px; font-size: 16px; font-weight: 800; color: var(--ink); }
    .mp-about p { margin: 0; font-size: 13.5px; color: var(--body); line-height: 1.6; }
    .mp-section-head { margin: 4px 0 12px; }
    .mp-section-head h2 { margin: 0; font-size: 16px; font-weight: 800; color: var(--ink); }
    .mp-card-list { display: grid; gap: 10px; margin-bottom: 20px; }
    .mp-card { display: flex; align-items: center; gap: 12px; background: #fff; border: 1px solid var(--line); border-radius: 16px; padding: 14px 16px; text-decoration: none; color: inherit; }
    .mp-card-icon { width: 40px; height: 40px; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 18px; flex-shrink: 0; }
    .mp-card-body { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .mp-card-body strong { font-size: 14px; color: var(--ink); }
    .mp-card-body span { font-size: 12px; color: var(--body); }
    .mp-card-inline { font-size: 11.5px; font-weight: 700; color: #0b5f4b; background: #e8faf4; padding: 2px 8px; border-radius: 999px; flex-shrink: 0; }
    .mp-card svg { color: #c3cad6; flex-shrink: 0; }
    .mp-footer-cta { background: #f4f7fb; border-radius: 18px; padding: 18px; text-align: center; }
    .mp-footer-cta strong { display: block; font-size: 14.5px; color: var(--ink); margin-bottom: 4px; }
    .mp-footer-cta span { display: block; font-size: 12.5px; color: var(--body); margin-bottom: 14px; }
    .mp-message-btn { width: 100%; padding: 12px; border-radius: 12px; border: none; background: var(--blue); color: #fff; font-size: 14px; font-weight: 800; cursor: pointer; }
    .mp-message-btn:disabled { opacity: .6; cursor: not-allowed; }

    @media (max-width: 760px) {
      .desktop-profile { display: none; }
      .mobile-profile { display: block; }
    }
  `]
})
export class UserProfilePageComponent {
  readonly STATUS_LABEL = STATUS_LABEL;

  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);
  private readonly seo = inject(SeoService);
  readonly tripSlug = tripSlug;
  readonly auth = inject(AuthService);

  readonly profile = signal<PublicUser | null>(null);
  readonly reviews = signal<UserReview[]>([]);
  readonly hostedTrips = signal<Trip[]>([]);
  readonly traveledCount = signal(0);
  readonly reliability = signal<HostReliability | null>(null);

  readonly avatarPreviewUrl = signal<string | null>(null);

  openAvatarPreview(url: string | null | undefined): void {
    if (!url) return;
    this.avatarPreviewUrl.set(url.startsWith('http') ? url : `${mediaBaseUrl}${url}`);
  }

  closeAvatarPreview(): void {
    this.avatarPreviewUrl.set(null);
  }
  readonly loading = signal(true);
  readonly messaging = signal(false);
  readonly messageNeedsBooking = signal(false);
  readonly isBlocked = signal(false);
  readonly blockBusy = signal(false);
  readonly showReportPanel = signal(false);
  readonly reportReason = signal('');
  readonly reportDetails = signal('');
  readonly reportAlsoBlock = signal(true);
  readonly submittingReport = signal(false);
  readonly reportSubmitted = signal(false);
  readonly reportReasons: { value: string; label: string }[] = [
    { value: 'harassment', label: 'Harassment or abusive behavior' },
    { value: 'unsafe_behavior', label: 'Unsafe behavior during a trip' },
    { value: 'no_show', label: "Didn't show up" },
    { value: 'fake_profile', label: 'Fake profile' },
    { value: 'spam', label: 'Spam or scam' },
    { value: 'other', label: 'Other' }
  ];

  readonly canMessage = computed(() => {
    const p = this.profile();
    const me = this.auth.user();
    return !!p && !!me && p.id !== me.id;
  });

  readonly mobileSections = MOBILE_SECTIONS;

  readonly isTrustedCoTraveler = computed(() => {
    const score = this.reliability()?.reliabilityScore;
    return score != null && score >= TRUSTED_THRESHOLD;
  });

  messageUser(): void {
    const p = this.profile();
    if (!p) return;
    if (!this.auth.isAuthenticated()) {
      this.router.navigate(['/auth']);
      return;
    }
    this.messaging.set(true);
    this.api.startConversation(p.id).subscribe({
      next: (conversation) => {
        this.messaging.set(false);
        this.router.navigate(['/messages', conversation.id]);
      },
      error: (err) => {
        this.messaging.set(false);
        // Booking fee on: messaging a host needs a booking on one of their trips first.
        if (err?.status === 402) this.messageNeedsBooking.set(true);
      }
    });
  }

  toggleBlock(): void {
    const p = this.profile();
    if (!p || this.blockBusy()) return;
    this.blockBusy.set(true);
    const req$ = this.isBlocked() ? this.api.unblockUser(p.id) : this.api.blockUser(p.id);
    req$.subscribe({
      next: () => { this.isBlocked.set(!this.isBlocked()); this.blockBusy.set(false); },
      error: () => this.blockBusy.set(false)
    });
  }

  openReport(): void {
    this.reportReason.set('');
    this.reportDetails.set('');
    this.reportAlsoBlock.set(true);
    this.reportSubmitted.set(false);
    this.showReportPanel.set(true);
  }

  closeReport(): void {
    this.showReportPanel.set(false);
  }

  submitReport(): void {
    const p = this.profile();
    if (!p || !this.reportReason() || this.submittingReport()) return;
    this.submittingReport.set(true);
    this.api.submitReport({
      reportedUserId: p.id,
      reason: this.reportReason(),
      details: this.reportDetails() || undefined,
      alsoBlock: this.reportAlsoBlock()
    }).subscribe({
      next: () => {
        this.submittingReport.set(false);
        this.reportSubmitted.set(true);
        if (this.reportAlsoBlock()) this.isBlocked.set(true);
      },
      error: () => this.submittingReport.set(false)
    });
  }

  constructor() {
    this.route.paramMap.subscribe((params) => {
      const id = params.get('id') || '';
      this.loading.set(true);
      this.profile.set(null);
      this.reviews.set([]);
      this.hostedTrips.set([]);
      this.traveledCount.set(0);
      this.reliability.set(null);

      forkJoin({
        profile: this.api.getUser(id),
        reviews: this.api.getUserReviews(id).pipe(catchError(() => of<UserReview[]>([]))),
        trips: this.api.getUserPublicTrips(id).pipe(catchError(() => of({ hosted: [], traveledCount: 0 })))
      }).subscribe({
        next: ({ profile, reviews, trips }) => {
          this.profile.set(profile);
          this.reviews.set(reviews);
          this.hostedTrips.set(trips.hosted as Trip[]);
          this.traveledCount.set(trips.traveledCount);
          this.loading.set(false);
          const avatar = profile.avatarUrl
            ? (profile.avatarUrl.startsWith('http') ? profile.avatarUrl : `${mediaBaseUrl}${profile.avatarUrl}`)
            : `https://api.dicebear.com/9.x/adventurer/svg?seed=${encodeURIComponent(profile.name)}`;
          this.seo.set({
            title: `${profile.name}${profile.city ? ` — ${profile.city}` : ''}`,
            description: profile.bio || `${profile.name} on CoRoute — ${trips.hosted.length} trip${trips.hosted.length !== 1 ? 's' : ''} hosted, ${profile.reviewCount} review${profile.reviewCount !== 1 ? 's' : ''}.`,
            image: avatar,
            path: `/users/${profile.id}`
          });
          this.api.getHostReliability(profile.id).subscribe({
            next: (rel) => this.reliability.set(rel.reliabilityScore !== null ? rel : null),
            error: () => {}
          });
          if (this.auth.isAuthenticated() && this.auth.user()?.id !== profile.id) {
            this.api.getMyBlockedUsers().subscribe({
              next: (blocks) => this.isBlocked.set(blocks.some((b) => b.id === profile.id)),
              error: () => {}
            });
          }
        },
        error: () => {
          this.profile.set(null);
          this.loading.set(false);
          this.seo.set({ title: 'Profile not found', noindex: true });
        }
      });
    });
  }

  goBack(): void {
    history.length > 1 ? this.location.back() : this.location.go('/discover');
  }

  avatarBg(name: string): string { return avatarColor(name); }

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

  bannerImg(): string {
    return 'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&w=1400&q=80';
  }

  getImg(trip: Trip): string {
    if (trip.customImageUrl) return `${mediaBaseUrl}${trip.customImageUrl}`;
    return tripImage(trip);
  }

  starDisplay(rating: number): string {
    const r = Math.round(rating);
    return '★'.repeat(r) + '☆'.repeat(5 - r);
  }

  roleLabel(role: string): string {
    if (role === 'host') return 'Host';
    if (role === 'traveler') return 'Traveler';
    return 'Host & Traveler';
  }

  genderLabel(gender: string): string {
    if (gender === 'female') return '♀ Female';
    if (gender === 'male') return '♂ Male';
    return '';
  }
}
