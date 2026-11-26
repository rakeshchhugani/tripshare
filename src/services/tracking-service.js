// Phase A: session lifecycle + storing/broadcasting raw location pings.
// Phase B adds: proximity detection (arriving/arrived at pickup), rest-stop pause/resume,
// and the traveler-to-pickup opt-in sharing flag. Distance/ETA for the traveler's own live
// view is still computed client-side — this service only computes what's needed to decide
// *when* to fire a notification/event, not the display numbers themselves.
import { haversineMeters } from '../utils/geo.js';

const BROADCAST_MIN_MOVE_M = 5;
const BROADCAST_MIN_INTERVAL_MS = 5000;
const ARRIVAL_RADIUS_M = Number(process.env.TRACKING_ARRIVAL_RADIUS_M) || 200;
const ARRIVING_SOON_RADIUS_M = ARRIVAL_RADIUS_M * 3;

export function createTrackingService(repository) {
  // In-memory, per-process state — doesn't survive a restart, same limitation the existing
  // SSE registries already accept. All keyed by tracking_session.id.
  const lastBroadcastByKey = new Map(); // `${sessionId}:${userId}` -> {lat,lng,at}
  const arrivalStateBySession = new Map(); // sessionId -> {arrivingSoonSent, arrivedSent}
  const travelerSharingBySession = new Map(); // sessionId -> Set<userId>

  function shouldBroadcast(sessionId, userId, point) {
    const key = `${sessionId}:${userId}`;
    const prev = lastBroadcastByKey.get(key);
    const now = Date.now();
    if (!prev) {
      lastBroadcastByKey.set(key, { lat: point.latitude, lng: point.longitude, at: now });
      return true;
    }
    const movedM = haversineMeters({ latitude: prev.lat, longitude: prev.lng }, point);
    const elapsedMs = now - prev.at;
    if (movedM < BROADCAST_MIN_MOVE_M && elapsedMs < BROADCAST_MIN_INTERVAL_MS) return false;
    lastBroadcastByKey.set(key, { lat: point.latitude, lng: point.longitude, at: now });
    return true;
  }

  function getArrivalState(sessionId) {
    let state = arrivalStateBySession.get(sessionId);
    if (!state) {
      state = { arrivingSoonSent: false, arrivedSent: false };
      arrivalStateBySession.set(sessionId, state);
    }
    return state;
  }

  function getSharingSet(sessionId) {
    let set = travelerSharingBySession.get(sessionId);
    if (!set) { set = new Set(); travelerSharingBySession.set(sessionId, set); }
    return set;
  }

  function clearSessionState(sessionId) {
    for (const key of lastBroadcastByKey.keys()) {
      if (key.startsWith(`${sessionId}:`)) lastBroadcastByKey.delete(key);
    }
    arrivalStateBySession.delete(sessionId);
    travelerSharingBySession.delete(sessionId);
  }

  return {
    getActiveSession(tripId) {
      return repository.getActiveTrackingSession(tripId);
    },

    getLatestLocationPing(sessionId, userId) {
      return repository.getLatestLocationPing(sessionId, userId);
    },

    async startSession(tripId, hostUserId) {
      const existing = await repository.getActiveTrackingSession(tripId);
      if (existing) return existing;
      return repository.createTrackingSession(tripId, hostUserId);
    },

    async stopSession(sessionId) {
      clearSessionState(sessionId);
      return repository.setTrackingSessionStatus(sessionId, 'cancelled');
    },

    async pauseSession(sessionId, reason, expectedMinutes) {
      return repository.pauseTrackingSession(sessionId, reason, expectedMinutes);
    },

    async resumeSession(sessionId) {
      return repository.resumeTrackingSession(sessionId);
    },

    async endActiveSessionForTrip(tripId, status) {
      const session = await repository.endActiveTrackingSessionForTrip(tripId, status);
      if (session) clearSessionState(session.id);
      return session;
    },

    setTravelerSharing(sessionId, userId, sharing) {
      const set = getSharingSet(sessionId);
      if (sharing) set.add(Number(userId)); else set.delete(Number(userId));
    },

    isTravelerSharing(sessionId, userId) {
      return getSharingSet(sessionId).has(Number(userId));
    },

    // Stores every point, then computes what (if anything) should be broadcast/notified:
    //  - `broadcast`: throttled HOST_LOCATION/TRAVELER_LOCATION gate (unchanged from Phase A)
    //  - `proximityEvents`: ARRIVING_SOON/ARRIVED_PICKUP, edge-triggered once each per session,
    //    only computed for the host and only against the trip's pickup point
    //  - `autoStopSharing`: true once a traveler who opted into sharing reaches the pickup
    //    point — caller flips their sharing flag off and can tell the client to stop its watch
    async recordLocation(session, trip, userId, role, points) {
      await repository.insertLocationPings(session.id, trip.id, userId, role, points);
      const latest = points[points.length - 1];
      const pickup = (trip.routePoints || []).find((p) => p.kind === 'pickup');

      const proximityEvents = [];
      let autoStopSharing = false;

      if (role === 'host' && pickup) {
        const state = getArrivalState(session.id);
        if (!state.arrivedSent) {
          const distanceM = haversineMeters(latest, { latitude: pickup.lat, longitude: pickup.lng });
          if (!state.arrivingSoonSent && distanceM <= ARRIVING_SOON_RADIUS_M) {
            state.arrivingSoonSent = true;
            proximityEvents.push({ type: 'ARRIVING_SOON', distanceM: Math.round(distanceM) });
          }
          if (distanceM <= ARRIVAL_RADIUS_M) {
            state.arrivedSent = true;
            proximityEvents.push({ type: 'ARRIVED_PICKUP', distanceM: Math.round(distanceM) });
          }
        }
      } else if (role === 'traveler' && pickup && this.isTravelerSharing(session.id, userId)) {
        const distanceM = haversineMeters(latest, { latitude: pickup.lat, longitude: pickup.lng });
        if (distanceM <= ARRIVAL_RADIUS_M) {
          this.setTravelerSharing(session.id, userId, false);
          autoStopSharing = true;
        }
      }

      return {
        broadcast: shouldBroadcast(session.id, userId, latest),
        point: {
          userId, role,
          lat: latest.latitude,
          lng: latest.longitude,
          speedKmh: latest.speedKmh ?? null,
          heading: latest.heading ?? null,
          accuracyM: latest.accuracyM ?? null,
          recordedAt: latest.recordedAt || new Date().toISOString()
        },
        proximityEvents,
        autoStopSharing
      };
    }
  };
}
