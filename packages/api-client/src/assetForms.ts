/**
 * Form rules for an asset's details, site facts and buildings, shared by web and mobile (WP-0084).
 * Empty always means unknown: it is sent as null, never as 0 or "NO".
 */
import type { AssetDetail, AssetSummary, AssetUpdate, Building, BuildingIn, EvaluationSummary, SiteFactsIn } from "./client";

/** Where a hand-captured listing came from: the social-media post link and a free-text note. */
/** Where a listing came from. `price` (the post's total asking price, WP-0149) is left out by forms that do not show it,
 *  so they never clear a price someone else entered. */
export interface Source { url: string; note: string; price?: string; currency?: "LAK" | "USD" | "THB" }
export type AssetTypeCode = NonNullable<AssetUpdate["asset_type"]>;
export const emptySource: Source = { url: "", note: "" };
export const sourceUrlValid = (s: Source) => !s.url.trim() || /^https?:\/\/\S+$/.test(s.url.trim());
export const askingPriceValid = (s: Source) => !s.price?.trim() || (/^\d+(\.\d{1,2})?$/.test(s.price.trim()) && Number(s.price) > 0);
export const sourcePayload = (s: Source) => ({
  source_url: s.url.trim() || null, source_note: s.note.trim() || null,
  ...(s.price === undefined ? {} : { asking_price: s.price.trim() || null, asking_currency: s.currency ?? "LAK" }),
});

// --- site facts -------------------------------------------------------------------
export const ROAD_ACCESS = ["PAVED_MAIN_ROAD", "PAVED_SECONDARY", "UNPAVED", "FOOTPATH_ONLY", "NO_LEGAL_ACCESS"] as const;
export const LAND_USES = ["RESIDENTIAL", "COMMERCIAL", "MIXED_USE", "AGRICULTURAL", "INDUSTRIAL", "VACANT"] as const;
export const UTILITIES = ["utility_electricity", "utility_water", "utility_drainage", "utility_internet"] as const;
export const SITE_METRES = ["frontage_m", "depth_m", "road_width_m"] as const;

export type SiteFacts = AssetDetail["site_facts"];
export type SiteFactsDraft = Record<keyof SiteFacts, string>;

export const siteFactsDraft = (f: SiteFacts): SiteFactsDraft =>
  Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v === null || v === undefined ? "" : String(v)])) as SiteFactsDraft;
export const siteFactsPayload = (d: SiteFactsDraft) =>
  Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v === "" ? null
    : (SITE_METRES as readonly string[]).includes(k) ? Number(v) : v])) as SiteFactsIn;
/** One metres box: empty (not known) or a positive number. */
export const siteMetreValid = (v: string) => v === "" || (Number(v) > 0 && Number.isFinite(Number(v)));
export const siteMetresValid = (d: SiteFactsDraft) => SITE_METRES.every((k) => siteMetreValid(d[k]));
/** WP-0144: frontage x depth well above the deed area usually means a typo. Plots are not rectangles, so only flag 1.5x or more. */
export const siteLargerThanDeed = (frontage: unknown, depth: unknown, deedArea: unknown) => {
  const n = (v: unknown) => (v === null || v === undefined || v === "" ? NaN : Number(v));
  const f = n(frontage), d = n(depth), a = n(deedArea);
  return f > 0 && d > 0 && a > 0 && f * d > a * 1.5;
};

/** WP-0143: a phone number as people write it: digits with optional +, spaces, dashes or brackets, 6–15 digits. */
export const phoneValid = (s: string) => {
  const v = s.trim();
  if (!v) return true;
  const digits = v.replace(/\D/g, "").length;
  return /^\+?[0-9 ()-]+$/.test(v) && digits >= 6 && digits <= 15;
};

// --- buildings --------------------------------------------------------------------
export const BUILDING_TYPES = ["HOUSE", "SHOPHOUSE", "APARTMENT", "OFFICE", "WAREHOUSE", "FACTORY", "OUTBUILDING", "OTHER"] as const;
export const BUILDING_CONDITIONS = ["NEW", "GOOD", "FAIR", "POOR", "DERELICT"] as const;
export const BUILDING_NUMBERS = ["construction_year", "renovation_year", "floor_count", "gross_floor_area_sqm", "usable_area_sqm",
  "footprint_area_sqm", "completion_percent"] as const;
