import { CommonModule } from '@angular/common';
import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { HostReliability, Trip, UserReview } from '../models';
import { ApiService, mediaBaseUrl } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { AvatarComponent } from '../components/avatar.component';

const AVATAR_COLORS = ['#1269f3', '#0b5f4b', '#b0388a', '#e56c0a', '#7c3aed', '#047857'];
const TRUSTED_THRESHOLD = 80;

interface ProfileSection { id: string; icon: string; color: string; title: string; desc: string; route: string; }

const MOBILE_SECTIONS: ProfileSection[] = [
  { id: 'sec-about', icon: '👤', color: 'green', title: 'About Me', desc: 'Bio, languages and more', route: '/me/about' },
  { id: 'sec-verification', icon: '🛡️', color: 'blue', title: 'Trust & Verification', desc: 'Verified info that builds trust', route: '/me/verification' },
  { id: 'sec-reviews', icon: '⭐', color: 'gold', title: 'Reviews', desc: 'What co-travelers say', route: '/me/reviews' },
  { id: 'sec-vehicle', icon: '🚗', color: 'purple', title: 'Vehicle', desc: 'Vehicle details', route: '/me/vehicle' },
  { id: 'sec-preferences', icon: '🧭', color: 'orange', title: 'Travel Preferences', desc: 'Interests, styles and habits', route: '/me/preferences' },
  { id: 'sec-achievements', icon: '🏆', color: 'teal', title: 'Achievements', desc: 'Milestones you have unlocked', route: '/me/achievements' },
  { id: 'sec-gallery', icon: '🖼️', color: 'pink', title: 'Travel Gallery', desc: 'Photos from your adventures', route: '/me/gallery' }
];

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
  return 'https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=600&q=80';
}

function tripBadge(departureDate: string, endDate?: string | null, tripType?: string): string {
  if (endDate) {
    const nights = Math.round((new Date(endDate).getTime() - new Date(departureDate).getTime()) / 86400000);
    if (nights > 0) return `${nights + 1}D · ${nights}N`;
  }
  const labels: Record<string, string> = { day_trip: 'Day trip', one_way: 'One-way', multi_day: 'Multi-day' };
  return labels[tripType || 'day_trip'] || 'Day trip';
}

interface AdventureCard {
  kind: 'joined' | 'hosted';
  trip: Trip;
}

type TabId = 'overview' | 'personal' | 'verification' | 'preferences' | 'trips' | 'notifications' | 'account';

