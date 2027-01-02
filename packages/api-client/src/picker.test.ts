import { describe, expect, it } from "vitest";

import type { AdminUnit, LocateResult } from "./client";
import { canConfirm, confirmedLocation, initialPickerState, pickerReducer, savedPickerState, type PickerAction, type PickerState } from "./picker";

const unit = (id: string, name_en: string): AdminUnit => ({
  id, code: null, name_lo: null, name_en, verification_status: "UNVERIFIED",
});
const VT = unit("p-vt", "Vientiane Capital");
const CH = unit("p-ch", "Champasak");
const XAYSETHA = unit("d-xs", "Xaysetha");
const PAKSE = unit("d-pk", "Pakse");
const V1 = unit("v-1", "Test Village");
const THAT_LUANG = { lat: 17.9757, lon: 102.6331 };

const locate: LocateResult = {
  province: VT, district: XAYSETHA, village: V1, village_match: "NEAREST_POINT", village_distance_m: 120,
};

const run = (...actions: PickerAction[]): PickerState => actions.reduce(pickerReducer, initialPickerState);

describe("cascade", () => {
  it("changing province clears district and village", () => {
    const s = run(
      { type: "SELECT_PROVINCE", unit: VT }, { type: "SELECT_DISTRICT", unit: XAYSETHA },
      { type: "SELECT_VILLAGE", unit: V1 }, { type: "SELECT_PROVINCE", unit: CH },
    );
    expect(s.province).toBe(CH);
    expect(s.district).toBeNull();
    expect(s.village).toBeNull();
  });

  it("re-selecting the same province keeps the children", () => {
    const s = run({ type: "SELECT_PROVINCE", unit: VT }, { type: "SELECT_DISTRICT", unit: XAYSETHA },
                  { type: "SELECT_PROVINCE", unit: VT });
    expect(s.district).toBe(XAYSETHA);
  });
});

describe("map pick is a suggestion, never a silent overwrite", () => {
  it("keeps the user's selection until the suggestion is accepted", () => {
    const s = run({ type: "SELECT_PROVINCE", unit: CH }, { type: "SELECT_DISTRICT", unit: PAKSE },
                  { type: "PICK_POINT", point: THAT_LUANG, source: "MAP" },
                  { type: "LOCATE_SUCCEEDED", point: THAT_LUANG, result: locate });
    expect(s.province).toBe(CH);
    expect(s.suggestion?.result.district.name_en).toBe("Xaysetha");
    const accepted = pickerReducer(s, { type: "ACCEPT_SUGGESTION" });
    expect(accepted.province).toBe(VT);
    expect(accepted.district).toBe(XAYSETHA);
    expect(accepted.village).toBe(V1);
    expect(accepted.suggestion).toBeNull();
  });

  it("accepting a pin inside the district already chosen (no village data) can still be confirmed", () => {
    const s = run({ type: "SELECT_PROVINCE", unit: VT }, { type: "SELECT_DISTRICT", unit: XAYSETHA },
                  { type: "VILLAGES_LOADED", count: 0 },
                  { type: "PICK_POINT", point: THAT_LUANG, source: "MAP" },
                  { type: "LOCATE_SUCCEEDED", point: THAT_LUANG, result: { ...locate, village: null } },
                  { type: "ACCEPT_SUGGESTION" });
    expect(canConfirm(s)).toBe(true);   // the village list is not reloaded for an unchanged district
  });

  it("rejecting keeps the previous selection", () => {
    const s = run({ type: "SELECT_PROVINCE", unit: CH },
                  { type: "PICK_POINT", point: THAT_LUANG, source: "MAP" },
                  { type: "LOCATE_SUCCEEDED", point: THAT_LUANG, result: locate },
                  { type: "REJECT_SUGGESTION" });
    expect(s.province).toBe(CH);
    expect(s.suggestion).toBeNull();
  });

  it("ignores a stale locate response from an earlier tap", () => {
    const later = { lat: 15.12, lon: 105.8 };
    const s = run({ type: "PICK_POINT", point: THAT_LUANG, source: "MAP" },
                  { type: "PICK_POINT", point: later, source: "MAP" },
                  { type: "LOCATE_SUCCEEDED", point: THAT_LUANG, result: locate });
    expect(s.suggestion).toBeNull();
    expect(s.locating).toBe(true);
  });

  it("records a failure for the current point", () => {
    const outside = { lat: 51.5, lon: -0.12 };
    const s = run({ type: "PICK_POINT", point: outside, source: "MAP" },
                  { type: "LOCATE_FAILED", point: outside, error: "OUTSIDE_LAOS" });
    expect(s.error).toBe("OUTSIDE_LAOS");
    expect(s.locating).toBe(false);
  });
});

