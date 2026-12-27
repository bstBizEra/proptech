"use client";

import { ACQUISITION_METHODS, RIGHT_TYPES, type DeedDraft, type PersonDraft } from "@proptech/api-client";
import { t, type Lang, type MessageKey } from "@proptech/i18n";
import type { ReactNode } from "react";

import { DateInput } from "@/components/DateInput";
import { Field, inputClass } from "@/components/Field";

export { deedReady, emptyDeed, fromTitle, toPayload, type DeedDraft } from "@proptech/api-client";

function Section({ title, children, testId }: { title: string; children: ReactNode; testId: string }) {
  return (
    <fieldset data-testid={testId} className="grid gap-3 rounded-md border border-[var(--pt-line)] p-3 md:grid-cols-2">
      <legend className="px-1 font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}

export function DeedForm({ value, onChange, lang, suggested = {} }: {
  value: DeedDraft; onChange: (d: DeedDraft) => void; lang: Lang;
  /** Fields filled from the deed scan (WP-0051), keyed like the draft ("people.0" for names); marked until edited. */
  suggested?: Record<string, "HIGH" | "LOW">;
}) {
  const m = (k: MessageKey) => t(lang, k);
  const ocrNote = (key: string) => suggested[key] === "LOW" ? m("ocrLowConfidence") : suggested[key] ? m("ocrSuggested") : undefined;
  const set = (k: keyof DeedDraft) => (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value });
  const text = (k: keyof DeedDraft, label: MessageKey, extra: { type?: string; hint?: string; required?: boolean; inputMode?: "numeric" | "decimal" } = {}) => (
    <Field id={`deed-${k}`} label={`${m(label)}${extra.required ? " *" : ""}`} hint={ocrNote(k) ?? extra.hint}>
      {extra.type === "date" ? (
        <DateInput id={`deed-${k}`} value={value[k] as string} required={extra.required} invalidText={m("dateInvalid")}
          futureText={k === "term_end" ? undefined : m("dateNotFuture")}
          onChange={(iso) => onChange({ ...value, [k]: iso })} />
      ) : (
        <input id={`deed-${k}`} className={inputClass} type={extra.type ?? "text"} inputMode={extra.inputMode}
          value={value[k] as string} onChange={set(k)} required={extra.required} />
      )}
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
          <Field id={`p${i}-name`} label={`${m("nameAsPrinted")}${i === 0 ? " *" : ""}`} hint={ocrNote(`people.${i}`)}>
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
