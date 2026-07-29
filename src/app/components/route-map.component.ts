import { CommonModule } from '@angular/common';
import { AfterViewInit, Component, ElementRef, Input, OnChanges, OnDestroy, SimpleChanges, ViewChild } from '@angular/core';
import * as L from 'leaflet';
import { RoutePoint } from '../models';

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
  `]
})
export class RouteMapComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() points: RoutePoint[] = [];
  @ViewChild('mapEl') mapEl!: ElementRef<HTMLDivElement>;

  readonly KIND_COLOR = KIND_COLOR;
  readonly KIND_LABEL = KIND_LABEL;

  private map: L.Map | null = null;
  private viewReady = false;

  ngAfterViewInit(): void {
    this.viewReady = true;
    this.render();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['points'] && this.viewReady) this.render();
  }

  ngOnDestroy(): void {
    this.map?.remove();
    this.map = null;
  }

  private render(): void {
    if (!this.map) {
      this.map = L.map(this.mapEl.nativeElement, { scrollWheelZoom: false });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 18
      }).addTo(this.map);
    }
    this.map.eachLayer(layer => {
      if (layer instanceof L.Marker || layer instanceof L.Polyline) this.map!.removeLayer(layer);
    });

    if (!this.points.length) return;

    const latLngs = this.points.map(p => L.latLng(p.lat, p.lng));
    this.points.forEach(p => {
      const icon = L.divIcon({
        className: 'rm-pin',
        html: `<span style="display:block;width:16px;height:16px;border-radius:50%;background:${KIND_COLOR[p.kind]};border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35)"></span>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8]
      });
      L.marker([p.lat, p.lng], { icon }).addTo(this.map!).bindPopup(`<strong>${p.label}</strong><br>${KIND_LABEL[p.kind]}`);
    });
    L.polyline(latLngs, { color: '#1269f3', weight: 4, opacity: 0.75, dashArray: '1,10', lineCap: 'round' }).addTo(this.map);

    if (latLngs.length === 1) {
      this.map.setView(latLngs[0], 12);
    } else {
      this.map.fitBounds(L.latLngBounds(latLngs), { padding: [32, 32] });
    }
    setTimeout(() => this.map?.invalidateSize(), 0);
  }
}
