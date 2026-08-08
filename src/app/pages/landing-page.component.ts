import { CommonModule } from '@angular/common';
import { Component, computed, HostListener, inject, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ApiService, mediaBaseUrl } from '../services/api.service';
import { LandingData, LandingReview, TopHost, Trip, JoinRequest } from '../models';
import { DicebearPipe } from '../pipes/dicebear.pipe';
import { SeoService } from '../services/seo.service';
import { tripSlug } from '../utils/trip-slug.util';

const HERO_IMAGES = [
  'https://images.unsplash.com/photo-1539635278303-d4002c07eae3?auto=format&fit=crop&w=1400&q=80',
  'https://images.unsplash.com/photo-1550486686-a496af34a2d5?auto=format&fit=crop&w=1400&q=80',
  'https://images.unsplash.com/photo-1758272959595-1d4113b1118b?auto=format&fit=crop&w=1400&q=80',
  'https://images.unsplash.com/photo-1758653003886-a70e78de253d?auto=format&fit=crop&w=1400&q=80',
  'https://images.unsplash.com/photo-1520880867055-1e30d1cb001c?auto=format&fit=crop&w=1400&q=80',
  'https://images.unsplash.com/photo-1758523981210-481ef3e1654f?auto=format&fit=crop&w=1400&q=80',
  'https://images.unsplash.com/photo-1760637627644-21a07fb5353a?auto=format&fit=crop&w=1400&q=80',
];
const HERO_ROTATE_MS = 6000;

const DEST_IMAGES: Record<string, string> = {
  kasol:          'https://images.unsplash.com/photo-1539037116277-4db20889f2d4?auto=format&fit=crop&w=400&q=80',
  'leh ladakh':   'https://images.unsplash.com/photo-1469521669194-babb45599def?auto=format&fit=crop&w=400&q=80',
  ladakh:         'https://images.unsplash.com/photo-1469521669194-babb45599def?auto=format&fit=crop&w=400&q=80',
  'tirthan valley':'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=400&q=80',
  rishikesh:      'https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&w=400&q=80',
  coorg:          'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&w=400&q=80',
  goa:            'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=400&q=80',
  manali:         'https://images.unsplash.com/photo-1598091383021-15ddea10925d?auto=format&fit=crop&w=400&q=80',
  spiti:          'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=400&q=80',
  rajasthan:      'https://images.unsplash.com/photo-1524492412937-b28074a5d7da?auto=format&fit=crop&w=400&q=80',
  jaisalmer:      'https://images.unsplash.com/photo-1524492412937-b28074a5d7da?auto=format&fit=crop&w=400&q=80',
  jaipur:         'https://images.unsplash.com/photo-1524492412937-b28074a5d7da?auto=format&fit=crop&w=400&q=80',
  kerala:         'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=400&q=80',
  munnar:         'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=400&q=80',
  ooty:           'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=400&q=80',
};

const DEST_IMG_FALLBACK = 'https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=400&q=80';

function getDestinationImg(name: string): string {
  const key = name.toLowerCase();
  if (DEST_IMAGES[key]) return DEST_IMAGES[key];
  for (const [k, v] of Object.entries(DEST_IMAGES)) {
    if (key.includes(k) || k.includes(key)) return v;
  }
  return DEST_IMG_FALLBACK;
}

const AVATAR_COLORS = ['#1269f3','#0b5f4b','#b0388a','#e56c0a','#7c3aed','#047857'];

const TESTIMONIALS = [
  {
    quote: "Met my best travel buddies on CoRoute. The Kasol trip was planned so well — transparent costs, great vibe check, and the host was super responsive.",
    name: 'Priya Sharma', destination: 'Kasol, HP', color: '#b0388a'
  },
  {
    quote: "As a solo female traveler I was skeptical, but the verified profiles gave me confidence. Ladakh with 4 strangers who felt like friends by day 2.",
    name: 'Ananya Rao', destination: 'Leh Ladakh', color: '#0b5f4b'
  },
  {
    quote: "Hosted my first Rishikesh trip through CoRoute. Approval flow was smooth, chat kept everyone in sync, and splitting costs was completely hassle-free.",
    name: 'Rohan Mehta', destination: 'Rishikesh, UK', color: '#1269f3'
  },
  {
    quote: "Saved almost ₹4,000 on my Coorg trip by sharing transport with co-travelers. The cost breakdown was completely transparent — no surprises.",
    name: 'Kiran Nair', destination: 'Coorg, KA', color: '#7c3aed'
  },
  {
    quote: "Loved the vibe filter! Found a group that matched my chill travel style perfectly. Spiti Valley couldn't have been better.",
    name: 'Siddharth Joshi', destination: 'Spiti Valley, HP', color: '#e56c0a'
  },
  {
    quote: "CoRoute made hosting my first Rajasthan group trip effortless. The join-request flow saved hours of coordination, and every expense was split to the rupee.",
    name: 'Vikram Singh', destination: 'Jaisalmer, RJ', color: '#047857'
  },
];


const FAQS = [
  {
    q: 'How are people on CoRoute verified?',
    a: 'Every account requires email verification before posting or joining a trip. Hosts must complete their profile — photo, bio, and city — before their listing goes live. After each completed trip, both hosts and travelers rate each other publicly, so by the time someone has done a few trips their reputation is visible and verifiable.',
  },
  {
    q: 'What if the host cancels last minute?',
    a: 'Hosts who cancel after approvals have been made are flagged on their profile. Repeat cancellations result in a temporary posting suspension. We display a host\'s cancellation history on their public profile so you can make an informed decision before sending a join request.',
  },
  {
    q: 'Is it safe to travel with strangers?',
    a: 'These are vetted strangers with a paper trail. Every traveler has a visible review history, the host controls who gets approved, and the group chat before departure lets you get a sense of the crew before you commit. Most CoRoute members have done 3+ trips — they\'re rarely strangers for long.',
  },
  {
    q: 'What happens if I need to cancel my spot?',
    a: 'You can withdraw your join request any time before the trip departs from your My Trips page. Once a trip is in progress, reach out to the host through the trip chat. Open communication goes a long way — hosts appreciate early notice so they can offer the seat to someone on the waitlist.',
  },
];

function getTripImage(trip: Trip): string {
  if (trip.customImageUrl) return `${mediaBaseUrl}${trip.customImageUrl}`;
  const t = `${trip.destination} ${trip.title ?? ''}`.toLowerCase();
  if (/goa|beach|coastal|alibaug|gokarna/.test(t))
    return 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=600&q=80';
  if (/manali|spiti|kullu|kasol|kufri/.test(t))
    return 'https://images.unsplash.com/photo-1598091383021-15ddea10925d?auto=format&fit=crop&w=600&q=80';
  if (/leh|ladakh/.test(t))
    return 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=600&q=80';
  if (/rishikesh|haridwar|uttarakhand|camp/.test(t))
    return 'https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&w=600&q=80';
  if (/coorg|ooty|munnar|kerala|wayanad/.test(t))
    return 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=600&q=80';
  if (/rajasthan|jaipur|jaisalmer|desert/.test(t))
    return 'https://images.unsplash.com/photo-1524492412937-b28074a5d7da?auto=format&fit=crop&w=600&q=80';
  return 'https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=600&q=80';
}

function avatarColor(name: string): string {
  return AVATAR_COLORS[name.charCodeAt(0) % AVATAR_COLORS.length];
}

