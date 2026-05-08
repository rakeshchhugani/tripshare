import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../services/api.service';
import { LandingData, Trip } from '../models';

type Avatar = { color: string; initial: string };

type TripCard = {
  id?: number;
  title: string;
  date: string;
  location: string;
  price: string;
  seatsLeft: string;
  scene: string;
  badgeTone: string;
  avatars: Avatar[];
  extra: string;
};

type DestinationCard = {
  name: string;
  trips: string;
  scene: string;
};

const HERO_AVATARS: Avatar[] = [
  { color: 'linear-gradient(135deg,#f59e0b,#fb7185)', initial: 'R' },
  { color: 'linear-gradient(135deg,#0ea5e9,#2563eb)', initial: 'A' },
  { color: 'linear-gradient(135deg,#22c55e,#14b8a6)', initial: 'M' },
  { color: 'linear-gradient(135deg,#f97316,#8b5cf6)', initial: 'S' },
];

const TRIP_CARDS: TripCard[] = [
  {
    title: 'Manali Road Trip',
    date: 'May 24 - May 28',
    location: 'Himachal Pradesh',
    price: '₹3,650',
    seatsLeft: '6 seats left',
    scene: 'scene-manali',
    badgeTone: 'tone-green',
    avatars: HERO_AVATARS,
    extra: '+4'
  },
  {
    title: 'Goa Workation',
    date: 'May 30 - Jun 6',
    location: 'Goa',
    price: '₹4,200',
    seatsLeft: '4 seats left',
    scene: 'scene-goa',
    badgeTone: 'tone-blue',
    avatars: HERO_AVATARS,
    extra: '+6'
  },
  {
    title: 'Spiti Expedition',
    date: 'Jun 10 - Jun 16',
    location: 'Himachal Pradesh',
    price: '₹5,100',
    seatsLeft: '3 seats left',
    scene: 'scene-spiti',
    badgeTone: 'tone-purple',
    avatars: HERO_AVATARS,
    extra: '+3'
  }
];

const DESTINATION_CARDS: DestinationCard[] = [
  { name: 'Kasol', trips: '12 Trips', scene: 'scene-kasol' },
  { name: 'Leh Ladakh', trips: '18 Trips', scene: 'scene-leh' },
  { name: 'Tirthan Valley', trips: '9 Trips', scene: 'scene-tirthan' },
  { name: 'Rishikesh', trips: '14 Trips', scene: 'scene-rishikesh' },
  { name: 'Coorg', trips: '8 Trips', scene: 'scene-coorg' }
];

