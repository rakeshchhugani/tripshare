import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Trip } from '../models';
import { ApiService } from '../services/api.service';
import { ReadableTimePipe } from '../pipes/readable-time.pipe';

const MODE_CATEGORIES: Record<string, string[]> = {
  'Car':    ['Car', 'SUV'],
  'Bike':   ['Bike', 'Bike convoy'],
  'Train':  ['Train', 'Train meet-up'],
  'Bus':    ['Bus'],
  'Flight': ['Flight'],
};

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, ReadableTimePipe],
  template: `
    <section class="container section">
      <div class="section-head">
        <h1>Discover shared trips</h1>
        <p>Browse by route, filter by mood, and open any trip to request approval from the host.</p>
      </div>

      <div class="filters">
        <div class="search-wrap">
          <svg class="search-icon" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input type="text" [ngModel]="query()" (ngModelChange)="query.set($event)" placeholder="Search by origin, destination or title" />
        </div>
        <div class="filter-row">
          <select [ngModel]="vibe()" (ngModelChange)="vibe.set($event)">
            <option value="">All vibes</option>
            <option value="Chill">Chill</option>
            <option value="Scenic">Scenic</option>
            <option value="Adventure">Adventure</option>
            <option value="Flexible">Flexible</option>
            <option value="Fast">Fast</option>
          </select>
          <select [ngModel]="gender()" (ngModelChange)="gender.set($event)">
            <option value="">All groups</option>
            <option value="mix">Mixed</option>
            <option value="women_only">Women only</option>
            <option value="men_only">Men only</option>
          </select>
          <select [ngModel]="mode()" (ngModelChange)="mode.set($event)">
            <option value="">All modes</option>
            <option value="Car">Car</option>
            <option value="Bike">Bike</option>
            <option value="Train">Train</option>
            <option value="Bus">Bus</option>
            <option value="Flight">Flight</option>
          </select>
          <div class="date-wrap">
            <span class="date-prefix">From:</span>
            <input class="date-input" type="date" [ngModel]="fromDate()" (ngModelChange)="fromDate.set($event)" [min]="today" />
          </div>
          <label class="show-all-label">
            <input type="checkbox" [ngModel]="showAll()" (ngModelChange)="showAll.set($event)" name="showAll" />
            Past trips
          </label>
        </div>
      </div>

      <div class="active-chips" *ngIf="activeFilters().length > 0">
        <span class="filter-chip" *ngFor="let f of activeFilters()">
          {{ f.label }}
          <button class="chip-remove" (click)="clearFilter(f.key)" aria-label="Remove filter">×</button>
        </span>
        <button class="clear-all" (click)="clearAll()">Clear all</button>
      </div>

<div class="empty-state" *ngIf="trips().length > 0 && filteredTrips().length === 0">
        <strong>No trips match your filters</strong>
        <p>Try adjusting your filters, or turn on "Past trips" to see completed and closed trips.</p>
        <button class="button secondary" (click)="clearAll()">Clear filters</button>
      </div>

      <div class="grid cols-3">
        <article class="trip-card" [class.trip-inactive]="displayStatus(trip) !== 'open'" *ngFor="let trip of filteredTrips()">
          <div class="trip-head">
            <div>
              <h3>{{ trip.origin }} to {{ trip.destination }}</h3>
              <p class="trip-title" *ngIf="trip.title">{{ trip.title }}</p>
              <span>{{ trip.departureDate | date:'EEE, MMM d, y' }} at {{ trip.departureTime | readableTime }}</span>
            </div>
            <div class="chip-group">
              <span class="chip" *ngIf="displayStatus(trip) === 'open'">{{ trip.seatsLeft }} left</span>
              <span class="status-chip" [class]="'status-' + displayStatus(trip)" *ngIf="displayStatus(trip) !== 'open'">{{ displayStatus(trip).replace('_', ' ') }}</span>
              <span class="gender-chip gender-{{ trip.genderPreference }}" *ngIf="trip.genderPreference && trip.genderPreference !== 'mix'">{{ trip.genderPreference === 'women_only' ? '♀ Women only' : '♂ Men only' }}</span>
            </div>
          </div>
          <p>{{ trip.description }}</p>
          <div class="tags">
            <span class="tag" *ngFor="let tag of (trip.tags || [])">{{ tag }}</span>
          </div>
          <div class="meta-grid">
            <div><span>Split</span><strong>Rs {{ trip.estimatedSplit }}</strong></div>
            <div><span>Mode</span><strong>{{ trip.travelMode }}</strong></div>
            <div><span>Host</span><strong>{{ trip.host.name }}</strong></div>
          </div>
          <a class="button primary" [class.button-muted]="displayStatus(trip) === 'sold_out'" [routerLink]="['/trips', trip.id]">
            {{ displayStatus(trip) === 'sold_out' ? 'View trip · Full' : 'Open details' }}
          </a>
        </article>
      </div>
    </section>
  `,
  styles: [`
    .section { padding:24px 0 50px; }
    .section-head h1 { margin:0 0 10px; font-family:var(--font-display); font-size:clamp(34px,5vw,58px); line-height:1.02; }
    .section-head p { margin:0; color:var(--body); line-height:1.6; }
    .section-head { margin-bottom:28px; }
    .filters { margin:0 0 12px; display:flex; flex-direction:column; gap:12px; }
    .search-wrap { position:relative; display:flex; align-items:center; }
    .search-icon { position:absolute; left:16px; color:#8a96a8; pointer-events:none; flex-shrink:0; }
    .search-wrap input { width:100%; height:52px; padding:0 16px 0 46px; border:1px solid var(--line); border-radius:16px; background:#fff; font-size:14px; font-family:inherit; transition:border-color .15s, box-shadow .15s; box-sizing:border-box; }
    .search-wrap input:focus { outline:none; border-color:var(--blue); box-shadow:0 0 0 3px rgba(18,105,243,.1); }
    .search-wrap input::placeholder { color:#aab2be; }
    .filter-row { display:flex; gap:12px; align-items:center; flex-wrap:wrap; }
    select { height:46px; padding:0 14px; border:1px solid var(--line); border-radius:14px; background:#fff; font-size:13px; font-family:inherit; cursor:pointer; transition:border-color .15s; }
    select:focus { outline:none; border-color:var(--blue); }
    .date-wrap { display:flex; align-items:center; height:46px; border:1px solid var(--line); border-radius:14px; background:#fff; padding:0 14px; gap:6px; transition:border-color .15s; cursor:pointer; }
    .date-wrap:focus-within { border-color:var(--blue); }
    .date-prefix { font-size:13px; color:#8a96a8; white-space:nowrap; pointer-events:none; }
    .date-input { height:100%; border:none; background:transparent; font-size:13px; font-family:inherit; cursor:pointer; outline:none; min-width:120px; padding:0; }
    .date-input::-webkit-calendar-picker-indicator { cursor:pointer; opacity:.5; }
    .show-all-label { display:flex; align-items:center; gap:8px; font-size:13px; font-weight:700; color:var(--body); cursor:pointer; white-space:nowrap; }
    .show-all-label input { height:auto; width:auto; cursor:pointer; }
    .active-chips { display:flex; flex-wrap:wrap; gap:8px; margin-bottom:20px; align-items:center; }
    .filter-chip { display:inline-flex; align-items:center; gap:6px; padding:6px 10px 6px 12px; background:#e8f0ff; color:#1269f3; border-radius:999px; font-size:12px; font-weight:700; }
    .chip-remove { background:none; border:none; cursor:pointer; color:#1269f3; font-size:16px; line-height:1; padding:0; margin:0; display:flex; align-items:center; opacity:.7; }
    .chip-remove:hover { opacity:1; }
    .clear-all { background:none; border:none; cursor:pointer; font-size:12px; font-weight:700; color:var(--body); text-decoration:underline; padding:0; margin-left:4px; }
    .grid { display:grid; gap:18px; }
    .cols-3 { grid-template-columns:repeat(3,1fr); }
    .trip-card { padding:22px; border:1px solid var(--line); border-radius:24px; background:#fff; box-shadow:0 14px 34px rgba(20,69,128,.06); }
    .trip-inactive { opacity:.65; }
    .trip-head { display:flex; justify-content:space-between; gap:12px; margin-bottom:14px; }
    .chip-group { display:flex; gap:6px; align-items:flex-start; flex-shrink:0; flex-wrap:wrap; justify-content:flex-end; }
    h3 { margin:0 0 6px; font-size:22px; }
    .trip-head > div > span, p { color:var(--body); }
    .trip-title { margin:4px 0 6px; font-size:13px; font-weight:700; color:var(--blue); }
    p { line-height:1.58; }
    .chip { height:fit-content; padding:7px 10px; color:#0b5f4b; background:#e8faf4; border-radius:999px; font-size:12px; font-weight:800; }
    .status-chip { height:fit-content; padding:7px 10px; border-radius:999px; font-size:12px; font-weight:800; text-transform:capitalize; }
    .status-sold_out { background:#fff8e1; color:#a07800; }
    .status-in_progress { background:#e8f0ff; color:#1269f3; }
    .status-completed { background:#f3eeff; color:#7c5cbf; }
    .status-closed { background:#f3f7fc; color:var(--body); }
    .status-cancelled { background:#fff0ee; color:#b24331; }
    .gender-chip { height:fit-content; padding:7px 10px; border-radius:999px; font-size:12px; font-weight:800; }
    .gender-women_only { background:#fdf0f8; color:#b0388a; }
    .gender-men_only  { background:#eef3ff; color:#2a5bd7; }
    .tags { display:flex; flex-wrap:wrap; gap:8px; margin:16px 0; }
    .tag { padding:7px 10px; border-radius:999px; background:#f3f7fc; color:var(--body); font-size:12px; font-weight:800; }
    .meta-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:10px; margin-bottom:18px; }
    .meta-grid div { padding:12px; border-radius:16px; background:var(--soft); }
    .meta-grid span { display:block; color:var(--body); font-size:11px; font-weight:800; }
    .meta-grid strong { display:block; margin-top:4px; }
    .button-muted { background:#f3f7fc; color:var(--body); border:1px solid var(--line); }
    .button-muted:hover { background:#e8eef6; }
    .empty-state { padding:48px 24px; text-align:center; border:1px dashed var(--line); border-radius:24px; background:#fff; }
    .empty-state strong { display:block; margin-bottom:10px; font-size:18px; }
    .empty-state p { margin:0 auto 20px; max-width:420px; color:var(--body); line-height:1.6; }
    @media (max-width:980px) { .cols-3, .meta-grid { grid-template-columns:1fr; } .filter-row { flex-direction:column; align-items:stretch; } .filter-row select, .date-wrap { width:100%; box-sizing:border-box; } .date-input { width:100%; } }
  `]
})
export class DiscoverPageComponent {
  private readonly api = inject(ApiService);
  readonly trips = signal<Trip[]>([]);
  readonly query = signal('');
  readonly vibe = signal('');
  readonly gender = signal('');
  readonly mode = signal('');
  readonly fromDate = signal('');
  readonly showAll = signal(false);
  readonly today = new Date().toISOString().split('T')[0];

