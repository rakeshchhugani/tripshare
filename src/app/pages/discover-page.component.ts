import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { Trip, JoinRequest } from '../models';
import { ApiService, mediaBaseUrl } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { effectiveTripBadge, tripStatusLabel } from '../utils/trip-status.util';
import { SeoService } from '../services/seo.service';
import { tripSlug } from '../utils/trip-slug.util';
import { AvatarComponent } from '../components/avatar.component';

const CATEGORIES = [
  { id: 'all',       label: 'All',       icon: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>` },
  { id: 'adventure', label: 'Adventure', icon: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 17 12 3 21 17"/><path d="M3 17h18"/></svg>` },
  { id: 'workation', label: 'Workation', icon: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/></svg>` },
  { id: 'road_trip', label: 'Road Trip', icon: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17H3a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v9a2 2 0 0 1-2 2h-2"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/></svg>` },
  { id: 'mountains', label: 'Mountains', icon: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20 L9 8 L13 16 L15 12 L21 20 Z"/></svg>` },
  { id: 'beach',     label: 'Beach',     icon: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v8"/><path d="M4.93 10.93 A10 10 0 0 1 19.07 10.93"/><path d="M2 18h20"/><path d="M5 21l7-3 7 3"/></svg>` },
];

const VIBES   = ['Chill','Scenic','Adventure','Flexible','Fast'];

function travelPhoto(destination: string, title = '', params = 'w=800&h=500', category?: string | null): string {
  const t = `${destination} ${title}`.toLowerCase();
  if (/goa|beach|coastal|alibaug|gokarna|varkala|tarkarli/.test(t))
    return `https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&${params}&q=80`;
  if (/manali|spiti|kullu|kasol|kufri|shimla|dharamshala|mcleod/.test(t))
    return `https://images.unsplash.com/photo-1598091383021-15ddea10925d?auto=format&fit=crop&${params}&q=80`;
  if (/leh|ladakh|pangong|nubra/.test(t))
    return `https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&${params}&q=80`;
  if (/rishikesh|haridwar|uttarakhand|kedarnath|badrinath|mussoorie|nainital/.test(t))
    return `https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&${params}&q=80`;
  if (/coorg|ooty|munnar|kerala|wayanad|kodaikanal|hampi/.test(t))
    return `https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&${params}&q=80`;
  if (/rajasthan|jaipur|jaisalmer|jodhpur|udaipur|pushkar|desert/.test(t))
    return `https://images.unsplash.com/photo-1524492412937-b28074a5d7da?auto=format&fit=crop&${params}&q=80`;
  if (/agra|varanasi|banaras|lucknow|prayagraj/.test(t))
    return `https://images.unsplash.com/photo-1548013146-72479768bada?auto=format&fit=crop&${params}&q=80`;
  if (/mumbai|delhi|bangalore|bengaluru|chennai|hyderabad|kolkata|pune/.test(t))
    return `https://images.unsplash.com/photo-1477959858617-67f85cf4f1df?auto=format&fit=crop&${params}&q=80`;
  const CAT: Record<string, string> = {
    adventure: 'photo-1469521669194-babb45599def',
    beach:     'photo-1507525428034-b723cf961d3e',
    mountains: 'photo-1464822759023-fed622ff2c3b',
    road_trip: 'photo-1469854523086-cc02fe5d8800',
    workation: 'photo-1542621334-a254cf47733d',
  };
  if (category && CAT[category])
    return `https://images.unsplash.com/${CAT[category]}?auto=format&fit=crop&${params}&q=80`;
  return `https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&${params}&q=80`;
}
const MODES   = ['Car','SUV','Bike','Train','Bus','Flight'];
const GENDERS = [
  { value: 'mix',        label: 'Mixed'      },
  { value: 'women_only', label: 'Women only' },
  { value: 'men_only',   label: 'Men only'   },
];
const BUDGET_PRESETS = [
  { label: 'Under ₹1k', value: 1000 },
  { label: '₹1k–2k',   value: 2000 },
  { label: '₹2k–5k',   value: 5000 },
  { label: '₹5k–10k',  value: 10000 },
  { label: 'Any',       value: 0    },
];
const STATUS_FILTERS = [
  { value: 'open',        label: 'Upcoming'   },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed',   label: 'Completed'  },
  { value: 'cancelled',   label: 'Cancelled'  },
];

@Component({
  selector: 'app-discover-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AvatarComponent],
  template: `
<div class="disc-root">

  <!-- ── HERO ── -->
  <div class="disc-hero">
    <div class="disc-con">
      <h1 class="disc-title">Discover</h1>
      <p class="disc-sub">Find the perfect trip, with the right people.</p>
      <div class="sbar">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="sbar-icon"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
        <input class="sbar-input" [ngModel]="query()" (ngModelChange)="query.set($event)" placeholder="Where do you want to go?" />
        <button class="sfb" [class.sfb-on]="hasActiveFilters()" (click)="showFilters.set(true)">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="8" y1="12" x2="16" y2="12"/><line x1="10" y1="18" x2="14" y2="18"/></svg>
          <span *ngIf="filterCount() > 0" class="sfb-badge">{{ filterCount() }}</span>
        </button>
      </div>
    </div>
  </div>

  <!-- ── CATEGORY CHIPS ── -->
  <div class="cat-strip">
    <div class="cat-scroll">
      <button *ngFor="let c of categories" class="cat-chip" [class.active]="activeCategory() === c.id" (click)="setCategory(c.id)">
        <span class="cat-icon" [innerHTML]="safe(c.icon)"></span>
        {{ c.label }}
      </button>
    </div>
  </div>

  <!-- ── ACTIVE FILTER CHIPS (mobile only) ── -->
  <div class="afc-row" *ngIf="activeFilters().length > 0">
    <button *ngFor="let f of activeFilters()" class="afc" (click)="clearFilter(f.key)">
      {{ f.label }} &times;
    </button>
  </div>

  <!-- ── BODY: SIDEBAR + MAIN ── -->
  <div class="disc-body">

    <!-- SIDEBAR (desktop only) -->
    <aside class="disc-sidebar">
      <div class="sb-head">
        <span class="sb-ttl">Filters<span class="sb-cnt" *ngIf="filterCount() > 0"> ({{ filterCount() }})</span></span>
        <button class="sb-clear" *ngIf="filterCount() > 0" (click)="clearAll()">Clear all</button>
      </div>

      <div class="sb-search">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color:#bbb;flex-shrink:0"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
        <input class="sb-sinput" [ngModel]="query()" (ngModelChange)="query.set($event)" placeholder="Search destination…" />
      </div>

      <ng-container *ngTemplateOutlet="filterSections"></ng-container>
    </aside>

    <!-- MAIN -->
    <main class="disc-main">

      <!-- Featured trips -->
      <section class="sec" *ngIf="featuredTrips().length > 0 && !hasActiveFilters()">
        <div class="sec-hd">
          <h2 class="sec-ttl">Featured trips</h2>
          <span class="sec-all" (click)="scrollToGrid()">View all &rarr;</span>
        </div>
        <div class="hz-outer"><div class="hz-scroll">
          <a *ngFor="let t of featuredTrips()" class="fc" [routerLink]="['/trips', tripSlug(t.origin, t.destination, t.id)]"
             [style.backgroundImage]="'url(' + tripImage(t) + ')'">
            <div class="fc-overlay"></div>
            <div class="fc-top">
              <span class="fc-badge" [ngClass]="seatBadge(t).cls">{{ seatBadge(t).label }}</span>
              <button class="fc-heart" [class.fc-heart-saved]="savedIds().has(t.id)" [class.heart-pop]="animatingIds().has(t.id)" (click)="toggleSave(t.id, $event)">
                <svg width="13" height="13" viewBox="0 0 24 24" [attr.fill]="savedIds().has(t.id) ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
              </button>
            </div>
            <div class="fc-body">
              <h3 class="fc-title">{{ t.title }}</h3>
              <p class="fc-meta">
                <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/></svg>
                {{ t.destination }}
              </p>
              <div class="fc-urg" *ngIf="urgencyTier(t)">
                <span class="fcu-dot" [class.fcu-crit]="urgencyTier(t) === 'critical'"></span>
                {{ urgencyLabel(t) }}
              </div>
              <div class="fc-foot">
                <span class="fc-price">&#8377;{{ t.estimatedSplit | number }}<span class="per"> /pp</span></span>
                <span class="fc-verified" *ngIf="t.host.verified">&#10003; Verified</span>
              </div>
            </div>
          </a>
        </div></div>
      </section>

      <!-- Popular destinations -->
      <section class="sec" *ngIf="popularDests().length > 0 && !hasActiveFilters()">
        <div class="sec-hd">
          <h2 class="sec-ttl">Popular destinations</h2>
        </div>
        <div class="hz-outer"><div class="hz-scroll">
          <div *ngFor="let d of popularDests()" class="dc"
               (click)="searchDest(d.name)"
               [style.backgroundImage]="'url(' + destImage(d.name) + ')'">
            <div class="dc-overlay"></div>
            <div class="dc-body">
              <strong class="dc-name">{{ d.name }}</strong>
              <span class="dc-cnt">{{ d.tripCount }} {{ d.tripCount === 1 ? 'trip' : 'trips' }}</span>
            </div>
          </div>
        </div></div>
      </section>

      <!-- All trips -->
      <section class="sec sec-trips">
        <div class="sec-hd">
          <h2 class="sec-ttl">All trips <span class="trip-cnt">({{ filteredTrips().length }})</span></h2>
          <div class="sort-wrap">
            <select class="sort-sel" [ngModel]="sortBy()" (ngModelChange)="sortBy.set($event)">
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="price_low">Price ↑</option>
              <option value="price_high">Price ↓</option>
              <option value="seats">Most seats</option>
            </select>
            <button class="view-toggle" [class.vt-active]="viewMode() === 'list'"
                    (click)="viewMode.set(viewMode() === 'grid' ? 'list' : 'grid')"
                    [title]="viewMode() === 'grid' ? 'Switch to list view' : 'Switch to grid view'">
              <svg *ngIf="viewMode() === 'grid'" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/>
                <circle cx="3.5" cy="6" r="1.5" fill="currentColor" stroke="none"/><circle cx="3.5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="3.5" cy="18" r="1.5" fill="currentColor" stroke="none"/>
              </svg>
              <svg *ngIf="viewMode() === 'list'" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/>
                <rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/>
              </svg>
            </button>
          </div>
        </div>

        <div class="empty-state" *ngIf="filteredTrips().length === 0">
          <div class="empty-icon">🗺️</div>
          <p>No trips match your filters.</p>
          <button class="btn-ghost" (click)="clearAll()">Clear filters</button>
        </div>

        <div class="trips-grid" [class.list-mode]="viewMode() === 'list'">
          <a *ngFor="let t of filteredTrips()" class="tc" [routerLink]="['/trips', tripSlug(t.origin, t.destination, t.id)]">
            <div class="tc-img" [style.backgroundImage]="'url(' + tripImage(t) + ')'">
              <div class="tc-img-ov"></div>
              <span class="tc-badge" [ngClass]="tripDisplayBadge(t).cls">{{ tripDisplayBadge(t).label }}</span>
              <span class="tc-co-badge" *ngIf="coTravelerBadge(t) as cb">
                <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>
                {{ cb }}
              </span>
              <button class="tc-heart" [class.tc-heart-saved]="savedIds().has(t.id)" [class.heart-pop]="animatingIds().has(t.id)" (click)="toggleSave(t.id, $event)">
                <svg width="13" height="13" viewBox="0 0 24 24" [attr.fill]="savedIds().has(t.id) ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
              </button>
              <div class="tc-vibe-chip">{{ t.vibe }}</div>
              <div class="tc-gender-chip" *ngIf="genderChip(t) as gc" [ngClass]="gc.cls">{{ gc.label }}</div>
              <div class="tc-fill-track" *ngIf="fillPct(t) > 0">
                <div class="tc-fill-bar"
                     [style.width.%]="fillPct(t)"
                     [class.fill-high]="urgencyTier(t) === 'high'"
                     [class.fill-crit]="urgencyTier(t) === 'critical'"></div>
              </div>
            </div>
            <div class="tc-body">
              <div class="tc-urg" *ngIf="urgencyTier(t)"
                   [class.urg-crit]="urgencyTier(t) === 'critical'"
                   [class.urg-high]="urgencyTier(t) === 'high'"
                   [class.urg-med]="urgencyTier(t) === 'medium'">
                <span class="urg-dot"></span>{{ urgencyLabel(t) }}
              </div>
              <div class="tc-r1">
                <h3 class="tc-title">{{ t.title }}</h3>
                <span class="tc-verif" *ngIf="t.host.verified">✓</span>
              </div>
              <p class="tc-meta">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" style="opacity:.45;flex-shrink:0"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/></svg>
                {{ t.origin }} &rarr; {{ t.destination }}
              </p>
              <p class="tc-meta">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="opacity:.45;flex-shrink:0"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                {{ t.departureDate | date:'EEE, MMM d, y' }}
                <span [class]="tripBadgeClass(t.endDate, t.tripType)">{{ tripBadge(t.departureDate, t.endDate, t.tripType) }}</span>
                <span class="tc-countdown" *ngIf="t.status === 'open' && daysUntilLabel(t)">{{ daysUntilLabel(t) }}</span>
              </p>
              <div class="tc-tags">
                <span class="tc-tag">{{ t.travelMode }}</span>
                <div class="tc-trav-stack" *ngIf="approvedMembers(t).length > 0">
                  <span class="tc-trav-count">{{ approvedMembers(t).length + 1 }} members</span>
                  <app-avatar *ngFor="let m of approvedMembers(t).slice(0, 3)" class="tc-trav-av" [name]="m.travelerName" [url]="m.travelerAvatarUrl" [size]="20"></app-avatar>
                  <span class="tc-trav-more" *ngIf="approvedMembers(t).length > 3">+{{ approvedMembers(t).length - 3 }}</span>
                </div>
              </div>
            </div>
            <div class="tc-foot">
              <div class="tc-price-blk">
                <strong class="tc-price">&#8377;{{ t.estimatedSplit | number }}</strong>
                <span class="tc-pp">/pp</span>
              </div>
              <div class="tc-host-blk">
                <app-avatar class="tc-hav" [name]="t.host.name" [url]="t.host.avatarUrl" [size]="24"></app-avatar>
                <span class="tc-hname">{{ t.host.name.split(' ')[0] }}</span>
                <button class="tc-join" (click)="joinTrip(t, $event)">{{ coTravelerBadge(t) ? 'View' : 'Join' }} &rarr;</button>
              </div>
            </div>
          </a>
        </div>
      </section>

      <div style="height:80px"></div>
    </main>
  </div>

  <!-- ── MOBILE BOTTOM SHEET ── -->
  <div class="foverlay" *ngIf="showFilters()" (click)="showFilters.set(false)">
    <div class="fsheet" (click)="$event.stopPropagation()">
      <div class="fsh-handle"></div>
      <div class="fsh-hd">
        <h3 class="fsh-ttl">Filters</h3>
        <button class="fsh-close" (click)="showFilters.set(false)">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="fsh-body">
        <div class="fg">
          <label class="fl">Search</label>
          <div class="fsh-sbar">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color:#bbb;flex-shrink:0"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
            <input class="fsh-sinput" [ngModel]="query()" (ngModelChange)="query.set($event)" placeholder="City or trip name…" />
          </div>
        </div>
        <ng-container *ngTemplateOutlet="filterSections"></ng-container>
      </div>
      <div class="fsh-foot">
        <button class="btn-ghost" (click)="clearAll()">Clear all</button>
        <button class="btn-primary" [disabled]="filteredTrips().length === 0" (click)="showFilters.set(false)">
          {{ filteredTrips().length === 0 ? 'No trips match' : 'Show ' + filteredTrips().length + ' trips' }}
        </button>
      </div>
    </div>
  </div>

</div>

<!-- ── SHARED FILTER SECTIONS TEMPLATE ── -->
<ng-template #filterSections>
  <!-- Date range -->
  <div class="fg">
    <label class="fl">Departure date</label>
    <div class="date-row">
      <input type="date" class="di" [ngModel]="fromDate()" (ngModelChange)="fromDate.set($event)" [min]="today" />
      <span class="date-sep">–</span>
      <input type="date" class="di" [ngModel]="toDate()" (ngModelChange)="toDate.set($event)" [min]="fromDate() || today" />
    </div>
  </div>
  <!-- Budget -->
  <div class="fg">
    <label class="fl">Budget per person</label>
    <div class="pill-row">
      <button *ngFor="let b of budgetPresets" class="pill" [class.active]="maxBudget() === b.value" (click)="maxBudget.set(maxBudget() === b.value && b.value !== 0 ? 0 : b.value)">{{ b.label }}</button>
    </div>
  </div>
  <!-- Vibe -->
  <div class="fg">
    <label class="fl">Vibe</label>
    <div class="pill-row">
      <button *ngFor="let v of vibes" class="pill" [class.active]="vibe() === v" (click)="vibe.set(vibe() === v ? '' : v)">{{ v }}</button>
    </div>
  </div>
  <!-- Trip type -->
  <div class="fg">
    <label class="fl">Trip type</label>
    <div class="pill-row">
      <button class="pill" [class.active]="tripTypeFilter() === 'day_trip'" (click)="tripTypeFilter.set(tripTypeFilter() === 'day_trip' ? '' : 'day_trip')">Day trip</button>
      <button class="pill" [class.active]="tripTypeFilter() === 'one_way'" (click)="tripTypeFilter.set(tripTypeFilter() === 'one_way' ? '' : 'one_way')">One-way</button>
      <button class="pill" [class.active]="tripTypeFilter() === 'multi_day'" (click)="tripTypeFilter.set(tripTypeFilter() === 'multi_day' ? '' : 'multi_day')">Multi-day</button>
    </div>
  </div>
  <!-- Travel mode -->
  <div class="fg">
    <label class="fl">Travel mode</label>
    <div class="pill-row">
      <button *ngFor="let m of modes" class="pill" [class.active]="mode() === m" (click)="mode.set(mode() === m ? '' : m)">{{ m }}</button>
    </div>
  </div>
  <!-- Gender -->
  <div class="fg">
    <label class="fl">Who can join</label>
    <div class="pill-row">
      <button *ngFor="let g of genderOpts" class="pill" [class.active]="gender() === g.value" (click)="gender.set(gender() === g.value ? '' : g.value)">{{ g.label }}</button>
    </div>
  </div>
  <!-- Trip status -->
  <div class="fg">
    <label class="fl">Trip status</label>
    <div class="pill-row">
      <button *ngFor="let s of statusFilters" class="pill" [class.active]="statusFilter() === s.value" (click)="statusFilter.set(statusFilter() === s.value ? '' : s.value)">{{ s.label }}</button>
    </div>
  </div>
  <!-- Toggles -->
  <div class="fg fg-tog">
    <div class="tog-row" (click)="openOnly.set(!openOnly())">
      <div>
        <div class="tog-lbl">Open seats only</div>
        <div class="tog-sub">Hide full &amp; closed trips</div>
      </div>
      <div class="toggle" [class.on]="openOnly()"></div>
    </div>
    <div class="tog-row" (click)="verifiedOnly.set(!verifiedOnly())">
      <div>
        <div class="tog-lbl">Verified hosts only</div>
        <div class="tog-sub">Extra trust &amp; accountability</div>
      </div>
      <div class="toggle" [class.on]="verifiedOnly()"></div>
    </div>
    <div class="tog-row" (click)="soloFriendly.set(!soloFriendly())">
      <div>
        <div class="tog-lbl">Solo-friendly</div>
        <div class="tog-sub">2+ seats open, easy to join alone</div>
      </div>
      <div class="toggle" [class.on]="soloFriendly()"></div>
    </div>
  </div>
</ng-template>
  `,
  styles: [`
    /* ── ROOT ── */
    .disc-root { min-height: 100vh; background: #f4f6fb; }
    .disc-con { max-width: 1300px; margin: 0 auto; padding: 0 20px; }

    /* ── HERO ── */
    .disc-hero {
      background: linear-gradient(135deg, #1269f3 0%, #1a5fe0 50%, #0b3db8 100%);
      padding: 32px 0 28px; color: #fff;
    }
    .disc-title { font-size: 2rem; font-weight: 800; margin: 0 0 4px; letter-spacing: -.5px; }
    .disc-sub { font-size: .9rem; margin: 0 0 20px; opacity: .85; }

    /* Search bar */
    .sbar {
      display: flex; align-items: center; gap: 10px;
      background: #fff; border-radius: 50px; padding: 10px 12px 10px 16px;
      box-shadow: 0 4px 32px rgba(0,0,0,.22);
    }
    .sbar-icon { color: #aaa; flex-shrink: 0; }
    .sbar-input { flex: 1; border: none; outline: none; font-size: .92rem; background: transparent; color: #111; min-width: 0; }
    .sbar-input::placeholder { color: #bbb; }
    .sfb {
      position: relative; width: 36px; height: 36px; border-radius: 50%;
      background: #eef2ff; border: none; color: #1269f3;
      display: flex; align-items: center; justify-content: center;
      cursor: pointer; flex-shrink: 0; transition: background .15s;
    }
    .sfb.sfb-on { background: #1269f3; color: #fff; }
    .sfb-badge {
      position: absolute; top: -3px; right: -3px; min-width: 16px; height: 16px;
      background: #ef4444; color: #fff; border-radius: 50%; font-size: 9px;
      font-weight: 800; display: flex; align-items: center; justify-content: center;
      border: 1.5px solid #fff; padding: 0 2px;
    }

    /* ── CATEGORY CHIPS ── */
    .cat-strip {
      background: #fff; border-bottom: 1px solid #eee;
      position: sticky; top: 0; z-index: 30;
    }
    .cat-scroll {
      display: flex; gap: 6px; overflow-x: auto; padding: 10px 20px;
      -ms-overflow-style: none; scrollbar-width: none; max-width: 1300px; margin: 0 auto;
    }
    .cat-scroll::-webkit-scrollbar { display: none; }
    .cat-chip {
      display: flex; align-items: center; gap: 6px; padding: 6px 14px;
      border-radius: 50px; border: 1.5px solid #e5e7eb; background: #fff;
      font-size: .8rem; font-weight: 600; color: #555;
      cursor: pointer; white-space: nowrap; flex-shrink: 0; transition: all .13s;
    }
    .cat-chip.active { background: #1269f3; border-color: #1269f3; color: #fff; }
    .cat-icon { display: flex; align-items: center; }

    /* ── ACTIVE FILTER CHIPS ── */
    .afc-row {
      display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 20px 4px;
      max-width: 1300px; margin: 0 auto;
    }
    .afc {
      display: inline-flex; align-items: center; gap: 4px;
      padding: 4px 10px; border-radius: 50px;
      border: 1.5px solid #1269f3; background: #eef2ff;
      color: #1269f3; font-size: .78rem; font-weight: 600; cursor: pointer;
    }

    /* ── BODY ── */
    .disc-body {
      display: flex; align-items: flex-start;
      max-width: 1300px; margin: 0 auto;
    }

    /* ── SIDEBAR ── */
    .disc-sidebar { display: none; }

    /* ── MAIN ── */
    .disc-main { flex: 1; min-width: 0; padding: 0 20px; }

    /* ── SECTION ── */
    .sec { padding: 22px 0 8px; }
    .sec-hd {
      display: flex; align-items: center; justify-content: space-between;
      margin-bottom: 14px;
    }
    .sec-ttl { font-size: 1.05rem; font-weight: 700; margin: 0; color: #111; }
    .trip-cnt { font-weight: 400; color: #888; font-size: .9rem; }
    .sec-all { font-size: .82rem; color: #1269f3; font-weight: 600; cursor: pointer; }
    .sort-wrap { display: flex; align-items: center; gap: 6px; }
    .sort-sel { border: 1px solid #ddd; border-radius: 8px; padding: 5px 10px; font-size: .82rem; background: #fff; color: #111; cursor: pointer; outline: none; }
    .view-toggle {
      width: 32px; height: 30px; border-radius: 8px;
      border: 1.5px solid #ddd; background: #fff; color: #666;
      cursor: pointer; display: flex; align-items: center; justify-content: center;
      flex-shrink: 0; transition: all .13s;
    }
    .view-toggle:hover { border-color: #1269f3; color: #1269f3; background: #f0f5ff; }
    .view-toggle.vt-active { background: #eef2ff; border-color: #1269f3; color: #1269f3; }

    /* ── HORIZONTAL SCROLL ── */
    .hz-outer { overflow: hidden; margin: 0 -20px; }
    .hz-scroll { display: flex; gap: 13px; overflow-x: auto; padding: 4px 20px 16px; -ms-overflow-style: none; scrollbar-width: none; }
    .hz-scroll::-webkit-scrollbar { display: none; }

    /* ── FEATURED CARD ── */
    .fc {
      position: relative; width: 260px; height: 320px; border-radius: 20px; overflow: hidden;
      flex-shrink: 0; background: #2a5bd7 center/cover no-repeat;
      cursor: pointer; text-decoration: none; display: block; transition: transform .18s;
    }
    .fc:hover { transform: translateY(-3px); }
    .fc-overlay { position: absolute; inset: 0; background: linear-gradient(to bottom, rgba(0,0,0,.06) 0%, rgba(0,0,0,.18) 40%, rgba(0,0,0,.78) 100%); }
    .fc-top { position: absolute; top: 12px; left: 12px; right: 12px; display: flex; justify-content: space-between; align-items: flex-start; z-index: 2; }
    .fc-heart { width: 28px; height: 28px; border-radius: 50%; background: rgba(255,255,255,.22); backdrop-filter: blur(4px); border: none; color: #fff; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: background .15s, transform .12s; }
    .fc-heart:active { transform: scale(0.82); }
    .fc-heart-saved { background: rgba(244,63,94,.75); }
    .fc-body { position: absolute; bottom: 0; left: 0; right: 0; padding: 14px; z-index: 2; color: #fff; }
    .fc-title { font-size: .93rem; font-weight: 700; margin: 0 0 4px; line-height: 1.3; }
    .fc-meta { font-size: .75rem; margin: 0 0 8px; opacity: .9; display: flex; align-items: center; gap: 4px; }
    .fc-foot { display: flex; justify-content: space-between; align-items: center; }
    .fc-price { font-size: .9rem; font-weight: 700; }
    .fc-verified { font-size: .68rem; font-weight: 600; background: rgba(255,255,255,.2); border: 1px solid rgba(255,255,255,.4); border-radius: 50px; padding: 2px 7px; }

    /* Seat badges */
    .fc-badge, .tc-badge {
      font-size: .68rem; font-weight: 700; padding: 3px 8px; border-radius: 50px; white-space: nowrap;
    }
    .b-open  { background: rgba(18,105,243,.88); color: #fff; }
    .b-fire  { background: rgba(229,108,10,.9); color: #fff; }
    .b-hot   { background: rgba(168,85,247,.9); color: #fff; }
    .b-full  { background: rgba(0,0,0,.65); color: #fff; }
    .b-done     { background: rgba(21,128,61,.9); color: #fff; }
    .b-progress { background: rgba(37,99,235,.9); color: #fff; }
    .b-cancelled { background: rgba(220,38,38,.88); color: #fff; }
    .b-warn     { background: rgba(217,119,6,.9); color: #fff; }
    .b-neutral  { background: rgba(75,85,99,.85); color: #fff; }

    /* ── DESTINATION CARD ── */
    .dc {
      position: relative; width: 136px; height: 176px; border-radius: 16px; overflow: hidden;
      flex-shrink: 0; background: #2a5bd7 center/cover no-repeat; cursor: pointer; transition: transform .15s;
    }
    .dc:hover { transform: translateY(-2px); }
    .dc-overlay { position: absolute; inset: 0; background: linear-gradient(to bottom, transparent 30%, rgba(0,0,0,.75) 100%); }
    .dc-body { position: absolute; bottom: 10px; left: 10px; right: 10px; z-index: 2; color: #fff; }
    .dc-name { display: block; font-size: .86rem; font-weight: 700; }
    .dc-cnt { font-size: .72rem; opacity: .82; }

    /* ── TRIP CARD ── */
    .trips-grid { display: grid; grid-template-columns: 1fr; gap: 14px; }
    .tc {
      background: #fff; border-radius: 18px; overflow: hidden;
      display: flex; flex-direction: column;
      text-decoration: none; color: inherit;
      box-shadow: 0 1px 8px rgba(0,0,0,.07); transition: box-shadow .15s, transform .15s;
    }
    .tc:hover { box-shadow: 0 6px 24px rgba(18,105,243,.14); transform: translateY(-2px); }

    .tc-img {
      position: relative; width: 100%; height: 185px;
      background: #c4d0e8 center/cover no-repeat; flex-shrink: 0;
    }
    .tc-img-ov { position: absolute; inset: 0; background: linear-gradient(to bottom, rgba(0,0,0,.04) 60%, rgba(0,0,0,.28) 100%); }
    .tc-badge { position: absolute; bottom: 10px; left: 10px; z-index: 2; }
    .tc-co-badge {
      position: absolute; bottom: 10px; right: 10px; z-index: 2;
      display: inline-flex; align-items: center; gap: 4px;
      font-size: .67rem; font-weight: 800; padding: 3px 9px; border-radius: 50px;
      background: rgba(22,163,74,.92); color: #fff; backdrop-filter: blur(4px);
    }
    @keyframes heart-pop {
      0%   { transform: scale(1); }
      35%  { transform: scale(1.55); }
      65%  { transform: scale(0.82); }
      100% { transform: scale(1); }
    }
    .heart-pop { animation: heart-pop .38s cubic-bezier(.36,.07,.19,.97) forwards; }
    .tc-heart {
      position: absolute; top: 10px; right: 10px; z-index: 2;
      width: 30px; height: 30px; border-radius: 50%;
      background: rgba(255,255,255,.85); backdrop-filter: blur(4px);
      border: none; color: #666; cursor: pointer;
      display: flex; align-items: center; justify-content: center;
      transition: background .15s, color .15s, transform .12s;
    }
    .tc-heart:active { transform: scale(0.82); }
    .tc-heart-saved { background: #f43f5e; color: #fff; }
    .tc-vibe-chip {
      position: absolute; top: 10px; left: 10px; z-index: 2;
      font-size: .67rem; font-weight: 700; padding: 3px 8px; border-radius: 50px;
      background: rgba(255,255,255,.88); color: #1269f3; backdrop-filter: blur(4px);
    }
    .tc-gender-chip {
      position: absolute; top: 38px; left: 10px; z-index: 2;
      font-size: .67rem; font-weight: 800; padding: 3px 9px; border-radius: 50px;
      backdrop-filter: blur(4px); box-shadow: 0 1px 4px rgba(0,0,0,.12);
    }
    .gc-women { background: rgba(219,39,119,.92); color: #fff; }
    .gc-men { background: rgba(29,78,216,.92); color: #fff; }

    .tc-body { padding: 14px 16px 10px; display: flex; flex-direction: column; gap: 5px; flex: 1; }
    .tc-r1 { display: flex; align-items: flex-start; gap: 6px; }
    .tc-title { font-size: .9rem; font-weight: 700; margin: 0; color: #111; line-height: 1.3; flex: 1; }
    .tc-verif { font-size: .7rem; font-weight: 600; color: #0b5f4b; background: #d1fae5; border-radius: 50px; padding: 2px 7px; white-space: nowrap; flex-shrink: 0; }
    .tc-meta { font-size: .76rem; color: #666; margin: 0; display: flex; align-items: center; gap: 5px; }
    .tc-tags { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 5px; margin-top: 2px; }
    .tc-tag { font-size: .7rem; font-weight: 600; padding: 2px 8px; border-radius: 50px; background: #f0f4ff; color: #1269f3; }
    .dur-chip { font-size:10.5px; font-weight:800; padding:1px 7px; border-radius:999px; white-space:nowrap; }
    .dur-duration { background:#f0fdf4; color:#15803d; }
    .dur-day      { background:#eff6ff; color:#1d4ed8; }
    .dur-oneway   { background:#f5f3ff; color:#7c3aed; }
    .dur-multi    { background:#f0fdf4; color:#15803d; }
    .tc-countdown { font-size:10.5px; font-weight:700; padding:1px 7px; border-radius:999px; white-space:nowrap; background:#eef2ff; color:#1269f3; }

    .tc-foot {
      display: flex; justify-content: space-between; align-items: center;
      padding: 10px 16px 14px; border-top: 1px solid #f3f4f6;
    }
    .tc-price-blk { display: flex; align-items: baseline; gap: 2px; }
    .tc-price { font-size: 1rem; font-weight: 800; color: #111; }
    .tc-pp { font-size: .75rem; color: #888; }
    .tc-host-blk { display: flex; align-items: center; gap: 6px; }
    .tc-hav { width: 24px; height: 24px; border-radius: 50%; font-size: .66rem; font-weight: 700; color: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .tc-hname { font-size: .76rem; color: #555; font-weight: 600; }
    .tc-trav-stack { display: flex; align-items: center; }
    .tc-trav-count { font-size: .68rem; color: #777; font-weight: 600; white-space: nowrap; margin-right: 6px; }
    .tc-trav-av { border: 2px solid #fff; border-radius: 50%; }
    .tc-trav-av:not(:first-of-type) { margin-left: -8px; }
    .tc-trav-more {
      margin-left: -8px; width: 20px; height: 20px; border-radius: 50%; border: 2px solid #fff;
      background: #eef2ff; color: #1269f3; font-size: .58rem; font-weight: 800;
      display: flex; align-items: center; justify-content: center; flex-shrink: 0;
    }
    .tc-join {
      padding: 6px 12px; border-radius: 50px; background: #1269f3; color: #fff;
      border: none; font-size: .76rem; font-weight: 700; cursor: pointer; transition: background .13s;
    }
    .tc-join:hover { background: #0e58d4; }

    /* ── LIST MODE ── */
    .trips-grid.list-mode { grid-template-columns: 1fr !important; gap: 10px; }
    .trips-grid.list-mode .tc { flex-direction: row; height: 106px; overflow: hidden; }
    .trips-grid.list-mode .tc-img {
      width: 106px; height: 106px; flex-shrink: 0;
      border-radius: 18px 0 0 18px;
    }
    .trips-grid.list-mode .tc-vibe-chip { display: none; }
    .trips-grid.list-mode .tc-gender-chip { display: none; }
    .trips-grid.list-mode .tc-badge { font-size: .6rem; padding: 2px 6px; bottom: 6px; left: 6px; }
    .trips-grid.list-mode .tc-co-badge { font-size: .6rem; padding: 2px 6px; bottom: 6px; right: 6px; }
    .trips-grid.list-mode .tc-heart { width: 24px; height: 24px; top: 6px; right: 6px; }
    .trips-grid.list-mode .tc-body { padding: 10px 12px 8px; gap: 2px; justify-content: center; flex: 1; min-width: 0; }
    .trips-grid.list-mode .tc-title { font-size: .84rem; -webkit-line-clamp: 1; display: -webkit-box; -webkit-box-orient: vertical; overflow: hidden; }
    .trips-grid.list-mode .tc-tags { display: none; }
    .trips-grid.list-mode .tc-foot {
      flex-direction: column; justify-content: center; align-items: flex-end;
      gap: 6px; border-top: none; border-left: 1px solid #f3f4f6;
      padding: 10px 14px; flex-shrink: 0; min-width: 96px;
    }
    .trips-grid.list-mode .tc-price-blk { flex-direction: column; align-items: flex-end; gap: 0; }
    .trips-grid.list-mode .tc-hav,
    .trips-grid.list-mode .tc-hname { display: none; }
    .trips-grid.list-mode .tc-host-blk { justify-content: flex-end; }

    /* ── URGENCY (fill bar + chip) ── */
    @keyframes urg-pulse { 0%,100% { transform:scale(1); opacity:1; } 50% { transform:scale(1.5); opacity:.45; } }
    @keyframes fill-flash { 0%,100% { opacity:1; } 50% { opacity:.6; } }

    /* Fill bar inside card image */
    .tc-fill-track { position:absolute; bottom:0; left:0; right:0; height:3px; background:rgba(255,255,255,.25); }
    .tc-fill-bar { height:100%; background:#22c55e; border-radius:0 3px 3px 0; transition:width .3s; }
    .tc-fill-bar.fill-high { background:#f97316; }
    .tc-fill-bar.fill-crit { background:#e11d48; animation:fill-flash 1.1s ease-in-out infinite; }

    /* Urgency chip on card body */
    .tc-urg {
      display:inline-flex; align-items:center; gap:5px;
      font-size:.7rem; font-weight:700; padding:3px 8px;
      border-radius:6px; width:fit-content; line-height:1;
    }
    .urg-crit { background:#fff1f2; color:#e11d48; }
    .urg-high { background:#fff7ed; color:#c2410c; }
    .urg-med  { background:#fefce8; color:#854d0e; }
    .urg-dot  { width:6px; height:6px; border-radius:50%; background:currentColor; flex-shrink:0; }
    .urg-crit .urg-dot { animation:urg-pulse 1s ease-in-out infinite; }

    /* Urgency on featured cards */
    .fc-urg {
      display:flex; align-items:center; gap:5px;
      font-size:.71rem; font-weight:700; color:#fff; opacity:.95; margin-bottom:5px;
    }
    .fcu-dot { width:6px; height:6px; border-radius:50%; background:#fbbf24; flex-shrink:0; }
    .fcu-crit { background:#f87171; animation:urg-pulse 1s ease-in-out infinite; }

    /* ── EMPTY STATE ── */
    .empty-state { text-align: center; padding: 52px 24px; color: #999; }
    .empty-icon { font-size: 2.4rem; margin-bottom: 8px; }
    .empty-state p { margin: 0 0 14px; }

    /* ── SHARED FILTER ELEMENTS ── */
    .fg { margin-bottom: 20px; }
    .fl { display: block; font-size: .82rem; font-weight: 600; color: #333; margin-bottom: 8px; }
    .pill-row { display: flex; flex-wrap: wrap; gap: 6px; }
    .pill {
      padding: 6px 13px; border-radius: 50px;
      border: 1.5px solid #e5e7eb; background: #fff;
      font-size: .8rem; font-weight: 500; color: #444;
      cursor: pointer; transition: all .13s;
    }
    .pill.active { background: #1269f3; border-color: #1269f3; color: #fff; }
    .date-row { display: flex; align-items: center; gap: 8px; }
    .date-sep { color: #bbb; font-size: .85rem; flex-shrink: 0; }
    .di { flex: 1; min-width: 0; padding: 8px 10px; border-radius: 10px; border: 1.5px solid #e5e7eb; font-size: .82rem; outline: none; color: #111; background: #fff; }
    .fg-tog { border-top: 1px solid #f3f4f6; padding-top: 16px; display: flex; flex-direction: column; gap: 0; }
    .tog-row { display: flex; justify-content: space-between; align-items: center; padding: 10px 0; cursor: pointer; }
    .tog-lbl { font-size: .85rem; font-weight: 600; color: #222; }
    .tog-sub { font-size: .74rem; color: #999; margin-top: 1px; }
    .toggle { width: 40px; height: 22px; background: #ddd; border-radius: 11px; position: relative; transition: background .2s; flex-shrink: 0; }
    .toggle.on { background: #1269f3; }
    .toggle::after { content: ''; position: absolute; width: 18px; height: 18px; border-radius: 50%; background: #fff; top: 2px; left: 2px; transition: transform .2s; box-shadow: 0 1px 4px rgba(0,0,0,.2); }
    .toggle.on::after { transform: translateX(18px); }

    /* ── MOBILE BOTTOM SHEET ── */
    .foverlay {
      position: fixed; inset: 0; background: rgba(0,0,0,.48); z-index: 200;
      display: flex; align-items: flex-end; animation: fov-in .15s ease;
    }
    @keyframes fov-in { from { opacity: 0; } to { opacity: 1; } }
    .fsheet {
      width: 100%; background: #fff; border-radius: 24px 24px 0 0;
      max-height: 88vh; display: flex; flex-direction: column;
      animation: fsh-up .22s ease;
    }
    @keyframes fsh-up { from { transform: translateY(100%); } to { transform: translateY(0); } }
    .fsh-handle { width: 40px; height: 4px; background: #ddd; border-radius: 2px; margin: 10px auto 0; flex-shrink: 0; }
    .fsh-hd {
      display: flex; justify-content: space-between; align-items: center;
      padding: 14px 20px 12px; border-bottom: 1px solid #eee; flex-shrink: 0;
      position: sticky; top: 0; background: #fff; z-index: 2;
    }
    .fsh-ttl { font-size: .97rem; font-weight: 700; margin: 0; }
    .fsh-close { width: 32px; height: 32px; border-radius: 50%; background: #f3f4f6; border: none; cursor: pointer; display: flex; align-items: center; justify-content: center; color: #555; }
    .fsh-body { flex: 1; overflow-y: auto; padding: 16px 20px 8px; }
    .fsh-sbar { display: flex; align-items: center; gap: 8px; background: #f7f8fc; border: 1.5px solid #e5e7eb; border-radius: 10px; padding: 8px 12px; }
    .fsh-sinput { flex: 1; border: none; outline: none; font-size: .88rem; background: transparent; color: #111; }
    .fsh-foot {
      display: flex; gap: 10px; padding: 12px 20px;
      border-top: 1px solid #eee; flex-shrink: 0;
      position: sticky; bottom: 0; background: #fff;
    }
    .btn-ghost { flex: 1; padding: 11px; border-radius: 12px; border: 1.5px solid #ddd; background: #fff; font-size: .88rem; font-weight: 600; color: #555; cursor: pointer; }
    .btn-primary { flex: 2; padding: 11px; border-radius: 12px; border: none; background: #1269f3; color: #fff; font-size: .88rem; font-weight: 700; cursor: pointer; }
    .btn-primary:disabled { background: #cbd5e1; color: #64748b; cursor: not-allowed; }

    /* ── DESKTOP ── */
    @media (min-width: 761px) {
      .disc-title { font-size: 2.6rem; }
      .disc-hero { padding: 44px 0 32px; }

      /* Hide mobile-only filter button in search bar */
      .sfb { display: none; }

      /* Show sidebar */
      .disc-sidebar {
        display: block;
        width: 252px;
        flex-shrink: 0;
        position: sticky;
        top: 52px;
        height: calc(100vh - 52px);
        overflow-y: auto;
        border-right: 1px solid #eee;
        background: #fff;
        padding: 20px 20px 40px;
        scrollbar-width: thin;
        scrollbar-color: #d6d9e0 transparent;
      }
      .disc-sidebar::-webkit-scrollbar { width: 6px; }
      .disc-sidebar::-webkit-scrollbar-track { background: transparent; }
      .disc-sidebar::-webkit-scrollbar-thumb { background: #d6d9e0; border-radius: 3px; }
      .disc-sidebar::-webkit-scrollbar-thumb:hover { background: #b9bdc7; }

      .sb-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
      .sb-ttl { font-size: .95rem; font-weight: 700; color: #111; }
      .sb-cnt { font-size: .82rem; color: #1269f3; }
      .sb-clear { font-size: .8rem; font-weight: 600; color: #1269f3; background: none; border: none; cursor: pointer; padding: 0; }
      .sb-search { display: flex; align-items: center; gap: 8px; background: #f7f8fc; border: 1.5px solid #e5e7eb; border-radius: 10px; padding: 8px 12px; margin-bottom: 20px; }
      .sb-sinput { flex: 1; border: none; outline: none; font-size: .84rem; background: transparent; color: #111; }

      /* Hide mobile active filter chips on desktop (sidebar shows state inline) */
      .afc-row { display: none; }

      /* Main content */
      .disc-main { padding: 0 0 0 28px; }

      /* 2-col trip grid */
      .trips-grid { grid-template-columns: repeat(2, 1fr); gap: 16px; }

      .fc { width: 280px; height: 340px; }
      .dc { width: 150px; height: 190px; }

      /* Featured and dest horizontal scroll aligned with main */
      .hz-outer { margin: 0; }
      .hz-scroll { padding: 4px 0 16px; }
    }

    @media (min-width: 1100px) {
      .trips-grid { grid-template-columns: repeat(3, 1fr); }
    }

    .per { font-weight: 400; font-size: .8em; opacity: .8; }
  `]
})
export class DiscoverPageComponent {
  private readonly api       = inject(ApiService);
  readonly auth              = inject(AuthService);
  private readonly router    = inject(Router);
  private readonly route     = inject(ActivatedRoute);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly seo       = inject(SeoService);
  readonly tripSlug = tripSlug;

  readonly categories   = CATEGORIES;
  readonly vibes        = VIBES;
  readonly modes        = MODES;
  readonly genderOpts   = GENDERS;
  readonly budgetPresets = BUDGET_PRESETS;
  readonly statusFilters = STATUS_FILTERS;
  readonly today        = new Date().toISOString().split('T')[0];

  readonly trips         = signal<Trip[]>([]);
  readonly savedIds      = signal<Set<number>>(new Set());
  readonly animatingIds  = signal<Set<number>>(new Set());
  readonly query         = signal('');
  readonly vibe          = signal('');
  readonly gender        = signal('');
  readonly mode          = signal('');
  readonly fromDate      = signal('');
  readonly toDate        = signal('');
  readonly maxBudget     = signal(0);
  readonly openOnly      = signal(true);
  readonly verifiedOnly  = signal(false);
  readonly soloFriendly  = signal(false);
  readonly statusFilter  = signal('');
  readonly sortBy        = signal('newest');
  readonly activeCategory = signal('all');
  readonly showFilters   = signal(false);
  readonly viewMode      = signal<'grid' | 'list'>('grid');
  readonly tripTypeFilter = signal('');

  readonly filterCount = computed(() => [
    this.query(),
    this.vibe(),
    this.mode(),
    this.gender(),
    this.fromDate(),
    this.toDate(),
    this.maxBudget() > 0,
    !this.openOnly(),
    this.verifiedOnly(),
    this.soloFriendly(),
    this.tripTypeFilter(),
    this.statusFilter(),
  ].filter(Boolean).length);

  readonly hasActiveFilters = computed(() =>
    this.filterCount() > 0 || this.activeCategory() !== 'all'
  );

  readonly featuredTrips = computed(() =>
    this.trips().filter(t => t.status === 'open' && t.seatsLeft > 0).slice(0, 6)
  );

  readonly popularDests = computed(() => {
    const map = new Map<string, { tripCount: number; seatsLeft: number }>();
    this.trips().filter(t => t.status === 'open').forEach(t => {
      const cur = map.get(t.destination) ?? { tripCount: 0, seatsLeft: 0 };
      map.set(t.destination, { tripCount: cur.tripCount + 1, seatsLeft: cur.seatsLeft + t.seatsLeft });
    });
    return [...map.entries()]
      .sort((a, b) => b[1].tripCount - a[1].tripCount)
      .slice(0, 6)
      .map(([name, data]) => ({ name, ...data }));
  });

  readonly filteredTrips = computed(() => {
    let list = this.trips().filter(trip => {
      if (!this.statusFilter() && this.openOnly() && (trip.status !== 'open' || trip.seatsLeft <= 0)) return false;
      if (this.verifiedOnly() && !trip.host.verified) return false;

      const q = this.query().toLowerCase().trim();
      if (q) {
        const hay = `${trip.origin} ${trip.destination} ${trip.title} ${(trip.tags ?? []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (this.vibe() && trip.vibe !== this.vibe()) return false;
      if (this.gender() && trip.genderPreference !== this.gender()) return false;

      if (this.mode()) {
        const aliases: Record<string, string[]> = {
          Car: ['Car','SUV'], Bike: ['Bike','Bike convoy'], Train: ['Train','Train meet-up']
        };
        const allowed = aliases[this.mode()] ?? [this.mode()];
        if (!allowed.includes(trip.travelMode)) return false;
      }

      if (this.fromDate() && trip.departureDate.slice(0, 10) < this.fromDate()) return false;
      if (this.toDate()   && trip.departureDate.slice(0, 10) > this.toDate())   return false;
      if (this.maxBudget() > 0 && trip.estimatedSplit > this.maxBudget()) return false;
      if (this.soloFriendly() && trip.seatsLeft < 2) return false;
      if (this.tripTypeFilter() && trip.tripType !== this.tripTypeFilter()) return false;
      if (this.statusFilter() && trip.status !== this.statusFilter()) return false;

      const cat = this.activeCategory();
      if (cat !== 'all' && trip.category !== cat) return false;

      return true;
    });

    switch (this.sortBy()) {
      case 'price_low':  return [...list].sort((a, b) => a.estimatedSplit - b.estimatedSplit);
      case 'price_high': return [...list].sort((a, b) => b.estimatedSplit - a.estimatedSplit);
      case 'oldest':     return [...list].sort((a, b) => a.departureDate.localeCompare(b.departureDate));
      case 'seats':      return [...list].sort((a, b) => b.seatsLeft - a.seatsLeft);
      default:           return [...list].sort((a, b) => b.departureDate.localeCompare(a.departureDate));
    }
  });

  readonly activeFilters = computed(() => {
    const f: { key: string; label: string }[] = [];
    if (this.query())   f.push({ key: 'query',   label: `"${this.query()}"` });
    if (this.vibe())    f.push({ key: 'vibe',    label: this.vibe() });
    if (this.gender()) {
      const g = GENDERS.find(x => x.value === this.gender());
      if (g) f.push({ key: 'gender', label: g.label });
    }
    if (this.mode())    f.push({ key: 'mode',    label: this.mode() });
    if (this.fromDate()) {
      const d = new Date(this.fromDate() + 'T00:00:00');
      f.push({ key: 'fromDate', label: `From ${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` });
    }
    if (this.toDate()) {
      const d = new Date(this.toDate() + 'T00:00:00');
      f.push({ key: 'toDate', label: `To ${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` });
    }
    if (this.maxBudget() > 0) {
      const b = BUDGET_PRESETS.find(p => p.value === this.maxBudget());
      f.push({ key: 'maxBudget', label: b ? b.label : `≤ ₹${this.maxBudget()}` });
    }
    if (!this.openOnly())    f.push({ key: 'openOnly',    label: 'Incl. full/past' });
    if (this.verifiedOnly()) f.push({ key: 'verifiedOnly', label: 'Verified only'  });
    if (this.soloFriendly()) f.push({ key: 'soloFriendly', label: 'Solo-friendly'  });
    if (this.statusFilter()) {
      const s = STATUS_FILTERS.find(x => x.value === this.statusFilter());
      if (s) f.push({ key: 'statusFilter', label: s.label });
    }
    return f;
  });

  constructor() {
    this.seo.set({
      title: 'Discover Trips',
      description: 'Browse open shared trips, road trips, and treks near you — join verified hosts across India on CoRoute.',
      path: '/discover'
    });
    this.seo.setJsonLd({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://coroute.in/' },
        { '@type': 'ListItem', position: 2, name: 'Discover', item: 'https://coroute.in/discover' }
      ]
    });
    this.api.getTrips().subscribe({
      next: trips => this.trips.set(trips),
      error: err  => console.error('[Discover] getTrips error', err)
    });
    if (this.auth.isAuthenticated()) {
      this.api.getSavedTrips().subscribe({
        next: saved => this.savedIds.set(new Set(saved.map(t => t.id))),
        error: () => {}
      });
    }
    const p = this.route.snapshot.queryParamMap;
    const q = p.get('q');        if (q) this.query.set(q);
    const fd = p.get('fromDate'); if (fd) this.fromDate.set(fd);
    const td = p.get('toDate');   if (td) this.toDate.set(td);
    const v = p.get('vibe');     if (v) this.vibe.set(v);
    const g = p.get('gender');   if (g) this.gender.set(g);
    const b = p.get('budget');   if (b) { const n = Number(b); if (n) this.maxBudget.set(n); }
    const solo = p.get('solo');  if (solo === '1') this.soloFriendly.set(true);
    const sort = p.get('sort');  if (sort) this.sortBy.set(sort);
    const st = p.get('status');  if (st) this.statusFilter.set(st);
    const oo = p.get('openOnly'); if (oo === '0') this.openOnly.set(false);
  }

  toggleSave(tripId: number, event: Event): void {
    event.stopPropagation();
    this.animatingIds.update(s => new Set([...s, tripId]));
    setTimeout(() => this.animatingIds.update(s => { const n = new Set(s); n.delete(tripId); return n; }), 400);
    event.preventDefault();
    if (!this.auth.isAuthenticated()) {
      this.router.navigate(['/auth']);
      return;
    }
    if (this.savedIds().has(tripId)) {
      this.api.unsaveTrip(tripId).subscribe(() =>
        this.savedIds.update(s => { const n = new Set(s); n.delete(tripId); return n; })
      );
    } else {
      this.api.saveTrip(tripId).subscribe(() =>
        this.savedIds.update(s => new Set([...s, tripId]))
      );
    }
  }

  safe(html: string): SafeHtml { return this.sanitizer.bypassSecurityTrustHtml(html); }

  tripImage(trip: Trip): string {
    if (trip.customImageUrl) return `${mediaBaseUrl}${trip.customImageUrl}`;
    return travelPhoto(trip.destination, trip.title, 'w=800&h=500', trip.category);
  }

  destImage(dest: string): string {
    return travelPhoto(dest, '', 'w=400&h=600');
  }

  approvedMembers(trip: Trip): JoinRequest[] { return (trip.requests ?? []).filter(r => r.status === 'approved'); }

  seatBadge(trip: Trip): { label: string; cls: string } {
    if (trip.seatsLeft <= 0) return { label: 'Full',              cls: 'b-full' };
    if (trip.seatsLeft === 1) return { label: '1 seat left',      cls: 'b-hot'  };
    if (trip.seatsLeft <= 2)  return { label: `${trip.seatsLeft} seats left`, cls: 'b-fire' };
    return { label: `${trip.seatsLeft} seats`, cls: 'b-open' };
  }

  /**
   * Trips that are still genuinely open show the seat-availability badge (as before).
   * Anything else (completed, in-progress, cancelled, closed, or in the no-show
   * verification pipeline) shows its actual lifecycle status instead — otherwise, with
   * "Open seats only" off, a completed trip just displays a stale/meaningless seat count.
   */
  tripDisplayBadge(trip: Trip): { label: string; cls: string } {
    const overdue = trip.status === 'open' && !!trip.departureDate &&
      new Date(`${trip.departureDate}T${trip.departureTime || '00:00:00'}`).getTime() < Date.now();
    const kind = effectiveTripBadge({
      status: trip.status,
      seatsLeft: trip.seatsLeft,
      outcome: trip.outcome,
      verificationState: trip.verificationState,
      isDepartureOverdue: overdue,
    });
    if (kind === 'open' || kind === 'sold_out') return this.seatBadge(trip);
    return { label: tripStatusLabel(kind), cls: this.lifecycleBadgeClass(kind) };
  }

  genderChip(trip: Trip): { label: string; cls: string } | null {
    if (trip.genderPreference === 'women_only') return { label: '♀ Women only', cls: 'gc-women' };
    if (trip.genderPreference === 'men_only') return { label: '♂ Men only', cls: 'gc-men' };
    return null;
  }

  coTravelerBadge(trip: Trip): string | null {
    const userId = this.auth.user()?.id;
    if (userId == null) return null;
    if (Number(trip.hostId) === Number(userId)) return 'Hosting';
    if (trip.myRequestStatus === 'approved') return 'Going';
    return null;
  }

  private lifecycleBadgeClass(kind: string): string {
    switch (kind) {
      case 'completed':     return 'b-done';
      case 'in_progress':   return 'b-progress';
      case 'cancelled':
      case 'host_no_show':  return 'b-cancelled';
      case 'awaiting_host':
      case 'pending_verification':
      case 'under_review':  return 'b-warn';
      default:               return 'b-neutral';
    }
  }

  fillPct(t: Trip): number {
    if (!t.seatsTotal || t.seatsTotal <= 0) return 0;
    return Math.round(((t.seatsTotal - t.seatsLeft) / t.seatsTotal) * 100);
  }

  urgencyTier(t: Trip): 'critical' | 'high' | 'medium' | null {
    if (t.status !== 'open' || t.seatsLeft <= 0) return null;
    const pct = t.seatsTotal > 0 ? (t.seatsTotal - t.seatsLeft) / t.seatsTotal : 0;
    const days = Math.ceil((new Date(t.departureDate).getTime() - Date.now()) / 86400000);
    if (t.seatsLeft === 1) return 'critical';
    if (days <= 3 && t.seatsLeft <= 3) return 'critical';
    if (t.seatsLeft <= 3 || pct >= 0.6) return 'high';
    if (pct >= 0.3 || days <= 10) return 'medium';
    return null;
  }

  daysUntilLabel(t: Trip): string {
    const days = Math.ceil((new Date(`${t.departureDate}T${t.departureTime || '00:00:00'}`).getTime() - Date.now()) / 86400000);
    if (days < 0) return '';
    if (days === 0) return 'Starts today';
    if (days === 1) return 'Starts tomorrow';
    return `Starts in ${days} days`;
  }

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

  urgencyLabel(t: Trip): string {
    const tier = this.urgencyTier(t);
    const days = Math.ceil((new Date(t.departureDate).getTime() - Date.now()) / 86400000);
    if (tier === 'critical') {
      if (t.seatsLeft === 1) return 'Last seat remaining!';
      if (days <= 3) return `Leaves in ${days} day${days !== 1 ? 's' : ''}`;
      return `Almost full · ${t.seatsLeft} left`;
    }
    if (tier === 'high') return `Only ${t.seatsLeft} seats left`;
    if (tier === 'medium') return 'Filling fast';
    return '';
  }

  setCategory(id: string): void {
    this.activeCategory.set(this.activeCategory() === id ? 'all' : id);
  }

  searchDest(name: string): void { this.query.set(name); this.activeCategory.set('all'); }

  clearFilter(key: string): void {
    ({ query: () => this.query.set(''), vibe: () => this.vibe.set(''), gender: () => this.gender.set(''),
       mode: () => this.mode.set(''), fromDate: () => this.fromDate.set(''), toDate: () => this.toDate.set(''),
       maxBudget: () => this.maxBudget.set(0), openOnly: () => this.openOnly.set(true),
       verifiedOnly: () => this.verifiedOnly.set(false),
       soloFriendly: () => this.soloFriendly.set(false),
       statusFilter: () => this.statusFilter.set('') } as Record<string, () => void>)[key]?.();
  }

  scrollToGrid(): void {
    document.querySelector('.trips-grid, .empty-state')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  clearAll(): void {
    this.query.set(''); this.vibe.set(''); this.gender.set(''); this.mode.set('');
    this.fromDate.set(''); this.toDate.set(''); this.maxBudget.set(0);
    this.openOnly.set(true); this.verifiedOnly.set(false); this.soloFriendly.set(false);
    this.tripTypeFilter.set(''); this.statusFilter.set('');
    this.activeCategory.set('all'); this.showFilters.set(false);
  }

  joinTrip(trip: Trip, event: Event): void {
    event.stopPropagation(); event.preventDefault();
    this.router.navigate(['/trips', tripSlug(trip.origin, trip.destination, trip.id)]);
  }
}
