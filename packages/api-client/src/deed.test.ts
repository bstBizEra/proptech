import { describe, expect, it } from "vitest";

import { deedReady, emptyDeed, fromTitle, ltdDigits, toPayload, type DeedDraft } from "./deed";
import type { Title } from "./client";

const filled = (patch: Partial<DeedDraft> = {}): DeedDraft => ({
  ...emptyDeed(), ltd_number: "123456 16 001 0021", deed_area_sqm: "900",
  people: [{ role: "TITLEHOLDER", name_lo: "ນາງ ນ້ອຍ", name_en: "", share_pct: "", is_registrant: true }], ...patch,
});

describe("deed draft (shared by web and mobile)", () => {
  it("turns blanks into null, never zero or a guess", () => {
    const p = toPayload(filled()) as unknown as Record<string, unknown>;
    expect(p.barcode).toBeNull();
    expect(p.issue_revision).toBeNull();
    expect(p.map_scale_denominator).toBeNull();
    expect(p.acquisition_method).toBeNull();
    expect((p.titleholder as Record<string, unknown>).share_pct).toBeNull();     // not stated ≠ 100 %
    expect(p.deed_area_sqm).toBe("900");                                          // decimals stay strings
  });

  it("drops a spouse's share and keeps co-owners' shares", () => {
    const p = toPayload(filled({ people: [
      { role: "TITLEHOLDER", name_lo: "A", name_en: "", share_pct: "50", is_registrant: false },
      { role: "SPOUSE", name_lo: "B", name_en: "", share_pct: "25", is_registrant: false },
      { role: "CO_OWNER", name_lo: "C", name_en: " ", share_pct: "50", is_registrant: true },
    ] }));
    expect(p.others).toEqual([
      { role: "SPOUSE", name_lo: "B", name_en: null, share_pct: null, is_registrant: false },
      { role: "CO_OWNER", name_lo: "C", name_en: null, share_pct: "50", is_registrant: true },
    ]);
  });

  it.each([
    [filled(), true],
    [filled({ ltd_number: "123456-16-001-002" }), false],                       // 14 digits
    [filled({ ltd_number: "123456/16/001/0021" }), true],                       // typed separators are fine
    [filled({ deed_area_sqm: "0" }), false],
    [filled({ people: [{ role: "TITLEHOLDER", name_lo: " ", name_en: "", share_pct: "", is_registrant: true }] }), false],
    [filled({ right_type: "LEASEHOLD" }), false],                               // a lease needs its end date
    [filled({ right_type: "LEASEHOLD", term_end: "2040-01-01" }), true],
  ])("readiness %#", (d, ready) => expect(deedReady(d)).toBe(ready));

  it("normalises the number people type", () => expect(ltdDigits("123456 16-001.0021")).toBe("123456160010021"));

  it("round-trips a stored deed for correction", () => {
    const ti = { ...toPayload(filled({ barcode: "LA-1" })), ltd_display: "123456 16 001 0021", parties: [
      { role: "TITLEHOLDER", name_lo: "ນາງ ນ້ອຍ", name_en: null, share_pct: null, is_registrant: true }],
    } as unknown as Title;
    const d = fromTitle(ti);
    expect(d.ltd_number).toBe("123456 16 001 0021");
    expect(d.barcode).toBe("LA-1");
    expect(d.issue_date).toBe("");
    expect(toPayload(d)).toEqual(toPayload(filled({ barcode: "LA-1" })));
  });
});
