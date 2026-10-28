"use client";

import type { Title, TitleIn } from "@proptech/api-client";
import { t, type Lang, type MessageKey } from "@proptech/i18n";
import type { ReactNode } from "react";

import { Field, inputClass } from "./Field";

export const RIGHT_TYPES = ["SOLE", "JOINT", "CO_OWNERSHIP", "HOUSEHOLD", "COMPANY", "STATE", "COLLECTIVE", "CUSTOMARY",
  "LEASEHOLD", "OTHER"] as const;
export const ACQUISITION_METHODS = ["PURCHASE", "INHERITANCE", "GIFT", "STATE_ALLOCATION", "LAND_CONVERSION", "EXCHANGE",
  "COURT_DECISION", "MARRIAGE_PROPERTY", "CUSTOMARY_RECOGNITION", "OTHER"] as const;

interface PersonDraft { role: "TITLEHOLDER" | "CO_OWNER" | "SPOUSE"; name_lo: string; name_en: string; share_pct: string; is_registrant: boolean }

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

/** Ready to submit: the fields the API requires, in a shape it accepts. */
export const deedReady = (d: DeedDraft) =>
  d.ltd_number.replace(/[\s\-./]/g, "").length === 15 && !!d.people[0]?.name_lo.trim() && Number(d.deed_area_sqm) > 0
  && (d.right_type !== "LEASEHOLD" || !!d.term_end);