export type BuildingKey = "building_type" | "name" | "condition" | (typeof BUILDING_NUMBERS)[number];
export type BuildingDraft = Record<BuildingKey, string>;

export const emptyBuilding = (): BuildingDraft => ({ building_type: "HOUSE", name: "", condition: "",
  ...Object.fromEntries(BUILDING_NUMBERS.map((k) => [k, ""])) } as BuildingDraft);
export const buildingDraft = (b: Building): BuildingDraft => Object.fromEntries(
  (["building_type", "name", "condition", ...BUILDING_NUMBERS] as BuildingKey[])
    .map((k) => [k, b[k] === null || b[k] === undefined ? "" : String(b[k])])) as BuildingDraft;
export const buildingPayload = (d: BuildingDraft) => Object.fromEntries(Object.entries(d).map(([k, v]) =>
  [k, v.trim() === "" ? null : (BUILDING_NUMBERS as readonly string[]).includes(k) ? Number(v) : v.trim()])) as BuildingIn;

/**
 * WP-0128: valuation answers the owner already gave as site facts, so they are not asked twice. Only exact
 * matches: road access is the same scale, utilities need both electricity and water known (the engine's
 * UTILITIES criterion is grid electricity + piped water). Anything unknown stays unanswered.
 */
/** WP-0151: what an asset record still needs, in the order the owner works through it. */
export type ChecklistItem = { key: "deed" | "deedPhoto" | "place" | "siteFacts" | "valuation"; done: boolean;
  /** The valuation step only: the latest result, so a case waiting for a valuer reads differently from none. */
  state?: "NONE" | "ISSUED" | "REVIEW_REQUIRED" | "DECLINED" };

export function assetChecklist(asset: { title: unknown } & Pick<AssetSummary, "point" | "site_facts">, deedFiles: number,
  valuations: Pick<EvaluationSummary, "outcome">[]): ChecklistItem[] {
  // Site facts count as done once they answer what the valuation asks (road access and utilities).
  const facts = Object.keys(criteriaFromSiteFacts(asset.site_facts)).length === 6;   // WP-0154: all six valuation answers
  const latest = valuations[0]?.outcome as ChecklistItem["state"] | undefined;   // the API lists newest first
  return [
    { key: "deed", done: !!asset.title },
    { key: "deedPhoto", done: !!asset.title && deedFiles > 0 },
    { key: "place", done: !!asset.point },
    { key: "siteFacts", done: facts },
    { key: "valuation", done: latest === "ISSUED" || latest === "REVIEW_REQUIRED", state: latest ?? "NONE" },
  ];
}
/** WP-0167: the same checklist from a property in a list, which carries what it reads. */
export const summaryChecklist = (a: AssetSummary) =>
  assetChecklist({ ...a, title: a.ltd_display }, a.deed_files, a.latest_valuation ? [{ outcome: a.latest_valuation }] : []);

/** WP-0154: the other valuation answers kept as site facts, each with the valuation question's code and levels. */
export const SITE_ANSWERS = {
  corner_plot: { code: "CORNER_PLOT", levels: ["YES", "NO"] },
  land_level: { code: "LAND_LEVEL", levels: ["ABOVE_ROAD", "LEVEL_WITH_ROAD", "BELOW_ROAD_UP_TO_1M", "BELOW_ROAD_OVER_1M"] },
  flood_exposure: { code: "FLOOD_EXPOSURE", levels: ["NONE_KNOWN", "OCCASIONAL", "FREQUENT"] },
  plot_shape: { code: "PLOT_SHAPE", levels: ["REGULAR", "IRREGULAR"] },
} as const;

export function criteriaFromSiteFacts(f: SiteFacts | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!f) return out;
  if (f.road_access) out.ROAD_ACCESS = f.road_access;
  for (const [k, { code }] of Object.entries(SITE_ANSWERS)) { const v = f[k as keyof typeof SITE_ANSWERS]; if (v) out[code] = v; }
  const power = f.utility_electricity, water = f.utility_water;
  if (power && water) out.UTILITIES = power === "YES" && water === "YES" ? "FULL" : power === "NO" && water === "NO" ? "NONE" : "PARTIAL";
  return out;
}
