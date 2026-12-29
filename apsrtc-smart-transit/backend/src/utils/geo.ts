export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))));
}

/**
 * Estimate minutes to cover a distance at an average bus speed (default 35 km/h for intercity/town blend).
 */
export function estimateTravelMinutes(distanceKm: number, avgSpeedKmh = 35): number {
  if (!Number.isFinite(distanceKm) || distanceKm <= 0) return 0;
  const speed = Math.max(10, avgSpeedKmh);
  return Math.max(1, Math.round((distanceKm / speed) * 60));
}
