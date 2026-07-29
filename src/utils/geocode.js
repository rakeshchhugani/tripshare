import { env } from '../config/env.js';

const BASE_URL = 'https://nominatim.openstreetmap.org/search';
const MIN_GAP_MS = 1100; // Nominatim usage policy: max 1 request/sec

const cache = new Map(); // normalized query -> {lat, lng} | null
let lastCallAt = 0;

function normalize(query) {
  return query.trim().toLowerCase();
}

async function throttle() {
  const wait = MIN_GAP_MS - (Date.now() - lastCallAt);
  if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
  lastCallAt = Date.now();
}

async function geocodePlace(query) {
  const key = normalize(query);
  if (cache.has(key)) return cache.get(key);

  await throttle();
  try {
    const url = `${BASE_URL}?format=json&limit=1&q=${encodeURIComponent(query)}`;
    const res = await fetch(url, { headers: { 'User-Agent': env.nominatimUserAgent } });
    const results = await res.json();
    const point = results[0] ? { lat: Number(results[0].lat), lng: Number(results[0].lon) } : null;
    cache.set(key, point);
    return point;
  } catch (err) {
    console.error(`[geocode] failed for "${query}":`, err.message);
    cache.set(key, null);
    return null;
  }
}

/**
 * @param {{label: string, kind: 'pickup'|'stop'|'dropoff', fallback?: string}[]} places
 * @returns {Promise<{label: string, kind: string, lat: number, lng: number}[]>}
 */
export async function geocodeRoutePoints(places) {
  const points = [];
  for (const place of places) {
    // Free-text pickup descriptions (e.g. "Wakad bridge pickup lane") are often too
    // specific for Nominatim to resolve, so fall back to the trip's origin city —
    // an approximate pin is better than dropping the point (and the whole route).
    const geo = (await geocodePlace(place.label)) || (place.fallback ? await geocodePlace(place.fallback) : null);
    if (geo) points.push({ label: place.label, kind: place.kind, lat: geo.lat, lng: geo.lng });
  }
  return points;
}

/** Builds the ordered pickup -> stops -> drop-off place list for a trip, deduping adjacent repeats. */
export function buildRoutePlaces(trip) {
  const raw = [
    { label: trip.meetingPoint || trip.origin, kind: 'pickup', fallback: trip.origin },
    ...(trip.itinerary || []).map(stop => ({ label: stop.stopName, kind: 'stop' })),
    { label: trip.destination, kind: 'dropoff' }
  ].filter(p => p.label);

  return raw.filter((p, i) => i === 0 || normalize(p.label) !== normalize(raw[i - 1].label));
}
