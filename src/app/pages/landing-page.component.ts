import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../services/api.service';
import { LandingData, Trip } from '../models';
import { ReadableTimePipe } from '../pipes/readable-time.pipe';

@Component({
  standalone: true,
  selector: 'app-landing-page',
  imports: [CommonModule, RouterLink, ReadableTimePipe],
  template: `
    <section class="container hero">
      <div>
        <span class="eyebrow">Shared travel for real routes and real people</span>
        <h1>Find company for the journey before the journey even starts.</h1>
        <p class="lead">Tripshare helps hosts create trips, approve travelers, plan together, and keep shared costs visible from the beginning.</p>
        <div class="actions">
          <a class="button primary" routerLink="/discover">Browse trips</a>
          <a class="button secondary" routerLink="/host/create">Host a trip</a>
        </div>
      </div>
      <div class="panel" *ngIf="heroTrip() as hero">
        <a class="route-card" [routerLink]="['/trips', hero.id]">
          <span class="mini-label">{{ hero.travelMode }} · {{ hero.vibe }}</span>
          <h3>{{ hero.title }}</h3>
          <p>{{ hero.description }}</p>
          <div class="route-meta">
            <div><span>Departure</span><strong>{{ hero.departureDate | date:'EEE, MMM d, y' }} at {{ hero.departureTime | readableTime }}</strong></div>
            <div><span>Per head</span><strong>Rs {{ hero.estimatedSplit }}</strong></div>
            <div><span>Seats left</span><strong>{{ hero.seatsLeft }}</strong></div>
          </div>
        </a>
      </div>
    </section>

    <section class="cta-strip">
      <div class="container cta-strip-inner">
        <div class="cta-strip-text">
          <h2>Ready to share the journey?</h2>
          <p>Host a route for your next trip or find a seat on one that already fits your plan.</p>
        </div>
        <div class="cta-strip-actions">
          <a class="button primary cta-strip-primary" routerLink="/host/create">Host a trip</a>
          <a class="button secondary cta-strip-secondary" routerLink="/discover">Browse trips</a>
        </div>
      </div>
    </section>

    <section class="trust-bar">
      <div class="container trust-inner">
        <div class="trust-stat" [class.trust-loading]="!landing()">
          <strong>{{ landing() ? landing()!.stats.openTrips : '–' }}</strong>
          <span>open trips</span>
        </div>
        <div class="trust-divider"></div>
        <div class="trust-stat" [class.trust-loading]="!landing()">
          <strong>{{ landing() ? landing()!.stats.activeHosts : '–' }}</strong>
          <span>active hosts</span>
        </div>
        <div class="trust-divider"></div>
        <div class="trust-stat" [class.trust-loading]="!landing()">
          <strong>{{ landing() ? landing()!.stats.verifiedTravelers : '–' }}</strong>
          <span>verified travelers</span>
        </div>
      </div>
    </section>

    <section class="container section">
      <div class="section-head">
        <h2>What makes Tripshare useful</h2>
        <p>It is not just a chat room and not just a listing board. It is a clear, host-led shared trip flow.</p>
      </div>
      <div class="grid cols-4">
        <article class="card">
          <div class="card-icon card-icon-blue">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          </div>
          <h3>Route discovery</h3>
          <p>Search trips by origin, destination, date, budget, and vibe.</p>
        </article>
        <article class="card">
          <div class="card-icon card-icon-green">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
          </div>
          <h3>Request approval</h3>
          <p>Hosts decide who joins, which keeps the group more intentional and comfortable.</p>
        </article>
        <article class="card">
          <div class="card-icon card-icon-purple">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          </div>
          <h3>Trip planning chat</h3>
          <p>Approved travelers can sort timings, pickup points, and stay details together.</p>
        </article>
        <article class="card">
          <div class="card-icon card-icon-orange">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
          </div>
          <h3>Transparent split</h3>
          <p>Everyone sees the estimated shared cost before confirming the plan.</p>
        </article>
      </div>
    </section>

    <section class="container section">
      <div class="section-head">
        <h2>Featured trips</h2>
        <p>Real trips from real hosts. Browse, request a seat, and travel with people who share your route.</p>
      </div>
      <div class="no-trips-banner" *ngIf="landing() && landing()!.featuredTrips.length === 0">
        <span class="no-trips-icon">🗺️</span>
        <h3>No trips available right now</h3>
        <p>Be the first to create a trip and start hosting travelers on your route.</p>
        <a class="button primary" routerLink="/host/create">Host a trip</a>
      </div>

      <div class="grid cols-3 trips-carousel" *ngIf="landing() && landing()!.featuredTrips.length > 0">
        <article class="trip-card" *ngFor="let trip of landing()!.featuredTrips">
          <div class="trip-top">
            <div>
              <h3>{{ trip.title }}</h3>
              <span>{{ trip.departureDate | date:'EEE, MMM d, y' }} at {{ trip.departureTime | readableTime }}</span>
            </div>
            <div class="chip-group">
              <span class="chip">{{ trip.seatsLeft }} seats left</span>
              <span class="gender-chip gender-{{ trip.genderPreference }}" *ngIf="trip.genderPreference && trip.genderPreference !== 'mix'">{{ trip.genderPreference === 'women_only' ? '♀ Women only' : '♂ Men only' }}</span>
            </div>
          </div>
          <p>{{ trip.description }}</p>
          <div class="tags">
            <span class="tag" *ngFor="let tag of (trip.tags || [])">{{ tag }}</span>
          </div>
          <div class="trip-meta">
            <div><span>Split</span><strong>Rs {{ trip.estimatedSplit }}</strong></div>
            <div><span>Host</span><strong>{{ trip.host.name }}</strong></div>
          </div>
          <a class="button primary" [routerLink]="['/trips', trip.id]">View trip</a>
        </article>
      </div>
    </section>

    <section class="container cta-split">
      <div class="cta-card cta-traveler">
        <div class="cta-card-icon cta-icon-blue">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        </div>
        <span class="cta-eyebrow cta-eyebrow-blue">For Travelers</span>
        <h3>Find your next shared route</h3>
        <p>Browse open trips, request a seat, and travel with people who share your route.</p>
        <a class="button primary" routerLink="/discover">Browse trips</a>
      </div>
      <div class="cta-card cta-host">
        <div class="cta-card-icon cta-icon-green">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
        </div>
        <span class="cta-eyebrow cta-eyebrow-green">For Hosts</span>
        <h3>Have a route? Share it.</h3>
        <p>Create a trip, approve travelers, plan together, and split costs clearly from the start.</p>
        <a class="button primary cta-host-btn" routerLink="/host/create">Host a trip</a>
      </div>
    </section>
  `,
  styles: [`
    .hero { display:grid; grid-template-columns:minmax(320px,1fr) 420px; gap:40px; align-items:center; padding:30px 0 40px; }
    .eyebrow { display:inline-block; margin-bottom:20px; padding:9px 12px; color:#0b5f4b; background:#e7f8f3; border-radius:999px; font-size:13px; font-weight:800; }
    h1 { margin:0; font-family:var(--font-display); font-size:clamp(44px,6vw,78px); line-height:.96; }
    .lead { margin:22px 0 30px; max-width:560px; color:var(--body); font-size:18px; line-height:1.7; }
    .actions, .tags { display:flex; flex-wrap:wrap; gap:14px; }
    .panel { padding:18px; border-radius:34px; background:rgba(255,255,255,.8); box-shadow:var(--shadow); }
    .route-card { display:block; padding:24px; border-radius:26px; color:#fff; background:linear-gradient(135deg, var(--blue), var(--mint)); text-decoration:none; transition:transform 0.15s, box-shadow 0.15s; }
    .route-card:hover { transform:translateY(-2px); box-shadow:0 20px 48px rgba(18,105,243,.28); }
    .route-card h3 { margin:8px 0 10px; font-size:28px; }
    .route-card p { margin:0 0 18px; color:rgba(255,255,255,.84); line-height:1.55; }
    .mini-label { font-size:12px; font-weight:800; opacity:.85; }
    .route-meta, .trip-meta { display:grid; grid-template-columns:repeat(3,1fr); gap:10px; }
    .route-meta div, .trip-meta div { padding:14px; border-radius:18px; background:rgba(255,255,255,.14); min-width:0; }
    .route-meta span, .trip-meta span { display:block; font-size:12px; opacity:.8; }
    .cta-strip { background:linear-gradient(135deg, var(--blue) 0%, var(--mint) 100%); padding:52px 0; }
    .cta-strip-inner { display:flex; align-items:center; justify-content:space-between; gap:32px; }
    .cta-strip-text h2 { margin:0 0 8px; font-family:var(--font-display); font-size:clamp(24px,3vw,38px); color:#fff; line-height:1.1; }
    .cta-strip-text p { margin:0; color:rgba(255,255,255,.82); font-size:16px; line-height:1.6; max-width:480px; }
    .cta-strip-actions { display:flex; gap:14px; flex-shrink:0; }
    .cta-strip-primary { background:#fff; color:#1269f3; }
    .cta-strip-primary:hover { background:#f0f4ff; }
    .cta-strip-secondary { border-color:rgba(255,255,255,.5); color:#fff; background:rgba(255,255,255,.12); }
    .cta-strip-secondary:hover { background:rgba(255,255,255,.22); }
    .trip-meta { display:grid; grid-template-columns:repeat(3,1fr); gap:10px; }
    .route-meta strong, .trip-meta strong { display:block; margin-top:4px; font-size:18px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .trust-bar { background:#f0f6ff; border-top:1px solid #dce8ff; border-bottom:1px solid #dce8ff; padding:32px 0; }
    .trust-inner { display:flex; align-items:center; justify-content:center; }
    .trust-stat { flex:1; max-width:240px; text-align:center; padding:0 24px; }
    .trust-stat strong { display:block; font-size:clamp(36px,5vw,52px); font-family:var(--font-display); color:var(--blue); line-height:1; }
    .trust-stat span { display:block; margin-top:6px; font-size:14px; color:var(--body); font-weight:700; text-transform:uppercase; letter-spacing:.04em; }
    .trust-divider { width:1px; height:52px; background:#c8d8f8; flex-shrink:0; }
    @keyframes trust-pulse { 0%,100% { opacity:1 } 50% { opacity:.25 } }
    .trust-loading strong { animation:trust-pulse 1.2s ease-in-out infinite; }
    .section { padding:56px 0; }
    .section-head { max-width:700px; margin-bottom:28px; }
    .section-head h2 { margin:0 0 10px; font-family:var(--font-display); font-size:clamp(32px,4vw,50px); line-height:1.06; }
    .section-head p { margin:0; color:var(--body); line-height:1.6; }
    .grid { display:grid; gap:18px; }
    .cols-4 { grid-template-columns:repeat(4,1fr); }
    .cols-3 { grid-template-columns:repeat(3,1fr); }
    .card, .trip-card { padding:22px; border:1px solid var(--line); border-radius:24px; background:#fff; box-shadow:0 14px 34px rgba(20,69,128,.06); }
    .card h3, .trip-card h3 { margin:0 0 10px; font-size:20px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .card p, .trip-card p { margin:0; color:var(--body); line-height:1.58; }
    .card-icon { width:48px; height:48px; display:grid; place-items:center; border-radius:16px; margin-bottom:16px; }
    .card-icon svg { width:24px; height:24px; }
    .card-icon-blue { background:#e8f0ff; color:#1269f3; }
    .card-icon-green { background:#e7f8f3; color:#0b5f4b; }
    .card-icon-purple { background:#f0ebff; color:#6c35d4; }
    .card-icon-orange { background:#fff4e6; color:#c2610c; }
    .trip-top { display:flex; justify-content:space-between; gap:12px; margin-bottom:14px; }
    .trip-top > div:first-child { min-width:0; overflow:hidden; }
    .trip-top span { color:var(--body); font-size:12px; font-weight:700; }
    .chip-group { display:flex; flex-direction:column; gap:6px; align-items:flex-end; flex-shrink:0; }
    .gender-chip { height:fit-content; padding:5px 9px; border-radius:999px; font-size:11px; font-weight:800; }
    .gender-women_only { background:#fdf0f8; color:#b0388a; }
    .gender-men_only  { background:#eef3ff; color:#2a5bd7; }
    .chip { height:fit-content; padding:7px 10px; color:#0b5f4b; background:#e8faf4; border-radius:999px; font-size:12px; font-weight:800; }
    .trip-meta { margin:16px 0; grid-template-columns:repeat(2,1fr); }
    @media (max-width: 980px) {
      .hero { grid-template-columns:1fr; }
      .cols-4 { grid-template-columns:repeat(2,1fr); }
      .cols-3 { grid-template-columns:repeat(2,1fr); }
    }
    @media (max-width: 760px) {
      .cols-4 { grid-template-columns:1fr; }
      .panel { display:none; }
      .hero { padding:24px 0 32px; }
      .cta-strip-inner { flex-direction:column; gap:20px; }
      .cta-strip-actions { width:100%; justify-content:center; }
      .trips-carousel { display:flex; overflow-x:auto; scroll-snap-type:x mandatory; -webkit-overflow-scrolling:touch; gap:14px; padding-bottom:8px; scrollbar-width:none; }
      .trips-carousel::-webkit-scrollbar { display:none; }
      .trips-carousel .trip-card { min-width:80vw; max-width:80vw; scroll-snap-align:start; flex-shrink:0; overflow:hidden; }
      .trust-bar { padding:24px 0; }
      .trust-divider { height:36px; }
      .trust-stat { padding:0 16px; }
      .cta-split { grid-template-columns:1fr; }
    }
    .cta-split { display:grid; grid-template-columns:1fr 1fr; gap:20px; padding-bottom:64px; }
    .cta-card { padding:36px; border-radius:28px; display:flex; flex-direction:column; }
    .cta-traveler { background:linear-gradient(135deg,#eef3ff 0%,#f5f8ff 100%); border:1px solid #c5d4f8; }
    .cta-host { background:linear-gradient(135deg,#e7f8f3 0%,#f0faf7 100%); border:1px solid #b3e8d8; }
    .cta-card-icon { width:52px; height:52px; border-radius:18px; display:grid; place-items:center; margin-bottom:20px; }
    .cta-card-icon svg { width:26px; height:26px; }
    .cta-icon-blue { background:#1269f3; color:#fff; }
    .cta-icon-green { background:#0b5f4b; color:#fff; }
    .cta-eyebrow { display:block; font-size:12px; font-weight:800; text-transform:uppercase; letter-spacing:.06em; margin-bottom:10px; }
    .cta-eyebrow-blue { color:#1269f3; }
    .cta-eyebrow-green { color:#0b5f4b; }
    .cta-card h3 { margin:0 0 12px; font-family:var(--font-display); font-size:clamp(24px,2.5vw,32px); line-height:1.1; color:var(--ink); }
    .cta-card p { margin:0 0 28px; color:var(--body); line-height:1.6; flex:1; }
    .cta-host-btn { background:#0b5f4b; box-shadow:0 8px 24px rgba(11,95,75,.25); }
    .cta-host-btn:hover { background:#094d3c; }
    @media (max-width:760px) { .cta-split { grid-template-columns:1fr; } .cta-card { padding:24px; } }
    .no-trips-banner { display:flex; flex-direction:column; align-items:center; text-align:center; padding:48px 24px; border:1.5px dashed var(--line); border-radius:24px; background:#fafbff; }
    .no-trips-icon { font-size:40px; margin-bottom:16px; }
    .no-trips-banner h3 { margin:0 0 8px; font-size:20px; color:var(--ink); }
    .no-trips-banner p { margin:0 0 24px; color:var(--body); line-height:1.6; max-width:380px; }
  `]
})
export class LandingPageComponent {
  private readonly api = inject(ApiService);
  readonly landing = signal<LandingData | null>(null);
  readonly heroTrip = signal<Trip | null>(null);

  constructor() {
    this.api.getLanding().subscribe((data) => {
      this.landing.set(data);
      this.heroTrip.set(data.featuredTrips.find(t => t.status === 'open') ?? data.featuredTrips[0] ?? null);
    });
  }
}
