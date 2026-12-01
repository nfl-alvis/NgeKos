export interface Coordinates {
  lat: number;
  lon: number;
}

export type UserLocationSource = "gps" | "search" | "saved";

export interface UserLocation extends Coordinates {
  source: UserLocationSource;
  updatedAt?: number;
}

export type PropertyDistanceResult =
  | { kind: "measured"; meters: number; formatted: string; source: UserLocationSource }
  | { kind: "needs-location" }
  | { kind: "unavailable" };

const EARTH_RADIUS_METERS = 6_371_000;

/** Validates that a lat/lon pair represents a finite, non-zero-island WGS84 coordinate. */
export function isValidCoordinatePair(lat: unknown, lon: unknown): boolean {
  if (typeof lat !== "number" || typeof lon !== "number") return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return false;
  return !(lat === 0 && lon === 0);
}

/** Calculates great-circle distance in integer meters between two WGS84 points. */
export function haversineDistanceMeters(from: Coordinates, to: Coordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(to.lat - from.lat);
  const dLon = toRad(to.lon - from.lon);
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const a = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(EARTH_RADIUS_METERS * c);
}

/** Formats real distances cleanly without excessive decimals at long range. */
export function formatRealDistance(meters: number): string {
  const safeMeters = Math.max(0, Math.round(meters));
  if (safeMeters < 1000) return `${safeMeters} m`;
  const km = safeMeters / 1000;
  return km >= 99.95 ? `${Math.round(km)} km` : `${km.toFixed(1)} km`;
}

/** Resolves a property's distance strictly from live/explicit coordinates rather than static mock estimates. */
export function resolvePropertyDistance({
  userLocation,
  propertyLatitude,
  propertyLongitude,
}: {
  userLocation: (Coordinates & { source?: UserLocationSource }) | null | undefined;
  propertyLatitude?: number | null;
  propertyLongitude?: number | null;
}): PropertyDistanceResult {
  if (!isValidCoordinatePair(propertyLatitude, propertyLongitude)) {
    return { kind: "unavailable" };
  }
  if (!userLocation || !isValidCoordinatePair(userLocation.lat, userLocation.lon)) {
    return { kind: "needs-location" };
  }

  const meters = haversineDistanceMeters(userLocation, {
    lat: propertyLatitude as number,
    lon: propertyLongitude as number,
  });

  return {
    kind: "measured",
    meters,
    formatted: formatRealDistance(meters),
    source: userLocation.source ?? "gps",
  };
}

/** Extracts validated reference coordinates from URL search parameters. */
export function parseCoordinatesFromParams(
  latParam?: string | null,
  lonParam?: string | null,
): (Coordinates & { source: "search" }) | null {
  if (!latParam?.trim() || !lonParam?.trim()) return null;
  const lat = Number(latParam.trim());
  const lon = Number(lonParam.trim());
  if (!isValidCoordinatePair(lat, lon)) return null;
  return { lat, lon, source: "search" };
}

/** Sorts items closest-first relative to userLocation, pushing items without coordinates last. */
export function sortByUserDistance<T extends { latitude?: number | null; longitude?: number | null }>(
  items: readonly T[],
  userLocation: Coordinates,
): T[] {
  return [...items].sort((a, b) => {
    const aValid = isValidCoordinatePair(a.latitude, a.longitude);
    const bValid = isValidCoordinatePair(b.latitude, b.longitude);
    if (aValid !== bValid) return aValid ? -1 : 1;
    if (!aValid && !bValid) return 0;

    const aDist = haversineDistanceMeters(userLocation, {
      lat: a.latitude as number,
      lon: a.longitude as number,
    });
    const bDist = haversineDistanceMeters(userLocation, {
      lat: b.latitude as number,
      lon: b.longitude as number,
    });
    return aDist - bDist;
  });
}
