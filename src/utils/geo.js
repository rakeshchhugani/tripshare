const EARTH_RADIUS_M = 6371000;

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

function haversineMeters(a, b) {
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

function bearingDegrees(a, b) {
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}

// Perpendicular distance from a point to the segment a-b, for route-deviation checks —
// straight to/from endpoints isn't enough since the planned route is a multi-point path.
function distanceToSegmentMeters(point, a, b) {
  const segLen = haversineMeters(a, b);
  if (segLen === 0) return haversineMeters(point, a);
  // Project in a flat local approximation (fine at road-trip scale) rather than full
  // great-circle segment math, which isn't worth the complexity for a threshold check.
  const t = Math.max(0, Math.min(1, (
    (point.latitude - a.latitude) * (b.latitude - a.latitude) +
    (point.longitude - a.longitude) * (b.longitude - a.longitude)
  ) / (
    (b.latitude - a.latitude) ** 2 + (b.longitude - a.longitude) ** 2
  )));
  const proj = { latitude: a.latitude + t * (b.latitude - a.latitude), longitude: a.longitude + t * (b.longitude - a.longitude) };
  return haversineMeters(point, proj);
}

// recentSpeedsKmh: most-recent-first list of observed speeds. Falls back to a walking-pace
// default when there's no speed history yet (e.g. the very first ping of a session).
function estimateEtaSeconds(distanceMeters, recentSpeedsKmh = []) {
  const valid = recentSpeedsKmh.filter((s) => Number.isFinite(s) && s > 1);
  const avgKmh = valid.length ? valid.reduce((sum, s) => sum + s, 0) / valid.length : 20;
  const speedMps = (avgKmh * 1000) / 3600;
  if (speedMps <= 0) return null;
  return Math.round(distanceMeters / speedMps);
}

export { haversineMeters, bearingDegrees, distanceToSegmentMeters, estimateEtaSeconds };