const TABS: { id: TabId; label: string; icon: string }[] = [
  { id: 'overview', label: 'Overview', icon: 'home' },
  { id: 'personal', label: 'Personal Info', icon: 'user' },
  { id: 'verification', label: 'Verification & Security', icon: 'shield' },
  { id: 'preferences', label: 'Travel Preferences', icon: 'compass' },
  { id: 'trips', label: 'Trips & Reviews', icon: 'bag' },
  { id: 'notifications', label: 'Notifications', icon: 'bell' },
  { id: 'account', label: 'Account Settings', icon: 'gear' }
];

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AvatarComponent],
  template: `
    <section class="container section">
      <div class="loading-card" *ngIf="loading()">
        <p>Loading your profile…</p>
      </div>

      <ng-container *ngIf="!loading() && auth.user() as u">
        <!-- ── BANNER + AVATAR ── -->
        <div class="banner">
          <a class="button outline small edit-btn" routerLink="/auth">Edit profile</a>
        </div>
        <div class="header-row">
          <div class="avatar-wrap">
            <app-avatar class="avatar" [class.avatar-clickable]="u.pendingAvatarUrl || u.avatarUrl" [name]="u.name" [url]="u.pendingAvatarUrl || u.avatarUrl" [size]="headerAvatarSize()" (click)="openAvatarPreview(u.pendingAvatarUrl || u.avatarUrl)"></app-avatar>
            <button type="button" class="camera-btn" (click)="avatarInput.click()" [disabled]="avatarUploading()" title="Change photo">
              <span *ngIf="!avatarUploading()">📷</span>
              <span *ngIf="avatarUploading()" class="btn-spinner"></span>
            </button>
            <input #avatarInput type="file" accept="image/*" style="display:none" (change)="onAvatarSelected($event)" />
          </div>
          <div class="header-info">
            <span class="pending-avatar-badge" *ngIf="u.pendingAvatarUrl">📷 New photo pending review</span>
            <p class="avatar-error" *ngIf="avatarError()">{{ avatarError() }}</p>
            <div class="name-row">
              <h1>{{ u.name }}</h1>
              <span class="verified-chip" *ngIf="u.verified">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                Verified
              </span>
            </div>
            <div class="meta-row">
              <ng-container *ngIf="reviews().length > 0; else noRatingYet">
                <span class="stars">{{ starDisplay(u.rating) }}</span>
                <span class="rating-num">{{ u.rating }}</span>
                <span class="dot">·</span>
                <a (click)="setTab('trips')">{{ reviews().length }} review{{ reviews().length !== 1 ? 's' : '' }}</a>
              </ng-container>
              <ng-template #noRatingYet><span class="rating-num no-rating">No ratings yet</span></ng-template>
              <span class="dot" *ngIf="u.city">·</span>
              <span *ngIf="u.city">{{ u.city }}</span>
              <span class="dot" *ngIf="u.memberSince">·</span>
              <span *ngIf="u.memberSince">Member since {{ u.memberSince | date:'MMM yyyy' }}</span>
            </div>
          </div>
        </div>

        <div class="layout">
          <!-- ── SIDEBAR ── -->
          <aside class="sidebar">
            <nav class="tab-nav">
              <button type="button" class="tab-btn" *ngFor="let t of tabs" [class.tab-active]="activeTab() === t.id" (click)="setTab(t.id)">
                <span class="tab-icon" [ngSwitch]="t.icon">
                  <svg *ngSwitchCase="'home'" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
                  <svg *ngSwitchCase="'user'" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                  <svg *ngSwitchCase="'shield'" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                  <svg *ngSwitchCase="'compass'" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>
                  <svg *ngSwitchCase="'bag'" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/></svg>
                  <svg *ngSwitchCase="'bell'" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
                  <svg *ngSwitchCase="'gear'" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                </span>
                {{ t.label }}
              </button>
            </nav>

            <div class="side-card">
              <div class="side-card-head">
                <span>Profile completion</span>
                <strong>{{ completionPercent() }}%</strong>
              </div>
              <div class="progress-track"><div class="progress-fill" [style.width.%]="completionPercent()"></div></div>
              <ul class="checklist">
                <li *ngFor="let c of completionItems()" [class.check-done]="c.done">
                  <span class="check-dot">{{ c.done ? '✓' : '' }}</span>{{ c.label }}
                </li>
              </ul>
            </div>

            <div class="side-card">
              <div class="side-card-head"><span>Quick actions</span></div>
              <div class="quick-actions">
                <a class="quick-action" routerLink="/auth">
                  <span class="qa-icon">✏️</span> Edit profile
                </a>
                <a class="quick-action" routerLink="/forgot-password">
                  <span class="qa-icon">🔒</span> Change password
                </a>
                <button type="button" class="quick-action" (click)="copyProfileLink()">
                  <span class="qa-icon">🔗</span> {{ copyStatus() === 'copied' ? 'Link copied!' : 'Share profile' }}
                </button>
                <a class="quick-action" routerLink="/auth" *ngIf="(u.role === 'host' || u.role === 'both') && !u.vehicleInfo">
                  <span class="qa-icon">🚗</span> Add vehicle
                </a>
              </div>
            </div>
          </aside>

          <!-- ── MAIN CONTENT ── -->
          <div class="main-col">

            <!-- OVERVIEW -->
            <ng-container *ngIf="activeTab() === 'overview'">
              <div class="stats-row">
                <div class="stat-tile">
                  <div class="stat-icon si-blue">🧳</div>
                  <strong>{{ joinedTrips().length }}</strong>
                  <span>Trips joined</span>
                </div>
                <div class="stat-tile">
                  <div class="stat-icon si-orange">🚗</div>
                  <strong>{{ hostedTrips().length }}</strong>
                  <span>Trips hosted</span>
                </div>
                <div class="stat-tile">
                  <div class="stat-icon si-purple">📍</div>
                  <strong>{{ destinations().length }}</strong>
                  <span>Destinations</span>
                </div>
                <div class="stat-tile">
                  <div class="stat-icon si-gold">⭐</div>
                  <strong>{{ reviews().length > 0 ? u.rating : '—' }}</strong>
                  <span>Avg rating</span>
                </div>
              </div>

              <div class="card" *ngIf="joinedTrips().length + hostedTrips().length > 0">
                <div class="card-head"><h2>Travel snapshot</h2></div>
                <div class="snapshot-row">
                  <div class="snap-item">
                    <span class="snap-label">Favorite</span>
                    <strong>{{ favoriteCategory() }}</strong>
                  </div>
                  <div class="snap-item">
                    <span class="snap-label">Budget</span>
                    <strong>{{ budgetLabel() }}</strong>
                  </div>
                  <div class="snap-item">
                    <span class="snap-label">Road trips</span>
                    <strong>{{ roadTripCount() }}</strong>
                  </div>
                  <div class="snap-item">
                    <span class="snap-label">Total trips</span>
                    <strong>{{ joinedTrips().length + hostedTrips().length }}</strong>
                  </div>
                  <div class="snap-item">
                    <span class="snap-label">Destinations</span>
                    <strong>{{ destinations().length }}</strong>
                  </div>
                  <div class="snap-item">
                    <span class="snap-label">Avg rating</span>
                    <strong>{{ reviews().length > 0 ? u.rating : '—' }}</strong>
                  </div>
                </div>
              </div>

              <div class="two-col">
                <div class="card">
                  <div class="card-head">
                    <h2>About me</h2>
                    <a routerLink="/auth">Edit</a>
                  </div>
                  <p class="bio-text" *ngIf="u.bio; else noBio">{{ u.bio }}</p>
                  <ng-template #noBio><p class="empty-hint">Add a bio so travelers know who you are.</p></ng-template>
                  <div class="lang-block" *ngIf="(u.languages ?? []).length > 0">
                    <span class="field-label">Languages</span>
                    <div class="chip-row">
                      <span class="chip" *ngFor="let l of u.languages">{{ l }}</span>
                    </div>
                  </div>
                </div>

                <div class="card">
                  <div class="card-head">
                    <h2>Interests</h2>
                    <a routerLink="/auth">Edit</a>
                  </div>
                  <div class="chip-row" *ngIf="(u.interests ?? []).length > 0; else noInterests">
                    <span class="chip" *ngFor="let i of u.interests">{{ i }}</span>
                  </div>
                  <ng-template #noInterests><p class="empty-hint">Add interests so fellow travelers know your vibe.</p></ng-template>
                  <div class="lang-block" *ngIf="u.vehicleInfo">
                    <span class="field-label">Vehicle</span>
                    <p class="vehicle-text">🚗 {{ u.vehicleInfo }}</p>
                  </div>
                </div>
              </div>

              <div class="two-col adventures-grid">
                <div class="card">
                  <div class="card-head">
                    <h2>Recent adventures</h2>
                    <a routerLink="/my-trips">View all</a>
                  </div>
                  <div class="adv-grid" *ngIf="recentAdventures().length > 0; else noAdventures">
                    <a class="adv-card" *ngFor="let a of recentAdventures()" [routerLink]="['/trips', a.trip.id]">
                      <div class="adv-img" [style.backgroundImage]="'url(' + getImg(a.trip) + ')'">
                        <span class="adv-badge" [class.adv-badge-hosted]="a.kind === 'hosted'">{{ a.kind === 'hosted' ? 'Hosted' : 'Joined' }}</span>
                      </div>
                      <div class="adv-body">
                        <strong>{{ a.trip.title }}</strong>
                        <span class="adv-sub">{{ a.trip.departureDate | date:'MMM yyyy' }} · {{ tripBadgeFor(a.trip) }}</span>
                      </div>
                    </a>
                  </div>
                  <ng-template #noAdventures><p class="empty-hint">Join or host a trip to see it here.</p></ng-template>
                </div>

                <div class="card" *ngIf="hostedTrips().length > 0">
                  <div class="card-head">
                    <h2>Trips hosted</h2>
                    <a routerLink="/my-trips" [queryParams]="{tab:'hosting'}">View all</a>
                  </div>
                  <div class="hosted-list">
                    <a class="hosted-item" *ngFor="let t of hostedTrips().slice(0, 5)" [routerLink]="['/trips', t.id]">
                      <img [src]="getImg(t)" [alt]="t.title" />
                      <div class="hosted-info">
                        <strong>{{ t.title }}</strong>
                        <span>{{ t.departureDate | date:'MMM yyyy' }} · {{ tripBadgeFor(t) }}</span>
                      </div>
                    </a>
                  </div>
                </div>
              </div>

              <div class="card" *ngIf="destinations().length > 0">
                <div class="card-head"><h2>Places you've been</h2></div>
                <div class="chip-row">
                  <span class="chip dest-chip" *ngFor="let d of destinations()">📍 {{ d }}</span>
                </div>
              </div>

              <div class="card" *ngIf="reviews().length > 0">
                <div class="card-head">
                  <h2>What people say about {{ u.name.split(' ')[0] }}</h2>
                  <a (click)="setTab('trips')">View all</a>
                </div>
                <div class="review-list">
                  <div class="review-item" *ngFor="let r of reviews().slice(0, 3)">
                    <div class="review-top">
                      <strong>{{ r.reviewerName }}</strong>
                      <span class="stars small">{{ starDisplay(r.rating) }}</span>
                    </div>
                    <p class="review-trip">{{ r.tripTitle }}</p>
                    <p class="review-comment" *ngIf="r.comment">{{ r.comment }}</p>
                  </div>
                </div>
              </div>
            </ng-container>

            <!-- PERSONAL INFO -->
            <ng-container *ngIf="activeTab() === 'personal'">
              <div class="card">
                <div class="card-head">
                  <h2>Personal Info</h2>
                  <a routerLink="/auth">Edit</a>
                </div>
                <div class="info-list">
                  <div class="info-item"><span>Full name</span><strong>{{ u.name }}</strong></div>
                  <div class="info-item"><span>Email</span><strong>{{ u.email }}</strong></div>
                  <div class="info-item"><span>Phone</span><strong>{{ u.phone || 'Not added' }}</strong></div>
                  <div class="info-item"><span>City</span><strong>{{ u.city || 'Not added' }}</strong></div>
                  <div class="info-item info-item-block"><span>Bio</span><strong>{{ u.bio || 'Not added' }}</strong></div>
                  <div class="info-item info-item-block" *ngIf="(u.languages ?? []).length > 0">
                    <span>Languages</span>
                    <div class="chip-row"><span class="chip" *ngFor="let l of u.languages">{{ l }}</span></div>
                  </div>
                </div>
              </div>
            </ng-container>

            <!-- VERIFICATION & SECURITY -->
            <ng-container *ngIf="activeTab() === 'verification'">
              <div class="card">
                <div class="card-head"><h2>Verification</h2></div>
                <div class="verify-list">
                  <div class="verify-item" [class.verify-done]="u.emailVerified">
                    <span class="verify-dot">{{ u.emailVerified ? '✓' : '○' }}</span>
                    <div>
                      <strong>Email verified</strong>
                      <span>{{ u.email }}</span>
                    </div>
                  </div>
                  <div class="verify-item" [class.verify-done]="u.phoneVerified">
                    <span class="verify-dot">{{ u.phoneVerified ? '✓' : '○' }}</span>
                    <div>
                      <strong>Phone verified</strong>
                      <span>{{ u.phone || 'Not added yet' }}</span>
                    </div>
                  </div>
                  <div class="verify-item verify-soon">
                    <span class="verify-dot">○</span>
                    <div>
                      <strong>ID verification</strong>
                      <span>Coming soon</span>
                    </div>
                  </div>
                </div>
              </div>
              <div class="card">
                <div class="card-head"><h2>Security</h2></div>
                <div class="account-list">
                  <a class="account-item" routerLink="/forgot-password">
                    <span>Change password</span>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
                  </a>
                </div>
              </div>
            </ng-container>

            <!-- TRAVEL PREFERENCES -->
            <ng-container *ngIf="activeTab() === 'preferences'">
              <div class="card">
                <div class="card-head">
                  <h2>Interests</h2>
                  <a routerLink="/auth">Edit</a>
                </div>
                <div class="chip-row" *ngIf="(u.interests ?? []).length > 0; else noInterests2">
                  <span class="chip" *ngFor="let i of u.interests">{{ i }}</span>
                </div>
                <ng-template #noInterests2><p class="empty-hint">Add interests so fellow travelers know your vibe.</p></ng-template>
              </div>
              <div class="card">
                <div class="card-head">
                  <h2>Languages</h2>
                  <a routerLink="/auth">Edit</a>
                </div>
                <div class="chip-row" *ngIf="(u.languages ?? []).length > 0; else noLang">
                  <span class="chip" *ngFor="let l of u.languages">{{ l }}</span>
                </div>
                <ng-template #noLang><p class="empty-hint">Add the languages you speak.</p></ng-template>
              </div>
              <div class="card">
                <div class="card-head">
                  <h2>Vehicle</h2>
                  <a routerLink="/auth">Edit</a>
                </div>
                <p class="vehicle-text" *ngIf="u.vehicleInfo; else noVehicle">🚗 {{ u.vehicleInfo }}</p>
                <ng-template #noVehicle><p class="empty-hint">Hosting? Add your vehicle so travelers know what to expect.</p></ng-template>
              </div>
            </ng-container>

            <!-- TRIPS & REVIEWS -->
            <ng-container *ngIf="activeTab() === 'trips'">
              <div class="card">
                <div class="card-head"><h2>Trips joined ({{ joinedTrips().length }})</h2></div>
                <div class="hosted-list" *ngIf="joinedTrips().length > 0; else noJoined">
                  <a class="hosted-item" *ngFor="let t of joinedTrips()" [routerLink]="['/trips', t.id]">
                    <img [src]="getImg(t)" [alt]="t.title" />
                    <div class="hosted-info">
                      <strong>{{ t.title }}</strong>
                      <span>{{ t.departureDate | date:'MMM yyyy' }} · {{ tripBadgeFor(t) }}</span>
                    </div>
                  </a>
                </div>
                <ng-template #noJoined><p class="empty-hint">You haven't joined a trip yet.</p></ng-template>
              </div>
              <div class="card">
                <div class="card-head"><h2>Trips hosted ({{ hostedTrips().length }})</h2></div>
                <div class="hosted-list" *ngIf="hostedTrips().length > 0; else noHosted">
                  <a class="hosted-item" *ngFor="let t of hostedTrips()" [routerLink]="['/trips', t.id]">
                    <img [src]="getImg(t)" [alt]="t.title" />
                    <div class="hosted-info">
                      <strong>{{ t.title }}</strong>
                      <span>{{ t.departureDate | date:'MMM yyyy' }} · {{ tripBadgeFor(t) }}</span>
                    </div>
                  </a>
                </div>
                <ng-template #noHosted><p class="empty-hint">You haven't hosted a trip yet.</p></ng-template>
              </div>
              <div class="card">
                <div class="card-head"><h2>Reviews ({{ reviews().length }})</h2></div>
                <div class="review-list" *ngIf="reviews().length > 0; else noReviews">
                  <div class="review-item" *ngFor="let r of reviews()">
                    <div class="review-top">
                      <strong>{{ r.reviewerName }}</strong>
                      <span class="stars small">{{ starDisplay(r.rating) }}</span>
                    </div>
                    <p class="review-trip">{{ r.tripTitle }}</p>
                    <p class="review-comment" *ngIf="r.comment">{{ r.comment }}</p>
                  </div>
                </div>
                <ng-template #noReviews><p class="empty-hint">No reviews yet.</p></ng-template>
              </div>
            </ng-container>

            <!-- NOTIFICATIONS -->
            <ng-container *ngIf="activeTab() === 'notifications'">
              <div class="card">
                <div class="card-head"><h2>Notifications</h2></div>
                <p class="empty-hint">Per-category notification preferences aren't available yet — you'll get emails and push/in-app alerts for join requests, approvals, trip updates, reminders, and messages. Use the 🔔 bell in the top bar to review recent notifications.</p>
              </div>
            </ng-container>

            <!-- ACCOUNT SETTINGS -->
            <ng-container *ngIf="activeTab() === 'account'">
              <div class="card">
                <div class="card-head"><h2>Account</h2></div>
                <div class="account-list">
                  <a class="account-item" routerLink="/auth">
                    <span>Edit profile</span>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
                  </a>
                  <a class="account-item" routerLink="/forgot-password">
                    <span>Change password</span>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
                  </a>
                  <button type="button" class="account-item account-item-btn" (click)="logout()">
                    <span>Sign out</span>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
                  </button>
                </div>
              </div>
              <div class="card danger-card">
                <div class="card-head"><h2>Danger zone</h2></div>
                <p class="danger-text">Deleting your account is permanent. Your name and contact details are removed; trips, messages, and reviews tied to your account stay in place for the travelers you've shared them with, attributed to "Deleted User".</p>
                <button type="button" class="button danger-btn" (click)="openDeleteModal()">Delete my account</button>
              </div>
            </ng-container>
          </div>
        </div>

        <!-- ── MOBILE-ONLY PROFILE (below 760px — see .mobile-profile CSS) ── -->
        <div class="mobile-profile">
          <div class="mp-stats-row">
            <div class="mp-stat-tile">
              <span class="mp-stat-icon mpi-green">👥</span>
              <strong>{{ joinedTrips().length + hostedTrips().length }}</strong>
              <span class="mp-stat-label">Trips</span>
            </div>
            <div class="mp-stat-tile">
              <span class="mp-stat-icon mpi-blue">⭐</span>
              <strong>{{ reviews().length > 0 ? u.rating : '—' }}</strong>
              <span class="mp-stat-label">Rating</span>
            </div>
            <div class="mp-stat-tile">
              <span class="mp-stat-icon mpi-purple">🛡️</span>
              <strong>{{ u.verified ? '✓' : '—' }}</strong>
              <span class="mp-stat-label">Verified Identity</span>
            </div>
            <div class="mp-stat-tile">
              <span class="mp-stat-icon mpi-pink">❤️</span>
              <strong>{{ reliability()?.reliabilityScore != null ? reliability()!.reliabilityScore + '%' : '—' }}</strong>
              <span class="mp-stat-label">Reliability</span>
            </div>
          </div>

          <a class="mp-trusted-banner" *ngIf="isTrustedCoTraveler()" [routerLink]="['/me/verification']">
            <span class="mp-trusted-icon">✓</span>
            <div class="mp-trusted-body">
              <strong>Trusted CoTraveler</strong>
              <span>Verified · Reviewed · Experienced</span>
            </div>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
          </a>

          <div class="mp-section-head">
            <h2>Overview</h2>
            <button type="button" class="mp-jump-btn" (click)="openJumpSheet()">Jump to ▾</button>
          </div>

          <div class="mp-card-list">
            <a class="mp-card" *ngFor="let s of mobileSections" [id]="s.id" [routerLink]="s.route">
              <span class="mp-card-icon" [class]="'mpi-' + s.color">{{ s.icon }}</span>
              <div class="mp-card-body">
                <strong>{{ s.title }}</strong>
                <span>{{ s.desc }}</span>
              </div>
              <span class="mp-card-inline" *ngIf="s.id === 'sec-reviews' && reviews().length > 0">★ {{ u.rating }}</span>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
            </a>
          </div>

          <div class="mp-section-head mp-account-head">
            <h2>Account</h2>
          </div>
          <div class="card">
            <div class="account-list">
              <a class="account-item" routerLink="/auth">
                <span>Edit profile</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
              </a>
              <a class="account-item" routerLink="/forgot-password">
                <span>Change password</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
              </a>
              <button type="button" class="account-item account-item-btn" (click)="logout()">
                <span>Sign out</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
              </button>
            </div>
          </div>
          <div class="card danger-card mp-danger-card">
            <div class="card-head"><h2>Danger zone</h2></div>
            <p class="danger-text">Deleting your account is permanent. Your name and contact details are removed; trips, messages, and reviews tied to your account stay in place for the travelers you've shared them with, attributed to "Deleted User".</p>
            <button type="button" class="button danger-btn" (click)="openDeleteModal()">Delete my account</button>
          </div>
        </div>

        <!-- ── JUMP-TO-SECTION SHEET (mobile only) ── -->
        <div class="sheet-overlay" *ngIf="showJumpSheet()" (click)="closeJumpSheet()">
          <div class="sheet-panel" (click)="$event.stopPropagation()">
            <div class="sheet-handle"></div>
            <div class="sheet-head">
              <h3>Jump to section</h3>
              <button type="button" class="sheet-close" (click)="closeJumpSheet()">✕</button>
            </div>
            <div class="sheet-list">
              <button type="button" class="sheet-item" *ngFor="let s of mobileSections" (click)="jumpTo(s.id)">
                <span class="sheet-icon">{{ s.icon }}</span> {{ s.title }}
              </button>
            </div>
          </div>
        </div>

        <!-- ── DELETE ACCOUNT MODAL ── -->
        <div class="modal-overlay" *ngIf="showDeleteModal()" (click)="closeDeleteModal()">
          <div class="modal-panel" (click)="$event.stopPropagation()">
            <h3>Delete your account?</h3>
            <p>This can't be undone. Type <strong>DELETE</strong> below to confirm.</p>
            <input class="confirm-input" [(ngModel)]="deleteConfirmText" name="deleteConfirm" placeholder="Type DELETE" autocomplete="off" />
            <p class="error-msg" *ngIf="deleteError()">{{ deleteError() }}</p>
            <div class="modal-actions">
              <button type="button" class="button secondary" (click)="closeDeleteModal()">Cancel</button>
              <button type="button" class="button danger-btn" [disabled]="deleteConfirmText !== 'DELETE' || deleting()" (click)="confirmDelete()">
                {{ deleting() ? 'Deleting…' : 'Delete my account' }}
              </button>
            </div>
          </div>
        </div>

        <!-- ── AVATAR PREVIEW OVERLAY ── -->
        <div class="avatar-preview-overlay" *ngIf="avatarPreviewUrl()" (click)="closeAvatarPreview()">
          <button type="button" class="avatar-preview-close" (click)="closeAvatarPreview()" aria-label="Close">✕</button>
          <img class="avatar-preview-img" [src]="avatarPreviewUrl()" [alt]="u.name" (click)="$event.stopPropagation()" />
        </div>
      </ng-container>
    </section>
  `,
  styles: [`
    .section { padding: 0 0 60px; }
    .loading-card { padding: 60px; text-align: center; color: var(--body); }

    /* Banner + header */
    .banner {
      height: 180px; margin: 0 -1px 0; border-radius: 0 0 24px 24px;
      background: linear-gradient(135deg, #1269f3 0%, #0b5f4b 100%),
                  url('https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&w=1400&q=80');
      background-blend-mode: overlay; background-size: cover; background-position: center;
      position: relative; display: flex; align-items: flex-start; justify-content: flex-end; padding: 18px;
    }
    .edit-btn { background: rgba(255,255,255,.92); border-color: transparent; }
    .header-row { position: relative; padding: 0 4px 0 124px; margin-bottom: 20px; min-height: 44px; }
    .avatar-wrap { position: absolute; top: -44px; left: 4px; }
    .avatar { display: block; width: 96px; height: 96px; font-size: 34px; border: 4px solid #fff; border-radius: 50%; box-shadow: 0 4px 16px rgba(0,0,0,.15); }
    .camera-btn { position: absolute; bottom: 2px; right: 2px; width: 30px; height: 30px; border-radius: 50%; background: #fff; border: 1.5px solid var(--line); box-shadow: 0 2px 8px rgba(0,0,0,.15); display: flex; align-items: center; justify-content: center; font-size: 14px; cursor: pointer; }
    .camera-btn:disabled { opacity: .6; cursor: not-allowed; }
    .pending-avatar-badge { display: inline-block; padding: 3px 10px; border-radius: 999px; background: #fff8e1; color: #a07800; font-size: 11px; font-weight: 800; margin-bottom: 6px; }
    .avatar-error { margin: 0 0 6px; color: #b91c1c; font-size: 12px; font-weight: 600; }
    @keyframes spin { to { transform: rotate(360deg); } }
    .btn-spinner { display: inline-block; width: 12px; height: 12px; border: 2px solid rgba(0,0,0,.15); border-top-color: var(--blue); border-radius: 50%; animation: spin .6s linear infinite; }
    .header-info { padding-top: 10px; }
    .name-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .name-row h1 { margin: 0; font-size: 22px; font-weight: 900; color: var(--ink); }
    .verified-chip { display: inline-flex; align-items: center; gap: 4px; padding: 3px 10px; border-radius: 999px; background: #e8faf4; color: #0b5f4b; font-size: 11px; font-weight: 800; }
    .meta-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 6px; font-size: 13px; color: var(--body); }
    .meta-row a { color: var(--blue); font-weight: 600; text-decoration: none; cursor: pointer; }
    .meta-row a:hover { text-decoration: underline; }
    .stars { color: #f5a623; letter-spacing: 1px; }
    .stars.small { font-size: 12px; }
    .rating-num { font-weight: 800; color: var(--ink); }
    .rating-num.no-rating { font-weight: 600; color: #999; }
    .dot { opacity: .5; }

    /* Layout */
    .layout { display: grid; grid-template-columns: 240px 1fr; gap: 20px; align-items: start; min-width: 0; }
    .sidebar { position: sticky; top: 90px; min-width: 0; }
    .tab-nav { display: grid; gap: 4px; background: #fff; border: 1px solid var(--line); border-radius: 18px; padding: 8px; }
    .tab-btn { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 12px; border: none; background: transparent; color: var(--body); font-size: 13.5px; font-weight: 700; text-align: left; cursor: pointer; }
    .tab-btn:hover { background: #f4f7fb; }
    .tab-btn.tab-active { background: #eef4ff; color: var(--blue); }
    .tab-icon { display: flex; flex-shrink: 0; }
    .main-col { display: grid; gap: 20px; min-width: 0; }

    /* Sidebar cards */
    .side-card { background: #fff; border: 1px solid var(--line); border-radius: 18px; padding: 16px; margin-top: 14px; }
    .side-card-head { display: flex; align-items: center; justify-content: space-between; font-size: 12.5px; font-weight: 800; color: var(--ink); margin-bottom: 10px; }
    .side-card-head strong { color: var(--blue); }
    .progress-track { height: 6px; border-radius: 999px; background: #eef1f6; overflow: hidden; margin-bottom: 12px; }
    .progress-fill { height: 100%; background: linear-gradient(90deg, #1269f3, #0b5f4b); border-radius: 999px; }
    .checklist { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
    .checklist li { display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: #94a3b8; }
    .checklist li.check-done { color: var(--ink); font-weight: 600; }
    .check-dot { width: 16px; height: 16px; border-radius: 50%; background: #eef1f6; color: transparent; font-size: 10px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .check-done .check-dot { background: #0b5f4b; color: #fff; }
    .quick-actions { display: grid; gap: 2px; }
    .quick-action { display: flex; align-items: center; gap: 10px; padding: 9px 4px; border: none; background: transparent; text-decoration: none; color: var(--ink); font-size: 13px; font-weight: 700; text-align: left; cursor: pointer; font-family: inherit; }
    .quick-action:hover { color: var(--blue); }
    .qa-icon { font-size: 14px; }

    /* Travel snapshot */
    .snapshot-row { display: grid; grid-template-columns: repeat(6, 1fr); gap: 12px; }
    .snap-item { display: flex; flex-direction: column; gap: 4px; text-align: center; }
    .snap-label { font-size: 10.5px; color: var(--body); font-weight: 700; text-transform: uppercase; letter-spacing: .03em; }
    .snap-item strong { font-size: 15px; font-weight: 800; color: var(--ink); text-transform: capitalize; }

    .card { background: #fff; border: 1px solid var(--line); border-radius: 20px; padding: 20px 22px; }
    .card-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
    .card-head h2 { margin: 0; font-size: 17px; font-weight: 800; color: var(--ink); }
    .card-head a { font-size: 12.5px; font-weight: 700; color: var(--blue); text-decoration: none; cursor: pointer; }
    .card-head a:hover { text-decoration: underline; }

    /* Stats */
    .stats-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
    .stat-tile { background: #fff; border: 1px solid var(--line); border-radius: 16px; padding: 16px; text-align: center; display: grid; gap: 6px; justify-items: center; }
    .stat-icon { width: 34px; height: 34px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 16px; }
    .si-blue { background: #eef4ff; }
    .si-orange { background: #fff3e0; }
    .si-purple { background: #f3eeff; }
    .si-gold { background: #fff8e1; }
    .stat-tile strong { font-size: 22px; font-weight: 900; color: var(--ink); }
    .stat-tile span { font-size: 11.5px; color: var(--body); font-weight: 600; }

    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
    .adventures-grid { grid-template-columns: 2fr 1fr; }

    .bio-text { margin: 0; color: var(--body); line-height: 1.6; font-size: 14px; white-space: pre-wrap; }
    .empty-hint { margin: 0; color: #94a3b8; font-size: 13px; font-style: italic; line-height: 1.6; }
    .field-label { display: block; font-size: 11px; font-weight: 800; color: var(--body); text-transform: uppercase; letter-spacing: .04em; margin: 14px 0 8px; }
    .lang-block:first-child .field-label { margin-top: 0; }
    .chip-row { display: flex; flex-wrap: wrap; gap: 8px; }
    .chip { padding: 5px 12px; border-radius: 999px; background: #f4f7fb; color: var(--ink); font-size: 12.5px; font-weight: 700; }
    .dest-chip { background: #eef4ff; color: #1269f3; }
    .vehicle-text { margin: 0; font-size: 13.5px; color: var(--ink); font-weight: 600; }

    /* Adventures */
    .adv-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; }
    .adv-card { border-radius: 14px; overflow: hidden; border: 1px solid var(--line); text-decoration: none; color: inherit; }
    .adv-img { height: 100px; background-size: cover; background-position: center; position: relative; }
    .adv-badge { position: absolute; top: 8px; left: 8px; padding: 3px 9px; border-radius: 999px; background: rgba(0,0,0,.55); color: #fff; font-size: 9.5px; font-weight: 800; text-transform: uppercase; }
    .adv-badge-hosted { background: rgba(18,105,243,.85); }
    .adv-body { padding: 10px 12px; display: flex; flex-direction: column; gap: 3px; }
    .adv-body strong { font-size: 13px; color: var(--ink); line-height: 1.3; }
    .adv-sub { font-size: 11px; color: var(--body); }

    .hosted-list { display: grid; gap: 10px; }
    .hosted-item { display: flex; gap: 10px; align-items: center; text-decoration: none; color: inherit; }
    .hosted-item img { width: 44px; height: 44px; border-radius: 10px; object-fit: cover; flex-shrink: 0; }
    .hosted-info { display: flex; flex-direction: column; min-width: 0; }
    .hosted-info strong { font-size: 12.5px; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .hosted-info span { font-size: 11px; color: var(--body); }

    /* Personal info */
    .info-list { display: grid; gap: 14px; }
    .info-item { display: flex; justify-content: space-between; gap: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--line); }
    .info-item:last-child { border-bottom: none; padding-bottom: 0; }
    .info-item span { font-size: 12.5px; color: var(--body); font-weight: 600; flex-shrink: 0; }
    .info-item strong { font-size: 13.5px; color: var(--ink); text-align: right; }
    .info-item-block { flex-direction: column; align-items: flex-start; gap: 6px; }
    .info-item-block strong { text-align: left; }

    /* Reviews */
    .review-list { display: grid; gap: 14px; }
    .review-item { padding-bottom: 14px; border-bottom: 1px solid var(--line); }
    .review-item:last-child { border-bottom: none; padding-bottom: 0; }
    .review-top { display: flex; justify-content: space-between; align-items: center; }
    .review-top strong { font-size: 13.5px; color: var(--ink); }
    .review-trip { margin: 2px 0 4px; font-size: 11px; font-weight: 700; color: var(--blue); text-transform: uppercase; letter-spacing: .04em; }
    .review-comment { margin: 0; font-size: 13px; color: var(--body); line-height: 1.5; }

    /* Verification */
    .verify-list { display: grid; gap: 12px; }
    .verify-item { display: flex; align-items: center; gap: 12px; }
    .verify-dot { width: 24px; height: 24px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 800; background: #f4f7fb; color: #94a3b8; flex-shrink: 0; }
    .verify-item.verify-done .verify-dot { background: #e8faf4; color: #0b5f4b; }
    .verify-item div strong { display: block; font-size: 13.5px; color: var(--ink); }
    .verify-item div span { font-size: 12px; color: var(--body); }
    .verify-item.verify-soon { opacity: .6; }

    .account-list { display: grid; }
    .account-item { display: flex; align-items: center; justify-content: space-between; padding: 13px 0; border-bottom: 1px solid var(--line); text-decoration: none; color: var(--ink); font-size: 14px; font-weight: 600; }
    .account-item:last-child { border-bottom: none; }
    .account-item svg { color: var(--body); }
    .account-item-btn { width: 100%; background: none; border: none; border-bottom: 1px solid var(--line); font: inherit; text-align: left; cursor: pointer; }

    /* Danger zone */
    .danger-card { border-color: #fecaca; background: #fef2f2; }
    .danger-card h2 { color: #b91c1c; }
    .danger-text { margin: 0 0 16px; font-size: 13px; color: #7f1d1d; line-height: 1.6; }
    .danger-btn { background: #b91c1c; color: #fff; border: none; padding: 11px 20px; border-radius: 12px; font-weight: 800; font-size: 13.5px; cursor: pointer; }
    .danger-btn:hover { background: #991b1b; }
    .danger-btn:disabled { opacity: .6; cursor: not-allowed; }

    /* Delete modal */
    .modal-overlay { position: fixed; inset: 0; background: rgba(15,23,42,.5); z-index: 300; display: flex; align-items: center; justify-content: center; padding: 20px; }
    .modal-panel { background: #fff; border-radius: 20px; padding: 28px; max-width: 400px; width: 100%; }
    .modal-panel h3 { margin: 0 0 8px; color: #b91c1c; }
    .modal-panel p { margin: 0 0 14px; font-size: 13.5px; color: var(--body); line-height: 1.6; }

    /* Avatar preview */
    .avatar-clickable { cursor: pointer; }
    .avatar-preview-overlay { position: fixed; inset: 0; background: rgba(15,23,42,.86); z-index: 320; display: flex; align-items: center; justify-content: center; padding: 32px; }
    .avatar-preview-close { position: absolute; top: 20px; right: 20px; width: 40px; height: 40px; border-radius: 50%; border: none; background: rgba(255,255,255,.15); color: #fff; font-size: 16px; cursor: pointer; display: flex; align-items: center; justify-content: center; }
    .avatar-preview-close:hover { background: rgba(255,255,255,.28); }
    .avatar-preview-img { max-width: min(480px, 100%); max-height: 80vh; border-radius: 20px; box-shadow: 0 20px 60px rgba(0,0,0,.5); object-fit: contain; }
    .confirm-input { width: 100%; height: 46px; padding: 0 14px; border: 1.5px solid var(--line); border-radius: 12px; font-size: 14px; font-family: inherit; box-sizing: border-box; }
    .modal-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 16px; }
    .error-msg { color: #b91c1c; font-size: 12.5px; margin-top: 8px !important; }

    /* Mobile-only profile (hidden by default — shown only under the 760px breakpoint below) */
    .mobile-profile { display: none; padding: 0 16px; }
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
    .mp-section-head { display: flex; align-items: center; justify-content: space-between; margin: 4px 0 12px; }
    .mp-section-head h2 { margin: 0; font-size: 16px; font-weight: 800; color: var(--ink); }
    .mp-jump-btn { background: #f4f7fb; border: 1px solid var(--line); border-radius: 999px; padding: 6px 14px; font-size: 12.5px; font-weight: 700; color: var(--ink); cursor: pointer; }
    .mp-card-list { display: grid; gap: 10px; }
    .mp-account-head { margin-top: 24px; }
    .mp-danger-card { margin-top: 12px; }
    .mp-card { display: flex; align-items: center; gap: 12px; background: #fff; border: 1px solid var(--line); border-radius: 16px; padding: 14px 16px; text-decoration: none; color: inherit; scroll-margin-top: 90px; }
    .mp-card-icon { width: 40px; height: 40px; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 18px; flex-shrink: 0; }
    .mp-card-body { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .mp-card-body strong { font-size: 14px; color: var(--ink); }
    .mp-card-body span { font-size: 12px; color: var(--body); }
    .mp-card-inline { font-size: 12.5px; font-weight: 700; color: #e5930a; flex-shrink: 0; }
    .mp-card svg { color: #c3cad6; flex-shrink: 0; }

    /* Jump-to-section bottom sheet (mobile only, adapted from .modal-overlay/.modal-panel) */
    .sheet-overlay { position: fixed; inset: 0; background: rgba(15,23,42,.5); z-index: 300; display: flex; align-items: flex-end; justify-content: center; }
    .sheet-panel { background: #fff; width: 100%; max-width: 480px; border-radius: 20px 20px 0 0; padding: 10px 20px 24px; max-height: 70vh; overflow-y: auto; box-sizing: border-box; animation: sheet-slide-up .25s ease-out; }
    @keyframes sheet-slide-up { from { transform: translateY(100%); } to { transform: translateY(0); } }
    .sheet-handle { width: 36px; height: 4px; border-radius: 999px; background: #e2e8f0; margin: 4px auto 12px; }
    .sheet-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
    .sheet-head h3 { margin: 0; font-size: 16px; font-weight: 800; color: var(--ink); }
    .sheet-close { background: none; border: none; font-size: 15px; color: var(--body); cursor: pointer; padding: 4px; }
    .sheet-list { display: grid; gap: 2px; }
    .sheet-item { display: flex; align-items: center; gap: 12px; background: none; border: none; padding: 12px 4px; font-size: 14px; font-weight: 600; color: var(--ink); text-align: left; cursor: pointer; font-family: inherit; }
    .sheet-icon { font-size: 17px; }

    @media (max-width: 900px) {
      .layout { grid-template-columns: minmax(0, 1fr); }
      .sidebar { position: static; min-width: 0; }
      .tab-nav { display: flex; overflow-x: auto; gap: 6px; padding: 8px; min-width: 0; }
      .tab-btn { white-space: nowrap; flex-shrink: 0; }
    }
    @media (max-width: 760px) {
      .two-col, .adventures-grid { grid-template-columns: 1fr; }
      .stats-row { grid-template-columns: repeat(2, 1fr); }
      .snapshot-row { grid-template-columns: repeat(3, 1fr); row-gap: 16px; }
      .banner { height: 140px; border-radius: 0; margin: 0 0 0; }
      .header-row { padding: 0 16px 0 100px; min-height: 34px; }
      .avatar-wrap { top: -34px; left: 16px; }
      .layout { display: none; }
      .mobile-profile { display: block; }
    }
    @media (min-width: 761px) {
      .container.section { padding-left: 0; padding-right: 0; }
      .header-row { padding-left: 140px; padding-right: 16px; }
      .avatar-wrap { left: 16px; }
      .layout { padding-left: 16px; padding-right: 16px; }
    }
  `]
})
export class ProfileOverviewPageComponent {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  readonly auth = inject(AuthService);