@Component({
  standalone: true,
  selector: 'app-landing-page',
  imports: [CommonModule, RouterLink, FormsModule, DicebearPipe],
  template: `
    <!-- ── HERO ── -->
    <section class="hero" [class.hero-anim-ready]="heroReady()">
      <div class="hero-bg-layer" *ngFor="let img of heroImages; let i = index" [class.active]="i === heroImgIndex()" [style.background-image]="'url(' + img + ')'"></div>

      <!-- Trust badge + traveler count (top right) -->
      <div class="trust-block">
        <div class="trust-badge">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color:#0b5f4b"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>
          Safe &middot; Verified &middot; Trusted
        </div>
        <div class="trust-travelers">
          <div class="trust-avs">
            <img class="trust-av" *ngFor="let u of landing()?.communityAvatars" [src]="avatarSrc(u.name, u.avatarUrl)" [alt]="u.name" />
          </div>
          <span class="trust-count"><strong>Growing</strong> traveler community</span>
        </div>
      </div>

      <!-- Hero content -->
      <div class="hero-inner">
        <span class="eyebrow">Shared travel for real routes and real people</span>

        <h1>Travel<br><span class="blue">together,</span><br>not alone.</h1>

        <p class="hero-sub">Discover verified travelers, shared itineraries, and transparent trip costs.</p>

        <ul class="feat-list">
          <li>
            <span class="fi fi-blue">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>
            </span>
            Meet like-minded travelers
          </li>
          <li>
            <span class="fi fi-green">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
            </span>
            Verified &amp; safe community
          </li>
          <li>
            <span class="fi fi-green">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
            </span>
            Split costs, travel more
          </li>
        </ul>

      </div>

      <!-- Watch how CoRoute works (bottom right, desktop only) -->
      <button type="button" class="hero-video-thumb" (click)="openVideoModal()">
        <div class="hero-video-thumb-img" [style.backgroundImage]="'url(' + promoPoster + ')'">
          <span class="hero-video-thumb-play">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z"/></svg>
          </span>
        </div>
        <div class="hero-video-thumb-text">
          <strong>Watch how CoRoute works</strong>
          <span>See how travelers connect &amp; explore</span>
        </div>
      </button>
    </section>

    <!-- ── HERO SEARCH BAR ── -->
    <div class="hs-wrap">
      <div class="hs-bar">
        <!-- Destination -->
        <div class="hs-field">
          <label class="hs-label">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
            Where are you going?
          </label>
          <input class="hs-input" [(ngModel)]="searchDest" placeholder="Search destinations" (keyup.enter)="findTrips()" />
        </div>

        <div class="hs-sep"></div>

        <!-- Date -->
        <div class="hs-field">
          <label class="hs-label">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
            When?
          </label>
          <input class="hs-input hs-date" type="date" [(ngModel)]="searchDate" [min]="today" />
        </div>

        <div class="hs-sep"></div>

        <!-- Budget -->
        <div class="hs-field hs-dropdown-field" (click)="toggleDrop('budget')" #budgetField>
          <label class="hs-label">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
            Budget
          </label>
          <div class="hs-drop-val">
            <span [class.hs-drop-placeholder]="!searchBudget">{{ searchBudget ? budgetLabel(searchBudget) : 'Any budget' }}</span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" [style.transform]="dropOpen==='budget' ? 'rotate(180deg)' : ''" style="transition:transform .2s;color:#999"><polyline points="6 9 12 15 18 9"/></svg>
          </div>
          <div class="hs-drop-panel" *ngIf="dropOpen==='budget'" (click)="$event.stopPropagation()">
            <button class="hs-drop-opt" [class.hs-drop-active]="searchBudget===''" (click)="pickBudget('')">
              <span>Any budget</span>
              <svg *ngIf="searchBudget===''" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>
            </button>
            <button class="hs-drop-opt" [class.hs-drop-active]="searchBudget==='1000'" (click)="pickBudget('1000')">
              <span>Under ₹1,000</span>
              <svg *ngIf="searchBudget==='1000'" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>
            </button>
            <button class="hs-drop-opt" [class.hs-drop-active]="searchBudget==='2000'" (click)="pickBudget('2000')">
              <span>₹1,000 – ₹2,000</span>
              <svg *ngIf="searchBudget==='2000'" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>
            </button>
            <button class="hs-drop-opt" [class.hs-drop-active]="searchBudget==='5000'" (click)="pickBudget('5000')">
              <span>₹2,000 – ₹5,000</span>
              <svg *ngIf="searchBudget==='5000'" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>
            </button>
          </div>
        </div>

        <div class="hs-sep"></div>

        <!-- Travel vibe -->
        <div class="hs-field hs-dropdown-field" (click)="toggleDrop('vibe')" #vibeField>
          <label class="hs-label">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
            Travel vibe
          </label>
          <div class="hs-drop-val">
            <span [class.hs-drop-placeholder]="!searchVibe">{{ searchVibe || 'Any vibe' }}</span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" [style.transform]="dropOpen==='vibe' ? 'rotate(180deg)' : ''" style="transition:transform .2s;color:#999"><polyline points="6 9 12 15 18 9"/></svg>
          </div>
          <div class="hs-drop-panel" *ngIf="dropOpen==='vibe'" (click)="$event.stopPropagation()">
            <button class="hs-drop-opt" [class.hs-drop-active]="searchVibe===''" (click)="pickVibe('')">
              <span>Any vibe</span>
              <svg *ngIf="searchVibe===''" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>
            </button>
            <button *ngFor="let v of vibeOptions" class="hs-drop-opt" [class.hs-drop-active]="searchVibe===v" (click)="pickVibe(v)">
              <span>{{ v }}</span>
              <svg *ngIf="searchVibe===v" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>
            </button>
          </div>
        </div>

        <!-- Find Trips button -->
        <button class="hs-btn" (click)="findTrips()">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          Find Trips
        </button>
      </div>
    </div>

    <!-- ── QUICK FILTER CHIPS ── -->
    <div class="qf-wrap">
      <div class="qf-row">
        <a class="qf-chip" [routerLink]="['/discover']" [queryParams]="{ budget: 5000 }">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
          Under &#8377;5,000
        </a>
        <a class="qf-chip" [routerLink]="['/discover']" [queryParams]="{ budget: 10000 }">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
          Under &#8377;10,000
        </a>
        <a class="qf-chip" [routerLink]="['/discover']" [queryParams]="{ sort: 'price_low' }">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>
          Cheapest first
        </a>
        <a class="qf-chip" [routerLink]="['/discover']" [queryParams]="{ fromDate: weekendRange.from, toDate: weekendRange.to }">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
          This weekend
        </a>
        <a class="qf-chip" [routerLink]="['/discover']" [queryParams]="{ solo: 1 }">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
          Solo-friendly
        </a>
        <a class="qf-chip" [routerLink]="['/discover']" [queryParams]="{ gender: 'women_only' }">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>
          Girls only
        </a>
        <a class="qf-chip" [routerLink]="['/discover']" [queryParams]="{ status: 'in_progress', openOnly: 0 }">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
          Trips in progress
        </a>
      </div>
    </div>

    <!-- ── STATS CARD ── -->
    <div class="stats-card-wrap">
      <div class="stats-card">
        <div class="stat-item">
          <span class="stat-ic s-green">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>
          </span>
          <div>
            <strong>Growing</strong>
            <span>every week</span>
          </div>
        </div>
        <div class="stat-item">
          <span class="stat-ic s-blue">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/></svg>
          </span>
          <div>
            <strong>Real trips</strong>
            <span>real verified hosts</span>
          </div>
        </div>
        <div class="stat-item">
          <span class="stat-ic s-yellow">
            <svg viewBox="0 0 24 24" fill="currentColor"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
          </span>
          <div>
            <strong>{{ displayRating() }}/5</strong>
            <span>Traveler rated</span>
          </div>
        </div>
        <div class="stat-item">
          <span class="stat-ic s-purple">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>
          </span>
          <div>
            <strong>100%</strong>
            <span>Verified profiles</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Shared trip-card template, reused by Upcoming trips and Women-only trips -->
    <ng-template #tripCardTpl let-trip>
      <a class="trip-card" [routerLink]="['/trips', tripSlug(trip.origin, trip.destination, trip.id)]">

        <!-- Image with overlays -->
        <div class="tc-img" [style.background-image]="'url(' + getTripImg(trip) + ')'">
          <div class="tc-img-grad"></div>

          <!-- Top badges -->
          <div class="tc-top">
            <span class="tc-badge" [class.tc-few]="trip.seatsLeft <= 2 && trip.seatsLeft > 1" [class.tc-almost]="trip.seatsLeft === 1" [class.tc-full]="trip.seatsLeft <= 0">
              {{ trip.seatsLeft <= 0 ? 'Sold Out' : (trip.seatsLeft === 1 ? 'Almost Full' : trip.seatsLeft + ' seats left') }}
            </span>
            <span class="tc-verified" *ngIf="trip.host.verified">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              Verified Host
            </span>
          </div>

          <!-- Host info overlay at bottom of image -->
          <div class="tc-host">
            <img class="tc-host-av" [src]="avatarSrc(trip.host.name, trip.host.avatarUrl)" [alt]="trip.host.name" />
            <div class="tc-host-info">
              <span class="tc-host-name">{{ trip.host.name }}</span>
              <span class="tc-host-meta">
                <svg width="10" height="10" viewBox="0 0 24 24" fill="#facc15"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                <ng-container *ngIf="(trip.host.reviewCount ?? 0) > 0; else tcNewHost">{{ trip.host.rating | number:'1.1-1' }}</ng-container>
                <ng-template #tcNewHost>New host</ng-template>
                <span class="tc-host-trips" *ngIf="trip.host.tripsCompleted">({{ trip.host.tripsCompleted }} trips)</span>
              </span>
            </div>
          </div>
        </div>

        <!-- White card body -->
        <div class="tc-body">
          <h3 class="tc-name">{{ trip.title }}</h3>
          <p class="tc-info">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="12" height="12"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
            <ng-container *ngIf="trip.endDate; else singleDate">{{ trip.departureDate | date:'MMM d' }} – {{ trip.endDate | date:'MMM d, yyyy' }}</ng-container>
            <ng-template #singleDate>{{ trip.departureDate | date:'MMM d, yyyy' }}</ng-template>
            <span [class]="tripBadgeClass(trip.endDate, trip.tripType)">{{ tripBadge(trip.departureDate, trip.endDate, trip.tripType) }}</span>
          </p>
          <p class="tc-info">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="12" height="12"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
            {{ trip.destination }}
          </p>
          <p class="tc-price">&#8377;{{ trip.estimatedSplit | number }}<em> / person</em></p>
        </div>
      </a>
    </ng-template>

    <!-- ── PROMO VIDEO THUMB (mobile only — desktop shows it inside the hero) ── -->
    <div class="container mobile-promo-wrap">
      <button type="button" class="mobile-promo-thumb" (click)="openVideoModal()">
        <div class="mobile-promo-thumb-img" [style.backgroundImage]="'url(' + promoPoster + ')'">
          <span class="mobile-promo-thumb-play">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z"/></svg>
          </span>
        </div>
        <div class="mobile-promo-thumb-text">
          <strong>Watch how CoRoute works</strong>
          <span>See how travelers connect and explore together</span>
        </div>
        <svg class="mobile-promo-thumb-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
      </button>
    </div>

    <!-- ── PROMO VIDEO MODAL ── -->
    <div class="video-modal-backdrop" *ngIf="videoModalOpen()" (click)="closeVideoModal()">
      <div class="video-modal" (click)="$event.stopPropagation()">
        <button type="button" class="video-modal-close" (click)="closeVideoModal()" aria-label="Close">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
        <div class="video-modal-media">
          <ng-container *ngIf="!videoPlaying(); else modalVideoTpl">
            <div class="video-modal-poster" [style.backgroundImage]="'url(' + promoPoster + ')'">
              <span class="video-modal-play" *ngIf="promoVideoId" (click)="playPromoVideo()">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z"/></svg>
              </span>
              <span class="promo-soon-badge" *ngIf="!promoVideoId">Video coming soon</span>
            </div>
          </ng-container>
          <ng-template #modalVideoTpl>
            <iframe class="video-modal-iframe" [src]="promoEmbedUrl()" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen frameborder="0"></iframe>
          </ng-template>
        </div>
        <div class="video-modal-text">
          <h3>See how CoRoute brings travelers together!</h3>
          <p>Watch a quick video to see how real people explore, connect, and travel together.</p>
          <button type="button" class="video-modal-watch-btn" *ngIf="!videoPlaying() && promoVideoId" (click)="playPromoVideo()">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
            Watch video
          </button>
          <button type="button" class="video-modal-later-btn" (click)="closeVideoModal()">Maybe later</button>
        </div>
      </div>
    </div>

    <!-- ── HOW IT WORKS ── -->
    <section class="hiw-section">
      <div class="container hiw-layout">

        <!-- Left: numbered steps -->
        <div class="hiw-left">
          <h2 class="hiw-title">How it works</h2>
          <p class="hiw-sub">Get on your next trip in 3 simple steps</p>

          <div class="hiw-steps">
            <div class="hiw-step" [class.hiw-active]="activeStep() === 1" (click)="activeStep.set(1)">
              <div class="hiw-num n1">1</div>
              <div class="hiw-step-text">
                <strong>Find a trip</strong>
                <p>Browse verified trips by destination, dates, vibe &amp; budget. Every listing shows the cost split upfront — no surprises.</p>
              </div>
            </div>
            <div class="hiw-step-line"></div>
            <div class="hiw-step" [class.hiw-active]="activeStep() === 2" (click)="activeStep.set(2)">
              <div class="hiw-num n2">2</div>
              <div class="hiw-step-text">
                <strong>Join the crew</strong>
                <p>Send a request with a short intro, get approved by the host, and jump into the group chat.</p>
              </div>
            </div>
            <div class="hiw-step-line"></div>
            <div class="hiw-step" [class.hiw-active]="activeStep() === 3" (click)="activeStep.set(3)">
              <div class="hiw-num n3">3</div>
              <div class="hiw-step-text">
                <strong>Travel together</strong>
                <p>Meet your crew, follow the shared itinerary, split every expense in-app, and come back with memories worth keeping.</p>
              </div>
            </div>
          </div>
        </div>

        <!-- Right: contextual app panel -->
        <div class="hiw-right">

          <!-- Panel 1: Live trip card from API -->
          <div class="hiw-panel" [class.hiw-panel-visible]="activeStep() === 1">
            <ng-container *ngIf="hiwTrip() as t">
              <div class="ap-header">
                <span class="ap-tag">Open trip</span>
                <span class="ap-seats">{{ t.seatsLeft }} seat{{ t.seatsLeft === 1 ? '' : 's' }} left</span>
              </div>
              <img class="ap-img" [src]="getTripImg(t)" [alt]="t.title"/>
              <div class="ap-body">
                <h4>{{ t.title }}</h4>
                <div class="ap-row">
                  <svg viewBox="0 0 24 24" fill="currentColor" width="13" height="13" style="color:#e11d48"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/></svg>
                  {{ t.destination }}
                </div>
                <div class="ap-row">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="13" height="13"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                  {{ t.departureDate | date:'MMM d, y' }}
                </div>
                <div class="ap-divider"></div>
                <div class="ap-footer">
                  <div class="ap-price">₹{{ t.estimatedSplit | number }} <span>/ person</span></div>
                  <div class="ap-host">
                    <img class="ap-av" [src]="avatarSrc(t.host.name, t.host.avatarUrl)" [alt]="t.host.name" />
                    <div>
                      <span class="ap-hname">{{ t.host.name }}</span>
                      <span class="ap-rating" *ngIf="(t.host.reviewCount ?? 0) > 0">★ {{ t.host.rating | number:'1.1-1' }}{{ t.host.verified ? ' · Verified' : '' }}</span>
                      <span class="ap-rating" *ngIf="!(t.host.reviewCount ?? 0)">New host{{ t.host.verified ? ' · Verified' : '' }}</span>
                    </div>
                  </div>
                </div>
                <a class="ap-btn" [routerLink]="['/trips', tripSlug(t.origin, t.destination, t.id)]">View this trip →</a>
              </div>
            </ng-container>
            <ng-container *ngIf="!hiwTrip() && !landing()">
              <div class="ap-sk-img"></div>
              <div class="ap-body">
                <div class="ap-sk-line w70"></div>
                <div class="ap-sk-line w50"></div>
                <div class="ap-sk-line w40"></div>
              </div>
            </ng-container>
            <ng-container *ngIf="!hiwTrip() && landing()">
              <div class="ap-empty">
                <div class="ap-empty-icon">🧭</div>
                <p>No live trips right now.</p>
                <a class="ap-btn" routerLink="/host/create">Be the first to host →</a>
              </div>
            </ng-container>
          </div>

          <!-- Panel 2: Join request + chat -->
          <div class="hiw-panel" [class.hiw-panel-visible]="activeStep() === 2">
            <div class="ap-body ap-body-chat">
              <div class="ap-req-card">
                <div class="ap-req-head">
                  <span class="ap-av" style="background:#b0388a">P</span>
                  <div>
                    <strong>Priya Sharma</strong>
                    <span>Sent a join request</span>
                  </div>
                  <span class="ap-req-status pending">Pending</span>
                </div>
                <p class="ap-req-intro">"Hey! I've been to Kasol before and love the mountains. Would love to join your group 🏔️"</p>
                <div class="ap-req-actions">
                  <button class="ap-approve">✓ Approve</button>
                  <button class="ap-decline">✕ Decline</button>
                </div>
              </div>
              <div class="ap-chat-preview">
                <div class="ap-chat-label">Trip chat — Kasol Backpackers</div>
                <div class="ap-bubble ap-bubble-in">Hey everyone! So excited 🙌</div>
                <div class="ap-bubble ap-bubble-out">Request approved ✓ Welcome aboard!</div>
                <div class="ap-bubble ap-bubble-in">What time do we meet at the bus stand?</div>
              </div>
            </div>
          </div>

          <!-- Panel 3: Cost split -->
          <div class="hiw-panel" [class.hiw-panel-visible]="activeStep() === 3">
            <div class="ap-body">
              <div class="ap-split-head">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
                Trip expenses — Kasol
              </div>
              <div class="ap-expense" *ngFor="let e of sampleExpenses">
                <span class="ap-exp-label">{{ e.label }}</span>
                <span class="ap-exp-amt">₹{{ e.total | number }}</span>
              </div>
              <div class="ap-divider"></div>
              <div class="ap-total-row">
                <strong>Total</strong>
                <strong>₹5,000</strong>
              </div>
              <div class="ap-split-row">
                <span>÷ 4 travelers</span>
                <span class="ap-split-each">₹1,250 each</span>
              </div>
              <div class="ap-member-row">
                <span class="ap-av" style="background:#1269f3">R</span>
                <span class="ap-av" style="background:#b0388a">P</span>
                <span class="ap-av" style="background:#0b5f4b">A</span>
                <span class="ap-av" style="background:#7c3aed">K</span>
                <span class="ap-settled">All settled ✓</span>
              </div>
            </div>
          </div>

        </div>
      </div>
    </section>

    <!-- ── SAFETY & TRUST ── -->
    <section class="st-section">
      <div class="container">

        <h2 class="st-title">Why travelers choose CoRoute</h2>

        <!-- 4 trust pillars — single row -->
        <div class="st-pillars">

          <div class="st-pillar">
            <div class="st-icon si-green">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="20" height="20"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>
            </div>
            <div class="st-pillar-text">
              <h3>Verified &amp; Safe</h3>
              <p>Every profile is verified. We keep our community safe and reliable.</p>
            </div>
          </div>

          <div class="st-pillar">
            <div class="st-icon si-blue">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="20" height="20"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><polyline points="23 11 17 17 14 14"/></svg>
            </div>
            <div class="st-pillar-text">
              <h3>Host Accountability</h3>
              <p>Hosts are rated by travelers. Repeat cancellations are flagged publicly.</p>
            </div>
          </div>

          <div class="st-pillar">
            <div class="st-icon si-yellow">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="20" height="20"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
            </div>
            <div class="st-pillar-text">
              <h3>Transparent Costs</h3>
              <p>All expenses are shared upfront. No hidden charges, no surprises.</p>
            </div>
          </div>

          <div class="st-pillar">
            <div class="st-icon si-purple">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="20" height="20"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
            </div>
            <div class="st-pillar-text">
              <h3>Vibe-Matched Groups</h3>
              <p>Find people with similar interests, travel style, and preferences.</p>
            </div>
          </div>

        </div>

      </div>
    </section>

    <!-- ── UPCOMING TRIPS ── -->
    <section class="section">
      <div class="sec-hd container">
        <h2>Upcoming trips</h2>
        <a routerLink="/discover" class="view-all">View all trips &rarr;</a>
      </div>

      <div class="hscroll" *ngIf="!landing()">
        <div class="trip-card-sk" *ngFor="let s of [1,2,3]"></div>
      </div>

      <div class="hscroll" *ngIf="openTrips().length > 0">
        <ng-container *ngFor="let trip of openTrips()">
          <ng-container *ngTemplateOutlet="tripCardTpl; context: { $implicit: trip }"></ng-container>
        </ng-container>
      </div>

      <div class="no-trips container" *ngIf="landing() && openTrips().length === 0">
        <p>No upcoming trips right now.</p>
        <a routerLink="/host/create" class="btn-sm">Be the first to host</a>
      </div>
    </section>

    <!-- ── WOMEN-ONLY TRIPS ── -->
    <section class="section" *ngIf="womenOnlyTrips().length > 0">
      <div class="sec-hd container">
        <h2>♀ Women-only trips</h2>
        <a routerLink="/discover" class="view-all">View all trips &rarr;</a>
      </div>
      <div class="hscroll">
        <ng-container *ngFor="let trip of womenOnlyTrips()">
          <ng-container *ngTemplateOutlet="tripCardTpl; context: { $implicit: trip }"></ng-container>
        </ng-container>
      </div>
    </section>

    <!-- ── MEET OUR HOSTS ── -->
    <section class="section th-section" *ngIf="featuredHosts().length > 0">
      <div class="sec-hd container">
        <h2>Meet our hosts</h2>
        <a routerLink="/hosts" class="view-all">View all hosts &rarr;</a>
      </div>
      <div class="hscroll th-scroll">
        <a class="th-card" *ngFor="let h of featuredHosts()" [routerLink]="['/users', h.id]">

          <!-- Dicebear photo area + rating badge -->
          <div class="th-photo">
            <img class="th-dicebear" [src]="avatarSrc(h.name, h.avatarUrl)" [alt]="h.name" />
            <div class="th-rating-badge" *ngIf="h.reviewCount > 0">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="#f59e0b"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
              {{ h.rating | number:'1.1-1' }}/5
            </div>
            <div class="th-new-badge" *ngIf="h.reviewCount === 0">New host</div>
          </div>

          <!-- Info area -->
          <div class="th-info">
            <div class="th-name-row">
              <span class="th-name">{{ h.name }}</span>
              <span class="th-verified-dot" *ngIf="h.verified" title="Verified host">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>
              </span>
            </div>
            <div class="th-city" *ngIf="h.city">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
              {{ h.city }}
            </div>
            <div class="th-trips-line">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="#e56c0a"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
              {{ h.tripsCompleted }} trips completed
            </div>
            <div class="th-meta-row">
              <span class="th-since" *ngIf="h.memberSince">Since {{ formatMemberSince(h.memberSince) }}</span>
              <a class="th-profile-btn" [routerLink]="['/users', h.id]" (click)="$event.stopPropagation()">Profile</a>
            </div>
          </div>

        </a>
      </div>
    </section>

    <!-- ── DESTINATIONS + FAQ ── -->
    <section class="section df-section">
      <div class="container df-row">

        <div class="df-col" *ngIf="destinations().length > 0">
          <div class="sec-hd">
            <h2>Popular destinations</h2>
          </div>
          <div class="df-dest-grid">
            <a *ngFor="let d of destinations()" class="dest-card" routerLink="/discover"
               [queryParams]="{ q: d.name }"
               [style.background-image]="'url(' + d.img + ')'">
              <div class="dest-grad"></div>
              <div class="dest-body">
                <strong>{{ d.name }}</strong>
                <span>{{ d.trips }} Trips</span>
              </div>
            </a>
            <a class="dest-card dest-more" routerLink="/discover">
              <span class="dest-more-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" width="22" height="22"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
              </span>
              <span class="dest-more-lbl">Explore<br>more</span>
            </a>
          </div>
        </div>

        <div class="df-col">
          <div class="sec-hd">
            <h2>Common questions</h2>
          </div>
          <div class="st-faq">
            <div class="faq-item" *ngFor="let faq of faqs; let i = index">
              <button class="faq-q" (click)="toggleFaq(i)" [class.faq-open]="openFaq() === i">
                <span>{{ faq.q }}</span>
                <svg class="faq-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" width="16" height="16"><polyline points="6 9 12 15 18 9"/></svg>
              </button>
              <div class="faq-a" *ngIf="openFaq() === i">{{ faq.a }}</div>
            </div>
          </div>
        </div>

      </div>
    </section>

    <!-- ── TESTIMONIALS ── -->
    <section class="section testi-section">
      <div class="sec-hd container">
        <h2>What travelers say</h2>
      </div>
      <div class="hscroll testi-scroll">
        <div class="testi-card" *ngFor="let t of testimonials()">
          <div class="testi-stars">
            <svg *ngFor="let s of starsArray(t.rating)" viewBox="0 0 24 24" width="14" height="14"
                 [attr.fill]="s <= t.rating ? '#f59e0b' : '#e5e7eb'">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
            </svg>
          </div>
          <p class="testi-quote">&ldquo;{{ t.quote }}&rdquo;</p>
          <div class="testi-author">
            <img class="testi-av" [src]="avatarSrc(t.name, t.avatarUrl)" [alt]="t.name" />
            <div>
              <strong>{{ t.name }}</strong>
              <span>Traveled to {{ t.destination }}</span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ── CTA BANNER ── -->
    <section class="cta-section">
      <div class="cta-inner container">
        <div class="cta-text">
          <h2>Ready to find your travel crew?</h2>
          <p>Join a growing community of verified travelers exploring India together.</p>
        </div>
        <div class="cta-btns">
          <a routerLink="/discover" class="cta-primary">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" width="16" height="16"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            Browse trips
          </a>
          <a routerLink="/host/create" class="cta-secondary">
            Host a trip &rarr;
          </a>
        </div>
      </div>
    </section>
  `,
  styles: [`
    .container { width: min(1180px, calc(100% - 48px)); margin: 0 auto; padding: 0; }

    /* ── HERO ── */
    .hero {
      position: relative; overflow: hidden; background: #e8f2ff;
      min-height: 420px;
    }
    .hero-bg-layer {
      position: absolute; inset: 0;
      background-position: center; background-size: cover; background-repeat: no-repeat;
      z-index: 0; opacity: 0;
    }
    .hero-bg-layer.active { opacity: 1; }
    /* Transition only kicks in once the first image has already painted, so the
       initial hero image appears instantly instead of fading in from blank. */
    .hero-anim-ready .hero-bg-layer {
      transition: opacity 1.6s ease;
    }
    @media (prefers-reduced-motion: reduce) {
      .hero-anim-ready .hero-bg-layer { transition: none; }
    }
    .hero::after {
      content: ''; position: absolute; inset: 0;
      background: linear-gradient(to right, rgba(232,242,255,.96) 22%, rgba(232,242,255,.65) 42%, rgba(232,242,255,.0) 68%);
      z-index: 1;
    }

    /* Trust block (top-right of hero) */
    .trust-block {
      position: absolute; top: 12px; right: 16px; z-index: 3;
      display: flex; flex-direction: column; align-items: flex-end; gap: 6px;
    }
    .trust-badge {
      display: flex; align-items: center; gap: 5px;
      background: #fff; border-radius: 10px; padding: 6px 11px;
      font-size: 11.5px; font-weight: 700; color: #111;
      box-shadow: 0 2px 10px rgba(0,0,0,.1);
      white-space: nowrap;
    }
    .trust-travelers {
      display: flex; align-items: center; gap: 8px;
      background: #fff; border-radius: 10px; padding: 5px 11px;
      box-shadow: 0 2px 10px rgba(0,0,0,.1);
    }
    .trust-avs { display: flex; }
    .trust-av {
      width: 22px; height: 22px; border-radius: 50%; border: 1.5px solid #fff;
      object-fit: cover; display: block; flex-shrink: 0;
      margin-left: -5px; box-shadow: 0 1px 3px rgba(0,0,0,.15);
    }
    .trust-av:first-child { margin-left: 0; }
    .trust-count { font-size: 11px; font-weight: 600; color: #555; white-space: nowrap; }
    .trust-count strong { color: #111; font-weight: 800; }

    /* Hero inner */
    .hero-inner { position: relative; z-index: 2; padding: 22px 20px 44px; max-width: 520px; }

    .eyebrow {
      display: inline-block; padding: 5px 12px; border-radius: 999px;
      background: #e8faf4; color: #0b5f4b; font-size: 11px; font-weight: 700;
      margin-bottom: 14px;
    }

    h1 {
      margin: 0 0 10px;
      font-size: clamp(38px, 9vw, 58px);
      font-weight: 900; line-height: 1.0;
      color: #0d1117;
      letter-spacing: -1px;
    }
    .blue { color: #1269f3; }

    .hero-sub {
      margin: 0 0 18px; color: #444; font-size: 14px;
      line-height: 1.6; max-width: 360px;
    }

    /* Feature list */
    .feat-list {
      list-style: none; margin: 0 0 24px; padding: 0;
      display: flex; flex-direction: column; gap: 10px;
    }
    .feat-list li {
      display: flex; align-items: center; gap: 10px;
      font-size: 13.5px; font-weight: 600; color: #222;
    }
    .fi {
      width: 28px; height: 28px; border-radius: 50%; flex-shrink: 0;
      display: flex; align-items: center; justify-content: center;
    }
    .fi svg { width: 13px; height: 13px; }
    .fi-blue  { background: #dbeafe; color: #1269f3; }
    .fi-green { background: #d1fae5; color: #0b5f4b; }


    /* ── HERO SEARCH BAR ── */
    .hs-wrap {
      width: min(1180px, calc(100% - 48px));
      margin: -36px auto 0;
      position: relative;
      z-index: 20;
    }
    .hs-bar {
      display: flex;
      align-items: center;
      background: #fff;
      border-radius: 16px;
      border: 1px solid #e2e8f0;
      box-shadow: 0 4px 24px rgba(0,0,0,.10), 0 1px 4px rgba(0,0,0,.06);
      padding: 8px 8px 8px 0;
      gap: 0;
    }
    .hs-field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      flex: 1;
      min-width: 0;
      padding: 12px 16px;
      cursor: text;
    }
    .hs-field:hover { background: #f8fafc; border-radius: 12px; }
    .hs-label {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      font-weight: 700;
      color: #1a1a2e;
      letter-spacing: 0;
    }
    .hs-label svg { color: #1269f3; flex-shrink: 0; }
    .hs-input, .hs-select {
      border: none;
      outline: none;
      font-size: 13.5px;
      font-weight: 500;
      color: #888;
      background: transparent;
      padding: 0;
      width: 100%;
      cursor: pointer;
      line-height: 1.3;
    }
    .hs-input::placeholder { color: #aaa; }
    .hs-input:focus, .hs-input:not(:placeholder-shown) { color: #111; font-weight: 600; }
    .hs-date { color: #888; }
    .hs-date:valid { color: #111; font-weight: 600; }
    .hs-date::-webkit-calendar-picker-indicator { opacity: 0.4; cursor: pointer; }
    .hs-sep {
      width: 1px;
      height: 44px;
      background: #e2e8f0;
      flex-shrink: 0;
    }
    .hs-btn {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 0 26px;
      height: 56px;
      background: #1269f3;
      color: #fff;
      border: none;
      border-radius: 12px;
      font-size: 15px;
      font-weight: 800;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
      margin: 0 0 0 8px;
      transition: background .15s, box-shadow .15s;
      box-shadow: 0 4px 16px rgba(18,105,243,.4);
    }
    .hs-btn:hover { background: #0d55cc; box-shadow: 0 6px 22px rgba(18,105,243,.5); }

    .hs-dropdown-field { position: relative; cursor: pointer; user-select: none; }
    .hs-drop-val {
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
      font-size: 13.5px; font-weight: 500; color: #888; line-height: 1.3;
    }
    .hs-drop-placeholder { color: #aaa; }
    .hs-drop-val span:not(.hs-drop-placeholder) { color: #111; font-weight: 600; }

    .hs-drop-panel {
      position: absolute;
      top: calc(100% + 12px);
      left: 0;
      min-width: 200px;
      background: #fff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      box-shadow: 0 8px 32px rgba(0,0,0,.12), 0 2px 8px rgba(0,0,0,.06);
      z-index: 100;
      overflow: hidden;
      padding: 6px;
      animation: drop-in .15s ease;
    }
    @keyframes drop-in {
      from { opacity: 0; transform: translateY(-6px); }
      to   { opacity: 1; transform: translateY(0); }
    }

    .hs-drop-opt {
      display: flex; align-items: center; justify-content: space-between;
      width: 100%; padding: 10px 12px; gap: 12px;
      background: none; border: none; border-radius: 9px;
      font-size: 14px; font-weight: 500; color: #333;
      cursor: pointer; text-align: left;
      transition: background .12s;
    }
    .hs-drop-opt:hover { background: #f1f5f9; }
    .hs-drop-opt.hs-drop-active { color: #1269f3; font-weight: 700; background: #eff6ff; }
    .hs-drop-opt.hs-drop-active svg { color: #1269f3; }

    /* ── QUICK FILTER CHIPS ── */
    .qf-wrap { width: min(1180px, calc(100% - 48px)); margin: 14px auto 0; position: relative; z-index: 10; }
    .qf-row {
      display: flex; gap: 8px; overflow-x: auto; padding: 2px 2px 4px;
      -ms-overflow-style: none; scrollbar-width: none;
    }
    .qf-row::-webkit-scrollbar { display: none; }
    .qf-chip {
      display: flex; align-items: center; gap: 6px; flex-shrink: 0;
      background: #fff; border: 1.5px solid #e2e8f0; border-radius: 999px;
      padding: 8px 14px; font-size: 12.5px; font-weight: 700; color: #333;
      text-decoration: none; white-space: nowrap;
      box-shadow: 0 1px 4px rgba(0,0,0,.05);
      transition: border-color .13s, color .13s, background .13s;
    }
    .qf-chip svg { color: #1269f3; flex-shrink: 0; }
    .qf-chip:hover { border-color: #1269f3; color: #1269f3; background: #f5f9ff; }

    /* ── STATS CARD ── */
    .stats-card-wrap { width: min(1180px, calc(100% - 48px)); margin: 20px auto 0; position: relative; z-index: 10; }
    .stats-card {
      display: grid; grid-template-columns: repeat(4, 1fr);
      background: #fff; border-radius: 20px;
      box-shadow: 0 4px 24px rgba(0,0,0,.10); padding: 18px 8px;
    }
    .stat-item {
      display: flex; align-items: center; gap: 10px;
      padding: 0 8px; border-right: 1px solid #f0f0f0;
    }
    .stat-item:last-child { border-right: none; }
    .stat-ic {
      width: 38px; height: 38px; border-radius: 50%; flex-shrink: 0;
      display: flex; align-items: center; justify-content: center;
    }
    .stat-ic svg { width: 17px; height: 17px; }
    .s-green  { background: #d1fae5; color: #0b5f4b; }
    .s-blue   { background: #dbeafe; color: #1269f3; }
    .s-yellow { background: #fef3c7; color: #d97706; }
    .s-purple { background: #ede9fe; color: #6d28d9; }
    .stat-item div { display: flex; flex-direction: column; gap: 1px; }
    .stat-item strong { font-size: 16px; font-weight: 900; color: #111; line-height: 1; }
    .stat-item span   { font-size: 10.5px; font-weight: 600; color: #888; line-height: 1.3; }

    /* ── SECTIONS ── */
    .section { padding: 28px 0 8px; }
    .sec-hd {
      display: flex; align-items: center; justify-content: space-between;
      margin-bottom: 14px;
    }
    .sec-hd h2 { margin: 0; font-size: 19px; font-weight: 900; color: #111; }
    .view-all { font-size: 13px; font-weight: 700; color: #1269f3; text-decoration: none; }
    .view-all:hover { text-decoration: underline; }

    /* ── HORIZONTAL SCROLL ── */
    .hscroll {
      display: flex; gap: 14px; overflow-x: auto;
      padding: 4px 24px 16px; -ms-overflow-style: none; scrollbar-width: none;
    }
    .hscroll::-webkit-scrollbar { display: none; }

    /* ── TRIP CARDS ── */
    .trip-card {
      min-width: 240px; width: 240px; flex-shrink: 0;
      border-radius: 16px; overflow: hidden;
      background: #fff;
      border: 1px solid #e8edf2;
      box-shadow: 0 2px 12px rgba(0,0,0,.07);
      text-decoration: none; display: flex; flex-direction: column;
      transition: transform .18s, box-shadow .18s;
    }
    .trip-card:hover { transform: translateY(-4px); box-shadow: 0 8px 28px rgba(0,0,0,.13); }

    /* Image section */
    .tc-img {
      position: relative; height: 160px; flex-shrink: 0;
      background: #c8d6e0 center/cover;
    }
    .tc-img-grad {
      position: absolute; inset: 0;
      background: linear-gradient(to top, rgba(0,0,0,.55) 0%, rgba(0,0,0,.0) 50%);
    }
    .tc-top {
      position: absolute; top: 10px; left: 10px; right: 10px; z-index: 1;
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
    }
    .tc-badge {
      display: inline-flex; align-items: center; padding: 4px 10px; border-radius: 999px;
      font-size: 11px; font-weight: 700; background: rgba(11,95,75,.9); color: #fff;
      backdrop-filter: blur(4px);
    }
    .tc-few    { background: rgba(220,76,37,.92); }
    .tc-almost { background: rgba(109,40,217,.92); }
    .tc-full   { background: rgba(75,85,99,.92); }
    .tc-verified {
      display: inline-flex; align-items: center; gap: 4px; padding: 4px 9px; border-radius: 999px;
      font-size: 11px; font-weight: 700; background: rgba(18,105,243,.88); color: #fff;
      backdrop-filter: blur(4px);
    }

    /* Host info at bottom of image */
    .tc-host {
      position: absolute; bottom: 10px; left: 10px; right: 10px; z-index: 1;
      display: flex; align-items: center; gap: 8px;
    }
    .tc-host-av {
      width: 32px; height: 32px; border-radius: 50%; border: 2px solid rgba(255,255,255,.85);
      object-fit: cover; flex-shrink: 0; display: block;
    }
    .tc-host-info { display: flex; flex-direction: column; gap: 1px; }
    .tc-host-name { font-size: 12px; font-weight: 700; color: #fff; line-height: 1; }
    .tc-host-meta {
      display: flex; align-items: center; gap: 3px;
      font-size: 11px; font-weight: 600; color: rgba(255,255,255,.85); line-height: 1;
    }
    .tc-host-trips { color: rgba(255,255,255,.7); }

    /* White card body */
    .tc-body { padding: 12px 14px 14px; display: flex; flex-direction: column; gap: 5px; }
    .tc-name {
      margin: 0 0 2px; color: #111; font-size: 14px; font-weight: 800; line-height: 1.25;
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
    }
    .tc-info {
      display: flex; align-items: center; gap: 5px;
      color: #666; font-size: 11.5px; font-weight: 600; margin: 0;
    }
    .tc-info svg { flex-shrink: 0; color: #999; }
    .tc-price { margin: 4px 0 0; color: #111; font-size: 14px; font-weight: 900; }
    .tc-price em { font-style: normal; font-size: 11px; color: #888; font-weight: 500; }
    .dur-chip { font-size:10.5px; font-weight:800; padding:1px 7px; border-radius:999px; white-space:nowrap; }
    .dur-duration { background:#f0fdf4; color:#15803d; }
    .dur-day      { background:#eff6ff; color:#1d4ed8; }
    .dur-oneway   { background:#f5f3ff; color:#7c3aed; }
    .dur-multi    { background:#f0fdf4; color:#15803d; }

    .trip-card-sk {
      min-width: 240px; width: 240px; height: 300px; border-radius: 16px; flex-shrink: 0;
      background: linear-gradient(90deg, #f0f0f0 25%, #e4e4e4 50%, #f0f0f0 75%);
      background-size: 200% 100%; animation: shimmer 1.4s infinite;
    }
    @keyframes shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }

    .no-trips { text-align: center; padding: 32px 0; color: #888; }
    .no-trips p { margin: 0 0 14px; }
    .btn-sm {
      display: inline-flex; align-items: center; height: 40px; padding: 0 18px;
      background: #1269f3; color: #fff; border-radius: 10px;
      font-size: 13px; font-weight: 700; text-decoration: none;
    }

    /* ── DESTINATION CARDS ── */
    .dest-card {
      position: relative; min-width: 115px; width: 115px; height: 140px;
      border-radius: 16px; overflow: hidden; flex-shrink: 0;
      background: #1a2e2e center/cover; text-decoration: none; transition: transform .16s;
    }
    .dest-card:hover { transform: translateY(-2px); }
    .dest-grad {
      position: absolute; inset: 0;
      background: linear-gradient(to top, rgba(0,0,0,.76) 0%, transparent 55%);
    }
    .dest-body { position: absolute; bottom: 8px; left: 10px; right: 8px; z-index: 1; color: #fff; }
    .dest-body strong { display: block; font-size: 13px; font-weight: 800; }
    .dest-body span { font-size: 10.5px; opacity: .8; font-weight: 600; }

    .dest-more {
      background: #fff; border: 1.5px solid #dbeafe;
      display: flex; flex-direction: column;
      align-items: center; justify-content: center; gap: 8px;
    }
    .dest-more:hover { background: #eff6ff; border-color: #1269f3; }
    .dest-more-icon {
      width: 40px; height: 40px; border-radius: 50%;
      border: 2px solid #1269f3; color: #1269f3;
      display: flex; align-items: center; justify-content: center;
    }
    .dest-more-lbl { font-size: 11px; font-weight: 800; color: #1269f3; text-align: center; line-height: 1.3; }

    /* ── TOP HOSTS ── */
    .th-section { padding-top: 8px; }
    .th-scroll { display: flex; gap: 16px; overflow-x: auto; padding: 4px 0 16px;
      scrollbar-width: none; -ms-overflow-style: none; }
    .th-scroll::-webkit-scrollbar { display: none; }
    .th-card {
      min-width: 200px; width: 200px; flex-shrink: 0;
      background: #fff; border-radius: 22px; overflow: hidden;
      border: 1.5px solid #eef0f4;
      display: flex; flex-direction: column;
      text-decoration: none; color: inherit;
      transition: box-shadow .18s, transform .18s;
      box-shadow: 0 2px 10px rgba(0,0,0,.05);
    }
    .th-card:hover { box-shadow: 0 8px 28px rgba(18,105,243,.13); transform: translateY(-3px); }

    /* Dicebear photo area */
    .th-photo {
      height: 200px; position: relative; overflow: hidden;
      background: #eef4ff; flex-shrink: 0;
    }
    .th-dicebear { width: 100%; height: 100%; object-fit: cover; display: block; }
    .th-rating-badge {
      position: absolute; top: 12px; right: 12px;
      display: flex; align-items: center; gap: 4px;
      background: #fff; border-radius: 999px; padding: 5px 11px;
      font-size: 12.5px; font-weight: 800; color: #111;
      box-shadow: 0 2px 10px rgba(0,0,0,.12);
    }
    .th-new-badge {
      position: absolute; top: 12px; right: 12px;
      background: #eef4ff; color: #1269f3; border-radius: 999px; padding: 5px 11px;
      font-size: 11.5px; font-weight: 800;
      box-shadow: 0 2px 10px rgba(0,0,0,.1);
    }

    /* Info area */
    .th-info { padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 4px; flex: 1; }
    .th-name-row { display: flex; align-items: center; gap: 5px; }
    .th-name { font-size: 15px; font-weight: 800; color: #111; }
    .th-verified-dot {
      width: 17px; height: 17px; border-radius: 50%; background: #1269f3;
      color: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0;
    }
    .th-city { display: flex; align-items: center; gap: 3px; font-size: 11.5px; color: #999; }
    .th-trips-line {
      display: flex; align-items: center; gap: 5px;
      font-size: 12.5px; font-weight: 600; color: #444; margin-top: 6px;
    }
    .th-meta-row {
      display: flex; align-items: center; justify-content: space-between;
      margin-top: auto; padding-top: 12px;
    }
    .th-since { font-size: 10.5px; color: #bbb; font-weight: 600; }
    .th-profile-btn {
      font-size: 12.5px; font-weight: 800; color: #1269f3;
      border: 1.5px solid #dbe8ff; border-radius: 999px; padding: 5px 14px;
      text-decoration: none; background: #f3f8ff;
      transition: background .14s, border-color .14s;
    }
    .th-profile-btn:hover { background: #dbe8ff; border-color: #1269f3; }

    /* ── HERO VIDEO THUMB (bottom right, desktop only) ── */
    .hero-video-thumb {
      display: none; position: absolute; z-index: 3; right: 16px; top: 358px;
      align-items: center; gap: 10px; max-width: 260px;
      background: rgba(255,255,255,.96); border: none; border-radius: 14px; padding: 9px;
      box-shadow: 0 10px 28px rgba(0,0,0,.16); cursor: pointer; text-align: left;
      transition: box-shadow .15s, transform .15s;
    }
    .hero-video-thumb:hover { box-shadow: 0 14px 34px rgba(0,0,0,.22); transform: translateY(-1px); }
    .hero-video-thumb-img {
      position: relative; flex-shrink: 0; width: 64px; height: 48px; border-radius: 9px;
      background-size: cover; background-position: center;
    }
    .hero-video-thumb-play {
      position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
      width: 26px; height: 26px; border-radius: 50%; background: rgba(18,105,243,.92);
      display: flex; align-items: center; justify-content: center; box-shadow: 0 3px 10px rgba(0,0,0,.25);
    }
    .hero-video-thumb-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .hero-video-thumb-text strong { font-size: 12.5px; color: #111; font-weight: 800; }
    .hero-video-thumb-text span { font-size: 11px; color: #777; }

    /* ── PROMO VIDEO THUMB (mobile only) ── */
    .mobile-promo-wrap { margin-top: 20px; }
    .mobile-promo-thumb {
      display: flex; align-items: center; gap: 12px; width: 100%;
      background: #fff; border: 1px solid #e8ecf2; border-radius: 16px; padding: 10px;
      box-shadow: 0 10px 30px rgba(20,69,128,.08); cursor: pointer; text-align: left;
      transition: box-shadow .15s, transform .15s;
    }
    .mobile-promo-thumb:hover { box-shadow: 0 14px 34px rgba(20,69,128,.14); transform: translateY(-1px); }
    .mobile-promo-thumb-img {
      position: relative; flex-shrink: 0; width: 92px; height: 68px; border-radius: 10px;
      background-size: cover; background-position: center;
    }
    .mobile-promo-thumb-play {
      position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
      width: 34px; height: 34px; border-radius: 50%; background: rgba(18,105,243,.92);
      display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px rgba(0,0,0,.25);
    }
    .mobile-promo-thumb-text { flex: 1; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
    .mobile-promo-thumb-text strong { font-size: 14px; color: #111; font-weight: 800; }
    .mobile-promo-thumb-text span { font-size: 12px; color: #777; line-height: 1.4; }
    .mobile-promo-thumb-chevron { flex-shrink: 0; color: #aab2c0; }

    /* ── VIDEO MODAL ── */
    .video-modal-backdrop {
      position: fixed; inset: 0; z-index: 1000; background: rgba(10,16,32,.6);
      display: flex; align-items: center; justify-content: center; padding: 20px;
    }
    .video-modal {
      position: relative; width: 100%; max-width: 640px; background: #fff; border-radius: 22px;
      box-shadow: 0 30px 80px rgba(0,0,0,.35); overflow: hidden;
      display: flex; flex-direction: column;
    }
    .video-modal-close {
      position: absolute; top: 14px; right: 14px; z-index: 2;
      width: 32px; height: 32px; border-radius: 50%; border: none; background: rgba(0,0,0,.45); color: #fff;
      display: flex; align-items: center; justify-content: center; cursor: pointer;
    }
    .video-modal-media { position: relative; width: 100%; aspect-ratio: 16/9; background: #000; }
    .video-modal-poster {
      position: relative; width: 100%; height: 100%; background-size: cover; background-position: center;
      display: flex; align-items: center; justify-content: center;
    }
    .video-modal-poster::after {
      content: ''; position: absolute; inset: 0;
      background: linear-gradient(180deg, rgba(0,0,0,.1), rgba(0,0,0,.4));
    }
    .video-modal-play {
      position: relative; z-index: 1; width: 56px; height: 56px; border-radius: 50%;
      background: rgba(18,105,243,.92); display: flex; align-items: center; justify-content: center;
      box-shadow: 0 8px 24px rgba(0,0,0,.3); cursor: pointer; transition: transform .15s;
    }
    .video-modal-play:hover { transform: scale(1.08); }
    .video-modal-iframe { display: block; width: 100%; height: 100%; border: none; }
    .video-modal-text { padding: 22px 26px 26px; }
    .video-modal-text h3 { margin: 0 0 8px; font-size: 19px; font-weight: 900; color: #111; text-wrap: balance; }
    .video-modal-text p { margin: 0 0 18px; font-size: 14px; color: #666; line-height: 1.55; }
    .video-modal-watch-btn {
      display: inline-flex; align-items: center; gap: 8px;
      height: 44px; padding: 0 22px; border-radius: 12px; border: none; margin-right: 10px;
      background: #1269f3; color: #fff; font-size: 14px; font-weight: 800; cursor: pointer;
      box-shadow: 0 6px 18px rgba(18,105,243,.28); transition: transform .14s;
    }
    .video-modal-watch-btn:hover { transform: translateY(-1px); }
    .video-modal-later-btn {
      height: 44px; padding: 0 18px; border-radius: 12px; border: none; background: transparent;
      color: #777; font-size: 14px; font-weight: 700; cursor: pointer;
    }
    .video-modal-later-btn:hover { color: #333; }
    .promo-soon-badge {
      position: relative; z-index: 1; padding: 8px 18px; border-radius: 999px;
      background: rgba(0,0,0,.55); color: #fff; font-size: 13px; font-weight: 700; white-space: nowrap;
    }

    /* ── HOW IT WORKS ── */
    .hiw-section { padding: 52px 0 52px; background: #f8fafb; }

    /* Two-col layout */
    .hiw-layout {
      display: flex; flex-direction: column; gap: 36px;
    }

    /* Left column */
    .hiw-left { flex: 1; }
    .hiw-title { margin: 0 0 6px; font-size: 22px; font-weight: 900; color: #111; }
    .hiw-sub   { margin: 0 0 32px; font-size: 14px; color: #777; }

    /* Steps list */
    .hiw-steps { display: flex; flex-direction: column; gap: 0; }
    .hiw-step {
      display: flex; align-items: flex-start; gap: 16px;
      padding: 16px 14px; border-radius: 16px; cursor: pointer;
      transition: background .18s;
    }
    .hiw-step:hover { background: #eff4ff; }
    .hiw-active { background: #eff4ff; }

    .hiw-num {
      width: 40px; height: 40px; border-radius: 50%; flex-shrink: 0;
      display: flex; align-items: center; justify-content: center;
      font-size: 16px; font-weight: 900; color: #fff;
    }
    .n1 { background: linear-gradient(135deg, #1269f3, #60a5fa); }
    .n2 { background: linear-gradient(135deg, #0b5f4b, #34d399); }
    .n3 { background: linear-gradient(135deg, #6d28d9, #a78bfa); }

    .hiw-step-text strong { display: block; font-size: 15px; font-weight: 900; color: #111; margin-bottom: 4px; }
    .hiw-step-text p { margin: 0; font-size: 13px; color: #666; line-height: 1.6; }

    .hiw-step-line {
      width: 2px; height: 20px; margin-left: 33px;
      border-left: 2px dashed #cbd5e1;
    }

    /* Right column */
    .hiw-right { flex: 1; position: relative; min-height: 380px; }

    .hiw-panel {
      display: none; flex-direction: column;
      background: #fff; border-radius: 22px;
      box-shadow: 0 4px 28px rgba(0,0,0,.10);
      overflow: hidden; border: 1px solid #e8ecf0;
    }
    .hiw-panel-visible { display: flex; }

    /* Panel 1 — trip card */
    .ap-header {
      display: flex; justify-content: space-between; align-items: center;
      padding: 12px 16px; background: #f8fafb; border-bottom: 1px solid #eee;
    }
    .ap-tag { font-size: 11px; font-weight: 800; color: #0b5f4b; background: #d1fae5; padding: 3px 10px; border-radius: 999px; }
    .ap-seats { font-size: 11px; font-weight: 700; color: #e56c0a; }
    .ap-img { width: 100%; height: 170px; object-fit: cover; }
    .ap-body { padding: 16px 18px 18px; display: flex; flex-direction: column; gap: 8px; }
    .ap-body h4 { margin: 0; font-size: 17px; font-weight: 900; color: #111; }
    .ap-row { display: flex; align-items: center; gap: 6px; font-size: 12.5px; color: #555; font-weight: 600; }
    .ap-divider { border-top: 1px solid #eee; margin: 4px 0; }
    .ap-footer { display: flex; justify-content: space-between; align-items: center; }
    .ap-price { font-size: 18px; font-weight: 900; color: #111; }
    .ap-price span { font-size: 12px; font-weight: 500; color: #888; }
    .ap-host { display: flex; align-items: center; gap: 8px; }
    .ap-av { width: 30px; height: 30px; border-radius: 50%; object-fit: cover; flex-shrink: 0; display: block; }
    .ap-hname { display: block; font-size: 12px; font-weight: 700; color: #111; }
    .ap-rating { display: block; font-size: 10.5px; color: #888; }
    .ap-btn { margin-top: 6px; width: 100%; padding: 11px; border: none; border-radius: 12px; background: #1269f3; color: #fff; font-size: 13px; font-weight: 800; cursor: pointer; display: block; text-align: center; text-decoration: none; box-sizing: border-box; }
    .ap-empty { padding: 48px 24px; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 10px; }
    .ap-empty-icon { font-size: 32px; }
    .ap-empty p { margin: 0; font-size: 14px; color: #777; font-weight: 600; }
    .ap-empty .ap-btn { width: auto; padding: 10px 20px; margin-top: 4px; }
    .ap-sk-img { width: 100%; height: 170px; background: linear-gradient(90deg,#f0f0f0 25%,#e4e4e4 50%,#f0f0f0 75%); background-size: 200% 100%; animation: shimmer 1.4s infinite; }
    .ap-sk-line { height: 14px; border-radius: 8px; background: linear-gradient(90deg,#f0f0f0 25%,#e4e4e4 50%,#f0f0f0 75%); background-size: 200% 100%; animation: shimmer 1.4s infinite; margin-bottom: 10px; }
    .w70 { width: 70%; } .w50 { width: 50%; } .w40 { width: 40%; }

    /* Panel 2 — join request + chat */
    .ap-body-chat { gap: 14px; }
    .ap-req-card { background: #f8fafb; border-radius: 14px; padding: 14px; border: 1px solid #eee; }
    .ap-req-head { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
    .ap-req-head strong { font-size: 13px; font-weight: 800; color: #111; display: block; }
    .ap-req-head span:not(.ap-av):not(.ap-req-status) { font-size: 11px; color: #888; }
    .ap-req-status { margin-left: auto; font-size: 10.5px; font-weight: 800; padding: 3px 9px; border-radius: 999px; }
    .ap-req-status.pending { background: #fef3c7; color: #92400e; }
    .ap-req-intro { font-size: 12.5px; color: #444; line-height: 1.5; margin: 0 0 10px; font-style: italic; }
    .ap-req-actions { display: flex; gap: 8px; }
    .ap-approve { flex: 1; padding: 8px; border: none; border-radius: 8px; background: #d1fae5; color: #0b5f4b; font-size: 12px; font-weight: 800; cursor: pointer; }
    .ap-decline  { flex: 1; padding: 8px; border: none; border-radius: 8px; background: #fee2e2; color: #dc2626; font-size: 12px; font-weight: 800; cursor: pointer; }
    .ap-chat-preview { display: flex; flex-direction: column; gap: 8px; }
    .ap-chat-label { font-size: 10.5px; font-weight: 800; color: #888; text-transform: uppercase; letter-spacing: .05em; }
    .ap-bubble { padding: 9px 13px; border-radius: 14px; font-size: 12.5px; font-weight: 600; max-width: 85%; }
    .ap-bubble-in  { background: #f0f4ff; color: #111; align-self: flex-start; border-bottom-left-radius: 4px; }
    .ap-bubble-out { background: #1269f3; color: #fff; align-self: flex-end; border-bottom-right-radius: 4px; }

    /* Panel 3 — expenses */
    .ap-split-head { display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 800; color: #111; margin-bottom: 12px; }
    .ap-expense { display: flex; justify-content: space-between; align-items: center; font-size: 13px; color: #555; padding: 6px 0; border-bottom: 1px solid #f3f4f6; }
    .ap-exp-label { font-weight: 600; }
    .ap-exp-amt   { font-weight: 800; color: #111; }
    .ap-total-row { display: flex; justify-content: space-between; font-size: 15px; padding: 4px 0; }
    .ap-split-row { display: flex; justify-content: space-between; font-size: 13px; color: #555; padding: 2px 0; }
    .ap-split-each { font-weight: 800; color: #0b5f4b; font-size: 15px; }
    .ap-member-row { display: flex; align-items: center; gap: 6px; margin-top: 10px; }
    .ap-settled { font-size: 12px; font-weight: 800; color: #0b5f4b; margin-left: 4px; }

    /* ── SAFETY & TRUST ── */
    .st-section { padding: 48px 0 52px; background: #fff; }
    .st-title { margin: 0 0 20px; font-size: clamp(18px,3vw,24px); font-weight: 900; color: #111; line-height: 1.2; }

    .st-pillars {
      display: flex; margin-bottom: 40px;
      border: 1.5px solid #e8edf2; border-radius: 16px; overflow: hidden;
    }
    .st-pillar {
      flex: 1; display: flex; align-items: flex-start; gap: 14px;
      padding: 22px 20px;
      border-right: 1.5px solid #e8edf2;
    }
    .st-pillar:last-child { border-right: none; }
    .st-icon {
      width: 44px; height: 44px; border-radius: 50%; flex-shrink: 0;
      display: flex; align-items: center; justify-content: center;
    }
    .si-green  { background: #d1fae5; color: #0b5f4b; }
    .si-blue   { background: #dbeafe; color: #1269f3; }
    .si-yellow { background: #fef3c7; color: #b45309; }
    .si-purple { background: #ede9fe; color: #6d28d9; }
    .st-pillar-text { display: flex; flex-direction: column; gap: 4px; }
    .st-pillar h3 { margin: 0; font-size: 13.5px; font-weight: 800; color: #111; }
    .st-pillar p  { margin: 0; font-size: 12.5px; color: #666; line-height: 1.55; }

    .st-faq { width: 100%; }
    .faq-item { border-bottom: 1px solid #eef0f4; }
    .faq-q {
      width: 100%; display: flex; justify-content: space-between; align-items: center;
      gap: 12px; padding: 16px 4px; background: none; border: none; cursor: pointer;
      font-size: 14px; font-weight: 800; color: #111; text-align: left;
      transition: color .14s;
    }
    .faq-q:hover { color: #1269f3; }
    .faq-open { color: #1269f3; }
    .faq-chev { flex-shrink: 0; transition: transform .2s; }
    .faq-open .faq-chev { transform: rotate(180deg); }
    .faq-a {
      padding: 0 4px 16px; font-size: 13.5px; color: #555; line-height: 1.7;
      animation: faq-in .18s ease;
    }
    @keyframes faq-in { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: translateY(0); } }

    @media (max-width: 600px) {
      .st-pillars { flex-direction: column; border-radius: 14px; }
      .st-pillar { border-right: none; border-bottom: 1.5px solid #e8edf2; }
      .st-pillar:last-child { border-bottom: none; }
    }

    /* ── DESTINATIONS + FAQ ROW ── */
    .df-row { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; align-items: start; }
    .df-col { min-width: 0; }
    .df-dest-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .df-dest-grid .dest-card { width: 100%; min-width: 0; height: 130px; }
    @media (max-width: 760px) {
      .df-row { grid-template-columns: 1fr; gap: 8px; }
    }

    /* ── TESTIMONIALS ── */
    .testi-section { padding-top: 28px; }
    .testi-scroll { padding-bottom: 20px; }
    .testi-card {
      min-width: 280px; width: 280px; flex-shrink: 0;
      background: #fff; border-radius: 20px; padding: 22px 20px;
      box-shadow: 0 2px 16px rgba(0,0,0,.07);
      display: flex; flex-direction: column; gap: 14px;
      border: 1px solid #f0f0f0;
    }
    .testi-stars { display: flex; gap: 2px; }
    .testi-quote {
      margin: 0; font-size: 14px; line-height: 1.65; color: #333;
      flex: 1;
    }
    .testi-author { display: flex; align-items: center; gap: 12px; margin-top: auto; }
    .testi-av {
      width: 38px; height: 38px; border-radius: 50%; flex-shrink: 0;
      object-fit: cover; display: block;
    }
    .testi-author div { display: flex; flex-direction: column; gap: 2px; }
    .testi-author strong { font-size: 13px; font-weight: 800; color: #111; }
    .testi-author span  { font-size: 11.5px; color: #888; font-weight: 600; }

    /* ── CTA BANNER ── */
    .cta-section {
      background: linear-gradient(135deg, #0d1b3e 0%, #1269f3 100%);
      padding: 44px 0;
    }
    .cta-inner {
      display: flex; flex-direction: column; align-items: center;
      gap: 24px; text-align: center;
    }
    .cta-text h2 { margin: 0 0 8px; font-size: 26px; font-weight: 900; color: #fff; line-height: 1.2; }
    .cta-text p  { margin: 0; font-size: 15px; color: rgba(255,255,255,.75); }
    .cta-btns { display: flex; gap: 12px; flex-wrap: wrap; justify-content: center; }
    .cta-primary {
      display: inline-flex; align-items: center; gap: 8px;
      height: 50px; padding: 0 28px; border-radius: 14px;
      background: #fff; color: #1269f3;
      font-size: 15px; font-weight: 800; text-decoration: none;
      box-shadow: 0 4px 20px rgba(0,0,0,.25);
      transition: transform .14s;
    }
    .cta-primary:hover { transform: translateY(-2px); }
    .cta-secondary {
      display: inline-flex; align-items: center;
      height: 50px; padding: 0 28px; border-radius: 14px;
      border: 2px solid rgba(255,255,255,.4);
      color: #fff; font-size: 15px; font-weight: 800; text-decoration: none;
      transition: border-color .14s, background .14s;
    }
    .cta-secondary:hover { border-color: #fff; background: rgba(255,255,255,.1); }

    /* ── MOBILE ── */
    @media (max-width: 760px) {
      .hero { min-height: 380px; }
      .hero::after { background: linear-gradient(to right, rgba(232,242,255,.96) 22%, rgba(232,242,255,.65) 42%, rgba(232,242,255,0) 68%); }
      .hero-inner { padding: 92px 20px 48px; }
      h1 { font-size: clamp(34px, 9.5vw, 48px); letter-spacing: -.5px; }
      .hero-sub { font-size: 13px; }
      .trust-block { top: 12px; right: 12px; }

      /* Search bar stacks vertically on mobile */
      .hs-bar {
        flex-direction: column;
        align-items: stretch;
        padding: 14px 16px;
        gap: 12px;
        border-radius: 16px;
      }
      .hs-field { padding: 0; }
      .hs-sep { display: none; }
      .hs-btn { width: 100%; justify-content: center; height: 46px; border-radius: 12px; }

      .stats-card { grid-template-columns: repeat(2, 1fr); }
      .stat-item:nth-child(2) { border-right: none; }
      .stat-item:nth-child(3), .stat-item:nth-child(4) { border-top: 1px solid #f0f0f0; }
      .stat-item { padding: 8px; }
      .stat-item strong { font-size: 14px; }
    }

    /* ── DESKTOP ── */
    @media (min-width: 761px) {
      .hero { min-height: 500px; align-items: center; }
      .hero-inner { padding: 60px 0; margin-left: max(24px, calc((100% - 1180px) / 2)); max-width: 520px; }
      h1 { font-size: 62px; }
      .trust-block { top: 16px; right: max(24px, calc((100% - 1180px) / 2)); }
      .trip-card { min-width: 220px; width: 220px; }
      .trip-card-sk { min-width: 220px; width: 220px; height: 300px; }
      .dest-card { min-width: 140px; width: 140px; height: 160px; }
      .hscroll { width: min(1180px, calc(100% - 48px)); margin: 0 auto; padding-left: 0; padding-right: 0; }
      .th-scroll { width: min(1180px, calc(100% - 48px)); margin: 0 auto; padding-left: 0; padding-right: 0; }
      .th-card { min-width: 210px; width: 210px; }
      .th-photo { height: 220px; }
      .hiw-layout { flex-direction: row; align-items: flex-start; gap: 60px; }
      .hiw-left { flex: 0 0 400px; }
      .hiw-title { font-size: 26px; }
      .hero-video-thumb { display: flex; right: max(24px, calc((100% - 1180px) / 2)); }
      .mobile-promo-wrap { display: none; }
      .hiw-right { flex: 1; }
      .testi-scroll { display: grid; grid-template-columns: repeat(3, 1fr); overflow: visible; padding: 4px 0 20px; width: min(1180px, calc(100% - 48px)); margin: 0 auto; }
      .testi-card { min-width: unset; width: auto; }
      .cta-inner { flex-direction: row; justify-content: space-between; text-align: left; }
      .cta-text h2 { font-size: 30px; }
      .cta-btns { justify-content: flex-start; }
    }
  `]
})
export class LandingPageComponent implements OnDestroy {
  private readonly api    = inject(ApiService);
  private readonly router = inject(Router);
  private readonly seo    = inject(SeoService);
  private readonly sanitizer = inject(DomSanitizer);
  readonly tripSlug = tripSlug;