describe("asking the device for its position always ends visibly (WP-0038)", () => {
  it("shows that it is locating, then the point once the device answers", () => {
    const waiting = run({ type: "POSITION_REQUESTED" });
    expect([waiting.locating, waiting.awaitingPosition, waiting.error]).toEqual([true, true, null]);
    const s = run({ type: "POSITION_REQUESTED" }, { type: "PICK_POINT", point: THAT_LUANG, source: "GPS" });
    expect([s.awaitingPosition, s.pointSource]).toEqual([false, "GPS"]);
  });

  it.each(["NO_POSITION", "LOCATION_DENIED"] as const)("reports %s instead of waiting forever", (reason) => {
    const s = run({ type: "POSITION_REQUESTED" }, { type: "POSITION_FAILED", reason });
    expect([s.error, s.locating, s.awaitingPosition]).toEqual([reason, false, false]);
  });

  it("a map tap made while waiting wins over a late device failure", () => {
    const s = run({ type: "POSITION_REQUESTED" },
                  { type: "PICK_POINT", point: THAT_LUANG, source: "MAP" },
                  { type: "POSITION_FAILED", reason: "NO_POSITION" });
    expect([s.error, s.locating, s.pointSource]).toEqual([null, true, "MAP"]);
  });

  it("a new request clears the previous failure", () => {
    const s = run({ type: "POSITION_REQUESTED" }, { type: "POSITION_FAILED", reason: "NO_POSITION" },
                  { type: "POSITION_REQUESTED" });
    expect([s.error, s.locating]).toEqual([null, true]);
  });
});

describe("confirm", () => {
  it("requires province + district + village, unless the district has no village data", () => {
    let s = run({ type: "SELECT_PROVINCE", unit: VT }, { type: "SELECT_DISTRICT", unit: XAYSETHA });
    expect(canConfirm(s)).toBe(false);
    s = pickerReducer(s, { type: "VILLAGES_LOADED", count: 0 });
    expect(canConfirm(s)).toBe(true);
    s = pickerReducer(s, { type: "CONFIRM" });
    expect(confirmedLocation(s)).toEqual({
      province_id: "p-vt", district_id: "d-xs", village_id: null,
      village_missing_reason: "NO_VILLAGE_DATA", point: null, point_source: null,
    });
  });

  it("cannot confirm while a suggestion is pending", () => {
    const s = run({ type: "SELECT_PROVINCE", unit: VT }, { type: "SELECT_DISTRICT", unit: XAYSETHA },
                  { type: "SELECT_VILLAGE", unit: V1 },
                  { type: "PICK_POINT", point: THAT_LUANG, source: "GPS" },
                  { type: "LOCATE_SUCCEEDED", point: THAT_LUANG, result: locate },
                  { type: "CONFIRM" });
    expect(s.confirmed).toBe(false);
  });

  it("a later change un-confirms", () => {
    const s = run({ type: "SELECT_PROVINCE", unit: VT }, { type: "SELECT_DISTRICT", unit: XAYSETHA },
                  { type: "SELECT_VILLAGE", unit: V1 }, { type: "CONFIRM" },
                  { type: "SELECT_PROVINCE", unit: CH });
    expect(s.confirmed).toBe(false);
    expect(confirmedLocation(s)).toBeNull();
  });

  it("opens on a saved place, and only a place chosen again drops its point (WP-0166)", () => {
    const saved = savedPickerState({ province: VT, district: XAYSETHA, village: V1, point: THAT_LUANG, location_source: "MAP" });
    expect(canConfirm(saved)).toBe(true);
    expect(confirmedLocation(pickerReducer(saved, { type: "CONFIRM" }))).toEqual({
      province_id: "p-vt", district_id: "d-xs", village_id: V1.id, village_missing_reason: null, point: THAT_LUANG, point_source: "MAP" });
    expect(pickerReducer(saved, { type: "CLEAR_POINT" })).toMatchObject({ point: null, pointSource: null, village: V1 });
    expect(savedPickerState(null)).toBe(initialPickerState);
  });
});