  readonly tabs = TABS;
  readonly activeTab = signal<TabId>('overview');

  // The header avatar is one shared element for both desktop and mobile layouts (only its
  // position is switched via CSS at 760px) — its pixel size has to be tracked in JS and passed
  // through the [size] input instead, since app-avatar sets its own inline width/height from that
  // input, which an external CSS class on <app-avatar> can never win against.
  readonly headerAvatarSize = signal(this.computeHeaderAvatarSize());

  @HostListener('window:resize')
  onWindowResize(): void {
    this.headerAvatarSize.set(this.computeHeaderAvatarSize());
  }

  private computeHeaderAvatarSize(): number {
    return typeof window !== 'undefined' && window.innerWidth <= 760 ? 68 : 88;
  }

  readonly avatarPreviewUrl = signal<string | null>(null);

  openAvatarPreview(url: string | null | undefined): void {
    if (!url) return;
    this.avatarPreviewUrl.set(url.startsWith('http') ? url : `${mediaBaseUrl}${url}`);
  }

  closeAvatarPreview(): void {
    this.avatarPreviewUrl.set(null);
  }

  readonly loading = signal(true);
  readonly joinedTrips = signal<Trip[]>([]);
  readonly hostedTrips = signal<Trip[]>([]);
  readonly reviews = signal<UserReview[]>([]);

