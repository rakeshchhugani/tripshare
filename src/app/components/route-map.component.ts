import { CommonModule, isPlatformBrowser } from '@angular/common';
import { AfterViewInit, Component, ElementRef, Input, OnChanges, OnDestroy, PLATFORM_ID, SimpleChanges, ViewChild, inject } from '@angular/core';
import type * as Leaflet from 'leaflet';
import { RoutePoint, TrackingPosition } from '../models';

type L = typeof Leaflet;

const KIND_COLOR: Record<RoutePoint['kind'], string> = {
  pickup: '#1269f3',
  stop: '#16a34a',
  dropoff: '#dc2626'
};

const KIND_LABEL: Record<RoutePoint['kind'], string> = {
  pickup: 'Pickup Point',
  stop: 'Stop',
  dropoff: 'Drop Point'
};

@Component({
  selector: 'app-route-map',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="rm-wrap">
      <div class="rm-legend">
        <div class="rm-legend-row" *ngFor="let p of points">
          <span class="rm-dot" [style.background]="KIND_COLOR[p.kind]"></span>
          <div>
            <strong>{{ p.label }}</strong>
            <span>{{ KIND_LABEL[p.kind] }}</span>
          </div>
        </div>
      </div>
      <div class="rm-map" #mapEl></div>
    </div>
  `,
  styles: [`
    .rm-wrap { position:relative; border:1px solid var(--line); border-radius:14px; overflow:hidden; }
    .rm-map { width:100%; height:280px; z-index:0; }
    .rm-legend { position:absolute; top:12px; left:12px; z-index:1; background:#fff; border:1px solid var(--line); border-radius:12px; padding:10px 12px; box-shadow:0 4px 16px rgba(20,69,128,.12); display:flex; flex-direction:column; gap:8px; max-width:200px; }
    .rm-legend-row { display:flex; align-items:flex-start; gap:8px; }
    .rm-legend-row strong { display:block; font-size:12.5px; font-weight:800; color:var(--ink); line-height:1.25; }
    .rm-legend-row span { font-size:10.5px; font-weight:600; color:var(--body); }
    .rm-dot { width:10px; height:10px; border-radius:50%; flex-shrink:0; margin-top:3px; }
    @media (max-width:760px) {
      .rm-map { height:220px; }
      .rm-legend { max-width:150px; padding:8px 10px; }
    }
    /* Smoothly animates position changes on the live vehicle marker (setLatLng just moves
       the underlying transform, so a plain CSS transition on it is enough — no rAF/lerp loop
       needed unless this fights with Leaflet's own pan/zoom repositioning in practice). */
    :host ::ng-deep .rm-live-icon { transition: transform 4s linear; }
  `]
})
export class RouteMapComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() points: RoutePoint[] = [];
  @Input() livePosition: TrackingPosition | null = null;
  /** Once the host has reached the pickup point, callers flip this to 'destination' so the map
   *  re-centers on what's actually relevant for the rest of the trip. */
  @Input() focusMode: 'pickup' | 'destination' = 'pickup';
  @ViewChild('mapEl') mapEl!: ElementRef<HTMLDivElement>;

  private readonly platformId = inject(PLATFORM_ID);

  readonly KIND_COLOR = KIND_COLOR;
  readonly KIND_LABEL = KIND_LABEL;

  // Leaflet touches `window` at module-load time, which crashes server-side prerendering — it's
  // loaded dynamically here so the import itself never happens outside the browser.
  private L: L | null = null;
  private map: Leaflet.Map | null = null;
  private viewReady = false;
  private resizeObserver: ResizeObserver | null = null;
  private lastBounds: Leaflet.LatLngBounds | null = null;
  private liveMarker: Leaflet.Marker | null = null;

  async ngAfterViewInit(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;
    const leafletModule = await import('leaflet');
    // Leaflet is CommonJS — a dynamic import() wraps its exports under `.default` instead of
    // exposing them directly, unlike the bundler-level interop a static `import * as` gets.
    this.L = ((leafletModule as unknown as { default?: L }).default ?? leafletModule) as L;
    this.viewReady = true;
    this.render();
    this.renderLiveMarker();
    // The map's container size at init time can be wrong — content above it (host card,
    // Journey Progress, images/fonts still loading) may still be reflowing the page, and
    // Leaflet caches whatever size it saw first. A ResizeObserver catches every subsequent
    // real size change and re-syncs the map, instead of guessing with a fixed setTimeout.
    this.resizeObserver = new ResizeObserver(() => {
      if (!this.map) return;
      this.map.invalidateSize();
      if (this.lastBounds) this.map.fitBounds(this.lastBounds, { padding: [32, 32] });
    });
    this.resizeObserver.observe(this.mapEl.nativeElement);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['points'] && this.viewReady) this.render();
    if (changes['livePosition'] && this.viewReady) this.renderLiveMarker();
    if (changes['focusMode'] && !changes['focusMode'].firstChange && this.viewReady) this.applyFocus();
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    this.map?.remove();
    this.map = null;
  }

  // Kept separate from render() deliberately: render() clears+redraws every Marker/Polyline on
  // the map on every `points` change, which would visibly flicker/reset the live marker (and
  // interrupt its CSS-transition animation) if it were folded into that same code path.
  private renderLiveMarker(): void {
    if (!this.map) return;
    if (!this.livePosition || typeof this.livePosition.lat !== 'number' || typeof this.livePosition.lng !== 'number') {
      if (this.liveMarker) { this.map.removeLayer(this.liveMarker); this.liveMarker = null; }
      return;
    }
    const { lat, lng, heading } = this.livePosition;
    const rotation = heading ?? 0;
    if (!this.liveMarker) {
      const icon = this.L!.divIcon({
        className: 'rm-live-icon',
        html: `<div style="transform:rotate(${rotation}deg);width:34px;height:34px;display:flex;align-items:center;justify-content:center;background:#1269f3;border:3px solid #fff;border-radius:50%;box-shadow:0 3px 10px rgba(18,105,243,.5);font-size:16px;">🚗</div>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17]
      });
      this.liveMarker = this.L!.marker([lat, lng], { icon, zIndexOffset: 1000 }).addTo(this.map);
    } else {
      this.liveMarker.setLatLng([lat, lng]);
      const el = this.liveMarker.getElement()?.querySelector('div') as HTMLElement | null;
      if (el) el.style.transform = `rotate(${rotation}deg)`;
    }
  }

  private applyFocus(): void {
    if (!this.map || !this.points.length) return;
    if (this.focusMode === 'pickup') {
      // Back to showing the whole planned route.
      if (this.lastBounds) this.map.fitBounds(this.lastBounds, { padding: [32, 32] });
      return;
    }
    const destination = this.points.find(p => p.kind === 'dropoff') ?? this.points[this.points.length - 1];
    const targets: Leaflet.LatLng[] = [this.L!.latLng(destination.lat, destination.lng)];
    if (this.livePosition) targets.push(this.L!.latLng(this.livePosition.lat, this.livePosition.lng));
    if (targets.length === 1) {
      this.map.setView(targets[0], 11);
    } else {
      this.map.fitBounds(this.L!.latLngBounds(targets), { padding: [40, 40] });
    }
  }

  private render(): void {
    if (!this.L) return;
    if (!this.map) {
      this.map = this.L.map(this.mapEl.nativeElement, { scrollWheelZoom: false });
      this.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 18
      }).addTo(this.map);
    }
    this.map.eachLayer(layer => {
      if (layer === this.liveMarker) return;
      if (layer instanceof this.L!.Marker || layer instanceof this.L!.Polyline) this.map!.removeLayer(layer);
    });

    if (!this.points.length) return;

    const latLngs = this.points.map(p => this.L!.latLng(p.lat, p.lng));
    this.points.forEach(p => {
      const color = KIND_COLOR[p.kind];
      const icon = this.L!.divIcon({
        className: 'rm-pin',
        html: `<svg width="28" height="36" viewBox="0 0 24 32" style="display:block;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))">
          <path d="M12 0C5.4 0 0 5.4 0 12c0 9 12 20 12 20s12-11 12-20c0-6.6-5.4-12-12-12z" fill="${color}"/>
          <circle cx="12" cy="12" r="5" fill="#fff"/>
        </svg>`,
        iconSize: [28, 36],
        iconAnchor: [14, 36]
      });
      this.L!.marker([p.lat, p.lng], { icon }).addTo(this.map!).bindPopup(`<strong>${p.label}</strong><br>${KIND_LABEL[p.kind]}`);
    });
    this.L.polyline(latLngs, { color: '#1269f3', weight: 4, opacity: 0.75, dashArray: '1,10', lineCap: 'round' }).addTo(this.map);

    this.map.invalidateSize();
    if (latLngs.length === 1) {
      this.lastBounds = null;
      this.map.setView(latLngs[0], 12);
    } else {
      this.lastBounds = this.L.latLngBounds(latLngs);
      this.map.fitBounds(this.lastBounds, { padding: [32, 32] });
    }
  }
}