  readonly landing      = signal<LandingData | null>(null);
  readonly heroImages   = HERO_IMAGES;
  readonly heroImgIndex = signal(0);
  readonly heroReady    = signal(false);

  readonly promoVideoId = 'QPWcMccVUVE';
  readonly promoPoster = HERO_IMAGES[0];
  readonly videoPlaying = signal(false);
  readonly videoModalOpen = signal(false);
  readonly promoEmbedUrl = computed<SafeResourceUrl | null>(() => {
    if (!this.promoVideoId) return null;
    return this.sanitizer.bypassSecurityTrustResourceUrl(
      `https://www.youtube-nocookie.com/embed/${this.promoVideoId}?autoplay=1&rel=0&playsinline=1`
    );
  });

  openVideoModal(): void {
    this.videoModalOpen.set(true);
  }

  closeVideoModal(): void {
    this.videoModalOpen.set(false);
    this.videoPlaying.set(false);
  }

  playPromoVideo(): void {
    if (!this.promoVideoId) return;
    this.videoPlaying.set(true);
  }
  readonly weekendRange = (() => {
    const now = new Date();
    const day = now.getDay();
    const toISO = (d: Date) => d.toISOString().slice(0, 10);
    if (day === 6) {
      const sun = new Date(now); sun.setDate(now.getDate() + 1);
      return { from: toISO(now), to: toISO(sun) };
    }
    if (day === 0) return { from: toISO(now), to: toISO(now) };
    const sat = new Date(now); sat.setDate(now.getDate() + (6 - day));
    const sun = new Date(sat); sun.setDate(sat.getDate() + 1);
    return { from: toISO(sat), to: toISO(sun) };
  })();
  private heroRotateTimer: ReturnType<typeof setInterval> | null = null;
  readonly openFaq      = signal<number | null>(null);

