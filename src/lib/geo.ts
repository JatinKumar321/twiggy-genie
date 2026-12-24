/**
 * Travel speed assumption documented in README & ARCHITECTURE:
 * Average urban delivery speed of 25 km/h (haversine straight-line distance).
 */
export const DELIVERY_SPEED_KMH = 25;

const EARTH_RADIUS_KM = 6371;

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.asin(Math.min(1, Math.sqrt(a)));
  return EARTH_RADIUS_KM * c;
}

export function travelMinutes(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
  speedKmh: number = DELIVERY_SPEED_KMH
): number {
  const km = haversineKm(lat1, lng1, lat2, lng2);
  return Math.ceil((km / speedKmh) * 60);
}

/**
 * ETA = longest prep_minutes in the cart (or dish prep_minutes) + haversine distance / 25 km/h (rounded up to minutes).
 */
export function computeEtaMinutes(
  maxPrepMinutes: number,
  restaurantLat: number,
  restaurantLng: number,
  userLat: number,
  userLng: number
): number {
  return maxPrepMinutes + travelMinutes(restaurantLat, restaurantLng, userLat, userLng);
}