  readonly showDeleteModal = signal(false);
  readonly deleting = signal(false);
  readonly deleteError = signal('');
  deleteConfirmText = '';

  readonly destinations = computed(() => {
    const all = [...this.joinedTrips(), ...this.hostedTrips()];
    return [...new Set(all.map((t) => t.destination))];
  });

  readonly recentAdventures = computed<AdventureCard[]>(() => {
    const joined: AdventureCard[] = this.joinedTrips().map((trip) => ({ kind: 'joined', trip }));
    const hosted: AdventureCard[] = this.hostedTrips().map((trip) => ({ kind: 'hosted', trip }));
    return [...joined, ...hosted]
      .sort((a, b) => new Date(b.trip.departureDate).getTime() - new Date(a.trip.departureDate).getTime())
      .slice(0, 6);
  });

  private readonly allTrips = computed(() => [...this.joinedTrips(), ...this.hostedTrips()]);

  readonly favoriteCategory = computed(() => {
    const counts = new Map<string, number>();
    for (const t of this.allTrips()) {
      if (!t.category) continue;
      counts.set(t.category, (counts.get(t.category) ?? 0) + 1);
    }
    if (counts.size === 0) return '—';
    const [top] = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    return top[0].replace('_', ' ');
  });

  readonly budgetLabel = computed(() => {
    const trips = this.allTrips();
    if (trips.length === 0) return '—';
    const avg = trips.reduce((sum, t) => sum + Number(t.estimatedSplit || 0), 0) / trips.length;
    if (avg <= 2000) return 'Budget';
    if (avg <= 5000) return 'Mid-range';
    return 'Premium';
  });