function Section({ title, children, testId }: { title: string; children: ReactNode; testId: string }) {
  return (
    <fieldset data-testid={testId} className="grid gap-3 rounded-md border border-[var(--pt-line)] p-3 md:grid-cols-2">
      <legend className="px-1 font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}

export function DeedForm({ value, onChange, lang }: { value: DeedDraft; onChange: (d: DeedDraft) => void; lang: Lang }) {
  const m = (k: MessageKey) => t(lang, k);
  const set = (k: keyof DeedDraft) => (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value });
  const text = (k: keyof DeedDraft, label: MessageKey, extra: { type?: string; hint?: string; required?: boolean; inputMode?: "numeric" | "decimal" } = {}) => (
    <Field id={`deed-${k}`} label={`${m(label)}${extra.required ? " *" : ""}`} hint={extra.hint}>
      <input id={`deed-${k}`} className={inputClass} type={extra.type ?? "text"} inputMode={extra.inputMode}
        value={value[k] as string} onChange={set(k)} required={extra.required} />
    </Field>
  );
  const setPerson = (i: number, patch: Partial<PersonDraft>) =>
    onChange({ ...value, people: value.people.map((p, j) => (j === i ? { ...p, ...patch } :
      patch.is_registrant ? { ...p, is_registrant: false } : p)) });

  return (
    <div className="flex flex-col gap-3">
      <Section title={m("sec01")} testId="sec01">
        {text("ltd_number", "ltdNumber", { hint: m("ltdHint"), required: true, inputMode: "numeric" })}
        {text("barcode", "barcode")}
        {text("cadastral_ref", "cadastralRef")}
      </Section>
      <Section title={m("sec02")} testId="sec02">
        {text("issue_number", "issueNumber")}
        {text("issue_revision", "issueRevision", { type: "number" })}
        {text("issue_date", "issueDate", { type: "date" })}
        {text("issue_place_lo", "issuePlace")}
        {text("authority_name_lo", "authorityName")}
        {text("department_name_lo", "departmentName")}
        {text("office_name_lo", "officeName")}
      </Section>
      {value.people.map((p, i) => (
        <Section key={i} title={i === 0 ? m("sec03") : `${m("sec04")} (${i})`} testId={`person-${i}`}>
          {i > 0 && (
            <Field id={`p${i}-role`} label={m("personRole")}>
              <select id={`p${i}-role`} className={inputClass} value={p.role}
                onChange={(e) => setPerson(i, { role: e.target.value as PersonDraft["role"], ...(e.target.value === "SPOUSE" ? { share_pct: "" } : {}) })}>
                <option value="SPOUSE">{m("tprole_SPOUSE")}</option>
                <option value="CO_OWNER">{m("tprole_CO_OWNER")}</option>
              </select>
            </Field>
          )}
          <Field id={`p${i}-name`} label={`${m("nameAsPrinted")}${i === 0 ? " *" : ""}`}>
            <input id={`p${i}-name`} className={inputClass} value={p.name_lo} onChange={(e) => setPerson(i, { name_lo: e.target.value })} />
          </Field>
          <Field id={`p${i}-en`} label={m("nameEnOptional")}>
            <input id={`p${i}-en`} className={inputClass} value={p.name_en} onChange={(e) => setPerson(i, { name_en: e.target.value })} />
          </Field>
          {p.role !== "SPOUSE" && (
            <Field id={`p${i}-share`} label={m("sharePct")} hint={m("shareHint")}>
              <input id={`p${i}-share`} className={inputClass} type="number" min="0" max="100" step="0.0001" inputMode="decimal"
                value={p.share_pct} onChange={(e) => setPerson(i, { share_pct: e.target.value })} />
            </Field>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={p.is_registrant} onChange={(e) => setPerson(i, { is_registrant: e.target.checked })} />
            {m("thisIsMe")}
          </label>
          {i > 0 && (
            <button type="button" className="self-end justify-self-start rounded-md border border-[var(--pt-line)] px-2 py-1 text-sm"
              onClick={() => onChange({ ...value, people: value.people.filter((_, j) => j !== i) })}>{m("remove")}</button>
          )}
        </Section>
      ))}
      <button type="button" className="self-start rounded-md border border-[var(--pt-brand)] px-3 py-1.5 text-[var(--pt-brand)]"
        disabled={value.people.length > 10}
        onClick={() => onChange({ ...value, people: [...value.people, { role: "SPOUSE", name_lo: "", name_en: "", share_pct: "", is_registrant: false }] })}>
        {m("addPerson")}
      </button>
      <Section title={m("sec05")} testId="sec05">
        <Field id="deed-right" label={`${m("rightType")} *`}>
          <select id="deed-right" className={inputClass} value={value.right_type} onChange={set("right_type")}>
            {RIGHT_TYPES.map((r) => <option key={r} value={r}>{m(`right_${r}` as MessageKey)}</option>)}
          </select>
        </Field>
        <Field id="deed-acq" label={m("acquisitionMethod")}>
          <select id="deed-acq" className={inputClass} value={value.acquisition_method} onChange={set("acquisition_method")}>
            <option value="">—</option>
            {ACQUISITION_METHODS.map((a) => <option key={a} value={a}>{m(`acq_${a}` as MessageKey)}</option>)}
          </select>
        </Field>
        {text("acquired_on", "acquiredOn", { type: "date" })}
        {text("term_end", "termEnd", { type: "date", required: value.right_type === "LEASEHOLD" })}
      </Section>
      <Section title={m("sec06")} testId="sec06">
        {text("registration_book_no", "bookNo")}
        {text("sheet_no", "sheetNo")}
        {text("land_map_no", "mapNo")}
        {text("plot_no", "plotNo")}
        {text("land_type_printed_lo", "landTypePrinted")}
        {text("deed_area_sqm", "deedArea", { type: "number", required: true, inputMode: "decimal" })}
      </Section>
      <Section title={m("sec07")} testId="sec07">
        {text("survey_area_sqm", "surveyArea", { type: "number", inputMode: "decimal" })}
        {text("map_scale_denominator", "mapScale", { type: "number", inputMode: "numeric" })}
        <Field id="deed-boundaries" label={m("boundaries")}>
          <textarea id="deed-boundaries" className={inputClass} rows={2} value={value.boundary_description_lo} onChange={set("boundary_description_lo")} />
        </Field>
      </Section>
      <Section title={m("sec08")} testId="sec08">
        {text("certification_date", "certificationDate", { type: "date" })}
        {text("certifying_officer_name_lo", "certifyingOfficer")}
      </Section>
    </div>
  );
}
