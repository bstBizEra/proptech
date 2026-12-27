/**
 * Lao land title deed capture (Sections 01–08), shared by web and mobile: the draft edited
 * as strings, and the one conversion to the API payload (blanks become null — never zero or a guess).
 */
import type { Title, TitleIn } from "./client";

export const ASSET_ROLES = ["OWNER", "CO_OWNER", "SPOUSE", "AUTHORIZED_REPRESENTATIVE", "BENEFICIAL_OWNER", "BORROWER",
  "VALUATION_REQUESTER", "PROPERTY_MANAGER"] as const;
export const ASSET_TYPES = ["LAND", "LAND_AND_BUILDING", "CONDO"] as const;
/** The nine field-verification domains of a deed (FR-TTL-07), in reading order. */
export const DEED_DOMAINS = ["TITLE_IDENTITY", "LOCATION", "ISSUE_AUTHORITY", "TITLEHOLDER", "SPOUSE_CO_OWNERS", "RIGHTS",
  "PARCEL_REGISTRY", "SURVEY", "CERTIFICATION"] as const;
/** A deed number is 15 digits; people type it with spaces, dashes, dots or slashes. */
export const ltdDigits = (v: string) => v.replace(/[\s\-./]/g, "");

export const RIGHT_TYPES = ["SOLE", "JOINT", "CO_OWNERSHIP", "HOUSEHOLD", "COMPANY", "STATE", "COLLECTIVE", "CUSTOMARY",
  "LEASEHOLD", "OTHER"] as const;
export const ACQUISITION_METHODS = ["PURCHASE", "INHERITANCE", "GIFT", "STATE_ALLOCATION", "LAND_CONVERSION", "EXCHANGE",
  "COURT_DECISION", "MARRIAGE_PROPERTY", "CUSTOMARY_RECOGNITION", "OTHER"] as const;

export interface PersonDraft { role: "TITLEHOLDER" | "CO_OWNER" | "SPOUSE"; name_lo: string; name_en: string; share_pct: string; is_registrant: boolean }

/** Everything as strings while editing; `toPayload` turns blanks into null (never into zero or a guess). */
export interface DeedDraft {
  ltd_number: string; barcode: string; cadastral_ref: string;
  issue_number: string; issue_revision: string; issue_date: string; issue_place_lo: string;
  authority_name_lo: string; department_name_lo: string; office_name_lo: string;
  people: PersonDraft[];
  right_type: string; acquisition_method: string; acquired_on: string; term_end: string;
  registration_book_no: string; sheet_no: string; land_map_no: string; plot_no: string; land_type_printed_lo: string;
  deed_area_sqm: string; survey_area_sqm: string; map_scale_denominator: string; boundary_description_lo: string;
  certification_date: string; certifying_officer_name_lo: string;
}

export const emptyDeed = (): DeedDraft => ({
  ltd_number: "", barcode: "", cadastral_ref: "", issue_number: "", issue_revision: "", issue_date: "", issue_place_lo: "",
  authority_name_lo: "", department_name_lo: "", office_name_lo: "",
  people: [{ role: "TITLEHOLDER", name_lo: "", name_en: "", share_pct: "", is_registrant: true }],
  right_type: "SOLE", acquisition_method: "", acquired_on: "", term_end: "",
  registration_book_no: "", sheet_no: "", land_map_no: "", plot_no: "", land_type_printed_lo: "",
  deed_area_sqm: "", survey_area_sqm: "", map_scale_denominator: "", boundary_description_lo: "",
  certification_date: "", certifying_officer_name_lo: "",
});

const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));

export function fromTitle(ti: Title): DeedDraft {
  const d = emptyDeed();
  for (const k of Object.keys(d) as (keyof DeedDraft)[]) {
    if (k !== "people") (d as unknown as Record<string, string>)[k] = s((ti as unknown as Record<string, unknown>)[k]);
  }
  d.ltd_number = ti.ltd_display;
  d.people = ti.parties.map((p) => ({ role: p.role as PersonDraft["role"], name_lo: p.name_lo, name_en: s(p.name_en),
    share_pct: s(p.share_pct), is_registrant: p.is_registrant }));
  return d;
}