  searchDest   = '';
  searchVibe   = '';
  searchBudget = '';
  searchDate   = '';
  readonly today = new Date().toISOString().split('T')[0];
  dropOpen: 'budget' | 'vibe' | null = null;

  readonly vibeOptions = ['Chill', 'Scenic', 'Adventure', 'Flexible', 'Fast'];
  readonly budgetLabels: Record<string, string> = {
    '1000': 'Under ₹1,000',
    '2000': '₹1,000 – ₹2,000',
    '5000': '₹2,000 – ₹5,000',
  };

  budgetLabel(val: string): string { return this.budgetLabels[val] ?? 'Any budget'; }

  toggleDrop(which: 'budget' | 'vibe'): void {
    this.dropOpen = this.dropOpen === which ? null : which;
  }

  pickBudget(val: string): void { this.searchBudget = val; this.dropOpen = null; }
  pickVibe(val: string):   void { this.searchVibe   = val; this.dropOpen = null; }

  @HostListener('document:click', ['$event'])
  onDocClick(e: Event): void {
    if (!(e.target as Element).closest('.hs-dropdown-field')) this.dropOpen = null;
  }

  findTrips(): void {
    const params: Record<string, string> = {};
    if (this.searchDest.trim())  params['q']        = this.searchDest.trim();
    if (this.searchDate)         params['fromDate'] = this.searchDate;
    if (this.searchVibe)         params['vibe']     = this.searchVibe;
    if (this.searchBudget)       params['budget']   = this.searchBudget;
    this.router.navigate(['/discover'], { queryParams: params });
  }

