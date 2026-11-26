// Client-side mirror of travel-server/src/utils/geo.js — kept in sync deliberately so the
// traveler's live-updating distance/ETA (computed here, between server pushes) doesn't visibly
// disagree with whatever the server last broadcast.
const EARTH_RADIUS_M = 6371000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

export function estimateEtaSeconds(distanceMeters: number, speedKmh: number | null): number | null {
  const kmh = speedKmh && speedKmh > 1 ? speedKmh : 20;
  const speedMps = (kmh * 1000) / 3600;
  if (speedMps <= 0) return null;
  return Math.round(distanceMeters / speedMps);
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function formatEta(seconds: number | null): string {
  if (seconds === null) return '—';
  if (seconds < 60) return '<1 min';
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return `${hrs}h ${rem}m`;
}
