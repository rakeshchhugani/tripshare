import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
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
            <label><span>Full name</span><input [(ngModel)]="form.name" name="name" /></label>
            <label><span>Email</span><input [value]="auth.user()!.email" name="email" disabled /></label>
            <label><span>Phone</span><input [(ngModel)]="form.phone" name="phone" /></label>
            <label><span>City</span><input [(ngModel)]="form.city" name="city" /></label>
            <label><span>Bio</span><textarea [(ngModel)]="form.bio" name="bio" rows="3" placeholder="Tell hosts and travelers a bit about yourself"></textarea></label>
            <label>
              <span>Role</span>
              <select [(ngModel)]="form.role" name="role">
                <option value="traveler">Traveler — browse and join trips</option>
                <option value="host">Host — create and manage trips</option>
                <option value="both">Both — host trips and join others</option>
              </select>
            </label>
            <div class="field-block">
              <span class="field-label">I identify as</span>
              <p class="field-hint">Used to match you with gender-preferred trips.</p>
              <div class="gender-pills">
                <label class="gpill" [class.gpill-active]="form.gender === 'female'" (click)="form.gender = 'female'">♀ Female</label>
                <label class="gpill" [class.gpill-active]="form.gender === 'male'" (click)="form.gender = 'male'">♂ Male</label>
                <label class="gpill" [class.gpill-active]="form.gender === 'prefer_not_to_say'" (click)="form.gender = 'prefer_not_to_say'">Prefer not to say</label>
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
            <h1>Welcome to TripShare</h1>
            <p>Explore amazing trips with awesome people. Login to unlock full experience.</p>
          <p>Create a free profile to request seats on shared trips, track your journeys, and manage your hosted routes — all in one place.</p>
        </div>
        <div class="benefit-card">
          <h2>Why join TripShare?</h2>
          <div class="benefit-list">
            <div class="benefit-item"><span class="benefit-icon teal"></span><span><strong>Join group trips</strong><small>Travel with verified hosts and travelers</small></span></div>
            <div class="benefit-item"><span class="benefit-icon orange"></span><span><strong>Split expenses</strong><small>Save more by sharing costs</small></span></div>
            <div class="benefit-item"><span class="benefit-icon pink"></span><span><strong>Meet like-minded people</strong><small>Connect with travelers who vibe with you</small></span></div>
            <div class="benefit-item"><span class="benefit-icon blue"></span><span><strong>Host your own trips</strong><small>Share your plan and earn as a host</small></span></div>
          </div>
        </div>
        </div>
        <div class="auth-desktop-art">
          <a class="auth-logo" routerLink="/"><span class="auth-logo-mark">TS</span><span>TripShare</span></a>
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
                <input [(ngModel)]="registerForm.name" name="regName" required minlength="2"
                       placeholder="e.g. Priya Sharma"
                       #regName="ngModel" [class.input-error]="regName.invalid && regName.touched" />
              </label>

              <label class="input-field">
                <span>Email</span>
                <span class="field-error" *ngIf="regEmail.touched && regEmail.errors?.['required']">Email is required.</span>
                <span class="field-error" *ngIf="regEmail.touched && regEmail.errors?.['email']">Enter a valid email address.</span>
                <input [(ngModel)]="registerForm.email" name="regEmail" type="email" required email
                       placeholder="you@example.com"
                       #regEmail="ngModel" [class.input-error]="regEmail.invalid && regEmail.touched" />
              </label>

              <label class="input-field">
                <span>Phone</span>
                <span class="field-error" *ngIf="regPhone.touched && regPhone.errors?.['required']">Phone number is required.</span>
                <span class="field-error" *ngIf="regPhone.touched && regPhone.errors?.['pattern']">Enter a valid phone number (at least 10 digits).</span>
                <input [(ngModel)]="registerForm.phone" name="regPhone" required
                       pattern="^[+]?[0-9][0-9 \-]{9,}$"
                       #regPhone="ngModel" [class.input-error]="regPhone.invalid && regPhone.touched"
                       placeholder="+91 98765 43210" />
              </label>

              <label class="input-field">
                <span>City</span>
                <span class="field-error" *ngIf="regCity.touched && regCity.errors?.['required']">City is required.</span>
                <span class="field-error" *ngIf="regCity.touched && regCity.errors?.['minlength']">Enter a valid city name.</span>
                <input [(ngModel)]="registerForm.city" name="regCity" required minlength="2"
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
                <span class="field-error" *ngIf="regPassword.touched && regPassword.errors?.['minlength']">Password must be at least 8 characters.</span>
                <input [(ngModel)]="registerForm.password" name="regPassword" type="password"
                       required minlength="8" placeholder="Minimum 8 characters"
                       #regPassword="ngModel" [class.input-error]="regPassword.invalid && regPassword.touched" />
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
    /* Button spinner */
    @keyframes spin { to { transform:rotate(360deg); } }
    .btn-spinner { display:inline-block; width:14px; height:14px; border:2px solid rgba(255,255,255,.35); border-top-color:#fff; border-radius:50%; animation:spin .6s linear infinite; vertical-align:middle; margin-right:6px; }
    button:disabled { opacity:.65; cursor:not-allowed; }
    .forgot-link { margin:4px 0 0; text-align:center; font-size:13px; color:var(--body); }
    .forgot-link a { color:var(--blue); text-decoration:none; font-weight:700; }
    .forgot-link a:hover { text-decoration:underline; }
    .field-block { display:grid; gap:6px; }
    .field-label { color:var(--body); font-size:12px; font-weight:800; }
    .field-hint { margin:0; font-size:12px; color:#8a96a8; line-height:1.4; }
    .gender-pills { display:flex; gap:8px; flex-wrap:wrap; }
    .gpill { display:flex; align-items:center; gap:6px; padding:10px 16px; border:2px solid var(--line); border-radius:999px; font-size:13px; font-weight:700; color:var(--body); cursor:pointer; transition:border-color .15s, background .15s; }
    .gpill input[type=radio] { display:none; }
    .gpill-active { border-color:var(--blue); background:#f0f5ff; color:var(--blue); }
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
  loginForm = { email: 'aarav@tripshare.app', password: 'demo123' };
  registerForm = { name: '', email: '', phone: '', city: '', role: 'traveler', password: '', gender: '' };

  readonly saving = signal(false);
  readonly saveResult = signal('');
  readonly saveError = signal('');
  readonly signingIn = signal(false);
  readonly registering = signal(false);
  readonly showUpgradeBanner = signal(false);

  form = {
    name: this.auth.user()?.name ?? '',
    phone: this.auth.user()?.phone ?? '',
    city: this.auth.user()?.city ?? '',
    bio: this.auth.user()?.bio ?? '',
    role: this.auth.user()?.role ?? 'traveler',
    gender: this.auth.user()?.gender ?? ''
  };

  constructor() {
    if (this.route.snapshot.queryParamMap.get('upgrade') === 'host') {
      this.showUpgradeBanner.set(true);
    }
  }

  switchMode(mode: 'login' | 'register'): void {
    this.mode = mode;
    this.result = '';
    this.error = '';
  }

  saveProfile(): void {
    const previousRole = this.auth.user()?.role;
    this.saving.set(true);
    this.saveResult.set('');
    this.saveError.set('');
    this.api.updateProfile(this.form).subscribe({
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
      error: () => {
        this.saving.set(false);
        this.saveError.set('Failed to save changes. Please try again.');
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