  readonly filteredTrips = computed(() =>
    this.trips().filter((trip) => {
      const ds = this.displayStatus(trip);
      if (!this.showAll() && ds !== 'open' && ds !== 'sold_out') return false;
      const q = this.query().toLowerCase();
      if (q && !`${trip.origin} ${trip.destination} ${trip.title}`.toLowerCase().includes(q)) return false;
      if (this.vibe() && trip.vibe !== this.vibe()) return false;
      if (this.gender() && trip.genderPreference !== this.gender()) return false;
      if (this.mode()) {
        const matches = MODE_CATEGORIES[this.mode()] ?? [this.mode()];
        if (!matches.includes(trip.travelMode)) return false;
      }
      if (this.fromDate() && trip.departureDate.slice(0, 10) < this.fromDate()) return false;
      return true;
    })
  );

  readonly activeFilters = computed(() => {
    const filters: { key: string; label: string }[] = [];
    if (this.query()) filters.push({ key: 'query', label: `"${this.query()}"` });
    if (this.vibe()) filters.push({ key: 'vibe', label: `Vibe: ${this.vibe()}` });
    if (this.gender()) filters.push({ key: 'gender', label: this.gender() === 'women_only' ? 'Women only' : this.gender() === 'men_only' ? 'Men only' : 'Mixed' });
    if (this.mode()) filters.push({ key: 'mode', label: `Mode: ${this.mode()}` });
    if (this.fromDate()) filters.push({ key: 'fromDate', label: `From ${new Date(this.fromDate() + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` });
    if (this.showAll()) filters.push({ key: 'showAll', label: 'Including past trips' });
    return filters;
  });

  constructor() {
    this.api.getTrips().subscribe({
      next: (trips) => this.trips.set(trips),
      error: (err) => console.error('[Tripshare] getTrips failed', err)
    });
  }

  displayStatus(trip: Trip): string {
    if (trip.status === 'open' && trip.seatsLeft <= 0) return 'sold_out';
    return trip.status;
  }

  clearFilter(key: string): void {
    if (key === 'query') this.query.set('');
    else if (key === 'vibe') this.vibe.set('');
    else if (key === 'gender') this.gender.set('');
    else if (key === 'mode') this.mode.set('');
    else if (key === 'fromDate') this.fromDate.set('');
    else if (key === 'showAll') this.showAll.set(false);
  }

  clearAll(): void {
    this.query.set('');
    this.vibe.set('');
    this.gender.set('');
    this.mode.set('');
    this.fromDate.set('');
    this.showAll.set(false);
  }
}
