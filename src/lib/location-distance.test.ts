import { describe, expect, it } from "vitest";
import {
  formatRealDistance,
  haversineDistanceMeters,
  parseCoordinatesFromParams,
  resolvePropertyDistance,
  sortByUserDistance,
} from "./location-distance";

describe("location-distance seam", () => {
  it("computes real Haversine distance between Malang landmarks within geographic tolerance", () => {
    // Alun-Alun Malang (-7.9826, 112.6308) to D'Paragon Ijen Nirwana (-7.9806412, 112.6189523)
    // Straight-line great-circle distance is ~1.32 km
    const meters = haversineDistanceMeters(
      { lat: -7.9826, lon: 112.6308 },
      { lat: -7.9806412, lon: 112.6189523 },
    );

    expect(meters).toBeGreaterThan(1250);
    expect(meters).toBeLessThan(1400);
  });

  it("computes cross-city distance accurately without capping to mock campus values", () => {
    // Monas Jakarta (-6.1754, 106.8272) to Malang (-7.9806412, 112.6189523) ~ 669 km
    const meters = haversineDistanceMeters(
      { lat: -6.1754, lon: 106.8272 },
      { lat: -7.9806412, lon: 112.6189523 },
    );

    expect(meters).toBeGreaterThan(660_000);
    expect(meters).toBeLessThan(680_000);
    expect(formatRealDistance(meters)).toMatch(/^6\d\d km$/);
  });

  it("formats meters under 1 km, single decimal up to 99.9 km, and whole km at 100 km+", () => {
    expect(formatRealDistance(420)).toBe("420 m");
    expect(formatRealDistance(1240)).toBe("1.2 km");
    expect(formatRealDistance(14680)).toBe("14.7 km");
    expect(formatRealDistance(125400)).toBe("125 km");
  });

  it("never falls back to fake mock distance when user location is missing", () => {
    const result = resolvePropertyDistance({
      userLocation: null,
      propertyLatitude: -7.9806412,
      propertyLongitude: 112.6189523,
    });

    expect(result).toEqual({ kind: "needs-location" });
  });

  it("returns unavailable when property lacks valid coordinates even if user location exists", () => {
    const missingCoords = resolvePropertyDistance({
      userLocation: { lat: -7.95, lon: 112.61, source: "gps" },
      propertyLatitude: null,
      propertyLongitude: null,
    });
    const nullIsland = resolvePropertyDistance({
      userLocation: { lat: -7.95, lon: 112.61, source: "gps" },
      propertyLatitude: 0,
      propertyLongitude: 0,
    });

    expect(missingCoords).toEqual({ kind: "unavailable" });
    expect(nullIsland).toEqual({ kind: "unavailable" });
  });

  it("returns measured real distance when both user and property coordinates are valid", () => {
    const result = resolvePropertyDistance({
      userLocation: { lat: -7.954, lon: 112.614, source: "gps" },
      propertyLatitude: -7.9554215,
      propertyLongitude: 112.6142104,
    });

    expect(result.kind).toBe("measured");
    if (result.kind === "measured") {
      expect(result.source).toBe("gps");
      expect(result.meters).toBeGreaterThan(100);
      expect(result.meters).toBeLessThan(250);
      expect(result.formatted).toBe(`${result.meters} m`);
    }
  });

  it("parses valid URL lat/lon query parameters and rejects malformed or out-of-range coordinates", () => {
    expect(parseCoordinatesFromParams("-7.95", "112.61")).toEqual({
      lat: -7.95,
      lon: 112.61,
      source: "search",
    });
    expect(parseCoordinatesFromParams("abc", "112.61")).toBeNull();
    expect(parseCoordinatesFromParams("-95", "112.61")).toBeNull();
    expect(parseCoordinatesFromParams("0", "0")).toBeNull();
    expect(parseCoordinatesFromParams(undefined, undefined)).toBeNull();
  });

  it("sorts items nearest-first relative to user location and pushes unlocated items last", () => {
    const user = { lat: -7.955, lon: 112.614 };
    const items = [
      { id: "no-coords", latitude: null, longitude: null },
      { id: "bandung", latitude: -6.8911349, longitude: 107.6069218 },
      { id: "near-ub", latitude: -7.9554215, longitude: 112.6142104 },
      { id: "ijen", latitude: -7.9806412, longitude: 112.6189523 },
    ];

    const sorted = sortByUserDistance(items, user);
    expect(sorted.map((x) => x.id)).toEqual(["near-ub", "ijen", "bandung", "no-coords"]);
  });
});
