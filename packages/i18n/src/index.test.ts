import { describe, expect, it } from "vitest";
import { displayName, t } from "./index";

describe("i18n", () => {
  it("returns Lao and English strings for the same key", () => {
    expect(t("lo", "province")).toBe("ແຂວງ");
    expect(t("en", "province")).toBe("Province");
  });

  it("falls back to the other language and flags it", () => {
    expect(displayName({ name_lo: null, name_en: "Xaysetha" }, "lo")).toEqual({ text: "Xaysetha", fallback: true });
    expect(displayName({ name_lo: "ໄຊເສດຖາ", name_en: "Xaysetha" }, "lo")).toEqual({ text: "ໄຊເສດຖາ", fallback: false });
    expect(displayName({}, "en")).toEqual({ text: "—", fallback: false });
  });
});

describe("catalog completeness", () => {
  it("has a non-empty Lao and English string for every key", () => {
    const keys = ["doc_LAND_TITLE_DEED", "doc_SITE_PHOTO", "sec01", "sec08", "right_LEASEHOLD", "acq_INHERITANCE",
      "dom_TITLE_IDENTITY", "vs_REVIEW_REQUIRED", "claim_CLAIMED", "arole_VALUATION_REQUESTER", "tprole_SPOUSE",
      "warn_LTD_PROVINCE_MISMATCH", "atype_CONDO", "refStatus_REJECTED", "refAction_RETIRED", "errVillageExists", "notSaved",
      "issueConfirm", "issueConfirmYes"] as const;
    for (const k of keys) {
      expect(t("lo", k)).toBeTruthy();
      expect(t("en", k)).toBeTruthy();
    }
  });
});
