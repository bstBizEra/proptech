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
