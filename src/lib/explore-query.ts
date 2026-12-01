export interface ExploreFilterState {
  q?: string;
  lat?: string;
  lon?: string;
  kota: string;
  maxPrice: number;
  fasilitas: string[];
  gender: string;
  sort: string;
  onlyAvailable?: boolean;
}

/** Builds normalized URL query params for `/kost` without dropping active search text or GPS coords. */
export function buildExploreQuery(
  current: ExploreFilterState,
  next: Partial<ExploreFilterState> = {},
): Record<string, string | string[]> {
  const merged = { ...current, ...next };
  const query: Record<string, string | string[]> = {};

  const trimmedQ = merged.q?.trim();
  if (trimmedQ) query.q = trimmedQ;
  if (merged.lat && merged.lon) {
    query.lat = merged.lat;
    query.lon = merged.lon;
  }
  if (merged.kota) query.kota = merged.kota;
  if (merged.maxPrice > 0) query.max = String(merged.maxPrice);
  if (merged.fasilitas.length > 0) query.fas = merged.fasilitas;
  if (merged.gender) query.gender = merged.gender;
  if (merged.sort) query.sort = merged.sort;
  if (merged.onlyAvailable) query.avail = "1";

  return query;
}
