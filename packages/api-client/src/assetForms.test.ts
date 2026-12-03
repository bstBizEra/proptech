import { describe, expect, it } from "vitest";

import { criteriaFromSiteFacts, type SiteFacts } from "./assetForms";

const facts = (f: Partial<SiteFacts>) => ({ frontage_m: null, depth_m: null, road_access: null, road_width_m: null,
  utility_electricity: null, utility_water: null, utility_drainage: null, utility_internet: null, land_use: null, ...f }) as SiteFacts;

describe("criteriaFromSiteFacts (WP-0128)", () => {
  it("copies road access and derives utilities from electricity and water", () => {
    expect(criteriaFromSiteFacts(facts({ road_access: "UNPAVED", utility_electricity: "YES", utility_water: "YES" })))
      .toEqual({ ROAD_ACCESS: "UNPAVED", UTILITIES: "FULL" });
    expect(criteriaFromSiteFacts(facts({ utility_electricity: "YES", utility_water: "NO" }))).toEqual({ UTILITIES: "PARTIAL" });
    expect(criteriaFromSiteFacts(facts({ utility_electricity: "NO", utility_water: "NO" }))).toEqual({ UTILITIES: "NONE" });
  });
  it("leaves unknown facts unanswered instead of guessing", () => {
    expect(criteriaFromSiteFacts(facts({ utility_electricity: "YES" }))).toEqual({});
    expect(criteriaFromSiteFacts(null)).toEqual({});
  });
});