export function toPayload(d: DeedDraft): TitleIn {
  const opt = (v: string) => (v.trim() === "" ? null : v.trim());
  const num = (v: string) => (v.trim() === "" ? null : Number(v));
  const [holder, ...rest] = d.people;
  const person = (p: PersonDraft) => ({ name_lo: p.name_lo.trim(), name_en: opt(p.name_en), share_pct: opt(p.share_pct),
    is_registrant: p.is_registrant });
  return {
    ltd_number: d.ltd_number, barcode: opt(d.barcode), cadastral_ref: opt(d.cadastral_ref),
    issue_number: opt(d.issue_number), issue_revision: num(d.issue_revision), issue_date: opt(d.issue_date),
    issue_place_lo: opt(d.issue_place_lo), authority_name_lo: opt(d.authority_name_lo),
    department_name_lo: opt(d.department_name_lo), office_name_lo: opt(d.office_name_lo),
    titleholder: person(holder!),
    others: rest.map((p) => ({ ...person(p), role: p.role as "CO_OWNER" | "SPOUSE", share_pct: p.role === "SPOUSE" ? null : opt(p.share_pct) })),
    right_type: d.right_type as TitleIn["right_type"], acquisition_method: (opt(d.acquisition_method) as TitleIn["acquisition_method"]) ?? null,
    acquired_on: opt(d.acquired_on), term_end: opt(d.term_end),
    registration_book_no: opt(d.registration_book_no), sheet_no: opt(d.sheet_no), land_map_no: opt(d.land_map_no),
    plot_no: opt(d.plot_no), land_type_printed_lo: opt(d.land_type_printed_lo), deed_area_sqm: d.deed_area_sqm.trim(),
    survey_area_sqm: opt(d.survey_area_sqm), map_scale_denominator: num(d.map_scale_denominator),
    boundary_description_lo: opt(d.boundary_description_lo), certification_date: opt(d.certification_date),
    certifying_officer_name_lo: opt(d.certifying_officer_name_lo),
  } as unknown as TitleIn;
}

/** WP-0143: what still keeps the deed from being sent, as catalog keys, so the form can say so. */
export type DeedGap = "needLtd" | "needHolderName" | "needArea" | "needTermEnd";
export function deedMissing(d: DeedDraft): DeedGap[] {
  const gaps: DeedGap[] = [];
  if (ltdDigits(d.ltd_number).length !== 15) gaps.push("needLtd");
  if (!d.people[0]?.name_lo.trim()) gaps.push("needHolderName");
  if (!(Number(d.deed_area_sqm) > 0)) gaps.push("needArea");
  if (d.right_type === "LEASEHOLD" && !d.term_end) gaps.push("needTermEnd");
  return gaps;
}

/** Ready to submit: the fields the API requires, in a shape it accepts. */
export const deedReady = (d: DeedDraft) => deedMissing(d).length === 0;


/**
 * Deed OCR suggestions (WP-0051) applied to the draft. Only empty fields are filled, so nothing the
 * person typed is overwritten; names go into empty person rows (the first name as the titleholder, the
 * others as co-owners). Returns the new draft and the keys that were filled, for the form to mark.
 * OCR never decides on its own: the person still checks every field before saving.
 */
export function applyDeedSuggestions(
  draft: DeedDraft,
  ocr: { fields: Record<string, { value: string }>; people: string[] },
): { draft: DeedDraft; filled: string[] } {
  const next: DeedDraft = { ...draft, people: draft.people.map((p) => ({ ...p })) };
  const filled: string[] = [];
  for (const [key, { value }] of Object.entries(ocr.fields)) {
    if (key === "people" || !(key in next) || !value) continue;
    const k = key as Exclude<keyof DeedDraft, "people">;
    if ((next[k] as string).trim() === "") { (next[k] as string) = value; filled.push(key); }
  }
  ocr.people.forEach((name, i) => {
    const row = next.people[i];
    if (row) {
      if (row.name_lo.trim() === "") { row.name_lo = name; filled.push(`people.${i}`); }
    } else if (next.people.length < 11) {
      next.people.push({ role: "CO_OWNER", name_lo: name, name_en: "", share_pct: "", is_registrant: false });
      filled.push(`people.${i}`);
    }
  });
  return { draft: next, filled };
}
