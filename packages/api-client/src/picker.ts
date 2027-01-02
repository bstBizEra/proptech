/**
 * Location-picker state shared by web and mobile (RN-0002 §5).
 *
 * Invariants:
 * - Changing a parent clears its children (no district from another province).
 * - A map pick never overwrites the user's selection: it produces a suggestion
 *   that only an explicit ACCEPT applies (Invariant 12; boundaries are approximate).
 * - CONFIRM requires province and district; a missing village is allowed only
 *   when the district has no village data, and is reported as such.
 * - Asking the device for its position always ends visibly: a position (PICK_POINT) or a
 *   POSITION_FAILED the person can read (WP-0038). A map tap made meanwhile wins.
 */

import type { AdminUnit, LocateResult } from "./client";
import type { ApiFailure } from "./client";

export interface Point {
  lat: number;
  lon: number;
}

/** Why the device gave no position: permission refused, or no fix in time / location off. */
export type PositionFailure = "LOCATION_DENIED" | "NO_POSITION";
export type PickerError = ApiFailure | PositionFailure;

export interface PickerState {
  province: AdminUnit | null;
  district: AdminUnit | null;
  village: AdminUnit | null;
  villagesAvailable: boolean | null; // null = not loaded yet
  point: Point | null;
  pointSource: "MAP" | "GPS" | null;
  locating: boolean;
  /** Waiting for the device's position (before any point exists). */
  awaitingPosition: boolean;
  suggestion: { point: Point; result: LocateResult } | null;
  error: PickerError | null;
  confirmed: boolean;
}

export type PickerAction =
  | { type: "SELECT_PROVINCE"; unit: AdminUnit | null }
  | { type: "SELECT_DISTRICT"; unit: AdminUnit | null }
  | { type: "VILLAGES_LOADED"; count: number }
  | { type: "SELECT_VILLAGE"; unit: AdminUnit | null }
  | { type: "POSITION_REQUESTED" }
  | { type: "POSITION_FAILED"; reason: PositionFailure }
  | { type: "PICK_POINT"; point: Point; source: "MAP" | "GPS" }
  | { type: "LOCATE_SUCCEEDED"; point: Point; result: LocateResult }
  | { type: "LOCATE_FAILED"; point: Point; error: ApiFailure }
  | { type: "CLEAR_POINT" }
  | { type: "ACCEPT_SUGGESTION" }
  | { type: "REJECT_SUGGESTION" }
  | { type: "CONFIRM" };

export const initialPickerState: PickerState = {
  province: null,
  district: null,
  village: null,
  villagesAvailable: null,
  point: null,
  pointSource: null,
  locating: false,
  awaitingPosition: false,
  suggestion: null,
  error: null,
  confirmed: false,
};

/** Start from a saved place (WP-0166), so changing one part of it does not mean choosing every part again. */
export function savedPickerState(saved: {
  province: object; district: object; village: object | null; point: Point | null; location_source: string;
} | null | undefined): PickerState {
  if (!saved) return initialPickerState;
  const source = saved.location_source;
  return { ...initialPickerState, province: saved.province as AdminUnit, district: saved.district as AdminUnit,
    village: saved.village as AdminUnit | null, point: saved.point,
    pointSource: saved.point && (source === "MAP" || source === "GPS") ? source : null };
}

const samePoint = (a: Point | null, b: Point) => a !== null && a.lat === b.lat && a.lon === b.lon;

export function pickerReducer(state: PickerState, action: PickerAction): PickerState {
  switch (action.type) {
    case "SELECT_PROVINCE":
      if (state.province?.id === action.unit?.id) return state;
      return { ...state, province: action.unit, district: null, village: null,
               villagesAvailable: null, confirmed: false, error: null };
    case "SELECT_DISTRICT":
      if (state.district?.id === action.unit?.id) return state;
      return { ...state, district: action.unit, village: null, villagesAvailable: null,
               confirmed: false, error: null };
    case "VILLAGES_LOADED":
      return { ...state, villagesAvailable: action.count > 0 };
    case "SELECT_VILLAGE":
      return { ...state, village: action.unit, confirmed: false };
    case "POSITION_REQUESTED":
      return { ...state, awaitingPosition: true, locating: true, error: null };
    case "POSITION_FAILED":
      if (!state.awaitingPosition) return state;                    // a map tap or a fix came first
      return { ...state, awaitingPosition: false, locating: false, error: action.reason };
    case "PICK_POINT":
      return { ...state, point: action.point, pointSource: action.source, locating: true, awaitingPosition: false,
               suggestion: null, error: null, confirmed: false };
    case "LOCATE_SUCCEEDED":
      // Ignore stale responses from an earlier tap.
      if (!samePoint(state.point, action.point)) return state;
      return { ...state, locating: false, suggestion: { point: action.point, result: action.result } };
    case "LOCATE_FAILED":
      if (!samePoint(state.point, action.point)) return state;
      return { ...state, locating: false, error: action.error };
    case "CLEAR_POINT":
      return { ...state, point: null, pointSource: null, suggestion: null, confirmed: false };
    case "ACCEPT_SUGGESTION": {
      if (!state.suggestion) return state;
      const { result } = state.suggestion;
      // Same district: villages are not reloaded, so keep what is already known about them.
      const sameDistrict = result.district.id === state.district?.id;
      return { ...state, province: result.province, district: result.district,
               village: result.village ?? null, villagesAvailable: sameDistrict ? state.villagesAvailable : null,
               suggestion: null, confirmed: false };
    }
    case "REJECT_SUGGESTION":
      return { ...state, suggestion: null };
    case "CONFIRM":
      return canConfirm(state) ? { ...state, confirmed: true } : state;
  }
}

export function canConfirm(state: PickerState): boolean {
  if (!state.province || !state.district || state.suggestion || state.locating) return false;
  return state.village !== null || state.villagesAvailable === false;
}

/** The value a form stores: ids plus how the location was obtained. */
export interface ConfirmedLocation {
  province_id: string;
  district_id: string;
  village_id: string | null;
  village_missing_reason: "NO_VILLAGE_DATA" | null;
  point: Point | null;
  point_source: "MAP" | "GPS" | null;
}

export function confirmedLocation(state: PickerState): ConfirmedLocation | null {
  if (!state.confirmed || !state.province || !state.district) return null;
  return {
    province_id: state.province.id,
    district_id: state.district.id,
    village_id: state.village?.id ?? null,
    village_missing_reason: state.village ? null : "NO_VILLAGE_DATA",
    point: state.point,
    point_source: state.pointSource,
  };
}
