import { CommonModule } from '@angular/common';
import { Component, ElementRef, ViewChild, inject, signal, computed, OnDestroy } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { switchMap } from 'rxjs/operators';
import { of } from 'rxjs';
import { ApiService, mediaBaseUrl } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { GoogleAuthService } from '../services/google-auth.service';
import { LandingData } from '../models';

const AVATAR_COLORS = ['#1269f3', '#0b5f4b', '#b0388a', '#e56c0a', '#7c3aed', '#047857'];

const FALLBACK_TESTIMONIALS = [
  { name: 'Priya Sharma', destination: 'Kasol, HP', quote: 'CoRoute made my Kasol trip unforgettable. Great people, shared costs, and the host was super responsive.', rating: 5, avatarUrl: null as string | null },
  { name: 'Ananya Rao', destination: 'Leh Ladakh', quote: 'As a solo traveler I was skeptical, but the verified profiles gave me real confidence to join a group.', rating: 5, avatarUrl: null as string | null },
  { name: 'Rohan Mehta', destination: 'Rishikesh, UK', quote: 'Hosted my first trip through CoRoute — approval flow was smooth and splitting costs was hassle-free.', rating: 5, avatarUrl: null as string | null },
];

// Rotating hero photos for the auth page art panel — all free, Unsplash-License (no attribution required)
const HERO_PHOTOS = [
  'photo-1506869640319-fe1a24fd76dc', // sunset silhouette group on a mountain
  'photo-1700891591563-5327de496cfd', // group motorcycle ride on a Ladakh mountain pass
  'photo-1511632765486-a01980e01a18', // friends embracing at golden hour
  'photo-1678086029785-b2b1599c7d41', // trekkers hiking through snow-capped Himalayan terrain
  'photo-1659882751445-a846ab85d6c6', // group walking together on a beach
  'photo-1464207687429-7505649dae38', // group picnic overlooking a lake at sunset
];

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <!-- Profile view (signed in) -->
    <section class="container section" *ngIf="auth.isAuthenticated(); else authTpl">

      <div class="upgrade-banner" *ngIf="showUpgradeBanner()">
        <strong>Hosting requires a Host or Both role.</strong>
        To create and manage trips, update your role below and save your profile.
      </div>

      <div class="page-grid">
        <div class="profile-header">
          <div class="profile-header-top">
            <span class="eyebrow">Your profile</span>
            <button class="signout-mobile" type="button" (click)="logout()">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
              Sign out
            </button>
          </div>
          <h1>{{ auth.user()!.name }}</h1>
          <p>Manage your personal details. Your email is fixed at registration.</p>

          <!-- Illustration -->
          <div class="left-illustration">
            <svg viewBox="0 0 420 290" fill="none" xmlns="http://www.w3.org/2000/svg" class="ill-svg" aria-hidden="true">
              <defs>
                <linearGradient id="skyG" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#dbeafe"/>
                  <stop offset="100%" stop-color="#eff6ff"/>
                </linearGradient>
              </defs>
              <!-- Sky -->
              <rect width="420" height="290" rx="22" fill="url(#skyG)"/>
              <!-- Sun -->
              <circle cx="348" cy="66" r="34" fill="#fde68a"/>
              <circle cx="348" cy="66" r="46" fill="#fde68a" opacity="0.22"/>
              <!-- Cloud 1 -->
              <ellipse cx="82" cy="62" rx="38" ry="14" fill="white" opacity="0.92"/>
              <ellipse cx="108" cy="54" rx="26" ry="13" fill="white" opacity="0.92"/>
              <ellipse cx="59" cy="59" rx="20" ry="10" fill="white" opacity="0.92"/>
              <!-- Cloud 2 -->
              <ellipse cx="218" cy="44" rx="28" ry="11" fill="white" opacity="0.7"/>
              <ellipse cx="242" cy="37" rx="18" ry="9" fill="white" opacity="0.7"/>
              <!-- Mountains back -->
              <polygon points="0,205 68,108 136,205" fill="#93c5fd"/>
              <polygon points="45,205 148,82 250,205" fill="#60a5fa"/>
              <polygon points="175,205 298,70 420,205" fill="#3b82f6"/>
              <polygon points="318,205 420,118 420,205" fill="#2563eb"/>
              <!-- Snow caps -->
              <polygon points="68,108 80,128 56,128" fill="white" opacity="0.88"/>
              <polygon points="148,82 163,109 133,109" fill="white" opacity="0.88"/>
              <polygon points="298,70 315,100 281,100" fill="white" opacity="0.88"/>
              <!-- Rolling hills -->
              <path d="M0,212 Q105,190 210,212 Q315,234 420,212 L420,290 L0,290 Z" fill="#86efac"/>
              <path d="M0,230 Q105,212 210,230 Q315,248 420,230 L420,290 L0,290 Z" fill="#4ade80"/>
              <path d="M0,250 Q105,235 210,250 Q315,265 420,250 L420,290 L0,290 Z" fill="#22c55e"/>
              <!-- Road -->
              <path d="M172,290 Q198,268 210,255 Q222,268 248,290 Z" fill="#94a3b8"/>
              <rect x="208" y="274" width="4" height="9" rx="2" fill="white" opacity="0.55"/>
              <rect x="209" y="261" width="3" height="7" rx="1.5" fill="white" opacity="0.4"/>
              <!-- Tree left 1 -->
              <rect x="56" y="231" width="6" height="20" rx="2" fill="#854d0e" opacity="0.55"/>
              <polygon points="59,213 47,238 71,238" fill="#166534"/>
              <polygon points="59,223 46,246 72,246" fill="#15803d"/>
              <!-- Tree left 2 -->
              <rect x="87" y="237" width="5" height="16" rx="2" fill="#854d0e" opacity="0.45"/>
              <polygon points="89.5,222 79,243 100,243" fill="#166534"/>
              <polygon points="89.5,230 77,248 102,248" fill="#15803d"/>
              <!-- Tree right 1 -->
              <rect x="330" y="228" width="6" height="20" rx="2" fill="#854d0e" opacity="0.55"/>
              <polygon points="333,210 321,235 345,235" fill="#166534"/>
              <polygon points="333,220 319,242 347,242" fill="#15803d"/>
              <!-- Tree right 2 -->
              <rect x="359" y="234" width="5" height="16" rx="2" fill="#854d0e" opacity="0.45"/>
              <polygon points="361.5,220 351,241 372,241" fill="#166534"/>
              <polygon points="361.5,228 349,246 374,246" fill="#15803d"/>
              <!-- Car -->
              <g transform="translate(182,247)">
                <rect x="0" y="14" width="56" height="24" rx="6" fill="#1269f3"/>
                <path d="M10,14 L15,2 L41,2 L46,14 Z" fill="#1269f3"/>
                <rect x="16" y="3" width="11" height="9" rx="2" fill="#bfdbfe"/>
                <rect x="29" y="3" width="11" height="9" rx="2" fill="#bfdbfe"/>
                <circle cx="14" cy="38" r="8" fill="#1e293b"/>
                <circle cx="14" cy="38" r="3.5" fill="#94a3b8"/>
                <circle cx="42" cy="38" r="8" fill="#1e293b"/>
                <circle cx="42" cy="38" r="3.5" fill="#94a3b8"/>
                <rect x="53" y="17" width="5" height="7" rx="1" fill="#fef08a"/>
                <rect x="-2" y="18" width="4" height="5" rx="1" fill="#fca5a5"/>
              </g>
            </svg>
            <div class="ill-copy">
              <h2 class="ill-heading">Your journey,<br>your story.</h2>
              <p class="ill-sub">Explore, connect and travel with people who match your vibe.</p>
            </div>
          </div>
        </div>

        <div class="profile-card">
          <div class="meta-row">
            <div class="avatar">{{ auth.user()!.name | slice:0:1 }}</div>
            <div>
              <strong>{{ auth.user()!.name }}</strong>
              <span class="role-chip">{{ auth.user()!.role }}</span>
              <span class="verified-chip" *ngIf="auth.user()!.verified">Verified</span>
            </div>
            <div class="rating-box">
              <strong>{{ auth.user()!.rating }}</strong>
              <span>rating</span>
            </div>
          </div>

          <form (ngSubmit)="saveProfile()">
            <label><span>Full name</span><input [(ngModel)]="form.name" name="name" maxlength="120" /></label>
            <label><span>Email</span><input [value]="auth.user()!.email" name="email" disabled /></label>
            <label>
              <span>Phone</span>
              <div class="phone-verify-row">
                <input [(ngModel)]="phoneInput" name="phone" maxlength="20" (ngModelChange)="onPhoneInputChange()" />
                <span class="phone-verified-badge" *ngIf="isPhoneVerified()">✓ Verified</span>
                <button type="button" class="button outline small" *ngIf="!isPhoneVerified() && !otpStep()" [disabled]="sendingOtp() || !phoneInput" (click)="sendOtp()">
                  {{ sendingOtp() ? 'Sending…' : 'Verify' }}
                </button>
              </div>
              <p class="field-hint" *ngIf="!isPhoneVerified() && !otpStep() && !otpError()">Phone number changes only take effect once verified.</p>
              <div class="otp-row" *ngIf="otpStep()">
                <input [(ngModel)]="otpCode" name="otpCode" placeholder="Enter 6-digit code" maxlength="6" />
                <button type="button" class="button primary small" [disabled]="verifyingOtp() || !otpCode" (click)="submitOtp()">
                  {{ verifyingOtp() ? 'Verifying…' : 'Submit' }}
                </button>
                <button type="button" class="button secondary small" (click)="otpStep.set(false); otpError.set('')">Cancel</button>
              </div>
              <p class="otp-error" *ngIf="otpError()">{{ otpError() }}</p>
            </label>
            <label><span>City</span><input [(ngModel)]="form.city" name="city" maxlength="80" /></label>
            <label><span>Bio</span><textarea [(ngModel)]="form.bio" name="bio" rows="3" maxlength="2000" placeholder="Tell hosts and travelers a bit about yourself"></textarea></label>
            <label>
              <span>Languages</span>
              <input [(ngModel)]="languagesInput" name="languages" maxlength="500" placeholder="e.g. Hindi, English" />
              <p class="field-hint">Comma-separated.</p>
            </label>
            <label>
              <span>Interests</span>
              <input [(ngModel)]="interestsInput" name="interests" maxlength="500" placeholder="e.g. Road Trips, Hiking, Photography" />
              <p class="field-hint">Comma-separated. Shown on your host profile.</p>
            </label>
            <label>
              <span>Role</span>
              <select [(ngModel)]="form.role" name="role">
                <option value="traveler">Traveler — browse and join trips</option>
                <option value="host">Host — create and manage trips</option>
                <option value="both">Both — host trips and join others</option>
              </select>
            </label>
            <label *ngIf="form.role === 'host' || form.role === 'both'">
              <span>Vehicle (optional)</span>
              <input [(ngModel)]="form.vehicleInfo" name="vehicleInfo" maxlength="255" placeholder="e.g. White Swift Dzire" />
              <p class="field-hint">Shown to travelers considering your trips.</p>
            </label>
            <div class="field-block">
              <span class="field-label">I identify as</span>
              <p class="field-hint" *ngIf="!genderLocked()">Used to match you with gender-preferred trips.</p>
              <p class="field-hint gender-locked-hint" *ngIf="genderLocked()">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                Gender is set at registration and cannot be changed.
              </p>
              <div class="gender-pills">
                <label class="gpill" [class.gpill-active]="form.gender === 'female'" [class.gpill-locked]="genderLocked()" (click)="!genderLocked() && (form.gender = 'female')">♀ Female</label>
                <label class="gpill" [class.gpill-active]="form.gender === 'male'" [class.gpill-locked]="genderLocked()" (click)="!genderLocked() && (form.gender = 'male')">♂ Male</label>
                <label class="gpill" [class.gpill-active]="form.gender === 'prefer_not_to_say'" [class.gpill-locked]="genderLocked()" (click)="!genderLocked() && (form.gender = 'prefer_not_to_say')">Prefer not to say</label>
              </div>
            </div>
            <p class="success-msg" *ngIf="saveResult()">{{ saveResult() }}</p>
            <p class="error-msg" *ngIf="saveError()">{{ saveError() }}</p>
            <button class="button primary full" type="submit" [disabled]="saving()">
              {{ saving() ? 'Saving...' : 'Save changes' }}
            </button>
          </form>

          <div class="divider"></div>
          <button class="button secondary full" type="button" (click)="logout()">Sign out</button>
        </div>
      </div>
    </section>

    <!-- Auth view (signed out) -->
    <ng-template #authTpl>
      <section class="auth-screen">
        <div class="auth-mobile-intro">
          <a class="auth-mobile-settings" routerLink="/help" aria-label="Help and settings">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 0 1-4 0v-.09a1.7 1.7 0 0 0-1.03-1.56 1.7 1.7 0 0 0-1.88.34l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 0 1 0-4h.09A1.7 1.7 0 0 0 4.6 8a1.7 1.7 0 0 0-.34-1.88l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 3.6a1.7 1.7 0 0 0 1.03-1.56V2a2 2 0 0 1 4 0v.09A1.7 1.7 0 0 0 15 3.6a1.7 1.7 0 0 0 1.88-.34l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 8a1.7 1.7 0 0 0 1.56 1.03H21a2 2 0 0 1 0 4h-.09A1.7 1.7 0 0 0 19.4 15z"/></svg>
          </a>
          <div class="auth-illustration" aria-hidden="true">
            <div
              class="auth-hero-layer"
              *ngFor="let photo of heroPhotos; let i = index"
              [class.active]="i === heroIndex()"
              [style.background-image]="'url(' + heroUrl(photo, 700) + ')'"
            ></div>
          </div>
          <div class="auth-mobile-copy">
            <h1>Welcome to CoRoute</h1>
            <p>Explore amazing trips with awesome people. Login to unlock full experience.</p>
          <p>Create a free profile to request seats on shared trips, track your journeys, and manage your hosted routes — all in one place.</p>
        </div>
        <div class="benefit-card">
          <h2>Why join CoRoute?</h2>
          <div class="benefit-list">
            <div class="benefit-item"><span class="benefit-icon teal"></span><span><strong>Join group trips</strong><small>Travel with verified hosts and travelers</small></span></div>
            <div class="benefit-item"><span class="benefit-icon orange"></span><span><strong>Split expenses</strong><small>Save more by sharing costs</small></span></div>
            <div class="benefit-item"><span class="benefit-icon pink"></span><span><strong>Meet like-minded people</strong><small>Connect with travelers who vibe with you</small></span></div>
            <div class="benefit-item"><span class="benefit-icon blue"></span><span><strong>Host your own trips</strong><small>Share your plan and earn as a host</small></span></div>
          </div>
        </div>
        </div>
        <div
          class="auth-hero-layer"
          *ngFor="let photo of heroPhotos; let i = index"
          [class.active]="i === heroIndex()"
          [style.background-image]="'url(' + heroUrl(photo, 1400) + ')'"
        ></div>
        <div class="auth-desktop-art">
          <div class="auth-art-topbar">
            <a class="auth-logo" routerLink="/">
              <span class="auth-logo-mark">
                <svg width="22" height="20" viewBox="0 0 22 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <circle cx="2.5" cy="15.5" r="2.5" fill="white"/>
                  <path d="M5 15.5 Q10 5 15 9.5" stroke="white" stroke-width="1.7" stroke-dasharray="2.4 2" fill="none" stroke-linecap="round"/>
                  <path d="M18 1C15.79 1 14 2.79 14 5c0 3.31 4 9 4 9s4-5.69 4-9c0-2.21-1.79-4-4-4z" fill="white"/>
                  <circle cx="18" cy="5" r="1.6" fill="url(#auth-pinhole)"/>
                  <defs>
                    <linearGradient id="auth-pinhole" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stop-color="#1269f3"/>
                      <stop offset="100%" stop-color="#0ea472"/>
                    </linearGradient>
                  </defs>
                </svg>
              </span>
              <span class="auth-logo-text">
                <span class="auth-logo-name">CoRoute</span>
                <span class="auth-logo-tag">Travel together, not alone</span>
              </span>
            </a>
            <span class="auth-trusted-pill">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>
              Trusted by {{ displayTravelers() }} travelers
            </span>
          </div>

          <div class="auth-art-copy">
            <h1>Travel together.<br>Share more.<br><span>Create memories.</span></h1>
            <p>Find amazing travel companions, split costs, and explore the world with like-minded people.</p>
          </div>

          <div class="auth-feat-row">
            <div class="auth-feat">
              <span class="auth-feat-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
              </span>
              <strong>Verified Hosts</strong>
              <span class="auth-feat-sub">Identity verified for your safety</span>
            </div>
            <div class="auth-feat">
              <span class="auth-feat-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2v20l3-2 3 2 3-2 3 2 3-2 1 .7V2l-1 .7-3-2-3 2-3-2-3 2-3-2z"/><line x1="8" y1="8" x2="16" y2="8"/><line x1="8" y1="12" x2="16" y2="12"/><line x1="8" y1="16" x2="12" y2="16"/></svg>
              </span>
              <strong>Transparent Costs</strong>
              <span class="auth-feat-sub">Split trip expenses clearly in-app</span>
            </div>
            <div class="auth-feat">
              <span class="auth-feat-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>
              </span>
              <strong>Trusted Community</strong>
              <span class="auth-feat-sub">Real reviews from real travelers</span>
            </div>
          </div>

          <div class="auth-stats-row">
            <div class="auth-stat">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/><circle cx="12" cy="9" r="2.5"/></svg>
              <div><strong>{{ displayTrips() }}</strong><span>Trips Hosted</span></div>
            </div>
            <div class="auth-stat">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><polygon points="12 2 15 9 22 9.5 17 14.5 18.5 22 12 18 5.5 22 7 14.5 2 9.5 9 9"/></svg>
              <div><strong>{{ displayRating() }} / 5</strong><span>Average Rating</span></div>
            </div>
            <div class="auth-stat">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>
              <div><strong>{{ displayTravelers() }}</strong><span>Travelers</span></div>
            </div>
            <div class="auth-stat">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
              <div><strong>{{ displayReviews() }}</strong><span>Reviews</span></div>
            </div>
          </div>

          <div class="auth-testi-card" *ngIf="currentTestimonial() as t">
            <span class="auth-testi-quote-mark">&ldquo;</span>
            <p class="auth-testi-quote">{{ t.quote }}</p>
            <div class="auth-testi-foot">
              <div class="auth-testi-person">
                <span class="auth-testi-avatar" *ngIf="!avatarUrlFor(t.avatarUrl)" [style.background]="avatarColorFor(t.name)">{{ avatarInitial(t.name) }}</span>
                <img class="auth-testi-avatar" *ngIf="avatarUrlFor(t.avatarUrl) as url" [src]="url" [alt]="t.name" />
                <div class="auth-testi-name">
                  <strong>{{ t.name }}</strong>
                  <span class="auth-testi-stars">{{ '★'.repeat(t.rating) }}{{ '☆'.repeat(5 - t.rating) }}</span>
                </div>
              </div>
              <div class="auth-testi-nav" *ngIf="testimonials().length > 1">
                <button type="button" class="auth-testi-arrow" (click)="stepTestimonial(-1)" aria-label="Previous testimonial">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
                </button>
                <div class="auth-testi-dots">
                  <button type="button" *ngFor="let t of testimonials(); let i = index"
                          [class.active]="i === activeTestimonial() % testimonials().length"
                          (click)="setTestimonial(i)" [attr.aria-label]="'Show testimonial ' + (i + 1)"></button>
                </div>
                <button type="button" class="auth-testi-arrow" (click)="stepTestimonial(1)" aria-label="Next testimonial">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
                </button>
              </div>
            </div>
          </div>
        </div>
        <div class="auth-panel">
          <div class="auth-panel-head">
            <h1>{{ mode === 'login' ? 'Welcome back! 👋' : 'Create your account' }}</h1>
            <p>{{ mode === 'login' ? 'Login to continue your journey' : 'Join thousands of travelers today' }}</p>
          </div>
          <div class="tabs auth-tabs">
            <button type="button" [class.active]="mode === 'login'" (click)="switchMode('login')">Login</button>
            <button type="button" [class.active]="mode === 'register'" (click)="switchMode('register')">Sign up</button>
          </div>

          <div class="auth-google-row" *ngIf="google.available">
            <div class="auth-google-host" #googleBtnHost></div>
            <p class="auth-google-status" *ngIf="googleSigningIn()"><span class="btn-spinner"></span> Signing in with Google…</p>
            <p class="error-msg" *ngIf="googleError()">{{ googleError() }}</p>
          </div>
          <div class="auth-social-row" *ngIf="!google.available">
            <button type="button" class="auth-social-btn" (click)="showSocialComingSoon('Google')">
              <svg width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.4 0 6.4 1.2 8.8 3.5l6.5-6.5C35.1 2.5 29.9.5 24 .5 14.9.5 7.1 5.7 3.3 13.3l7.6 5.9C12.6 13.6 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.6c-.5 3-2.2 5.5-4.7 7.2l7.3 5.7c4.3-4 6.8-9.8 6.8-17.4z"/><path fill="#FBBC05" d="M10.9 19.2c-.5 1.5-.8 3.1-.8 4.8s.3 3.3.8 4.8l-7.6 5.9C1.6 31.2.5 27.8.5 24s1.1-7.2 2.8-10.7l7.6 5.9z"/><path fill="#34A853" d="M24 47.5c6 0 11.1-2 14.8-5.4l-7.3-5.7c-2 1.4-4.6 2.2-7.5 2.2-6.2 0-11.4-4.1-13.2-9.7l-7.6 5.9C7.1 42.3 14.9 47.5 24 47.5z"/></svg>
              Continue with Google
            </button>
            <button type="button" class="auth-social-btn" (click)="showSocialComingSoon('Apple')">
              <svg width="16" height="16" viewBox="0 0 384 512" fill="currentColor"><path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C61.4 141.2 0 184.8 0 273.5c0 26.2 4.8 53.3 14.4 81.2 12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-57.7-90-57.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z"/></svg>
              Continue with Apple
            </button>
          </div>
          <p class="auth-social-notice" *ngIf="socialNotice()">{{ socialNotice() }}</p>
          <div class="auth-divider"><span>or</span></div>

          <!-- Login form -->
          <form class="auth-form" *ngIf="mode === 'login'; else registerTpl" #loginFrm="ngForm" (ngSubmit)="login(loginFrm)">

            <p class="error-msg" *ngIf="error">{{ error }}</p>
            <p class="success-msg" *ngIf="result">{{ result }}</p>

            <label class="input-field">
              <span>Email address</span>
              <span class="field-error" *ngIf="loginEmail.touched && loginEmail.errors?.['required']">Email is required.</span>
              <span class="field-error" *ngIf="loginEmail.touched && loginEmail.errors?.['email']">Enter a valid email address.</span>
              <div class="input-icon-wrap">
                <svg class="input-lead-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 6 12 13 2 6"/></svg>
                <input [(ngModel)]="loginForm.email" name="loginEmail" type="email" required email
                       placeholder="you@example.com" class="has-lead-icon"
                       #loginEmail="ngModel" [class.input-error]="loginEmail.invalid && loginEmail.touched" />
              </div>
            </label>

            <label class="input-field">
              <span>Password</span>
              <span class="field-error" *ngIf="loginPassword.touched && loginPassword.errors?.['required']">Password is required.</span>
              <div class="input-icon-wrap">
                <svg class="input-lead-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                <input [(ngModel)]="loginForm.password" name="loginPassword" [type]="showLoginPassword() ? 'text' : 'password'" required
                       placeholder="Enter your password" class="has-lead-icon has-trail-btn"
                       #loginPassword="ngModel" [class.input-error]="loginPassword.invalid && loginPassword.touched" />
                <button type="button" class="input-trail-btn" (click)="showLoginPassword.set(!showLoginPassword())">{{ showLoginPassword() ? 'Hide' : 'Show' }}</button>
              </div>
            </label>

            <div class="form-options">
              <label class="remember-check">
                <input type="checkbox" [ngModel]="rememberMe()" (ngModelChange)="rememberMe.set($event)" name="rememberMe" />
                Remember me
              </label>
              <a routerLink="/forgot-password">Forgot password?</a>
            </div>

            <button class="button primary full auth-submit-btn" type="submit" [disabled]="signingIn()">
              <span *ngIf="signingIn()" class="btn-spinner"></span>
              {{ signingIn() ? 'Logging in...' : 'Login' }}
              <svg *ngIf="!signingIn()" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
            </button>
            <a class="skip-link" routerLink="/">Explore without Login</a>
          </form>

          <div class="auth-benefits-box" *ngIf="mode === 'login'">
            <strong>Create an account to</strong>
            <div class="auth-benefits-grid">
              <span>✓ Join trips</span>
              <span>✓ Save your favorite trips</span>
              <span>✓ Chat with hosts</span>
              <span>✓ Host your own adventures</span>
            </div>
          </div>

          <div class="auth-trust-row">
            <div class="auth-trust-item">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
              <div><strong>Verified Hosts</strong><span>Identity checked</span></div>
            </div>
            <div class="auth-trust-item">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2v20l3-2 3 2 3-2 3 2 3-2 1 .7V2l-1 .7-3-2-3 2-3-2-3 2-3-2z"/><line x1="8" y1="8" x2="16" y2="8"/><line x1="8" y1="12" x2="16" y2="12"/><line x1="8" y1="16" x2="12" y2="16"/></svg>
              <div><strong>Transparent Costs</strong><span>Split expenses in-app</span></div>
            </div>
            <div class="auth-trust-item">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15 9 22 9.5 17 14.5 18.5 22 12 18 5.5 22 7 14.5 2 9.5 9 9"/></svg>
              <div><strong>Rated Community</strong><span>{{ displayRating() }} average rating</span></div>
            </div>
          </div>

          <div class="auth-footer-links">
            <a class="auth-footer-link" routerLink="/privacy">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
              Privacy
            </a>
            <a class="auth-footer-link" routerLink="/terms">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
              Terms
            </a>
            <a class="auth-footer-link" routerLink="/contact">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><polyline points="22 6 12 13 2 6"/></svg>
              Contact
            </a>
            <a class="auth-footer-link" routerLink="/help">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
              Help
            </a>
          </div>
          <p class="auth-footer-copy">By continuing, you agree to our <a routerLink="/terms">Terms of Service</a> and <a routerLink="/privacy">Privacy Policy</a>.</p>

          <!-- Register form -->
          <ng-template #registerTpl>
            <form class="auth-form" #regForm="ngForm" (ngSubmit)="register(regForm)">

              <p class="error-msg" *ngIf="error">{{ error }}</p>
              <p class="success-msg" *ngIf="result">{{ result }}</p>

              <label class="input-field">
                <span>Full name</span>
                <span class="field-error" *ngIf="regName.touched && regName.errors?.['required']">Name is required.</span>
                <span class="field-error" *ngIf="regName.touched && regName.errors?.['minlength']">Name must be at least 2 characters.</span>
                <input [(ngModel)]="registerForm.name" name="regName" required minlength="2" maxlength="120"
                       placeholder="e.g. Priya Sharma"
                       #regName="ngModel" [class.input-error]="regName.invalid && regName.touched" />
              </label>

              <label class="input-field">
                <span>Email</span>
                <span class="field-error" *ngIf="regEmail.touched && regEmail.errors?.['required']">Email is required.</span>
                <span class="field-error" *ngIf="regEmail.touched && regEmail.errors?.['email']">Enter a valid email address.</span>
                <input [(ngModel)]="registerForm.email" name="regEmail" type="email" required email maxlength="180"
                       placeholder="you@example.com"
                       #regEmail="ngModel" [class.input-error]="regEmail.invalid && regEmail.touched" />
              </label>

              <label class="input-field">
                <span>Phone</span>
                <span class="field-error" *ngIf="regPhone.touched && regPhone.errors?.['required']">Phone number is required.</span>
                <span class="field-error" *ngIf="regPhone.touched && regPhone.errors?.['pattern']">Enter a valid phone number (at least 10 digits).</span>
                <input [(ngModel)]="registerForm.phone" name="regPhone" required maxlength="20"
                       pattern="^[+]?[0-9][0-9 \-]{9,14}$"
                       #regPhone="ngModel" [class.input-error]="regPhone.invalid && regPhone.touched"
                       placeholder="+91 98765 43210" />
              </label>

              <label class="input-field">
                <span>City</span>
                <span class="field-error" *ngIf="regCity.touched && regCity.errors?.['required']">City is required.</span>
                <span class="field-error" *ngIf="regCity.touched && regCity.errors?.['minlength']">Enter a valid city name.</span>
                <input [(ngModel)]="registerForm.city" name="regCity" required minlength="2" maxlength="80"
                       placeholder="e.g. Bengaluru"
                       #regCity="ngModel" [class.input-error]="regCity.invalid && regCity.touched" />
              </label>

              <label class="input-field">
                <span>Role</span>
                <select [(ngModel)]="registerForm.role" name="regRole">
                  <option value="traveler">Traveler</option>
                  <option value="host">Host</option>
                  <option value="both">Both</option>
                </select>
              </label>

              <div class="field-block">
                <span class="field-label">I identify as</span>
                <p class="field-hint">Used to match you with gender-preferred trips.</p>
                <div class="gender-pills">
                  <label class="gpill" [class.gpill-active]="registerForm.gender === 'female'" (click)="registerForm.gender = 'female'">♀ Female</label>
                  <label class="gpill" [class.gpill-active]="registerForm.gender === 'male'" (click)="registerForm.gender = 'male'">♂ Male</label>
                  <label class="gpill" [class.gpill-active]="registerForm.gender === 'prefer_not_to_say'" (click)="registerForm.gender = 'prefer_not_to_say'">Prefer not to say</label>
                </div>
              </div>

              <label class="input-field">
                <span>Password</span>
                <span class="field-error" *ngIf="regPassword.touched && regPassword.errors?.['required']">Password is required.</span>
                <span class="field-error" *ngIf="regPassword.touched && regPassword.errors?.['pattern']">Password must be at least 8 characters and include a letter and a number.</span>
                <div class="input-icon-wrap">
                  <input [(ngModel)]="registerForm.password" name="regPassword" [type]="showRegPassword() ? 'text' : 'password'"
                         required maxlength="72" pattern="(?=.*[A-Za-z])(?=.*\\d).{8,}" placeholder="Minimum 8 characters, with a letter and a number"
                         class="has-trail-btn"
                         #regPassword="ngModel" [class.input-error]="regPassword.invalid && regPassword.touched" />
                  <button type="button" class="input-trail-btn" (click)="showRegPassword.set(!showRegPassword())">{{ showRegPassword() ? 'Hide' : 'Show' }}</button>
                </div>
                <span class="field-hint" *ngIf="!regPassword.invalid || !regPassword.touched">Use 8+ characters with at least one letter and one number.</span>
              </label>

              <button class="button primary full" type="submit" [disabled]="registering()">
                <span *ngIf="registering()" class="btn-spinner"></span>
                {{ registering() ? 'Creating account...' : 'Sign up' }}
              </button>
              <p class="auth-switch-copy">Already have an account? <button type="button" (click)="switchMode('login')">Login</button></p>
            </form>
          </ng-template>

        </div>
      </section>
    </ng-template>
  `,
  styles: [`
    .section { padding:24px 0 50px; }
    .eyebrow { display:inline-block; margin-bottom:14px; padding:8px 12px; color:#0b5f4b; background:#e8faf4; border-radius:999px; font-size:12px; font-weight:800; }
    h1 { margin:0 0 12px; font-family:var(--font-display); font-size:clamp(34px,5vw,58px); line-height:1.02; }
    p { margin:0; color:var(--body); line-height:1.6; }
    /* Auth grid */
    .auth-grid { display:grid; grid-template-columns:minmax(320px,1fr) 420px; gap:30px; align-items:start; }
    .auth-card { padding:24px; border:1px solid var(--line); border-radius:28px; background:#fff; box-shadow:0 14px 34px rgba(20,69,128,.06); }
    .auth-screen {
      position: relative;
      min-height: 100vh;
      display: grid;
      grid-template-columns: minmax(420px, 1.05fr) minmax(360px, 0.95fr);
      background: #0b2f22;
      overflow: hidden;
    }
    .auth-mobile-intro {
      display: none;
    }
    .auth-hero-layer {
      position: absolute;
      inset: 0;
      z-index: 0;
      background-size: cover;
      background-position: center;
      opacity: 0;
      transition: opacity 1600ms ease;
    }
    .auth-hero-layer.active {
      opacity: 1;
    }
    .auth-screen::after {
      content: '';
      position: absolute;
      inset: 0;
      z-index: 1;
      background:
        linear-gradient(90deg, rgba(4,14,10,.62) 0%, rgba(4,14,10,.34) 45%, rgba(4,14,10,.16) 70%, rgba(4,14,10,.28) 100%),
        linear-gradient(180deg, rgba(4,13,10,.1) 0%, rgba(4,13,10,.06) 35%, rgba(4,13,10,.32) 68%, rgba(4,13,10,.58) 100%);
      pointer-events: none;
    }
    .auth-desktop-art {
      position: relative;
      z-index: 2;
      min-height: 100vh;
      padding: 48px 64px;
      display: flex;
      flex-direction: column;
      justify-content: flex-start;
      gap: clamp(16px, 3vh, 32px);
      overflow-y: auto;
      overflow-x: hidden;
      color: #fff;
    }
    .auth-logo,
    .auth-art-copy {
      position: relative;
      z-index: 2;
      margin-top: 28px;
    }
    .auth-art-topbar {
      position: relative; z-index: 2;
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
    }
    .auth-logo {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      text-decoration: none;
    }
    .auth-trusted-pill {
      display: inline-flex; align-items: center; gap: 7px;
      padding: 8px 14px; border-radius: 999px;
      background: rgba(10,20,15,.4); border: 1px solid rgba(255,255,255,.25);
      color: #fff; font-size: 12.5px; font-weight: 700; white-space: nowrap;
      backdrop-filter: blur(4px);
    }
    .auth-logo-mark {
      width: 38px;
      height: 38px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      background: linear-gradient(135deg, #1269f3, #0ea472);
      box-shadow: 0 6px 18px rgba(18,105,243,.28);
    }
    .auth-logo-text { display: flex; flex-direction: column; gap: 1px; }
    .auth-logo-name {
      font-size: 22px; font-weight: 900; color: #fff;
      font-family: var(--font-display); line-height: 1; letter-spacing: -.4px;
      text-shadow: 0 1px 8px rgba(0,0,0,.35);
    }
    .auth-logo-tag {
      font-size: 11.5px; font-weight: 600; color: rgba(255,255,255,.82);
      line-height: 1; white-space: nowrap; text-shadow: 0 1px 6px rgba(0,0,0,.4);
    }
    .auth-art-copy h1 {
      max-width: 470px;
      margin: 0 0 14px;
      font-size: 46px;
      font-weight: 800;
      line-height: 1.16;
      letter-spacing: 0;
      color: #fff;
      text-shadow: 0 2px 16px rgba(0,0,0,.35);
    }
    .auth-art-copy h1 span {
      color: #22c55e;
    }
    .auth-art-copy p {
      max-width: 380px;
      color: rgba(255,255,255,.86);
      font-size: 17px;
      line-height: 1.6;
      text-shadow: 0 1px 10px rgba(0,0,0,.35);
    }
    /* Feature icon row */
    .auth-feat-row {
      position: relative; z-index: 2;
      margin-top: 44px;
      display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px;
    }
    .auth-feat { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 4px; }
    .auth-feat > .auth-feat-icon {
      width: 48px; height: 48px; border-radius: 50%; flex-shrink: 0;
      display: flex; align-items: center; justify-content: center;
      background: radial-gradient(circle at 50% 40%, rgba(74,222,128,.18), rgba(10,20,15,.55) 70%);
      border: 1px solid rgba(74,222,128,.35);
      color: #4ade80;
      backdrop-filter: blur(4px);
      margin-bottom: 8px;
    }
    .auth-feat-icon svg { width: 21px; height: 21px; }
    .auth-feat strong { font-size: 14px; font-weight: 800; color: #fff; text-shadow: 0 1px 6px rgba(0,0,0,.4); }
    .auth-feat-sub { font-size: 12.5px; color: rgba(255,255,255,.88); line-height: 1.4; text-shadow: 0 1px 6px rgba(0,0,0,.4); }

    /* Real stats row */
    .auth-stats-row {
      position: relative; z-index: 2;
      display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px;
      padding: 16px 18px;
      border-radius: 14px;
      background: rgba(10,20,15,.4);
      border: 1px solid rgba(255,255,255,.16);
      backdrop-filter: blur(6px);
    }
    .auth-stat { display: flex; align-items: center; gap: 7px; text-align: left; color: #6ee7b7; }
    .auth-stat svg { flex-shrink: 0; }
    .auth-stat strong { display: block; font-size: 18px; font-weight: 900; color: #fff; font-variant-numeric: tabular-nums; line-height: 1.15; text-shadow: 0 1px 6px rgba(0,0,0,.4); }
    .auth-stat span { font-size: 11.5px; color: rgba(255,255,255,.78); font-weight: 600; }

    /* Testimonial card */
    .auth-testi-card {
      position: relative; z-index: 2;
      padding: 20px 22px;
      border-radius: 16px;
      background: #fff;
      box-shadow: 0 20px 45px rgba(0,0,0,.28);
    }
    .auth-testi-quote-mark { font-size: 30px; line-height: 1; color: #22c55e; font-family: Georgia, serif; }
    .auth-testi-quote { margin: 4px 0 16px; font-size: 14.5px; font-weight: 600; line-height: 1.6; color: #1f2937; }
    .auth-testi-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .auth-testi-person { display: flex; align-items: center; gap: 10px; min-width: 0; }
    .auth-testi-avatar {
      width: 36px; height: 36px; border-radius: 50%; flex-shrink: 0; object-fit: cover;
      display: flex; align-items: center; justify-content: center;
      color: #fff; font-size: 14px; font-weight: 800;
    }
    .auth-testi-name { display: flex; flex-direction: column; gap: 2px; }
    .auth-testi-name strong { font-size: 14px; font-weight: 800; color: #0b1220; }
    .auth-testi-stars { font-size: 12px; color: #f59e0b; letter-spacing: 1px; }
    .auth-testi-nav {
      display: flex; align-items: center; gap: 10px; flex-shrink: 0;
    }
    .auth-testi-dots {
      display: flex; gap: 7px;
    }
    .auth-testi-dots button {
      width: 7px; height: 7px; border-radius: 50%; border: none; padding: 0;
      background: #d1d5db; cursor: pointer; transition: background .15s, width .15s;
    }
    .auth-testi-dots button.active { background: #111827; width: 20px; border-radius: 4px; }
    .auth-testi-arrow {
      width: 28px; height: 28px; border-radius: 50%; flex-shrink: 0;
      display: flex; align-items: center; justify-content: center;
      background: #fff; border: 1px solid #e2e8f0;
      color: #334155; cursor: pointer; transition: background .15s;
    }
    .auth-testi-arrow:hover { background: #f1f5f9; }
    .auth-panel {
      position: relative;
      z-index: 2;
      margin: 28px 28px 28px 0;
      border-radius: 24px;
      padding: 56px min(6vw, 84px);
      display: flex;
      flex-direction: column;
      justify-content: center;
      background: #fff;
      box-shadow: 0 30px 70px rgba(0,0,0,.35);
    }
    .auth-panel-head {
      margin-bottom: 26px;
      text-align: center;
    }
    .auth-panel-head h1 {
      margin: 0 0 8px;
      color: #0b1220;
      font-size: 28px;
      line-height: 1.2;
      letter-spacing: 0;
    }
    .auth-panel-head p {
      color: #687286;
      font-size: 14px;
      line-height: 1.5;
    }
    .tabs { display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:18px; }
    .tabs button { min-height:46px; border-radius:14px; background:#f3f7fc; color:var(--body); font-weight:800; }
    .tabs button.active { color:#fff; background:var(--blue); }
    .auth-tabs {
      gap: 0;
      border-bottom: 1px solid #edf0f4;
      margin-bottom: 26px;
    }
    .auth-tabs button {
      min-height: 46px;
      border: 0;
      border-radius: 0;
      background: transparent;
      color: #0d1728;
      position: relative;
      cursor: pointer;
    }
    .auth-tabs button.active {
      color: #087747;
      background: transparent;
    }
    .auth-tabs button.active::after {
      content: '';
      position: absolute;
      left: 18%;
      right: 18%;
      bottom: -1px;
      height: 3px;
      border-radius: 999px;
      background: #087747;
    }
    .auth-form {
      gap: 16px;
    }
    .input-field > span:first-child {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
    }
    .auth-form input,
    .auth-form select {
      height: 52px;
      border-radius: 8px;
      border-color: #dfe6ef;
      color: #111827;
    }
    .auth-form input::placeholder {
      color: #9aa4b2;
    }
    .form-options {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-top: -4px;
      font-size: 13px;
    }
    .form-options a,
    .auth-switch-copy button {
      color: #087747;
      text-decoration: none;
      font-weight: 800;
    }
    .form-options a:hover,
    .auth-switch-copy button:hover {
      text-decoration: underline;
    }
    .auth-panel .button.primary,
    .auth-form .button.primary {
      min-height: 52px;
      border-radius: 8px;
      background: #087747;
      box-shadow: 0 12px 28px rgba(8, 119, 71, .2);
    }
    .auth-submit-btn { display: flex; align-items: center; justify-content: center; gap: 8px; }
    .skip-link {
      min-height: 48px;
      border: 1px solid #b7c6d8;
      border-radius: 8px;
      display: grid;
      place-items: center;
      color: #087747;
      text-decoration: none;
      font-size: 14px;
      font-weight: 900;
    }
    .auth-switch-copy {
      margin: 2px 0 0;
      text-align: center;
      color: #687286;
      font-size: 13px;
    }
    .auth-switch-copy button {
      border: 0;
      background: transparent;
      cursor: pointer;
    }

    /* Social login */
    .auth-social-row { display: flex; gap: 10px; margin-bottom: 14px; }
    .auth-google-row { margin-bottom: 14px; }
    .auth-google-host { display: flex; justify-content: center; min-height: 44px; }
    .auth-google-status { display: flex; align-items: center; justify-content: center; gap: 8px; margin: 10px 0 0; color: #5b6676; font-size: 13px; }
    .auth-google-status .btn-spinner { border-color: #c8d3e0; border-top-color: #1269f3; }
    .auth-google-row .error-msg { margin: 10px 0 0; text-align: center; }
    .auth-social-btn {
      flex: 1; display: flex; align-items: center; justify-content: center; gap: 10px;
      min-height: 48px; border: 1px solid #dfe6ef; border-radius: 8px;
      background: #fff; color: #1c2430; font-size: 14px; font-weight: 700;
      cursor: pointer; transition: background .15s, border-color .15s;
    }
    .auth-social-btn:hover { background: #f8faf9; border-color: #c8d3e0; }
    .auth-social-notice { margin: 0 0 10px; padding: 10px 12px; border-radius: 8px; background: #fff8e6; color: #7a5800; font-size: 12.5px; line-height: 1.4; }
    .auth-divider { position: relative; display: flex; align-items: center; margin: 4px 0 18px; }
    .auth-divider::before, .auth-divider::after { content: ''; flex: 1; height: 1px; background: #e8edf3; }
    .auth-divider span { padding: 0 12px; color: #9aa4b2; font-size: 12.5px; font-weight: 600; }

    /* Inputs with leading icon / trailing show-password button */
    .input-icon-wrap { position: relative; display: flex; align-items: center; }
    .input-lead-icon { position: absolute; left: 15px; color: #98a2b0; pointer-events: none; }
    .auth-form input.has-lead-icon { padding-left: 42px; }
    .auth-form input.has-trail-btn { padding-right: 56px; }
    .input-trail-btn {
      position: absolute; right: 14px; border: none; background: none;
      color: #087747; font-size: 13px; font-weight: 800; cursor: pointer; padding: 4px;
    }

    /* Remember me */
    .remember-check { display: flex; align-items: center; gap: 7px; font-size: 13px; font-weight: 600; color: #45505f; cursor: pointer; }
    .remember-check input { width: auto; height: auto; accent-color: #087747; cursor: pointer; }

    /* Create-an-account benefits box (desktop, shown under the login form) */
    .auth-benefits-box {
      margin-top: 18px; padding: 16px 18px; border-radius: 12px;
      background: #eefaf3; border: 1px solid #cdeadb;
    }
    .auth-benefits-box strong { display: block; margin-bottom: 10px; color: #0b5f4b; font-size: 13.5px; font-weight: 800; }
    .auth-benefits-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 12px; }
    .auth-benefits-grid span { font-size: 13px; color: #1c4a3a; font-weight: 600; }

    /* Trust badges row */
    .auth-trust-row { display: flex; gap: 14px; margin-top: 22px; padding-top: 18px; border-top: 1px solid #edf0f4; }
    .auth-trust-item { flex: 1; display: flex; align-items: flex-start; gap: 8px; }
    .auth-trust-item svg { flex-shrink: 0; margin-top: 2px; color: #087747; }
    .auth-trust-item strong { display: block; font-size: 12px; font-weight: 800; color: #1c2430; line-height: 1.3; }
    .auth-trust-item span { font-size: 11px; color: #8a94a3; line-height: 1.3; }

    .auth-footer-links { display: flex; justify-content: center; gap: 22px; margin-top: 20px; }
    .auth-footer-link {
      display: flex; flex-direction: column; align-items: center; gap: 4px;
      color: #8a94a3; font-size: 11px; font-weight: 600; text-decoration: none; cursor: default;
    }
    a.auth-footer-link { color: #45505f; cursor: pointer; }
    a.auth-footer-link:hover { color: #087747; }
    .auth-footer-copy { margin-top: 10px; text-align: center; font-size: 11.5px; color: #9aa4b2; line-height: 1.5; }
    .auth-footer-copy a { color: #45505f; text-decoration: underline; }

    .benefit-card,
    .auth-mobile-copy,
    .auth-illustration,
    .auth-mobile-settings {
      display: none;
    }
    /* Profile grid */
    .page-grid { display:grid; grid-template-columns:minmax(320px,1fr) 480px; gap:30px; align-items:start; }
    .profile-card { padding:24px; border:1px solid var(--line); border-radius:28px; background:#fff; box-shadow:0 14px 34px rgba(20,69,128,.06); display:grid; gap:16px; }
    .meta-row { display:flex; align-items:center; gap:14px; padding:16px; border-radius:18px; background:var(--soft); }
    .avatar { width:52px; height:52px; border-radius:50%; background:#1269f3; color:#fff; font-size:22px; font-weight:800; display:flex; align-items:center; justify-content:center; flex-shrink:0; text-transform:uppercase; }
    .meta-row > div:nth-child(2) { flex:1; }
    .meta-row strong { display:block; font-size:16px; margin-bottom:6px; }
    .role-chip, .verified-chip { display:inline-block; padding:3px 10px; border-radius:999px; font-size:11px; font-weight:800; margin-right:6px; }
    .role-chip { background:#e8f0ff; color:#1269f3; text-transform:capitalize; }
    .verified-chip { background:#e8faf4; color:#0b5f4b; }
    .rating-box { text-align:center; padding:10px 16px; border-radius:14px; background:#fff; border:1px solid var(--line); }
    .rating-box strong { display:block; font-size:20px; color:#1269f3; }
    .rating-box span { font-size:11px; color:var(--body); font-weight:700; }
    /* Shared form styles */
    form { display:grid; gap:14px; }
    label { display:grid; gap:6px; }
    label span { color:var(--body); font-size:12px; font-weight:800; }
    input, select, textarea { width:100%; padding:12px 14px; border:1px solid var(--line); border-radius:14px; background:#fff; font-size:14px; font-family:inherit; transition:border-color .15s; }
    input { height:48px; }
    input:focus, select:focus, textarea:focus { outline:none; border-color:var(--blue); }
    input.input-error { border-color:#b24331; }
    input:disabled { background:var(--soft); color:var(--body); cursor:not-allowed; }
    .field-error { font-size:12px; color:#b24331; font-weight:600; margin-top:-2px; }
    .full { width:100%; }
    .divider { border:none; border-top:1px solid var(--line); margin:0; }
    .success-msg { margin:0; padding:12px; border-radius:14px; background:#e8faf4; color:#0b5f4b; font-size:14px; }
    .error-msg { margin:0; padding:12px; border-radius:14px; background:#fff0ee; color:#b24331; font-size:14px; }
    .upgrade-banner { margin-bottom:24px; padding:16px 20px; border-radius:16px; background:#fff8e6; border:1.5px solid #f5c842; color:#7a5800; font-size:14px; line-height:1.5; }
    .upgrade-banner strong { display:block; margin-bottom:4px; font-size:15px; color:#5a4000; }
    /* Illustration */
    .left-illustration { margin-top:32px; }
    .ill-svg { width:100%; height:auto; border-radius:22px; box-shadow:0 8px 28px rgba(18,105,243,.10); }
    .ill-copy { margin-top:22px; }
    .ill-heading { margin:0 0 10px; font-family:var(--font-display); font-size:clamp(22px,2.4vw,30px); line-height:1.15; color:var(--ink); font-weight:900; }
    .ill-sub { margin:0; font-size:14px; color:var(--body); line-height:1.65; max-width:340px; }
    /* Button spinner */
    @keyframes spin { to { transform:rotate(360deg); } }
    .btn-spinner { display:inline-block; width:14px; height:14px; border:2px solid rgba(255,255,255,.35); border-top-color:#fff; border-radius:50%; animation:spin .6s linear infinite; vertical-align:middle; margin-right:6px; }
    button:disabled { opacity:.65; cursor:not-allowed; }
    .forgot-link { margin:4px 0 0; text-align:center; font-size:13px; color:var(--body); }
    .forgot-link a { color:var(--blue); text-decoration:none; font-weight:700; }
    .forgot-link a:hover { text-decoration:underline; }
    .field-block { display:grid; gap:6px; }
    .phone-verify-row { display:flex; align-items:center; gap:8px; }
    .phone-verify-row input { flex:1; }
    .phone-verified-badge { display:inline-flex; align-items:center; gap:4px; padding:4px 10px; border-radius:999px; font-size:11px; font-weight:800; background:#e8faf4; color:#0b5f4b; white-space:nowrap; }
    .otp-row { display:flex; align-items:center; gap:8px; margin-top:8px; }
    .otp-row input { flex:1; }
    .otp-error { margin:6px 0 0; font-size:12px; color:#b24331; }
    .field-label { color:var(--body); font-size:12px; font-weight:800; }
    .field-hint { margin:0; font-size:12px; color:#8a96a8; line-height:1.4; }
    .gender-pills { display:flex; gap:8px; flex-wrap:wrap; }
    .gpill { display:flex; align-items:center; gap:6px; padding:10px 16px; border:2px solid var(--line); border-radius:999px; font-size:13px; font-weight:700; color:var(--body); cursor:pointer; transition:border-color .15s, background .15s; }
    .gpill input[type=radio] { display:none; }
    .gpill-active { border-color:var(--blue); background:#f0f5ff; color:var(--blue); }
    .gpill-locked { opacity:.7; cursor:not-allowed; pointer-events:none; }
    .gender-locked-hint { color:#8a7200; display:flex; align-items:center; gap:5px; }
    .profile-header-top { display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:14px; }
    .profile-header-top .eyebrow { margin-bottom:0; }
    .signout-mobile { display:none; }
    @media (max-width:760px) {
      .auth-screen {
        min-height: calc(100vh - 72px);
        display: block;
        padding: 14px 20px 92px;
        background: linear-gradient(180deg, #ffffff 0%, #f7fbff 100%);
        overflow: visible;
      }
      .auth-screen::after {
        display: none;
      }
      .auth-screen > .auth-hero-layer {
        display: none;
      }
      .auth-desktop-art {
        display: none;
      }
      .auth-mobile-intro {
        display: block;
        position: relative;
      }
      .auth-mobile-settings {
        width: 38px;
        height: 38px;
        border-radius: 50%;
        display: grid;
        place-items: center;
        position: absolute;
        top: 0;
        right: 0;
        color: #0b1220;
        text-decoration: none;
        background: rgba(255,255,255,.84);
        border: 1px solid #e8edf4;
      }
      .auth-mobile-settings svg {
        width: 20px;
        height: 20px;
      }
      .auth-illustration {
        display: block;
        position: relative;
        width: min(230px, 70vw);
        aspect-ratio: 1.9;
        margin: 8px auto 14px;
        border-radius: 24px;
        overflow: hidden;
        box-shadow: 0 18px 34px rgba(24, 78, 120, .12);
      }
      .auth-illustration::after {
        content: '';
        position: absolute;
        inset: 0;
        z-index: 1;
        background: linear-gradient(180deg, rgba(255,255,255,0) 0 44%, rgba(5, 45, 28, .05) 45%);
        pointer-events: none;
      }
      .auth-mobile-copy {
        display: block;
        max-width: 310px;
        margin: 0 auto 14px;
        text-align: center;
      }
      .auth-mobile-copy h1 {
        margin: 0 0 8px;
        color: #0b1220;
        font-size: 22px;
        line-height: 1.2;
        letter-spacing: 0;
      }
      .auth-mobile-copy p {
        color: #0f1830;
        font-size: 14px;
        line-height: 1.45;
      }
      .auth-mobile-copy p + p {
        display: none;
      }
      .benefit-card {
        display: block;
        margin: 0 0 12px;
        padding: 14px 16px;
        border: 1px solid #dce4ef;
        border-radius: 14px;
        background: rgba(255,255,255,.92);
        box-shadow: 0 12px 26px rgba(15, 43, 74, .05);
      }
      .benefit-card h2 {
        margin: 0 0 10px;
        color: #10182e;
        font-size: 16px;
        letter-spacing: 0;
      }
      .benefit-list {
        display: grid;
        gap: 10px;
      }
      .benefit-item {
        display: grid;
        grid-template-columns: 42px 1fr;
        align-items: center;
        gap: 12px;
      }
      .benefit-icon {
        width: 38px;
        height: 38px;
        border-radius: 50%;
        display: grid;
        place-items: center;
        position: relative;
      }
      .benefit-icon::before,
      .benefit-icon::after {
        content: '';
        position: absolute;
        border-radius: 999px;
      }
      .benefit-icon::before {
        width: 16px;
        height: 16px;
        border: 2px solid currentColor;
        top: 9px;
        left: 10px;
      }
      .benefit-icon::after {
        width: 18px;
        height: 8px;
        border: 2px solid currentColor;
        border-top: 0;
        bottom: 8px;
        left: 9px;
      }
      .benefit-icon.teal { color: #008b82; background: #e8faf6; }
      .benefit-icon.orange { color: #e8741d; background: #fff1e6; }
      .benefit-icon.pink { color: #db4074; background: #ffeaf2; }
      .benefit-icon.blue { color: #2267f2; background: #eaf1ff; }
      .benefit-item strong {
        display: block;
        color: #10182e;
        font-size: 14px;
        line-height: 1.25;
      }
      .benefit-item small {
        display: block;
        margin-top: 3px;
        color: #4b5870;
        font-size: 12px;
        line-height: 1.35;
      }
      .auth-panel {
        min-height: auto;
        margin: 0;
        padding: 18px 0 0;
        border-radius: 0;
        box-shadow: none;
        background: transparent;
      }
      .auth-panel-head {
        display: none;
      }
      .auth-tabs {
        margin-bottom: 16px;
      }
      .auth-tabs button {
        min-height: 42px;
      }
      .auth-form {
        gap: 12px;
      }
      .auth-form input,
      .auth-form select {
        height: 48px;
      }
      .auth-form .field-block {
        display: none;
      }
      .auth-form .button.primary,
      .skip-link {
        min-height: 46px;
      }
      .auth-social-btn { font-size: 13px; gap: 8px; }
      .auth-trust-row { flex-wrap: wrap; gap: 14px 10px; }
      .auth-trust-item { flex: 1 1 calc(50% - 10px); }
      .auth-benefits-grid { grid-template-columns: 1fr; }
    }
    @media (max-width:980px) {
      .auth-grid, .page-grid { grid-template-columns:1fr; }
      .left-illustration { display:none; }
      .signout-mobile { display:inline-flex; align-items:center; gap:7px; padding:9px 16px; border:1.5px solid #e5393520; border-radius:12px; background:#fff8f8; color:#c0392b; font-size:13px; font-weight:700; cursor:pointer; white-space:nowrap; flex-shrink:0; }
      .signout-mobile svg { width:16px; height:16px; }
      .signout-mobile:hover { background:#feeaea; border-color:#e5393560; }
    }
  `]
})
export class AuthPageComponent implements OnDestroy {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly google = inject(GoogleAuthService);

  readonly googleSigningIn = signal(false);
  readonly googleError = signal('');

  // The button host lives inside the signed-out template, so it appears/disappears with auth state.
  @ViewChild('googleBtnHost') set googleBtnHost(ref: ElementRef<HTMLElement> | undefined) {
    if (!ref) return;
    this.google.renderButton(ref.nativeElement, (idToken) => this.signInWithGoogle(idToken))
      .catch(() => this.googleError.set('Google sign-in could not load. Please continue with email.'));
  }

  mode: 'login' | 'register' = 'login';
  result = '';
  error = '';
  loginForm = { email: '', password: '' };
  registerForm = { name: '', email: '', phone: '', city: '', role: 'traveler', password: '', gender: '' };

  readonly rememberMe = signal(true);
  readonly showLoginPassword = signal(false);
  readonly showRegPassword = signal(false);
  readonly socialNotice = signal('');

  readonly landing = signal<LandingData | null>(null);
  readonly activeTestimonial = signal(0);
  private carouselHandle?: ReturnType<typeof setInterval>;

  readonly heroPhotos = HERO_PHOTOS;
  readonly heroIndex = signal(0);
  private heroHandle?: ReturnType<typeof setInterval>;

  heroUrl(id: string, width: number): string {
    return `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=85`;
  }

  readonly displayTrips = computed(() => {
    const v = this.landing()?.stats?.totalTrips ?? 0;
    return v > 0 ? `${v}+` : '80+';
  });

  readonly displayRating = computed(() => {
    const r = this.landing()?.stats?.avgRating;
    if (r == null) return '4.8';
    const n = typeof r === 'string' ? parseFloat(r) : r;
    return isNaN(n) ? '4.8' : n.toFixed(1);
  });

  readonly displayReviews = computed(() => {
    const n = this.landing()?.stats?.totalReviews ?? 0;
    if (n === 0) return '650+';
    if (n >= 1000) return `${Math.floor(n / 1000)}K+`;
    return `${n}+`;
  });

  readonly displayTravelers = computed(() => {
    const v = this.landing()?.stats?.totalUsers ?? 0;
    if (v === 0) return '1,200+';
    if (v >= 1000) return `${(v / 1000).toFixed(1).replace(/\.0$/, '')}K+`;
    return `${v}+`;
  });

  readonly testimonials = computed(() => {
    const real = this.landing()?.reviews ?? [];
    if (real.length > 0) {
      return real.map(r => ({ name: r.reviewerName, destination: r.destination, quote: r.comment, rating: r.rating, avatarUrl: r.reviewerAvatarUrl }));
    }
    return FALLBACK_TESTIMONIALS;
  });

  readonly currentTestimonial = computed(() => {
    const list = this.testimonials();
    return list[this.activeTestimonial() % list.length] ?? null;
  });

  avatarInitial(name: string): string {
    return name.trim().charAt(0).toUpperCase();
  }

  avatarColorFor(name: string): string {
    return AVATAR_COLORS[name.charCodeAt(0) % AVATAR_COLORS.length];
  }

  avatarUrlFor(url?: string | null): string | null {
    return url ? `${mediaBaseUrl}${url}` : null;
  }

  setTestimonial(i: number): void {
    this.activeTestimonial.set(i);
    this.restartCarousel();
  }

  stepTestimonial(delta: number): void {
    const len = this.testimonials().length;
    if (len === 0) return;
    this.activeTestimonial.update(i => (i + delta + len) % len);
    this.restartCarousel();
  }

  private restartCarousel(): void {
    if (this.carouselHandle) clearInterval(this.carouselHandle);
    this.carouselHandle = setInterval(() => {
      const len = this.testimonials().length;
      if (len > 0) this.activeTestimonial.update(i => (i + 1) % len);
    }, 6000);
  }

  showSocialComingSoon(provider: string): void {
    this.socialNotice.set(`${provider} sign-in is coming soon — please continue with email below for now.`);
    setTimeout(() => this.socialNotice.set(''), 4000);
  }

  readonly genderLocked = computed(() => !!this.auth.user()?.gender);
  readonly saving = signal(false);
  readonly saveResult = signal('');
  readonly saveError = signal('');
  readonly signingIn = signal(false);
  readonly registering = signal(false);
  readonly showUpgradeBanner = signal(false);
  readonly otpStep = signal(false);
  readonly sendingOtp = signal(false);
  readonly verifyingOtp = signal(false);
  readonly otpError = signal('');
  otpCode = '';
  phoneInput = this.auth.user()?.phone ?? '';

  form = {
    name: this.auth.user()?.name ?? '',
    city: this.auth.user()?.city ?? '',
    bio: this.auth.user()?.bio ?? '',
    role: this.auth.user()?.role ?? 'traveler',
    gender: this.auth.user()?.gender ?? '',
    vehicleInfo: this.auth.user()?.vehicleInfo ?? ''
  };
  languagesInput = (this.auth.user()?.languages ?? []).join(', ');
  interestsInput = (this.auth.user()?.interests ?? []).join(', ');

  isPhoneVerified(): boolean {
    return !!this.auth.user()?.phoneVerified && this.phoneInput === this.auth.user()?.phone;
  }

  onPhoneInputChange(): void {
    // Editing away from the verified number should re-show the Verify button/hint immediately
    this.otpError.set('');
  }

  constructor() {
    if (this.route.snapshot.queryParamMap.get('upgrade') === 'host') {
      this.showUpgradeBanner.set(true);
    }
    if (!this.auth.isAuthenticated()) {
      this.api.getLanding().subscribe(data => this.landing.set(data));
      this.restartCarousel();
      this.heroHandle = setInterval(() => {
        this.heroIndex.update(i => (i + 1) % this.heroPhotos.length);
      }, 6000);
    }
  }

  ngOnDestroy(): void {
    if (this.carouselHandle) clearInterval(this.carouselHandle);
    if (this.heroHandle) clearInterval(this.heroHandle);
  }

  sendOtp(): void {
    this.otpError.set('');
    const digits = this.phoneInput.replace(/\D/g, '').slice(-10);
    if (digits.length !== 10) {
      this.otpError.set('Enter a valid 10-digit phone number.');
      return;
    }
    this.sendingOtp.set(true);
    this.api.sendPhoneOtp(this.phoneInput).subscribe({
      next: () => {
        this.sendingOtp.set(false);
        this.otpStep.set(true);
      },
      error: (err) => {
        this.sendingOtp.set(false);
        this.otpError.set(err?.error?.message || 'Failed to send OTP. Please try again.');
      }
    });
  }

  submitOtp(): void {
    this.otpError.set('');
    this.verifyingOtp.set(true);
    this.api.verifyPhoneOtp(this.otpCode).subscribe({
      next: (user) => {
        this.verifyingOtp.set(false);
        this.otpStep.set(false);
        this.otpCode = '';
        this.auth.updateUser(user);
        this.phoneInput = user.phone ?? this.phoneInput;
      },
      error: (err) => {
        this.verifyingOtp.set(false);
        this.otpError.set(err?.error?.message || 'Incorrect code. Please try again.');
      }
    });
  }

  switchMode(mode: 'login' | 'register'): void {
    this.mode = mode;
    this.result = '';
    this.error = '';
  }

  saveProfile(): void {
    const previousRole = this.auth.user()?.role;
    const isDowngrade = (previousRole === 'host' || previousRole === 'both') && this.form.role === 'traveler';

    this.saving.set(true);
    this.saveResult.set('');
    this.saveError.set('');

    const preCheck$ = isDowngrade
      ? this.api.getMyHostedTrips()
      : of([] as any[]);

    preCheck$.pipe(
      switchMap((trips: any[]) => {
        const active = trips.filter((t: any) => t.status === 'open' || t.status === 'in_progress');
        if (active.length > 0) {
          const names = active.map((t: any) => `"${t.title}"`).join(', ');
          throw new Error(`You have ${active.length} active trip${active.length > 1 ? 's' : ''} as a host (${names}). Cancel or complete them before switching to Traveler role.`);
        }
        const payload = {
          ...this.form,
          languages: this.languagesInput.split(',').map((s) => s.trim()).filter(Boolean),
          interests: this.interestsInput.split(',').map((s) => s.trim()).filter(Boolean)
        };
        return this.api.updateProfile(payload);
      })
    ).subscribe({
      next: (user) => {
        this.auth.updateUser(user);
        this.form.role = user.role;
        this.saving.set(false);
        this.showUpgradeBanner.set(false);
        const upgradedToHost = previousRole === 'traveler' && (user.role === 'host' || user.role === 'both');
        this.saveResult.set(upgradedToHost
          ? 'Role updated! You can now host trips — use "Host a trip" in the nav.'
          : 'Profile updated successfully.');
      },
      error: (err) => {
        this.saving.set(false);
        this.saveError.set(err?.message || 'Failed to save changes. Please try again.');
      }
    });
  }

  login(form: NgForm): void {
    form.form.markAllAsTouched();
    if (form.invalid) return;
    this.error = '';
    this.result = '';
    this.signingIn.set(true);
    this.auth.login(this.loginForm, this.rememberMe()).subscribe({
      next: (response) => {
        this.signingIn.set(false);
        this.result = `Signed in as ${response.user.name}.`;
        this.router.navigate(['/discover']);
      },
      error: (err) => {
        this.signingIn.set(false);
        this.error = err?.error?.message || 'Unable to sign in. Check your email and password.';
      }
    });
  }

  register(form: NgForm): void {
    form.form.markAllAsTouched();
    if (form.invalid) return;

    this.error = '';
    this.result = '';
    this.registering.set(true);
    this.auth.register(this.registerForm).subscribe({
      next: (response) => {
        this.registering.set(false);
        this.result = `Welcome, ${response.user.name}! Your profile has been created successfully.`;
        setTimeout(() => this.router.navigate(['/discover']), 1800);
      },
      error: (err) => {
        this.registering.set(false);
        this.error = err?.error?.message || 'Unable to create profile. Please try again.';
      }
    });
  }

  signInWithGoogle(idToken: string): void {
    this.googleError.set('');
    this.googleSigningIn.set(true);
    this.auth.loginWithGoogle(idToken).subscribe({
      next: (response) => {
        this.googleSigningIn.set(false);
        this.router.navigate([response.needsProfile ? '/complete-profile' : '/discover']);
      },
      error: (err) => {
        this.googleSigningIn.set(false);
        this.googleError.set(err?.error?.message || 'Google sign-in failed. Please try again.');
      }
    });
  }

  logout(): void {
    this.auth.logout().subscribe({ error: () => this.auth.clearSession() });
    this.router.navigate(['/']);
  }

}