  readonly roadTripCount = computed(() => this.allTrips().filter((t) => t.category === 'road_trip').length);

  readonly completionItems = computed(() => {
    const u = this.auth.user();
    const items = [
      { label: 'Add a bio', done: !!u?.bio },
      { label: 'Verify phone number', done: !!u?.phoneVerified },
      { label: 'Add languages', done: (u?.languages?.length ?? 0) > 0 },
      { label: 'Add travel interests', done: (u?.interests?.length ?? 0) > 0 }
    ];
    if (u?.role === 'host' || u?.role === 'both') {
      items.push({ label: 'Add vehicle details', done: !!u?.vehicleInfo });
    }
    return items;
  });

  readonly completionPercent = computed(() => {
    const items = this.completionItems();
    if (items.length === 0) return 100;
    return Math.round((items.filter((i) => i.done).length / items.length) * 100);
  });

  readonly copyStatus = signal<'idle' | 'copied'>('idle');

  copyProfileLink(): void {
    const userId = this.auth.user()?.id;
    if (!userId) return;
    const url = `${location.origin}/users/${userId}`;
    navigator.clipboard?.writeText(url).then(() => {
      this.copyStatus.set('copied');
      setTimeout(() => this.copyStatus.set('idle'), 2000);
    });
  }

  readonly avatarUploading = signal(false);
  readonly avatarError = signal('');

  onAvatarSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      this.avatarError.set('Image must be under 5MB.');
      input.value = '';
      return;
    }
    this.avatarUploading.set(true);
    this.avatarError.set('');
    this.api.uploadAvatar(file).subscribe({
      next: ({ pendingAvatarUrl }) => {
        this.avatarUploading.set(false);
        const current = this.auth.user();
        if (current) this.auth.updateUser({ ...current, pendingAvatarUrl });
        input.value = '';
      },
      error: (err) => {
        this.avatarUploading.set(false);
        this.avatarError.set(err?.error?.message || 'Failed to upload photo. Please try again.');
        input.value = '';
      }
    });
  }

  constructor() {
    const userId = this.auth.user()?.id;
    forkJoin({
      joined: this.api.getMyTrips().pipe(catchError(() => of([]))),
      hosted: this.api.getMyHostedTrips().pipe(catchError(() => of([]))),
      reviews: userId ? this.api.getUserReviews(userId).pipe(catchError(() => of([]))) : of([]),
      reliability: userId ? this.api.getHostReliability(userId).pipe(catchError(() => of(null))) : of(null)
    }).subscribe(({ joined, hosted, reviews, reliability }) => {
      this.joinedTrips.set(joined as Trip[]);
      this.hostedTrips.set(hosted as Trip[]);
      this.reviews.set(reviews);
      this.reliability.set(reliability);
      this.loading.set(false);
    });
  }

  setTab(tab: TabId): void {
    this.activeTab.set(tab);
  }

  // ── Mobile-only profile (see .mobile-profile CSS) ──────────────────────────
  readonly mobileSections = MOBILE_SECTIONS;
  readonly reliability = signal<HostReliability | null>(null);
  readonly showJumpSheet = signal(false);

  readonly isTrustedCoTraveler = computed(() => {
    const score = this.reliability()?.reliabilityScore;
    return score != null && score >= TRUSTED_THRESHOLD;
  });

  readonly achievements = computed(() => {
    const u = this.auth.user();
    const rel = this.reliability();
    const badges: { id: string; icon: string; title: string; desc: string }[] = [];
    if (u && this.reviews().length >= 3 && u.rating >= 4.5) {
      badges.push({ id: 'great-reviews', icon: '⭐', title: 'Great Reviews', desc: `${u.rating} average across ${this.reviews().length} reviews` });
    }
    if (rel?.reliabilityScore != null && rel.reliabilityScore >= TRUSTED_THRESHOLD && this.hostedTrips().length > 0) {
      badges.push({ id: 'top-host', icon: '🛡️', title: 'Top Host', desc: `${rel.reliabilityScore}% reliability score` });
    }
    if (this.allTrips().length >= 5) {
      badges.push({ id: 'active-member', icon: '🧭', title: 'Active Community Member', desc: `${this.allTrips().length} trips and counting` });
    }
    return badges;
  });

  readonly galleryPhotos = computed(() => {
    return [...this.joinedTrips(), ...this.hostedTrips()]
      .sort((a, b) => new Date(b.departureDate).getTime() - new Date(a.departureDate).getTime())
      .map((t) => ({ tripId: t.id, url: this.getImg(t), title: t.title }));
  });

  openJumpSheet(): void {
    this.showJumpSheet.set(true);
  }

  closeJumpSheet(): void {
    this.showJumpSheet.set(false);
  }

  jumpTo(sectionId: string): void {
    this.showJumpSheet.set(false);
    setTimeout(() => document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  avatarBg(name: string): string {
    return avatarColor(name);
  }

  getImg(trip: Trip): string {
    if (trip.customImageUrl) return `${mediaBaseUrl}${trip.customImageUrl}`;
    return tripImage(trip);
  }

  tripBadgeFor(trip: Trip): string {
    return tripBadge(trip.departureDate, trip.endDate, trip.tripType);
  }

  starDisplay(rating: number): string {
    const r = Math.round(rating);
    return '★'.repeat(r) + '☆'.repeat(5 - r);
  }

  openDeleteModal(): void {
    this.deleteConfirmText = '';
    this.deleteError.set('');
    this.showDeleteModal.set(true);
  }

  logout(): void {
    this.auth.logout().subscribe({ error: () => this.auth.clearSession() });
    this.router.navigate(['/']);
  }

  closeDeleteModal(): void {
    this.showDeleteModal.set(false);
  }

  confirmDelete(): void {
    if (this.deleteConfirmText !== 'DELETE' || this.deleting()) return;
    this.deleting.set(true);
    this.deleteError.set('');
    this.api.deleteAccount().subscribe({
      next: () => {
        this.auth.clearSession();
        this.router.navigate(['/']);
      },
      error: (err) => {
        this.deleting.set(false);
        this.deleteError.set(err?.error?.message || 'Failed to delete account. Please try again.');
      }
    });
  }
}
