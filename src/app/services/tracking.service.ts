import { Injectable, inject, signal, computed } from '@angular/core';
import { Geolocation } from '@capacitor/geolocation';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { TrackingPosition, TrackingSession } from '../models';
import { environment } from '../../environments/environment';

const HOST_OFFLINE_THRESHOLD_MS = 60_000;
const OFFLINE_CHECK_INTERVAL_MS = 15_000;
const MIN_POST_INTERVAL_MS = 4_000;

/** Live GPS tracking for a trip — SSE subscriber (any participant) plus an optional
 *  foreground location watch (host, or a traveler sharing their own pickup-leg position). */
@Injectable({ providedIn: 'root' })
export class TrackingService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);

  private source: EventSource | null = null;
  private watchId: string | null = null;
  private lastPostAt = 0;
  private offlineTimer: ReturnType<typeof setInterval> | null = null;

  readonly session = signal<TrackingSession | null>(null);
  readonly hostPosition = signal<TrackingPosition | null>(null);
  readonly travelerPositions = signal<Map<number, TrackingPosition>>(new Map());
  readonly lastEventAt = signal<number | null>(null);
  readonly arrivedPickup = signal(false);
  readonly sharing = signal(false);
  private readonly offlineTick = signal(0);

  /** Once the host has reached the pickup point, the map/live-view should center on the
   *  destination instead — this is the one derived bit of UI state every consumer needs. */
  readonly focusMode = computed<'pickup' | 'destination'>(() => (this.arrivedPickup() ? 'destination' : 'pickup'));

  readonly hostOffline = computed(() => {
    this.offlineTick();
    const status = this.session()?.status;
    if (!this.lastEventAt() || status !== 'active') return false;
    return Date.now() - this.lastEventAt()! > HOST_OFFLINE_THRESHOLD_MS;
  });

  private readonly pauseTick = signal(0);
  private pauseTimer: ReturnType<typeof setInterval> | null = null;

  /** Seconds left in the current rest stop, or null when not paused / duration unknown.
   *  `pauseStartedAt` is a naive "YYYY-MM-DD HH:mm:ss" IST string from the server (same
   *  convention as travel-server/src/utils/dates.js) — parsed the same way here so the
   *  countdown doesn't drift by the UTC/IST offset. */
  readonly pauseRemainingSeconds = computed<number | null>(() => {
    this.pauseTick();
    const s = this.session();
    if (!s || s.status !== 'paused' || !s.pauseStartedAt || s.pauseExpectedMinutes == null) return null;
    const startedAtMs = new Date(`${s.pauseStartedAt.replace(' ', 'T')}+05:30`).getTime();
    const elapsedSec = (Date.now() - startedAtMs) / 1000;
    return Math.max(0, Math.round(s.pauseExpectedMinutes * 60 - elapsedSec));
  });

  connect(tripId: number | string): void {
    this.close();
    const token = this.auth.token();
    if (!token) return;
    this.source = new EventSource(`${environment.apiUrl}/trips/${tripId}/tracking/stream?token=${token}`);
    this.source.addEventListener('message', (e: MessageEvent) => this.handleEvent(JSON.parse(e.data)));

    if (!this.offlineTimer) {
      this.offlineTimer = setInterval(() => this.offlineTick.update((n) => n + 1), OFFLINE_CHECK_INTERVAL_MS);
    }
    if (!this.pauseTimer) {
      this.pauseTimer = setInterval(() => this.pauseTick.update((n) => n + 1), 1000);
    }

    this.api.getTrackingSession(tripId).subscribe({
      next: ({ session, hostPosition }) => {
        this.session.set(session);
        if (hostPosition) {
          this.hostPosition.set(hostPosition);
          this.lastEventAt.set(Date.now());
        }
      },
      error: () => {}
    });
  }

  close(): void {
    this.source?.close();
    this.source = null;
    if (this.offlineTimer) { clearInterval(this.offlineTimer); this.offlineTimer = null; }
    if (this.pauseTimer) { clearInterval(this.pauseTimer); this.pauseTimer = null; }
  }

  private handleEvent(data: any): void {
    this.lastEventAt.set(Date.now());
    switch (data.type) {
      case 'HOST_STARTED':
        this.session.update((s) => (s ? { ...s, status: 'active' } : s));
        break;
      case 'HOST_STOPPED':
      case 'TRIP_COMPLETED':
        this.session.update((s) => (s ? { ...s, status: 'completed' } : s));
        this.hostPosition.set(null);
        break;
      case 'HOST_LOCATION':
        this.hostPosition.set(this.toPosition(data));
        break;
      case 'TRAVELER_LOCATION': {
        const point = this.toPosition(data);
        this.travelerPositions.update((map) => {
          const next = new Map(map);
          next.set(point.userId, point);
          return next;
        });
        break;
      }
      case 'ARRIVED_PICKUP':
        this.arrivedPickup.set(true);
        break;
      case 'STOP_STARTED':
        this.session.update((s) => (s ? { ...s, status: 'paused', pauseReason: data.reason ?? null, pauseStartedAt: data.pauseStartedAt ?? null, pauseExpectedMinutes: data.expectedMinutes ?? null } : s));
        break;
      case 'STOP_ENDED':
        this.session.update((s) => (s ? { ...s, status: 'active', pauseReason: null, pauseStartedAt: null, pauseExpectedMinutes: null } : s));
        break;
    }
  }

  private toPosition(data: any): TrackingPosition {
    return {
      userId: data.userId, role: data.role, lat: data.lat, lng: data.lng,
      speedKmh: data.speedKmh ?? null, heading: data.heading ?? null, accuracyM: data.accuracyM ?? null,
      recordedAt: data.recordedAt
    };
  }

  /** Begins posting this device's own position for the trip — used by the host starting the
   *  journey, or a traveler opting in to share their position on the way to pickup. */
  async startSharing(tripId: number | string): Promise<void> {
    try { await Geolocation.requestPermissions(); } catch { /* not available on web — watchPosition itself prompts there */ }
    this.watchId = await Geolocation.watchPosition({ enableHighAccuracy: true }, (position, err) => {
      if (err || !position) return;
      const now = Date.now();
      if (now - this.lastPostAt < MIN_POST_INTERVAL_MS) return;
      this.lastPostAt = now;
      this.api.postLocation(tripId, {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        speedKmh: position.coords.speed != null ? position.coords.speed * 3.6 : null,
        heading: position.coords.heading ?? null,
        accuracyM: position.coords.accuracy ?? null,
        recordedAt: new Date(position.timestamp).toISOString()
      }).subscribe({
        // The server auto-stops a traveler's sharing once they reach the pickup point (use
        // case 1/13) — it can only tell us that in the response to the very post that crossed
        // the threshold, so react to it right here rather than polling for it separately.
        next: (res) => { if (res.autoStopSharing) { this.sharing.set(false); this.stopSharing(); } },
        error: () => {}
      });
    });
  }

  async stopSharing(): Promise<void> {
    if (this.watchId) {
      await Geolocation.clearWatch({ id: this.watchId });
      this.watchId = null;
    }
  }

  /** Traveler-only opt-in/out toggle for sharing their position on the way to pickup. */
  toggleTravelerSharing(tripId: number | string, on: boolean): void {
    this.api.setTrackingShare(tripId, on).subscribe({
      next: async ({ sharing }) => {
        this.sharing.set(sharing);
        if (sharing) await this.startSharing(tripId);
        else await this.stopSharing();
      },
      error: () => {}
    });
  }

  reset(): void {
    this.close();
    this.stopSharing();
    this.session.set(null);
    this.hostPosition.set(null);
    this.travelerPositions.set(new Map());
    this.lastEventAt.set(null);
    this.arrivedPickup.set(false);
    this.sharing.set(false);
  }
}
