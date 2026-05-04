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
        <div class="stats">
          <div class="stat-card" [class.stat-loading]="!landing()">
            <strong>{{ landing() ? landing()!.stats.openTrips : '–' }}</strong>
            <span>open trips</span>
          </div>
          <div class="stat-card" [class.stat-loading]="!landing()">
            <strong>{{ landing() ? landing()!.stats.activeHosts : '–' }}</strong>
            <span>active hosts</span>
          </div>
          <div class="stat-card" [class.stat-loading]="!landing()">
            <strong>{{ landing() ? landing()!.stats.verifiedTravelers : '–' }}</strong>
            <span>verified travelers</span>
          </div>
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

    <section class="container section">
      <div class="section-head">
        <h2>What makes Tripshare useful</h2>
        <p>It is not just a chat room and not just a listing board. It is a clear, host-led shared trip flow.</p>
      </div>
      <div class="grid cols-4">
        <article class="card">
          <h3>Route discovery</h3>
          <p>Search trips by origin, destination, date, budget, and vibe.</p>
        </article>
        <article class="card">
          <h3>Request approval</h3>
          <p>Hosts decide who joins, which keeps the group more intentional and comfortable.</p>
        </article>
        <article class="card">
          <h3>Trip planning chat</h3>
          <p>Approved travelers can sort timings, pickup points, and stay details together.</p>
        </article>
        <article class="card">
          <h3>Transparent split</h3>
          <p>Everyone sees the estimated shared cost before confirming the plan.</p>
        </article>
      </div>
    </section>

    <section class="container section">
      <div class="section-head">
        <h2>Featured trips</h2>
        <p>These sample routes come directly from the backend API and link into the full trip detail flow.</p>
      </div>
      <div class="grid cols-3" *ngIf="landing()">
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
  `,
  styles: [`
    .hero { display:grid; grid-template-columns:minmax(320px,1fr) 420px; gap:40px; align-items:center; padding:30px 0 40px; }
    .eyebrow { display:inline-block; margin-bottom:20px; padding:9px 12px; color:#0b5f4b; background:#e7f8f3; border-radius:999px; font-size:13px; font-weight:800; }
    h1 { margin:0; font-family:var(--font-display); font-size:clamp(44px,6vw,78px); line-height:.96; }
    .lead { margin:22px 0 30px; max-width:560px; color:var(--body); font-size:18px; line-height:1.7; }
    .actions, .stats, .tags { display:flex; flex-wrap:wrap; gap:14px; }
    .panel { padding:18px; border-radius:34px; background:rgba(255,255,255,.8); box-shadow:var(--shadow); }
    .route-card { display:block; padding:24px; border-radius:26px; color:#fff; background:linear-gradient(135deg, var(--blue), var(--mint)); text-decoration:none; transition:transform 0.15s, box-shadow 0.15s; }
    .route-card:hover { transform:translateY(-2px); box-shadow:0 20px 48px rgba(18,105,243,.28); }
    .route-card h3 { margin:8px 0 10px; font-size:28px; }
    .route-card p { margin:0 0 18px; color:rgba(255,255,255,.84); line-height:1.55; }
    .mini-label { font-size:12px; font-weight:800; opacity:.85; }
    .route-meta, .trip-meta { display:grid; grid-template-columns:repeat(3,1fr); gap:10px; }
    .route-meta div, .trip-meta div, .stat-card { padding:14px; border-radius:18px; background:rgba(255,255,255,.14); }
    .route-meta span, .trip-meta span, .stat-card span { display:block; font-size:12px; opacity:.8; }
    .route-meta strong, .trip-meta strong, .stat-card strong { display:block; margin-top:4px; font-size:18px; }
    @keyframes stat-pulse { 0%,100% { opacity:1 } 50% { opacity:.3 } }
    .stat-loading strong { animation:stat-pulse 1.2s ease-in-out infinite; }
    .section { padding:56px 0; }
    .section-head { max-width:700px; margin-bottom:28px; }
    .section-head h2 { margin:0 0 10px; font-family:var(--font-display); font-size:clamp(32px,4vw,50px); line-height:1.06; }
    .section-head p { margin:0; color:var(--body); line-height:1.6; }
    .grid { display:grid; gap:18px; }
    .cols-4 { grid-template-columns:repeat(4,1fr); }
    .cols-3 { grid-template-columns:repeat(3,1fr); }
    .card, .trip-card { padding:22px; border:1px solid var(--line); border-radius:24px; background:#fff; box-shadow:0 14px 34px rgba(20,69,128,.06); }
    .card h3, .trip-card h3 { margin:0 0 10px; font-size:20px; }
    .card p, .trip-card p { margin:0; color:var(--body); line-height:1.58; }
    .trip-top { display:flex; justify-content:space-between; gap:12px; margin-bottom:14px; }
    .trip-top span { color:var(--body); font-size:12px; font-weight:700; }
    .chip-group { display:flex; flex-direction:column; gap:6px; align-items:flex-end; flex-shrink:0; }
    .gender-chip { height:fit-content; padding:5px 9px; border-radius:999px; font-size:11px; font-weight:800; }
    .gender-women_only { background:#fdf0f8; color:#b0388a; }
    .gender-men_only  { background:#eef3ff; color:#2a5bd7; }
    .chip { height:fit-content; padding:7px 10px; color:#0b5f4b; background:#e8faf4; border-radius:999px; font-size:12px; font-weight:800; }
    .trip-meta { margin:16px 0; grid-template-columns:repeat(2,1fr); }
    @media (max-width: 980px) { .hero, .cols-4, .cols-3 { grid-template-columns:1fr; } }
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
