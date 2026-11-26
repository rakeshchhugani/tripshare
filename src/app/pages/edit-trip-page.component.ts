import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';

const TRIP_MAX_DURATION_DAYS = 60;

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="container section">
      <div class="section-head">
        <h1>Edit trip</h1>
        <p>Update the route details, seats, vibe, and meeting point for this trip.</p>
      </div>

      <div class="state-card" *ngIf="loading()">
        <h2>Loading trip…</h2>
      </div>

      <div class="state-card error-card" *ngIf="loadError()">
        <h2>Trip not found</h2>
        <p>{{ loadError() }}</p>
      </div>

      <form class="form-card" #tripForm="ngForm" (ngSubmit)="submit(tripForm)" *ngIf="!loading() && !loadError()">

        <div class="lock-banner" *ngIf="isInProgress()">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          <span>This trip is <strong>in progress</strong>. Origin, destination, and departure date/time are locked. You can still update description, meeting point, rules, and itinerary.</span>
        </div>

        <p class="error-msg" *ngIf="error()">{{ error() }}</p>

        <label>
          <span>Trip title</span>
          <input [(ngModel)]="form.title" name="title" required maxlength="180" placeholder="e.g. Chill drive to Coorg this weekend!"
                 (ngModelChange)="onTitleChange()"
                 #titleField="ngModel" [class.input-error]="titleField.invalid && titleField.touched" />
          <span class="field-error" *ngIf="titleField.touched && titleField.errors?.['required']">Title is required.</span>
        </label>

        <div class="grid cols-2">
          <label>
            <span>Origin</span>
            <span class="field-error" *ngIf="origin.touched && origin.errors?.['required']">Origin is required.</span>
            <input [(ngModel)]="form.origin" name="origin" required maxlength="120" placeholder="e.g. Bangalore"
                   (ngModelChange)="onRouteChange()"
                   [disabled]="isInProgress()"
                   #origin="ngModel" [class.input-error]="origin.invalid && origin.touched" [class.field-locked]="isInProgress()" />
          </label>

          <label>
            <span>Destination</span>
            <span class="field-error" *ngIf="destination.touched && destination.errors?.['required']">Destination is required.</span>
            <input [(ngModel)]="form.destination" name="destination" required maxlength="120" placeholder="e.g. Coorg"
                   (ngModelChange)="onRouteChange()"
                   [disabled]="isInProgress()"
                   #destination="ngModel" [class.input-error]="destination.invalid && destination.touched" [class.field-locked]="isInProgress()" />
          </label>

          <label>
            <span>Departure date</span>
            <span class="field-error" *ngIf="depDate.touched && depDate.errors?.['required']">Departure date is required.</span>
            <span class="field-error" *ngIf="depDate.touched && depDate.errors?.['min']">Departure date cannot be in the past.</span>
            <input [(ngModel)]="form.departureDate" name="departureDate" type="date" required [min]="today"
                   [disabled]="isInProgress()"
                   #depDate="ngModel" [class.input-error]="depDate.invalid && depDate.touched" [class.field-locked]="isInProgress()"
                   (ngModelChange)="onDepartureDateChange()" />
          </label>

          <label>
            <span>Departure time</span>
            <span class="field-error" *ngIf="depTime.touched && depTime.errors?.['required']">Departure time is required.</span>
            <span class="field-error" *ngIf="depTime.touched && depTime.errors?.['min']">Departure time cannot be in the past for a same-day trip.</span>
            <input [(ngModel)]="form.departureTime" name="departureTime" type="time" required [min]="minDepartureTime"
                   [disabled]="isInProgress()"
                   #depTime="ngModel" [class.input-error]="depTime.invalid && depTime.touched" [class.field-locked]="isInProgress()" />
          </label>

          <div class="field-group">
            <span class="field-label">Trip type</span>
            <div class="type-options">
              <span class="type-opt" [class.selected]="form.tripType === 'day_trip'" (click)="setTripType('day_trip')">Day trip</span>
              <span class="type-opt" [class.selected]="form.tripType === 'one_way'" (click)="setTripType('one_way')">One-way</span>
              <span class="type-opt" [class.selected]="form.tripType === 'multi_day'" (click)="setTripType('multi_day')">Multi-day</span>
            </div>
          </div>

          <label *ngIf="form.tripType === 'multi_day'">
            <span>Return / end date</span>
            <span class="field-error" *ngIf="endDateField.touched && endDateField.errors?.['required']">Return date is required for multi-day trips.</span>
            <span class="field-error" *ngIf="endDateField.touched && endDateField.errors?.['min']">End date must be at least one day after departure.</span>
            <span class="field-error" *ngIf="endDateField.touched && endDateField.errors?.['max']">Trip duration cannot be more than {{ TRIP_MAX_DURATION_DAYS }} days.</span>
            <input [(ngModel)]="form.endDate" name="endDate" type="date"
                   [min]="minEndDate"
                   [max]="maxEndDate"
                   required
                   (ngModelChange)="onEndDateChange()"
                   #endDateField="ngModel" />
          </label>

          <label>
            <span>Total seats</span>
            <span class="field-error" *ngIf="seats.touched && seats.errors?.['required']">Number of seats is required.</span>
            <span class="field-error" *ngIf="seats.touched && seats.errors?.['min']">Must be at least 1 seat.</span>
            <span class="field-error" *ngIf="seats.touched && seats.errors?.['max']">Cannot exceed 20 seats.</span>
            <input [(ngModel)]="form.seatsTotal" name="seatsTotal" type="number" required min="1" max="20" step="1"
                   placeholder="e.g. 4"
                   #seats="ngModel" [class.input-error]="seats.invalid && seats.touched" />
          </label>

          <label>
            <span>Estimated split per person (Rs)</span>
            <span class="field-error" *ngIf="split.touched && split.errors?.['required']">Estimated split is required.</span>
            <span class="field-error" *ngIf="split.touched && split.errors?.['min']">Amount must be greater than 0.</span>
            <span class="field-error" *ngIf="split.touched && split.errors?.['max']">Cannot exceed ₹1,00,000.</span>
            <div class="input-prefix-wrap">
              <span class="input-prefix">Rs</span>
              <input [(ngModel)]="form.estimatedSplit" name="estimatedSplit" type="number" required min="1" max="100000"
                     placeholder="e.g. 1200"
                     #split="ngModel" [class.input-error]="split.invalid && split.touched" />
            </div>
          </label>

          <label>
            <span>Travel mode</span>
            <select [(ngModel)]="form.travelMode" name="travelMode">
              <option>Car</option>
              <option>SUV</option>
              <option>Bike convoy</option>
              <option>Train meet-up</option>
              <option>Bus</option>
              <option>Flight</option>
            </select>
          </label>

          <label>
            <span>Vibe</span>
            <select [(ngModel)]="form.vibe" name="vibe">
              <option>Chill</option>
              <option>Scenic</option>
              <option>Adventure</option>
              <option>Flexible</option>
              <option>Fast</option>
            </select>
          </label>

          <div class="field-group">
            <span class="field-label">Who can join?</span>
            <div class="gender-options">
              <label class="gender-option" [class.selected]="form.genderPreference === 'mix'" (click)="form.genderPreference = 'mix'">
                <span class="gender-icon">👥</span>
                <span>Mix</span>
                <span class="gender-sub">Everyone welcome</span>
              </label>
              <label class="gender-option" [class.selected]="form.genderPreference === 'women_only'" [class.locked]="genderOptionLocked('women_only')" [attr.aria-disabled]="genderOptionLocked('women_only')" (click)="pickGenderPreference('women_only')">
                <span class="gender-icon">♀</span>
                <span>Women only</span>
                <span class="gender-sub">{{ genderOptionLocked('women_only') ? '🔒 Female hosts only' : 'Female travelers only' }}</span>
              </label>
              <label class="gender-option" [class.selected]="form.genderPreference === 'men_only'" [class.locked]="genderOptionLocked('men_only')" [attr.aria-disabled]="genderOptionLocked('men_only')" (click)="pickGenderPreference('men_only')">
                <span class="gender-icon">♂</span>
                <span>Men only</span>
                <span class="gender-sub">{{ genderOptionLocked('men_only') ? '🔒 Male hosts only' : 'Male travelers only' }}</span>
              </label>
            </div>
            <p class="gender-lock-hint" *ngIf="genderLockHint()">{{ genderLockHint() }}</p>
          </div>
        </div>

        <label>
          <span>Meeting point</span>
          <span class="field-error" *ngIf="meetingPt.touched && meetingPt.errors?.['required']">Meeting point is required.</span>
          <input [(ngModel)]="form.meetingPoint" name="meetingPoint" required maxlength="180"
                 placeholder="e.g. Hebbal flyover, near petrol pump"
                 #meetingPt="ngModel" [class.input-error]="meetingPt.invalid && meetingPt.touched" />
        </label>

        <label>
          <span>Description</span>
          <span class="field-error" *ngIf="desc.touched && desc.errors?.['required']">Please add a short description for travelers.</span>
          <textarea [(ngModel)]="form.description" name="description" rows="4" required maxlength="5000"
                    placeholder="Describe the route, stops, and what travelers should expect…"
                    #desc="ngModel" [class.input-error]="desc.invalid && desc.touched"></textarea>
        </label>

        <div class="optional-section">
          <div class="optional-head">
            <span class="section-label">Amenities &amp; features <em>(optional)</em></span>
            <span class="section-hint">Let travelers know what to expect on this trip</span>
          </div>
          <div class="amenity-grid">
            <span class="amenity-opt" *ngFor="let a of amenityOptions"
                  [class.selected]="form.tags.includes(a.value)"
                  (click)="toggleTag(a.value)">{{ a.label }}</span>
          </div>
        </div>

        <div class="optional-section">
          <div class="optional-head">
            <span class="section-label">Trip rules <em>(optional)</em></span>
            <span class="section-hint">Ground rules for travelers — e.g. "No smoking", "Be on time"</span>
          </div>
          <div class="rules-list" *ngIf="form.rules.length > 0">
            <div class="rule-chip" *ngFor="let rule of form.rules; let i = index">
              <span>{{ rule }}</span>
              <button type="button" class="remove-btn" (click)="removeRule(i)">×</button>
            </div>
          </div>
          <div class="add-row">
            <input [(ngModel)]="newRule" name="newRule" placeholder="Add a rule…" (keydown.enter)="$event.preventDefault(); addRule()" />
            <button type="button" class="button secondary sm" (click)="addRule()">Add</button>
          </div>
        </div>

        <!-- Day-trip: flat stops editor -->
        <div class="optional-section" *ngIf="!useJourneyStops">
          <div class="optional-head">
            <span class="section-label">Trip plan <em>(optional)</em></span>
            <span class="section-hint">Key stops along the route with time and place</span>
          </div>
          <div class="itinerary-list" *ngIf="form.itinerary.length > 0">
            <div class="itinerary-row" *ngFor="let stop of form.itinerary; let i = index">
              <div class="stop-field">
                <input [(ngModel)]="stop.label" [name]="'stopLabel' + i" placeholder="Activity / label"
                       [class.input-error]="itineraryTouched() && !stop.label.trim()" />
                <span class="field-error" *ngIf="itineraryTouched() && !stop.label.trim()">Required</span>
              </div>
              <input [(ngModel)]="stop.time" [name]="'stopTime' + i" type="time" />
              <div class="stop-field">
                <input [(ngModel)]="stop.place" [name]="'stopPlace' + i" placeholder="Place"
                       [class.input-error]="itineraryTouched() && !stop.place.trim()" />
                <span class="field-error" *ngIf="itineraryTouched() && !stop.place.trim()">Required</span>
              </div>
              <button type="button" class="remove-btn" (click)="removeStop(i)">×</button>
            </div>
          </div>
          <button type="button" class="button secondary sm" (click)="addStop()">+ Add stop</button>
        </div>

        <!-- Multi-day: Journey Stops editor (new format) -->
        <div class="optional-section" *ngIf="useJourneyStops">
          <div class="optional-head">
            <span class="section-label">Journey Stops <em>(optional)</em></span>
            <span class="section-hint">Add milestone cities with day ranges and activities</span>
          </div>
          <div class="js-stops-list" *ngIf="form.journeyStops.length > 0">
            <div class="js-stop-card" *ngFor="let stop of form.journeyStops; let si = index">
              <div class="js-stop-head">
                <div class="js-stop-fields">
                  <div class="stop-field">
                    <span class="day-label">City / Stop</span>
                    <input [(ngModel)]="stop.stopName" [name]="'jsCity' + si" placeholder="e.g. Goa"
                           [class.input-error]="itineraryTouched() && !stop.stopName.trim()" />
                    <span class="field-error" *ngIf="itineraryTouched() && !stop.stopName.trim()">Required</span>
                  </div>
                  <div class="js-day-range">
                    <div class="stop-day">
                      <span class="day-label">From Day</span>
                      <input [(ngModel)]="stop.startDay" [name]="'jsStart' + si" type="number" min="1" [max]="maxTripDay"
                             [class.input-error]="itineraryTouched() && (stop.startDay < 1 || stop.startDay > maxTripDay)" />
                      <span class="field-error" *ngIf="itineraryTouched() && (stop.startDay < 1 || stop.startDay > maxTripDay)">Day 1–{{ maxTripDay }}</span>
                    </div>
                    <div class="stop-day">
                      <span class="day-label">To Day</span>
                      <input [(ngModel)]="stop.endDay" [name]="'jsEnd' + si" type="number" [min]="stop.startDay" [max]="maxTripDay"
                             [class.input-error]="itineraryTouched() && (stop.endDay < stop.startDay || stop.endDay > maxTripDay)" />
                      <span class="field-error" *ngIf="itineraryTouched() && (stop.endDay < stop.startDay || stop.endDay > maxTripDay)">Must be ≥ from-day, ≤ {{ maxTripDay }}</span>
                    </div>
                  </div>
                </div>
                <button type="button" class="remove-btn" (click)="removeJourneyStop(si)" title="Remove stop">×</button>
              </div>
              <!-- Activities -->
              <div class="js-acts-list" *ngIf="stop.activities.length > 0">
                <div class="js-act-row" *ngFor="let act of stop.activities; let ai = index">
                  <input [(ngModel)]="act.time" [name]="'jsActTime' + si + '_' + ai" type="time" />
                  <input [(ngModel)]="act.label" [name]="'jsActLabel' + si + '_' + ai" placeholder="Activity label" />
                  <button type="button" class="remove-btn" (click)="removeActivity(si, ai)">×</button>
                </div>
              </div>
              <button type="button" class="button secondary sm js-add-act-btn" (click)="addActivity(si)">+ Activity</button>
            </div>
          </div>
          <button type="button" class="button secondary sm" (click)="addJourneyStop()">+ Add stop</button>
        </div>

        <div class="actions">
          <button type="button" class="button secondary" (click)="cancel()">Cancel</button>
          <button class="button primary" type="submit" [disabled]="saving()">
            <span *ngIf="saving()" class="btn-spinner"></span>
            {{ saving() ? 'Saving...' : 'Save changes' }}
          </button>
        </div>
      </form>
    </section>
  `,
  styles: [`
    .section { padding:24px 0 50px; }
    .section-head h1 { margin:0 0 10px; font-family:var(--font-display); font-size:clamp(34px,5vw,58px); line-height:1.02; }
    .section-head p { margin:0 0 24px; color:var(--body); line-height:1.6; }
    .state-card { max-width:520px; margin:40px auto; padding:40px 32px; text-align:center; border:1px solid var(--line); border-radius:30px; background:#fff; }
    .state-card h2 { margin:0 0 12px; font-family:var(--font-display); font-size:32px; }
    .state-card p { margin:0; color:var(--body); }
    .error-card { border-color:#f5c5be; background:#fff0ee; }
    .form-card { display:grid; gap:16px; padding:28px; border:1px solid var(--line); border-radius:28px; background:#fff; box-shadow:0 14px 34px rgba(20,69,128,.06); }
    .grid { display:grid; gap:14px; }
    .cols-2 { grid-template-columns:repeat(2,1fr); }
    label { display:grid; gap:6px; }
    label span { color:var(--body); font-size:12px; font-weight:800; }
    .opt-label { font-style:normal; font-weight:600; color:#aab2be; }
    .field-hint { font-size:11.5px; color:#aab2be; font-weight:500; }
    .type-options { display:flex; gap:8px; flex-wrap:wrap; }
    .type-opt { padding:8px 18px; border:2px solid var(--line); border-radius:999px; font-size:13px; font-weight:700; cursor:pointer; transition:border-color .15s, background .15s; background:#fff; color:var(--ink); user-select:none; }
    .type-opt.selected { border-color:var(--blue); background:#f0f5ff; color:var(--blue); }
    input, select, textarea { width:100%; padding:12px 14px; border:1px solid var(--line); border-radius:14px; background:#fff; font-size:14px; font-family:inherit; transition:border-color .15s; }
    input { height:48px; }
    input:focus, select:focus, textarea:focus { outline:none; border-color:var(--blue); }
    input.input-error, textarea.input-error { border-color:#b24331; }
    .field-error { font-size:12px; color:#b24331; font-weight:600; }
    .input-prefix-wrap { position:relative; }
    .input-prefix { position:absolute; left:14px; top:50%; transform:translateY(-50%); font-size:13px; font-weight:700; color:var(--body); pointer-events:none; }
    .input-prefix-wrap input { padding-left:36px; }
    .error-msg { margin:0; padding:12px; border-radius:14px; background:#fff0ee; color:#b24331; font-size:14px; }
    .lock-banner { display:flex; align-items:flex-start; gap:10px; padding:14px 16px; border-radius:14px; background:#fffbeb; border:1px solid #f0c550; color:#7a5c00; font-size:13px; line-height:1.5; }
    .lock-banner svg { flex-shrink:0; margin-top:2px; color:#a07800; }
    .field-locked { background:#f9fafb; color:var(--body); cursor:not-allowed; opacity:.7; }
    .optional-section { display:grid; gap:10px; padding:18px; border:1px solid var(--line); border-radius:18px; background:var(--soft); }
    .optional-head { display:grid; gap:3px; }
    .section-label { font-size:12px; font-weight:800; color:var(--body); }
    .section-label em { font-style:normal; font-weight:600; color:#aab2be; }
    .section-hint { font-size:12px; color:#aab2be; }
    .amenity-grid { display:flex; flex-wrap:wrap; gap:8px; }
    .amenity-opt { padding:7px 14px; border:2px solid var(--line); border-radius:999px; font-size:13px; font-weight:600; cursor:pointer; background:#fff; color:var(--body); user-select:none; transition:border-color .15s, background .15s, color .15s; }
    .amenity-opt.selected { border-color:var(--blue); background:#f0f5ff; color:var(--blue); }
    .rules-list { display:flex; flex-wrap:wrap; gap:8px; }
    .rule-chip { display:flex; align-items:center; gap:6px; padding:6px 10px 6px 12px; border-radius:999px; background:#fff; border:1px solid var(--line); font-size:13px; }
    .remove-btn { background:none; border:none; cursor:pointer; font-size:16px; line-height:1; color:#aab2be; padding:0; width:auto; height:auto; }
    .remove-btn:hover { color:#b24331; }
    .add-row { display:grid; grid-template-columns:1fr auto; gap:8px; align-items:center; }
    .add-row input { height:42px; }
    .itinerary-list { display:grid; gap:10px; }
    .itinerary-row { display:grid; grid-template-columns:1fr 120px 1fr auto; gap:8px; align-items:start; }
    .itinerary-row input { height:42px; }
    .stop-field { display:grid; gap:3px; }
    .stop-day { display:grid; gap:3px; }
    .stop-day input { height:42px; text-align:center; width:80px; }
    .day-label { font-size:11px; font-weight:800; color:var(--body); }
    /* Journey Stops editor */
    .js-stops-list { display:grid; gap:12px; margin-bottom:10px; }
    .js-stop-card { border:1px solid var(--line); border-radius:14px; padding:14px; background:#fff; display:grid; gap:10px; }
    .js-stop-head { display:flex; gap:8px; align-items:flex-start; }
    .js-stop-fields { flex:1; display:flex; gap:10px; align-items:flex-end; flex-wrap:wrap; }
    .js-stop-fields .stop-field { flex:1; min-width:120px; }
    .js-day-range { display:flex; gap:8px; }
    .js-acts-list { display:grid; gap:8px; padding:8px 0 0; border-top:1px solid var(--line); }
    .js-act-row { display:grid; grid-template-columns:120px 1fr auto; gap:8px; align-items:center; }
    .js-act-row input { height:42px; }
    .js-add-act-btn { justify-self:start; }
    .sm { height:42px; padding:0 16px; font-size:13px; white-space:nowrap; }
    .actions { display:flex; justify-content:flex-end; gap:12px; }
    @keyframes spin { to { transform:rotate(360deg); } }
    .btn-spinner { display:inline-block; width:14px; height:14px; border:2px solid rgba(255,255,255,.35); border-top-color:#fff; border-radius:50%; animation:spin .6s linear infinite; vertical-align:middle; margin-right:6px; }
    button:disabled { opacity:.65; cursor:not-allowed; }
    .field-group { grid-column:span 2; display:grid; gap:10px; }
    .field-label { color:var(--body); font-size:12px; font-weight:800; }
    .gender-options { display:grid; grid-template-columns:repeat(3,1fr); gap:10px; }
    .gender-option { display:grid; grid-template-rows:auto auto auto; justify-items:center; gap:4px; padding:16px 12px; border:2px solid var(--line); border-radius:16px; background:#fff; cursor:pointer; transition:border-color .15s, background .15s; text-align:center; }
    .gender-option .gender-icon { font-size:22px; line-height:1; }
    .gender-option span:nth-child(3) { font-size:13px; font-weight:800; color:var(--ink); }
    .gender-sub { font-size:11px; color:var(--body); font-weight:600; }
    .gender-option.selected { border-color:var(--blue); background:#f0f5ff; }
    .gender-option.locked { cursor:not-allowed; opacity:.5; background:var(--soft); }
    .gender-lock-hint { margin:8px 0 0; color:var(--body); font-size:12px; }
    .gender-option.selected span:nth-child(3) { color:var(--blue); }
    @media (max-width:980px) { .cols-2 { grid-template-columns:1fr; } .field-group { grid-column:span 1; } }
  `]
})
export class EditTripPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private savedGenderPreference: string | null = null;

  // Women-only trips need a female host and men-only a male host (the server enforces this too).
  // The trip's saved preference always stays selectable so older trips remain editable.
  genderOptionLocked(pref: 'women_only' | 'men_only'): boolean {
    if (pref === this.savedGenderPreference) return false;
    const gender = this.auth.user()?.gender;
    return pref === 'women_only' ? gender !== 'female' : gender !== 'male';
  }

  pickGenderPreference(pref: 'mix' | 'women_only' | 'men_only'): void {
    if (pref !== 'mix' && this.genderOptionLocked(pref)) return;
    this.form.genderPreference = pref;
  }

  genderLockHint(): string {
    if (!this.genderOptionLocked('women_only') && !this.genderOptionLocked('men_only')) return '';
    const gender = this.auth.user()?.gender;
    if (!gender) return 'Set your gender in your profile to host a women-only or men-only trip.';
    if (gender === 'male') return 'Women-only trips can only be hosted by women.';
    if (gender === 'female') return 'Men-only trips can only be hosted by men.';
    return 'Women-only and men-only trips can only be hosted by women and men respectively.';
  }

  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly saving = signal(false);
  readonly error = signal('');
  readonly tripStatus = signal('');
  readonly isInProgress = computed(() => this.tripStatus() === 'in_progress');
  readonly itineraryTouched = signal(false);

  readonly today = new Date().toISOString().split('T')[0];
  readonly TRIP_MAX_DURATION_DAYS = TRIP_MAX_DURATION_DAYS;

  tripId = '';

  form = {
    title: '',
    origin: '',
    destination: '',
    departureDate: '',
    departureTime: '',
    endDate: '',
    tripType: 'day_trip',
    seatsTotal: null as number | null,
    estimatedSplit: null as number | null,
    travelMode: 'Car',
    vibe: 'Chill',
    genderPreference: 'mix' as 'mix' | 'women_only' | 'men_only',
    meetingPoint: '',
    description: '',
    tags: [] as string[],
    rules: [] as string[],
    itinerary: [] as { label: string; time: string; place: string; day: number }[],
    journeyStops: [] as { stopName: string; startDay: number; endDay: number; activities: { time: string; label: string }[] }[]
  };

  get useJourneyStops(): boolean { return this.form.tripType !== 'day_trip'; }

  newRule = '';

  readonly amenityOptions = [
    { value: 'No smoking',      label: '🚭 No Smoking' },
    { value: 'Music allowed',   label: '🎵 Music Allowed' },
    { value: 'First aid kit',   label: '🏥 First Aid Kit' },
    { value: 'Women friendly',  label: '♀ Women Friendly' },
    { value: 'Men friendly',    label: '♂ Men Friendly' },
    { value: 'ID verified',     label: '🪪 ID Verified' },
    { value: 'Pet friendly',    label: '🐾 Pet Friendly' },
    { value: 'Family friendly', label: '👨‍👩‍👧 Family Friendly' },
  ];

  toggleTag(value: string): void {
    const idx = this.form.tags.indexOf(value);
    if (idx > -1) this.form.tags.splice(idx, 1);
    else this.form.tags.push(value);
  }
  private titleEditedByUser = false;

  onRouteChange(): void {
    if (!this.titleEditedByUser) {
      this.form.title = `${this.form.origin} to ${this.form.destination} Shared Trip`;
    }
  }

  onTitleChange(): void {
    this.titleEditedByUser = true;
  }

  constructor() {
    this.tripId = this.route.snapshot.paramMap.get('id') || '';
    this.api.getTrip(this.tripId).subscribe({
      next: (trip) => {
        const user = this.auth.user();
        const tripHostId = trip.hostId ?? trip.host?.id;
        if (!user || user.id !== tripHostId) {
          this.loadError.set('You are not authorized to edit this trip.');
          this.loading.set(false);
          return;
        }
        this.tripStatus.set(trip.status ?? '');
        this.form.title = trip.title;
        this.form.origin = trip.origin;
        this.form.destination = trip.destination;
        this.form.departureDate = trip.departureDate;
        this.form.departureTime = trip.departureTime;
        this.form.endDate = trip.endDate || '';
        this.form.tripType = trip.tripType || 'day_trip';
        this.form.seatsTotal = trip.seatsTotal;
        this.form.estimatedSplit = trip.estimatedSplit;
        this.form.travelMode = trip.travelMode;
        this.form.vibe = trip.vibe;
        this.form.genderPreference = trip.genderPreference;
        this.savedGenderPreference = trip.genderPreference;
        this.form.meetingPoint = trip.meetingPoint;
        this.form.description = trip.description;
        this.form.tags = trip.tags ? [...trip.tags] : [];
        this.form.rules = trip.rules ? [...trip.rules] : [];
        const itin = trip.itinerary ?? [];
        if (itin.length && (itin[0] as any).stopName) {
          this.form.journeyStops = itin.map((s: any) => ({
            stopName: s.stopName,
            startDay: s.startDay ?? 1,
            endDay: s.endDay ?? 1,
            activities: (s.activities ?? []).map((a: any) => ({ time: a.time || '', label: a.label || '' }))
          }));
          this.form.itinerary = [];
        } else {
          this.form.itinerary = itin.map((s: any) => ({ ...s, day: s.day || 1 }));
          this.form.journeyStops = [];
        }
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set('Trip not found.');
        this.loading.set(false);
      }
    });
  }

  addRule(): void {
    const r = this.newRule.trim();
    if (r) { this.form.rules.push(r); this.newRule = ''; }
  }

  removeRule(i: number): void { this.form.rules.splice(i, 1); }

  get minEndDate(): string {
    if (!this.form.departureDate) return this.today;
    const d = new Date(this.form.departureDate);
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  }

  get maxEndDate(): string | null {
    if (!this.form.departureDate) return null;
    const d = new Date(this.form.departureDate);
    d.setDate(d.getDate() + TRIP_MAX_DURATION_DAYS);
    return d.toISOString().split('T')[0];
  }

  get minDepartureTime(): string | null {
    if (this.isInProgress() || this.form.departureDate !== this.today) return null;
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  }

  get maxTripDay(): number {
    if (!this.form.departureDate || !this.form.endDate) return 1;
    const dep = new Date(this.form.departureDate);
    const end = new Date(this.form.endDate);
    const diff = Math.round((end.getTime() - dep.getTime()) / 86400000);
    return diff > 0 ? diff + 1 : 1;
  }

  onDepartureDateChange(): void {
    if (this.form.endDate && this.form.departureDate) {
      if (new Date(this.form.endDate) <= new Date(this.form.departureDate)) {
        this.form.endDate = '';
      }
    }
    this._clampStopDays();
  }

  onEndDateChange(): void {
    this._clampStopDays();
  }

  private _clampStopDays(): void {
    const max = this.maxTripDay;
    for (const stop of this.form.journeyStops) {
      if (stop.startDay > max) stop.startDay = max;
      if (stop.endDay > max) stop.endDay = max;
      if (stop.endDay < stop.startDay) stop.endDay = stop.startDay;
    }
  }

  private validateDates(): string | null {
    if (!this.form.departureDate) return null;
    if (!this.isInProgress() && this.form.departureDate < this.today) {
      return 'Departure date cannot be in the past.';
    }
    if (!this.isInProgress() && this.form.departureDate === this.today && this.form.departureTime && this.form.departureTime <= this.minDepartureTime!) {
      return 'Departure time cannot be in the past for a same-day trip.';
    }
    if (this.form.tripType === 'multi_day') {
      if (!this.form.endDate) return 'Return date is required for multi-day trips.';
      if (this.form.endDate <= this.form.departureDate) return 'Return date must be after the departure date.';
      const durationDays = Math.round((new Date(this.form.endDate).getTime() - new Date(this.form.departureDate).getTime()) / 86400000);
      if (durationDays > TRIP_MAX_DURATION_DAYS) return `Trip duration cannot be more than ${TRIP_MAX_DURATION_DAYS} days.`;
    }
    return null;
  }

  get maxTripDays(): number {
    if (this.form.departureDate && this.form.endDate) {
      const n = Math.round((new Date(this.form.endDate).getTime() - new Date(this.form.departureDate).getTime()) / 86400000);
      return Math.max(1, n + 1);
    }
    return 30;
  }

  addStop(): void {
    const last = this.form.itinerary[this.form.itinerary.length - 1];
    const day = (this.form.tripType !== 'day_trip' && last) ? (last.day || 1) : 1;
    this.form.itinerary.push({ label: '', time: '', place: '', day });
  }

  removeStop(i: number): void {
    this.form.itinerary.splice(i, 1);
    if (this.form.itinerary.length === 0) this.itineraryTouched.set(false);
  }

  addJourneyStop(): void {
    const last = this.form.journeyStops[this.form.journeyStops.length - 1];
    const startDay = last ? last.endDay + 1 : 1;
    this.form.journeyStops.push({ stopName: '', startDay, endDay: startDay, activities: [] });
  }

  removeJourneyStop(i: number): void { this.form.journeyStops.splice(i, 1); }

  addActivity(stopIdx: number): void {
    this.form.journeyStops[stopIdx].activities.push({ time: '', label: '' });
  }

  removeActivity(stopIdx: number, actIdx: number): void {
    this.form.journeyStops[stopIdx].activities.splice(actIdx, 1);
  }

  private cleanItinerary(): void {
    if (this.useJourneyStops) {
      this.form.journeyStops = this.form.journeyStops.filter(s => s.stopName.trim());
      this.form.journeyStops.forEach(s => {
        s.activities = s.activities.filter(a => a.label.trim());
      });
    } else {
      this.form.itinerary = this.form.itinerary.filter(
        s => s.label.trim() || s.time || s.place.trim()
      );
    }
  }

  private hasInvalidStops(): boolean {
    if (this.useJourneyStops) {
      return this.form.journeyStops.some(s => !s.stopName.trim());
    }
    return this.form.itinerary.some(s => !s.label.trim() || !s.place.trim());
  }

  private hasInvalidStopDays(): boolean {
    if (!this.useJourneyStops) return false;
    const max = this.maxTripDay;
    return this.form.journeyStops.some(s =>
      s.startDay < 1 || s.startDay > max || s.endDay < s.startDay || s.endDay > max
    );
  }

  setTripType(type: string): void {
    this.form.tripType = type;
    if (type !== 'multi_day') this.form.endDate = '';
    if (type === 'day_trip') this.form.itinerary.forEach(s => s.day = 1);
  }

  cancel(): void { this.router.navigate(['/trips', this.tripId]); }

  submit(tripForm: NgForm): void {
    tripForm.form.markAllAsTouched();
    this.itineraryTouched.set(true);
    if (tripForm.invalid) {
      this.error.set('Please fix the highlighted fields before saving.');
      return;
    }

    this.cleanItinerary();
    const dateErr = this.validateDates();
    if (dateErr) { this.error.set(dateErr); return; }
    if (this.hasInvalidStops()) {
      this.error.set('Each itinerary stop needs a label and a place before saving.');
      return;
    }
    if (this.hasInvalidStopDays()) {
      this.error.set('One or more journey stops have an invalid day range — check the highlighted fields.');
      return;
    }
    this.itineraryTouched.set(false);

    this.error.set('');
    this.saving.set(true);
    const payload: Record<string, unknown> = { ...this.form };
    if (this.useJourneyStops) {
      payload['itinerary'] = this.form.journeyStops;
    }
    delete (payload as any)['journeyStops'];
    this.api.updateTrip(this.tripId, payload).subscribe({
      next: (trip) => {
        this.saving.set(false);
        this.router.navigate(['/trips', trip.id]);
      },
      error: () => {
        this.saving.set(false);
        this.error.set('Failed to save changes. Please try again.');
      }
    });
  }
}
