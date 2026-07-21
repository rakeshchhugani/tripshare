import { CommonModule, Location } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Trip } from '../models';
import { ApiService, mediaBaseUrl } from '../services/api.service';

function tripImage(trip: { destination: string; title?: string; category?: string | null }): string {
  const t = `${trip.destination} ${trip.title ?? ''}`.toLowerCase();
  if (/goa|beach|coastal|alibaug|gokarna|varkala|tarkarli/.test(t))
    return 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=600&q=80';
  if (/manali|spiti|kullu|kasol|kufri|shimla|dharamshala|mcleod/.test(t))
    return 'https://images.unsplash.com/photo-1598091383021-15ddea10925d?auto=format&fit=crop&w=600&q=80';
  if (/leh|ladakh|pangong|nubra/.test(t))
    return 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=600&q=80';
  if (/rishikesh|haridwar|uttarakhand|kedarnath|badrinath|mussoorie|nainital/.test(t))
    return 'https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&w=600&q=80';
  if (/coorg|ooty|munnar|kerala|wayanad|kodaikanal|hampi/.test(t))
    return 'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&w=600&q=80';
  if (/rajasthan|jaipur|jaisalmer|jodhpur|udaipur|pushkar|desert/.test(t))
    return 'https://images.unsplash.com/photo-1524492412937-b28074a5d7da?auto=format&fit=crop&w=600&q=80';
  if (/agra|varanasi|banaras|lucknow|prayagraj/.test(t))
    return 'https://images.unsplash.com/photo-1548013146-72479768bada?auto=format&fit=crop&w=600&q=80';
  if (/mumbai|delhi|bangalore|bengaluru|chennai|hyderabad|kolkata|pune/.test(t))
    return 'https://images.unsplash.com/photo-1477959858617-67f85cf4f1df?auto=format&fit=crop&w=600&q=80';
  return 'https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=600&q=80';
}

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <section class="container section">
      <div class="page-head">
        <button type="button" class="back-btn" (click)="goBack()">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
        </button>
        <h1>Travel Gallery</h1>
      </div>

      <div class="loading-card" *ngIf="loading()">Loading…</div>

      <div class="gallery-grid" *ngIf="!loading() && photos().length > 0">
        <a class="gallery-item" *ngFor="let p of photos()" [routerLink]="['/trips', p.tripId]" [style.backgroundImage]="'url(' + p.url + ')'" [attr.aria-label]="p.title"></a>
      </div>
      <p class="empty-hint" *ngIf="!loading() && photos().length === 0">No trip photos yet.</p>
    </section>
  `,
  styles: [`
    .section { padding: 20px 16px 60px; max-width: 720px; margin: 0 auto; }
    .page-head { display: flex; align-items: center; gap: 14px; margin-bottom: 20px; }
    .back-btn { width: 36px; height: 36px; border-radius: 50%; border: 1px solid var(--line); background: #fff; display: flex; align-items: center; justify-content: center; cursor: pointer; color: var(--ink); flex-shrink: 0; }
    .page-head h1 { margin: 0; font-size: 19px; font-weight: 900; color: var(--ink); }
    .loading-card { padding: 40px; text-align: center; color: var(--body); }
    .gallery-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 10px; }
    .gallery-item { display: block; aspect-ratio: 1; border-radius: 14px; background-size: cover; background-position: center; }
    .empty-hint { text-align: center; color: #94a3b8; font-size: 13px; font-style: italic; padding: 30px 0; }
  `]
})
export class ProfileGalleryPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private readonly api = inject(ApiService);

  readonly isOwnProfile = !this.route.snapshot.paramMap.get('id');
  private readonly trips = signal<Trip[]>([]);
  readonly loading = signal(true);

  readonly photos = computed(() => {
    return [...this.trips()]
      .sort((a, b) => new Date(b.departureDate).getTime() - new Date(a.departureDate).getTime())
      .map((t) => ({ tripId: t.id, title: t.title, url: t.customImageUrl ? `${mediaBaseUrl}${t.customImageUrl}` : tripImage(t) }));
  });

  constructor() {
    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam) {
      this.api.getUserPublicTrips(idParam).pipe(catchError(() => of({ hosted: [], traveledCount: 0 }))).subscribe((res) => {
        this.trips.set(res.hosted as Trip[]);
        this.loading.set(false);
      });
    } else {
      forkJoin({
        joined: this.api.getMyTrips().pipe(catchError(() => of([]))),
        hosted: this.api.getMyHostedTrips().pipe(catchError(() => of([])))
      }).subscribe(({ joined, hosted }) => {
        this.trips.set([...(joined as Trip[]), ...(hosted as Trip[])]);
        this.loading.set(false);
      });
    }
  }

  goBack(): void {
    history.length > 1 ? this.location.back() : this.location.go(this.isOwnProfile ? '/me' : '/discover');
  }
}