  readonly destinations = computed(() =>
    (this.landing()?.destinations ?? []).map(d => ({
      ...d,
      img: getDestinationImg(d.name),
    }))
  );
  readonly testimonials = computed<{ name: string; destination: string; quote: string; rating: number; avatarUrl?: string | null }[]>(() => {
    const real = this.landing()?.reviews ?? [];
    if (real.length > 0) {
      return real.map(r => ({
        name: r.reviewerName,
        destination: r.destination,
        quote: r.comment,
        rating: r.rating,
        avatarUrl: r.reviewerAvatarUrl,
      }));
    }
    return TESTIMONIALS.map(t => ({ ...t, rating: 5 }));
  });
  readonly faqs         = FAQS;
  readonly activeStep   = signal(1);
  readonly sampleExpenses = [
    { label: 'Transport (shared cab)', total: 2400 },
    { label: 'Campsite stay (2 nights)', total: 1600 },
    { label: 'Meals & snacks', total: 800 },
    { label: 'Entry fees & misc', total: 200 },
  ];

  readonly openTrips = computed(() =>
    (this.landing()?.featuredTrips ?? []).filter(t => t.status === 'open').slice(0, 6)
  );

  readonly womenOnlyTrips = computed(() => this.landing()?.womenOnlyTrips ?? []);