@Component({
  standalone: true,
  selector: 'app-landing-page',
  imports: [CommonModule, RouterLink],
  template: `
    <div class="lp-page">
      <section class="lp-hero">
        <div class="lp-hero-grid">
          <div class="lp-hero-copy">
            <h1 class="lp-title">
              <span class="lp-line">Travel</span>
              <span class="lp-line lp-line-blue">together,</span>
              <span class="lp-line">not alone.</span>
            </h1>

            <p class="lp-subtitle">
              Discover verified travelers, shared itineraries, and transparent trip costs.
            </p>

            <div class="lp-features">
              <div class="lp-feature">
                <span class="lp-feature-ic lp-ic-blue" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                    <circle cx="9" cy="7" r="4"/>
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
                    <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
                  </svg>
                </span>
                <span>Meet like-minded travelers</span>
              </div>

              <div class="lp-feature">
                <span class="lp-feature-ic lp-ic-green" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                    <polyline points="9 12 11 14 15 10"/>
                  </svg>
                </span>
                <span>Verified &amp; safe community</span>
              </div>

              <div class="lp-feature">
                <span class="lp-feature-ic lp-ic-mint" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="2" y="5" width="20" height="14" rx="2"/>
                    <line x1="2" y1="10" x2="22" y2="10"/>
                  </svg>
                </span>
                <span>Split costs, travel more</span>
              </div>
            </div>

            <div class="lp-actions">
              <a class="lp-btn lp-btn-primary" routerLink="/discover">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="11" cy="11" r="8"/>
                  <line x1="21" y1="21" x2="16.65" y2="16.65"/>
                </svg>
                Browse trips
              </a>
              <a class="lp-btn lp-btn-outline" routerLink="/host/create">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="12" cy="12" r="10"/>
                  <line x1="12" y1="8" x2="12" y2="16"/>
                  <line x1="8" y1="12" x2="16" y2="12"/>
                </svg>
                Host a trip
              </a>
            </div>
          </div>

          <div class="lp-hero-visual" aria-hidden="true">
            <div class="lp-hero-photo"></div>
          </div>
        </div>
      </section>

      <section class="lp-stats">
        <div class="lp-stat">
          <div class="lp-stat-ic lp-sic-green">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
              <circle cx="9" cy="7" r="4"/>
              <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
              <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
            </svg>
          </div>
          <div>
            <strong>1,200+</strong>
            <span>Active travelers</span>
          </div>
        </div>

        <div class="lp-stat">
          <div class="lp-stat-ic lp-sic-blue">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="2" y="7" width="20" height="14" rx="2"/>
              <path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/>
            </svg>
          </div>
          <div>
            <strong>80+</strong>
            <span>Hosted trips</span>
          </div>
        </div>

        <div class="lp-stat">
          <div class="lp-stat-ic lp-sic-yellow">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
            </svg>
          </div>
          <div>
            <strong>4.8/5</strong>
            <span>From 650+ reviews</span>
          </div>
        </div>

        <div class="lp-stat">
          <div class="lp-stat-ic lp-sic-purple">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            </svg>
          </div>
          <div>
            <strong>100%</strong>
            <span>Verified profiles</span>
          </div>
        </div>
      </section>

      <section class="lp-section">
        <div class="lp-section-head">
          <h2>Upcoming trips</h2>
          <a routerLink="/discover" class="lp-view-all">
            View all
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="9 18 15 12 9 6"/>
            </svg>
          </a>
        </div>

        <div class="lp-trip-grid">
          <a class="lp-trip-card" *ngFor="let trip of tripCards()" [routerLink]="trip.id ? ['/trips', trip.id] : '/discover'">
            <div class="lp-trip-media" [ngClass]="trip.scene">
              <div class="lp-trip-scrim"></div>
              <span class="lp-trip-badge" [ngClass]="trip.badgeTone">{{ trip.seatsLeft }}</span>

              <div class="lp-trip-copy">
                <h3>{{ trip.title }}</h3>
                <span class="lp-trip-line">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="3" y="4" width="18" height="18" rx="2"/>
                    <line x1="16" y1="2" x2="16" y2="6"/>
                    <line x1="8" y1="2" x2="8" y2="6"/>
                    <line x1="3" y1="10" x2="21" y2="10"/>
                  </svg>
                  {{ trip.date }}
                </span>
                <span class="lp-trip-line">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                    <circle cx="12" cy="10" r="3"/>
                  </svg>
                  {{ trip.location }}
                </span>
              </div>

              <div class="lp-trip-bottom">
                <strong>{{ trip.price }} <span>/ person</span></strong>
                <div class="lp-trip-avs">
                  <span class="lp-trip-av" *ngFor="let av of trip.avatars" [style.background]="av.color">{{ av.initial }}</span>
                  <span class="lp-trip-extra">{{ trip.extra }}</span>
                </div>
              </div>
            </div>
          </a>
        </div>
      </section>

      <section class="lp-section">
        <div class="lp-section-head">
          <h2>Popular destinations</h2>
        </div>

        <div class="lp-destination-row">
          <a class="lp-destination" *ngFor="let dest of destinations" routerLink="/discover">
            <div class="lp-destination-media" [ngClass]="dest.scene">
              <div class="lp-trip-scrim lp-dest-scrim"></div>
              <span class="lp-destination-name">{{ dest.name }}</span>
              <span class="lp-destination-count">{{ dest.trips }}</span>
            </div>
          </a>

          <a class="lp-explore-more" routerLink="/discover">
            <span class="lp-explore-circle">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                <line x1="5" y1="12" x2="19" y2="12"/>
                <polyline points="12 5 19 12 12 19"/>
              </svg>
            </span>
            <span>Explore more</span>
          </a>
        </div>
      </section>

      <section class="lp-values">
        <div class="lp-value">
          <span class="lp-value-ic lp-value-teal">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
              <circle cx="9" cy="7" r="4"/>
              <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
              <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
            </svg>
          </span>
          <div class="lp-value-copy">
            <strong>Real People</strong>
            <span>Connect with verified travelers</span>
          </div>
        </div>

        <div class="lp-value">
          <span class="lp-value-ic lp-value-teal">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="18" cy="5" r="3"/>
              <circle cx="6" cy="12" r="3"/>
              <circle cx="18" cy="19" r="3"/>
              <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/>
              <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>
            </svg>
          </span>
          <div class="lp-value-copy">
            <strong>Real Routes</strong>
            <span>Handpicked itineraries</span>
          </div>
        </div>

        <div class="lp-value">
          <span class="lp-value-ic lp-value-orange">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
              <line x1="12" y1="1" x2="12" y2="23"/>
              <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
            </svg>
          </span>
          <div class="lp-value-copy">
            <strong>Fair Costs</strong>
            <span>Transparent cost sharing</span>
          </div>
        </div>

        <div class="lp-value">
          <span class="lp-value-ic lp-value-pink">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
            </svg>
          </span>
          <div class="lp-value-copy">
            <strong>Real Memories</strong>
            <span>Trips, friends &amp; stories to cherish</span>
          </div>
        </div>
      </section>
    </div>
  `,
  styles: [`
    :host {
      display: block;
      color: var(--ink);
      // background:
      //   radial-gradient(circle at 16% 0%, rgba(255,255,255,.95) 0 40%, transparent 41%),
      //   linear-gradient(180deg, #e8f3ff 0%, #f8fbff 14%, #ffffff 44%, #f7f9fd 100%);
    }

    .lp-page {
      overflow: hidden;
      padding-bottom: 92px;
    }

    .lp-hero {
      position: relative;
      padding: 8px 20px 22px;
    }

    .lp-hero-grid {
      display: grid;
      grid-template-columns: minmax(0, 1.03fr) minmax(0, 0.97fr);
      align-items: stretch;
      margin-top: 10px;
      min-height: 540px;
      position: relative;
    }

    .lp-hero-copy {
      position: relative;
      z-index: 2;
      padding-top: 30px;
      padding-right: 10px;
      max-width: 100%;
    }

    .lp-title {
      margin: 0;
      color: #0b1220;
      font-size: clamp(4.35rem, 15.5vw, 5.9rem);
      line-height: 0.9;
      font-weight: 900;
      letter-spacing: -0.075em;
    }

    .lp-line {
      display: block;
    }

    .lp-line-blue {
      color: #1b64f2;
    }

    .lp-subtitle {
      margin: 22px 0 0;
      max-width: 15ch;
      font-size: 18px;
      line-height: 1.42;
      color: #475569;
      font-weight: 500;
      letter-spacing: -0.02em;
    }

    .lp-features {
      display: flex;
      flex-direction: column;
      gap: 10px;
      margin-top: 22px;
    }

    .lp-feature {
      display: flex;
      align-items: center;
      gap: 12px;
      color: #475569;
      font-size: 15px;
      font-weight: 700;
      line-height: 1.25;
    }

    .lp-feature-ic {
      width: 42px;
      height: 42px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      flex: 0 0 auto;
      box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.55);
    }

    .lp-feature-ic svg {
      width: 20px;
      height: 20px;
    }

    .lp-ic-blue {
      background: #e8f0ff;
      color: #1b64f2;
    }

    .lp-ic-green {
      background: #eaf8f2;
      color: #1b7f5c;
    }

    .lp-ic-mint {
      background: #eaf7ef;
      color: #1c8a69;
    }

    .lp-actions {
      display: flex;
      gap: 12px;
      align-items: center;
      margin-top: 22px;
      flex-wrap: wrap;
    }

    .lp-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      min-height: 56px;
      padding: 0 18px;
      border-radius: 16px;
      font-size: 16px;
      font-weight: 800;
      text-decoration: none;
      letter-spacing: -0.03em;
      white-space: nowrap;
      transition: transform 0.12s ease, box-shadow 0.12s ease, border-color 0.12s ease;
    }

    .lp-btn svg {
      width: 18px;
      height: 18px;
      flex: 0 0 auto;
    }

    .lp-btn-primary {
      background: linear-gradient(180deg, #1b72f5 0%, #135ff0 100%);
      color: #fff;
      box-shadow: 0 16px 28px rgba(18, 105, 243, 0.32);
    }

    .lp-btn-outline {
      background: rgba(255, 255, 255, 0.88);
      color: #135ff0;
      border: 1.5px solid #c9d6e9;
    }

    .lp-btn:hover {
      transform: translateY(-1px);
    }

    .lp-hero-visual {
      position: relative;
      min-height: 540px;
      overflow: hidden;
    }

    .lp-hero-photo {
      position: absolute;
      inset: 0 -18px 0 -6px;
      border-radius: 0 0 0 42px;
      overflow: hidden;
      background:
        linear-gradient(90deg, rgba(248,251,255,0.94) 0%, rgba(248,251,255,0.42) 34%, rgba(248,251,255,0) 58%),
        url('https://images.unsplash.com/photo-1527631746610-bca00a040d60?auto=format&fit=crop&w=900&q=80') center / cover no-repeat;
      box-shadow: inset 0 0 0 1px rgba(255,255,255,0.18);
    }

    .lp-stats {
      margin: 0 20px 18px;
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      background: rgba(255, 255, 255, 0.97);
      border: 1px solid #e9eff8;
      border-radius: 24px;
      box-shadow: 0 18px 36px rgba(17, 51, 87, 0.08);
      overflow: hidden;
    }

    .lp-stat {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 14px 12px;
      border-right: 1px solid #eef3fb;
      min-width: 0;
    }

    .lp-stat:last-child {
      border-right: 0;
    }

    .lp-stat-ic {
      width: 44px;
      height: 44px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      flex: 0 0 auto;
    }

    .lp-stat-ic svg {
      width: 20px;
      height: 20px;
    }

    .lp-sic-green { background: #e7f8f1; color: #167457; }
    .lp-sic-blue { background: #e8f0ff; color: #1b64f2; }
    .lp-sic-yellow { background: #fff2d9; color: #ef9b0f; }
    .lp-sic-purple { background: #efe8ff; color: #7d42e7; }

    .lp-stat strong {
      display: block;
      color: #0f172a;
      font-size: 20px;
      font-weight: 900;
      letter-spacing: -0.05em;
      line-height: 1;
    }

    .lp-stat span {
      display: block;
      margin-top: 3px;
      color: #475569;
      font-size: 11px;
      font-weight: 700;
      line-height: 1.15;
    }

    .lp-section {
      padding: 6px 20px 0;
    }

    .lp-section-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 14px;
    }

    .lp-section-head h2 {
      margin: 0;
      color: #112038;
      font-size: 19px;
      font-weight: 900;
      letter-spacing: -0.04em;
    }

    .lp-view-all {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      color: #1b64f2;
      text-decoration: none;
      font-size: 14px;
      font-weight: 800;
    }

    .lp-view-all svg {
      width: 16px;
      height: 16px;
    }

    .lp-trip-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
    }

    .lp-trip-card {
      min-width: 0;
      height: 282px;
      border-radius: 22px;
      overflow: hidden;
      box-shadow: 0 20px 34px rgba(15, 23, 42, 0.14);
      background: #d2dcef;
      position: relative;
      color: inherit;
      display: block;
      text-decoration: none;
    }

    .lp-trip-media {
      position: absolute;
      inset: 0;
      border-radius: inherit;
      overflow: hidden;
      color: #fff;
    }

    .lp-trip-media::before,
    .lp-trip-media::after {
      content: '';
      position: absolute;
      inset: 0;
      pointer-events: none;
    }

    .lp-trip-media::before {
      background:
        linear-gradient(180deg, rgba(255,255,255,0) 0 36%, rgba(0,0,0,0.05) 50%, rgba(0,0,0,0.8) 100%);
      z-index: 1;
    }

    .lp-trip-media::after {
      z-index: 0;
      opacity: 0.98;
    }

    .scene-manali::after {
      background:
        linear-gradient(180deg, #b6d5fb 0%, #dcecff 35%, #87a5c7 36%, #6b89a6 58%, #41556b 59%, #32424f 100%),
        linear-gradient(115deg, transparent 0 44%, #15181d 45% 52%, transparent 53%),
        linear-gradient(160deg, transparent 0 70%, #6a5542 71% 76%, transparent 77%),
        linear-gradient(180deg, transparent 0 63%, #5c412d 64% 72%, #2a1b14 73% 100%);
    }

    .scene-goa::after {
      background:
        linear-gradient(180deg, #a9d3ff 0%, #dff1ff 34%, #7e99bd 35%, #5d7797 52%, #33495e 53%, #17222f 100%),
        linear-gradient(165deg, transparent 0 46%, #2e3440 47% 54%, transparent 55%),
        linear-gradient(180deg, transparent 0 56%, #d8d0c7 57% 67%, #2d2d2d 68% 100%),
        radial-gradient(circle at 74% 76%, rgba(255,255,255,0.84) 0 7%, transparent 8%);
    }

    .scene-spiti::after {
      background:
        linear-gradient(180deg, #bbd8ff 0%, #edf7ff 33%, #90a9c4 34%, #6f879f 55%, #4a5d70 56%, #2b333d 100%),
        linear-gradient(160deg, transparent 0 38%, #3f4d5f 39% 47%, transparent 48%),
        linear-gradient(115deg, transparent 0 63%, #7f705c 64% 70%, transparent 71%),
        radial-gradient(circle at 27% 76%, rgba(255,255,255,0.3) 0 10%, transparent 11%);
    }

    .lp-trip-scrim {
      position: absolute;
      inset: 0;
      z-index: 1;
      background: linear-gradient(180deg, transparent 0 43%, rgba(0,0,0,.58) 67%, rgba(0,0,0,.84) 100%);
    }

    .lp-trip-badge {
      position: absolute;
      top: 10px;
      left: 10px;
      z-index: 2;
      padding: 6px 10px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 900;
      line-height: 1;
      letter-spacing: -0.02em;
    }

    .tone-green { background: rgba(9, 92, 65, 0.92); color: #f4fffa; }
    .tone-blue { background: rgba(24, 91, 162, 0.92); color: #eff7ff; }
    .tone-purple { background: rgba(96, 62, 154, 0.92); color: #f8f2ff; }

    .lp-trip-copy {
      position: absolute;
      left: 14px;
      right: 14px;
      bottom: 56px;
      z-index: 2;
    }

    .lp-trip-copy h3 {
      margin: 0 0 6px;
      font-size: 17px;
      line-height: 1.15;
      font-weight: 900;
      letter-spacing: -0.04em;
      color: #fff;
    }

    .lp-trip-line {
      display: flex;
      align-items: center;
      gap: 5px;
      margin-top: 5px;
      color: rgba(255, 255, 255, 0.93);
      font-size: 12px;
      font-weight: 700;
      line-height: 1.2;
    }

    .lp-trip-line svg {
      width: 13px;
      height: 13px;
      flex: 0 0 auto;
    }

    .lp-trip-bottom {
      position: absolute;
      left: 14px;
      right: 14px;
      bottom: 14px;
      z-index: 2;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }

    .lp-trip-bottom strong {
      color: #fff;
      font-size: 15px;
      font-weight: 900;
      letter-spacing: -0.03em;
      white-space: nowrap;
    }

    .lp-trip-bottom strong span {
      color: rgba(255,255,255,.88);
      font-size: 12px;
      font-weight: 700;
    }

    .lp-trip-avs {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      white-space: nowrap;
    }

    .lp-trip-av {
      width: 22px;
      height: 22px;
      margin-left: -6px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      color: #fff;
      border: 1.5px solid rgba(255,255,255,.92);
      font-size: 8px;
      font-weight: 800;
      box-shadow: 0 6px 12px rgba(15, 23, 42, 0.2);
    }

    .lp-trip-av:first-child {
      margin-left: 0;
    }

    .lp-trip-extra {
      margin-left: 4px;
      color: rgba(255,255,255,.9);
      font-size: 11px;
      font-weight: 800;
    }

    .lp-destination-row {
      display: flex;
      align-items: stretch;
      gap: 10px;
      overflow-x: auto;
      padding-bottom: 6px;
      scrollbar-width: none;
    }

    .lp-destination-row::-webkit-scrollbar {
      display: none;
    }

    .lp-destination {
      display: block;
      flex: 0 0 auto;
      width: 114px;
      text-decoration: none;
    }

    .lp-destination-media {
      position: relative;
      height: 102px;
      border-radius: 18px;
      overflow: hidden;
      box-shadow: 0 16px 24px rgba(15, 23, 42, 0.12);
      color: #fff;
      background: #d2dcef;
    }

    .lp-destination-media::before,
    .lp-destination-media::after {
      content: '';
      position: absolute;
      inset: 0;
      pointer-events: none;
    }

    .lp-destination-media::before {
      background: linear-gradient(180deg, rgba(255,255,255,0) 0 42%, rgba(0,0,0,.5) 100%);
      z-index: 1;
    }

    .lp-destination-media::after {
      z-index: 0;
      opacity: 0.98;
    }

    .scene-kasol::after {
      background:
        linear-gradient(180deg, #bfdcff 0%, #eaf5ff 34%, #89a7c5 35%, #5c7b98 58%, #3a536a 59%, #243240 100%),
        linear-gradient(170deg, transparent 0 46%, #5a422f 47% 55%, transparent 56%),
        radial-gradient(circle at 72% 72%, rgba(15,23,42,.7) 0 10%, transparent 11%);
    }

    .scene-leh::after {
      background:
        linear-gradient(180deg, #b7d2ef 0%, #dceaf7 35%, #839cb7 36%, #5f748d 57%, #334356 58%, #1f2733 100%),
        linear-gradient(160deg, transparent 0 34%, #a98258 35% 43%, transparent 44%),
        radial-gradient(circle at 68% 68%, rgba(255,255,255,.92) 0 7%, transparent 8%);
    }

    .scene-tirthan::after {
      background:
        linear-gradient(180deg, #b2d4ff 0%, #eff8ff 30%, #92b28f 31%, #5c8262 53%, #37503a 54%, #1f2b21 100%),
        linear-gradient(150deg, transparent 0 58%, #345d69 59% 68%, transparent 69%),
        radial-gradient(circle at 24% 66%, rgba(255,255,255,.72) 0 8%, transparent 9%);
    }

    .scene-rishikesh::after {
      background:
        linear-gradient(180deg, #c4e0ff 0%, #f3fbff 29%, #90a7b7 30%, #607183 48%, #364150 49%, #1f2730 100%),
        linear-gradient(180deg, transparent 0 58%, #17473f 59% 70%, #162c22 71% 100%),
        radial-gradient(circle at 64% 70%, rgba(255,255,255,.78) 0 8%, transparent 9%);
    }

    .scene-coorg::after {
      background:
        linear-gradient(180deg, #b8d9ff 0%, #edf8ff 30%, #8fa57a 31%, #64835f 52%, #3a5240 53%, #243126 100%),
        linear-gradient(160deg, transparent 0 58%, #7b6141 59% 68%, transparent 69%),
        radial-gradient(circle at 76% 64%, rgba(255,255,255,.72) 0 8%, transparent 9%);
    }

    .lp-dest-scrim {
      background: linear-gradient(180deg, transparent 0 30%, rgba(0,0,0,.6) 100%);
    }

    .lp-destination-name {
      position: absolute;
      left: 10px;
      right: 10px;
      bottom: 26px;
      z-index: 2;
      font-size: 16px;
      font-weight: 900;
      line-height: 1.08;
      letter-spacing: -0.04em;
      color: #fff;
    }

    .lp-destination-count {
      position: absolute;
      left: 10px;
      bottom: 8px;
      z-index: 2;
      font-size: 11px;
      font-weight: 700;
      color: rgba(255,255,255,.88);
    }

    .lp-explore-more {
      flex: 0 0 auto;
      width: 110px;
      border: 1.5px dashed #d5e4fb;
      border-radius: 18px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-direction: column;
      gap: 10px;
      text-decoration: none;
      color: #1b64f2;
      background: rgba(255,255,255,.76);
    }

    .lp-explore-circle {
      width: 42px;
      height: 42px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      border: 2px solid #1b64f2;
      color: #1b64f2;
      background: #fff;
    }

    .lp-explore-circle svg {
      width: 20px;
      height: 20px;
    }

    .lp-explore-more span:last-child {
      font-size: 14px;
      font-weight: 800;
      line-height: 1;
    }

    .lp-values {
      margin: 16px 20px 0;
      padding: 14px 14px;
      border-radius: 24px;
      background: linear-gradient(180deg, #eef9f1 0%, #f8fcf8 100%);
      border: 1px solid #dfece1;
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 10px;
    }

    .lp-value {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }

    .lp-value-ic {
      width: 46px;
      height: 46px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      flex: 0 0 auto;
      box-shadow: inset 0 0 0 1px rgba(255,255,255,.55);
    }

    .lp-value-ic svg {
      width: 20px;
      height: 20px;
    }

    .lp-value-teal {
      background: #e8f7f1;
      color: #167457;
    }

    .lp-value-orange {
      background: #fff2de;
      color: #e68a16;
    }

    .lp-value-pink {
      background: #fde9ef;
      color: #d14f74;
    }

    .lp-value-copy {
      min-width: 0;
    }

    .lp-value-copy strong {
      display: block;
      color: #0f5132;
      font-size: 14px;
      font-weight: 900;
      line-height: 1.2;
      letter-spacing: -0.03em;
    }

    .lp-value-copy span {
      display: block;
      margin-top: 2px;
      color: #4f6575;
      font-size: 11px;
      line-height: 1.25;
      font-weight: 600;
    }

    @media (max-width: 760px) {
      .lp-hero {
        padding: 4px 20px 18px;
      }

      .lp-hero-grid {
        margin-top: 12px;
        min-height: 540px;
      }

      .lp-title {
        font-size: clamp(4.1rem, 16vw, 5.5rem);
      }

      .lp-subtitle {
        font-size: 17px;
      }

      .lp-feature {
        font-size: 14px;
      }

      .lp-btn {
        min-height: 54px;
        padding: 0 16px;
        font-size: 15px;
      }

      .lp-stats {
        margin: 0 20px 18px;
      }

      .lp-stat {
        padding: 12px 10px;
        gap: 8px;
      }

      .lp-stat-ic {
        width: 42px;
        height: 42px;
      }

      .lp-stat strong {
        font-size: 18px;
      }

      .lp-stat span {
        font-size: 10px;
      }

      .lp-trip-card {
        height: 272px;
      }

      .lp-destination {
        width: 104px;
      }

      .lp-explore-more {
        width: 104px;
      }

      .lp-values {
        margin-top: 14px;
      }
    }

    @media (max-width: 560px) {
      .lp-hero-grid {
        grid-template-columns: minmax(0, 1.04fr) minmax(0, 0.96fr);
        min-height: 500px;
      }

      .lp-hero-copy {
        padding-top: 20px;
      }

      .lp-title {
        font-size: clamp(3.75rem, 15vw, 5rem);
      }

      .lp-subtitle {
        max-width: 15.5ch;
        font-size: 16px;
      }

      .lp-features {
        gap: 9px;
      }

      .lp-feature-ic {
        width: 38px;
        height: 38px;
      }

      .lp-feature-ic svg {
        width: 18px;
        height: 18px;
      }

      .lp-actions {
        gap: 10px;
      }

      .lp-btn {
        min-height: 50px;
        font-size: 14px;
      }

      .lp-trip-grid {
        gap: 10px;
      }

      .lp-trip-card {
        height: 268px;
      }

      .lp-section-head h2 {
        font-size: 18px;
      }

    }

    @media (max-width: 420px) {
      .lp-hero {
        padding: 2px 16px 16px;
      }

      .lp-hero-grid {
        margin-top: 10px;
      }

      .lp-subtitle {
        max-width: 14.5ch;
      }

      .lp-section,
      .lp-stats,
      .lp-values {
        margin-left: 16px;
        margin-right: 16px;
      }

      .lp-section {
        padding-left: 16px;
        padding-right: 16px;
      }
    }
  `]
})
export class LandingPageComponent {
  private readonly api = inject(ApiService);
  readonly landing = signal<LandingData | null>(null);

