import { CommonModule } from '@angular/common';
import { Component, inject, signal, computed } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { switchMap } from 'rxjs/operators';
import { of } from 'rxjs';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';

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
          <div class="auth-illustration" aria-hidden="true"></div>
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
        <div class="auth-desktop-art">
          <a class="auth-logo" routerLink="/"><span class="auth-logo-mark">CR</span><span>CoRoute</span></a>
          <div class="auth-art-copy">
            <h1>Travel together.<br>Make memories.<br><span>Save more.</span></h1>
            <p>Join a community of travelers exploring the world together.</p>
          </div>
          <div class="auth-art-badges"><span>Verified Hosts</span><span>Secure Payments</span><span>Community Driven</span></div>
        </div>
        <div class="auth-panel">
          <div class="auth-panel-head">
            <h1>{{ mode === 'login' ? 'Welcome back!' : 'Create your account' }}</h1>
            <p>{{ mode === 'login' ? 'Login to continue your journey' : 'Join thousands of travelers today' }}</p>
          </div>
          <div class="tabs auth-tabs">
            <button type="button" [class.active]="mode === 'login'" (click)="switchMode('login')">Login</button>
            <button type="button" [class.active]="mode === 'register'" (click)="switchMode('register')">Sign up</button>
          </div>

          <!-- Login form -->
          <form class="auth-form" *ngIf="mode === 'login'; else registerTpl" #loginFrm="ngForm" (ngSubmit)="login(loginFrm)">

            <p class="error-msg" *ngIf="error">{{ error }}</p>
            <p class="success-msg" *ngIf="result">{{ result }}</p>

            <label class="input-field">
              <span>Email address</span>
              <span class="field-error" *ngIf="loginEmail.touched && loginEmail.errors?.['required']">Email is required.</span>
              <span class="field-error" *ngIf="loginEmail.touched && loginEmail.errors?.['email']">Enter a valid email address.</span>
              <input [(ngModel)]="loginForm.email" name="loginEmail" type="email" required email
                     placeholder="Email or Phone number"
                     #loginEmail="ngModel" [class.input-error]="loginEmail.invalid && loginEmail.touched" />
            </label>

            <label class="input-field">
              <span>Password</span>
              <span class="field-error" *ngIf="loginPassword.touched && loginPassword.errors?.['required']">Password is required.</span>
              <input [(ngModel)]="loginForm.password" name="loginPassword" type="password" required
                     placeholder="Password"
                     #loginPassword="ngModel" [class.input-error]="loginPassword.invalid && loginPassword.touched" />
            </label>

            <div class="form-options">
              <span></span>
              <a routerLink="/forgot-password">Forgot password?</a>
            </div>

            <button class="button primary full" type="submit" [disabled]="signingIn()">
              <span *ngIf="signingIn()" class="btn-spinner"></span>
              {{ signingIn() ? 'Logging in...' : 'Login' }}
            </button>
            <a class="skip-link" routerLink="/discover">Skip for now</a>
          </form>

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
                <input [(ngModel)]="registerForm.password" name="regPassword" type="password"
                       required maxlength="72" pattern="(?=.*[A-Za-z])(?=.*\d).{8,}" placeholder="Minimum 8 characters, with a letter and a number"
                       #regPassword="ngModel" [class.input-error]="regPassword.invalid && regPassword.touched" />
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
      min-height: 100vh;
      display: grid;
      grid-template-columns: minmax(420px, 1.05fr) minmax(360px, 0.95fr);
      background: #fff;
    }
    .auth-mobile-intro {
      display: none;
    }
    .auth-desktop-art {
      position: relative;
      min-height: 100vh;
      padding: 56px 64px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      overflow: hidden;
      background:
        linear-gradient(90deg, rgba(7, 39, 28, 0.18), rgba(6, 28, 45, 0.05)),
        url('https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1400&q=85') center / cover no-repeat;
      color: #fff;
    }
    .auth-desktop-art::after {
      content: '';
      position: absolute;
      inset: 0;
      background: linear-gradient(180deg, rgba(255,255,255,.62) 0%, rgba(255,255,255,.08) 42%, rgba(3, 23, 16, .54) 100%);
      pointer-events: none;
    }
    .auth-logo,
    .auth-art-copy,
    .auth-art-badges {
      position: relative;
      z-index: 1;
    }
    .auth-logo {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      color: #0e2a22;
      text-decoration: none;
      font-size: 20px;
      font-weight: 900;
    }
    .auth-logo-mark {
      width: 32px;
      height: 32px;
      border-radius: 10px;
      display: grid;
      place-items: center;
      color: #fff;
      background: #087747;
      font-size: 13px;
      letter-spacing: 0;
    }
    .auth-art-copy h1 {
      max-width: 470px;
      margin: 0 0 20px;
      font-size: 46px;
      line-height: 1.16;
      letter-spacing: 0;
      color: #081425;
    }
    .auth-art-copy h1 span {
      color: #087747;
    }
    .auth-art-copy p {
      max-width: 360px;
      color: #263b55;
      font-size: 17px;
      line-height: 1.6;
    }
    .auth-art-badges {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 14px;
      color: #fff;
      font-size: 13px;
      font-weight: 800;
      text-align: center;
      text-shadow: 0 1px 8px rgba(0,0,0,.28);
    }
    .auth-panel {
      min-height: 100vh;
      padding: 64px min(7vw, 96px);
      display: flex;
      flex-direction: column;
      justify-content: center;
      background: #fff;
      border-left: 1px solid #edf0f4;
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
        width: min(270px, 82vw);
        aspect-ratio: 1.45;
        margin: 12px auto 18px;
        border-radius: 28px;
        background:
          linear-gradient(180deg, rgba(255,255,255,0) 0 44%, rgba(5, 45, 28, .05) 45%),
          url('https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=700&q=85') center / cover no-repeat;
        box-shadow: 0 18px 34px rgba(24, 78, 120, .12);
      }
      .auth-mobile-copy {
        display: block;
        max-width: 310px;
        margin: 0 auto 20px;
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
        margin: 0 0 14px;
        padding: 18px 16px;
        border: 1px solid #dce4ef;
        border-radius: 14px;
        background: rgba(255,255,255,.92);
        box-shadow: 0 12px 26px rgba(15, 43, 74, .05);
      }
      .benefit-card h2 {
        margin: 0 0 14px;
        color: #10182e;
        font-size: 17px;
        letter-spacing: 0;
      }
      .benefit-list {
        display: grid;
        gap: 15px;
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
        padding: 18px 0 0;
        border-left: 0;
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
export class AuthPageComponent {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  mode: 'login' | 'register' = 'login';
  result = '';
  error = '';
  loginForm = { email: '', password: '' };
  registerForm = { name: '', email: '', phone: '', city: '', role: 'traveler', password: '', gender: '' };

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
    this.auth.login(this.loginForm).subscribe({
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

  logout(): void {
    this.auth.logout().subscribe({ error: () => this.auth.clearSession() });
    this.router.navigate(['/']);
  }

}
