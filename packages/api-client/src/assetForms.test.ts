import { describe, expect, it } from "vitest";

import { criteriaFromSiteFacts, phoneValid, siteMetreValid, type SiteFacts } from "./assetForms";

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

describe("phoneValid and siteMetreValid (WP-0143)", () => {
  it("accepts phone numbers as people write them and refuses words", () => {
    for (const ok of ["", "020 5555 1234", "+856 20 5555 1234", "(021) 123-456"]) expect(phoneValid(ok)).toBe(true);
    for (const bad of ["abc123", "12345", "+856 20 5555 1234 9999", "020-ABC"]) expect(phoneValid(bad)).toBe(false);
  });
  it("takes empty or a number above 0 for metres", () => {
    expect(siteMetreValid("")).toBe(true);
    expect(siteMetreValid("8")).toBe(true);
    expect(siteMetreValid("-3")).toBe(false);
    expect(siteMetreValid("0")).toBe(false);
  });
});