  readonly tripCards = computed(() => {
    const featured = this.landing()?.featuredTrips ?? [];
    if (!featured.length) return TRIP_CARDS;
    return featured.slice(0, 3).map((trip, index) => this.toTripCard(trip, index));
  });

  readonly destinations = DESTINATION_CARDS;

  constructor() {
    this.api.getLanding().subscribe(data => this.landing.set(data));
  }

  private toTripCard(trip: Trip, index: number): TripCard {
    const fallback = TRIP_CARDS[index % TRIP_CARDS.length];
    const joinedCount = Math.max(0, trip.seatsTotal - trip.seatsLeft);
    return {
      id: trip.id,
      title: trip.title,
      date: this.formatDateRange(trip.departureDate),
      location: trip.destination,
      price: `₹${trip.estimatedSplit.toLocaleString('en-IN')}`,
      seatsLeft: `${trip.seatsLeft} seats left`,
      scene: this.sceneForTrip(trip, fallback.scene),
      badgeTone: trip.seatsLeft >= 5 ? 'tone-green' : trip.seatsLeft >= 3 ? 'tone-blue' : 'tone-purple',
      avatars: HERO_AVATARS.slice(0, Math.min(Math.max(joinedCount, 3), HERO_AVATARS.length)),
      extra: joinedCount > HERO_AVATARS.length ? `+${joinedCount - HERO_AVATARS.length}` : fallback.extra
    };
  }

  private formatDateRange(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  private sceneForTrip(trip: Trip, fallback: string): string {
    const text = `${trip.title} ${trip.destination} ${trip.origin} ${trip.vibe}`.toLowerCase();
    if (text.includes('goa') || text.includes('beach')) return 'scene-goa';
    if (text.includes('spiti') || text.includes('ladakh') || text.includes('leh')) return 'scene-spiti';
    if (text.includes('manali') || text.includes('himachal')) return 'scene-manali';
    return fallback;
  }
}
