import { describe, expect, it } from "vitest";
import { buildExploreQuery } from "./explore-query";
import { filterAndSortProperties, getVerifiedProperties } from "./data/properties";
import { propertyListQuerySchema } from "@/server/properties";

describe("explore search query and proximity sort seam", () => {
  it("preserves search q and active coordinates when updating sidebar filters", () => {
    const query = buildExploreQuery(
      {
        q: "Lowokwaru",
        lat: "-7.955",
        lon: "112.614",
        kota: "Malang",
        maxPrice: 2000000,
        fasilitas: ["wifi"],
        gender: "",
        sort: "rating",
        onlyAvailable: false,
      },
      { gender: "female", sort: "distance-asc" },
    );

    expect(query).toEqual({
      q: "Lowokwaru",
      lat: "-7.955",
      lon: "112.614",
      kota: "Malang",
      max: "2000000",
      fas: ["wifi"],
      gender: "female",
      sort: "distance-asc",
    });
  });

  it("drops empty q and keeps lat/lon out when location filter is cleared", () => {
    const query = buildExploreQuery(
      {
        q: "  ",
        lat: "-7.955",
        lon: "112.614",
        kota: "",
        maxPrice: 0,
        fasilitas: [],
        gender: "",
        sort: "rating",
      },
      { q: "", lat: "", lon: "" },
    );

    expect(query).toEqual({ sort: "rating" });
  });

  it("sorts verified properties nearest-first when sort is distance-asc with valid userLocation", () => {
    const all = getVerifiedProperties();
    // Coordinate right next to Kost Bougenville Sumbersari (-7.9554215, 112.6142104)
    const sorted = filterAndSortProperties(all, {
      sort: "distance-asc",
      userLocation: { lat: -7.9554, lon: 112.6142 },
    });

    expect(sorted[0].slug).toBe("kost-bougenville-summbersari");
  });

  it("accepts distance-asc in server propertyListQuerySchema", () => {
    const parsed = propertyListQuerySchema.parse({ sort: "distance-asc" });
    expect(parsed.sort).toBe("distance-asc");
  });
});
