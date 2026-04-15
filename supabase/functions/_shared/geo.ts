/**
 * Haversine distance calculation between two GPS coordinates.
 * Returns distance in meters.
 */
export function distanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6_371_000; // Earth radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Check if a point is within a geo-fence radius of a target point.
 */
export function isWithinGeoFence(
  lat: number,
  lon: number,
  targetLat: number,
  targetLon: number,
  radiusMeters: number,
): boolean {
  return distanceMeters(lat, lon, targetLat, targetLon) <= radiusMeters;
}