  readonly featuredHosts = computed(() => this.landing()?.featuredHosts ?? []);

  private readonly HOST_GRADIENTS = [
    'linear-gradient(160deg, #1269f3 0%, #0ea472 100%)',
    'linear-gradient(160deg, #7c3aed 0%, #1269f3 100%)',
    'linear-gradient(160deg, #b0388a 0%, #7c3aed 100%)',
    'linear-gradient(160deg, #e56c0a 0%, #b0388a 100%)',
    'linear-gradient(160deg, #047857 0%, #0ea472 100%)',
    'linear-gradient(160deg, #0ea472 0%, #1269f3 100%)',
  ];

  hostGradient(name: string): string {
    return this.HOST_GRADIENTS[name.charCodeAt(0) % this.HOST_GRADIENTS.length];
  }

  formatMemberSince(ym: string): string {
    const [year, month] = ym.split('-').map(Number);
    return new Date(year, month - 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
  }

  readonly hiwTrip = computed(() => this.openTrips()[0] ?? null);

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

  readonly stats = computed(() => this.landing()?.stats ?? null);

  readonly displayRating = computed(() => {
    const r = this.stats()?.avgRating;
    if (r == null) return '4.8';
    const n = typeof r === 'string' ? parseFloat(r) : r;
    return isNaN(n) ? '4.8' : n.toFixed(1);
  });

  getTripImg    = getTripImage;
  memberColor   = avatarColor;

  private readonly dicebear = new DicebearPipe();

  avatarSrc(name: string, url?: string | null): string {
    if (url) return `${mediaBaseUrl}${url}`;
    return this.dicebear.transform(name);
  }

  toggleFaq(i: number): void {
    this.openFaq.set(this.openFaq() === i ? null : i);
  }

  starsArray(rating: number): number[] {
    return [1, 2, 3, 4, 5];
  }

  approvedMembers(trip: Trip): JoinRequest[] {
    return (trip.requests ?? []).filter(r => r.status === 'approved');
  }

  totalMembers(trip: Trip): number {
    return this.approvedMembers(trip).length;
  }

  constructor() {
    this.seo.reset();
    this.seo.setJsonLd({
      '@graph': [
        { '@type': 'Organization', name: 'CoRoute', url: 'https://coroute.in', logo: 'https://coroute.in/favicon-180.png' },
        {
          '@type': 'WebSite',
          name: 'CoRoute',
          url: 'https://coroute.in',
          potentialAction: {
            '@type': 'SearchAction',
            target: { '@type': 'EntryPoint', urlTemplate: 'https://coroute.in/discover?q={search_term}' },
            'query-input': 'required name=search_term'
          }
        }
      ]
    });
    this.api.getLanding().subscribe(data => this.landing.set(data));

    const reduceMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => this.heroReady.set(true), 300);
    if (!reduceMotion && this.heroImages.length > 1) {
      this.heroRotateTimer = setInterval(() => {
        this.heroImgIndex.update(i => (i + 1) % this.heroImages.length);
      }, HERO_ROTATE_MS);
    }
  }

  ngOnDestroy(): void {
    if (this.heroRotateTimer) clearInterval(this.heroRotateTimer);
  }
}
