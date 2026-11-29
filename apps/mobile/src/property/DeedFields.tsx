import { ACQUISITION_METHODS, RIGHT_TYPES, type DeedDraft, type PersonDraft } from "@proptech/api-client";
import { t, type Lang, type MessageKey } from "@proptech/i18n";
import { Picker } from "@react-native-picker/picker";
import { useState, type ReactNode } from "react";
import { Pressable, View, type KeyboardTypeOptions } from "react-native";
import { Text } from "../BrandText";

import { Button, Check, Choice, DateField, Field, styles } from "../ui";

/** One deed section; the optional ones start folded so the phone form stays short. */
function Section({ title, testID, folded = false, children }: { title: string; testID: string; folded?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(!folded);
  return (
    <View testID={testID} style={styles.card}>
      <Pressable testID={`${testID}-toggle`} accessibilityRole="button" accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)} style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
        <Text style={[styles.h2, { flex: 1 }]}>{title}</Text>
        <Text style={styles.h2}>{open ? "−" : "+"}</Text>
      </Pressable>
      {open && children}
    </View>
  );
}

/** Lao land title deed Sections 01–08 (same draft and payload rules as the web form). */
export function DeedFields({ value, onChange, lang, suggested = {} }: {
  value: DeedDraft; onChange: (d: DeedDraft) => void; lang: Lang;
  /** Fields filled from the deed scan (WP-0051), keyed like the draft ("people.0" for names). */
  suggested?: Record<string, "HIGH" | "LOW">;
}) {
  const m = (k: MessageKey) => t(lang, k);
  const ocrNote = (key: string) => suggested[key] === "LOW" ? m("ocrLowConfidence") : suggested[key] ? m("ocrSuggested") : null;
  const note = (key: string) => { const n = ocrNote(key); return n ? <Text testID={`ocr-${key}`} style={styles.small}>{n}</Text> : null; };
  const text = (k: keyof DeedDraft, label: MessageKey, extra: { required?: boolean; hint?: string; keyboard?: KeyboardTypeOptions; date?: boolean } = {}) => (
    <>{extra.date ? (
      <DateField testID={`deed-${k}`} label={`${m(label)}${extra.required ? " *" : ""}`} value={value[k] as string}
        invalidText={m("dateInvalid")} onChange={(iso) => onChange({ ...value, [k]: iso })} />
    ) : (
      <Field testID={`deed-${k}`} label={`${m(label)}${extra.required ? " *" : ""}`} value={value[k] as string}
        onChangeText={(v) => onChange({ ...value, [k]: v })} keyboardType={extra.keyboard} placeholder={extra.hint} />
    )}{note(k)}</>
  );
  const setPerson = (i: number, patch: Partial<PersonDraft>) =>
    onChange({ ...value, people: value.people.map((p, j) => (j === i ? { ...p, ...patch } :
      patch.is_registrant ? { ...p, is_registrant: false } : p)) });

  return (
    <View style={{ gap: 12 }}>
      <Section title={m("sec01")} testID="sec01">
        {text("ltd_number", "ltdNumber", { required: true, hint: m("ltdHint"), keyboard: "number-pad" })}
        {text("barcode", "barcode")}
        {text("cadastral_ref", "cadastralRef")}
      </Section>
      <Section title={m("sec02")} testID="sec02" folded>
        {text("issue_number", "issueNumber")}
        {text("issue_revision", "issueRevision", { keyboard: "number-pad" })}
        {text("issue_date", "issueDate", { date: true })}
        {text("issue_place_lo", "issuePlace")}
        {text("authority_name_lo", "authorityName")}
        {text("department_name_lo", "departmentName")}
        {text("office_name_lo", "officeName")}
      </Section>
      {value.people.map((p, i) => (
        <Section key={i} title={i === 0 ? m("sec03") : `${m("sec04")} (${i})`} testID={`person-${i}`}>
          {i > 0 && (
            <Choice testID={`p${i}-role`} label={m("personRole")} value={p.role}
              onChange={(r) => setPerson(i, { role: r, ...(r === "SPOUSE" ? { share_pct: "" } : {}) })}
              options={[{ value: "SPOUSE" as const, label: m("tprole_SPOUSE") }, { value: "CO_OWNER" as const, label: m("tprole_CO_OWNER") }]} />
          )}
          <Field testID={`p${i}-name`} label={`${m("nameAsPrinted")}${i === 0 ? " *" : ""}`} value={p.name_lo}
            onChangeText={(v) => setPerson(i, { name_lo: v })} />
          {note(`people.${i}`)}
          <Field testID={`p${i}-en`} label={m("nameEnOptional")} value={p.name_en} onChangeText={(v) => setPerson(i, { name_en: v })} />
          {p.role !== "SPOUSE" && (
            <Field testID={`p${i}-share`} label={m("sharePct")} placeholder={m("shareHint")} value={p.share_pct}
              keyboardType="decimal-pad" onChangeText={(v) => setPerson(i, { share_pct: v })} />
          )}
          <Check testID={`p${i}-me`} label={m("thisIsMe")} checked={p.is_registrant} onChange={(v) => setPerson(i, { is_registrant: v })} />
          {i > 0 && (
            <Button testID={`p${i}-remove`} kind="secondary" title={m("remove")}
              onPress={() => onChange({ ...value, people: value.people.filter((_, j) => j !== i) })} />
          )}
        </Section>
      ))}
      <Button testID="add-person" kind="secondary" title={m("addPerson")} disabled={value.people.length > 10}
        onPress={() => onChange({ ...value, people: [...value.people, { role: "SPOUSE", name_lo: "", name_en: "", share_pct: "", is_registrant: false }] })} />
      <Section title={m("sec05")} testID="sec05">
        <View style={{ gap: 4 }}>
          <Text style={styles.label}>{`${m("rightType")} *`}</Text>
          <View style={styles.input}>
            <Picker testID="deed-right" accessibilityLabel={m("rightType")} selectedValue={value.right_type}
              onValueChange={(v) => onChange({ ...value, right_type: String(v) })}>
              {RIGHT_TYPES.map((r) => <Picker.Item key={r} value={r} label={m(`right_${r}` as MessageKey)} />)}
            </Picker>
          </View>
        </View>
        <View style={{ gap: 4 }}>
          <Text style={styles.label}>{m("acquisitionMethod")}</Text>
          <View style={styles.input}>
            <Picker testID="deed-acq" accessibilityLabel={m("acquisitionMethod")} selectedValue={value.acquisition_method}
              onValueChange={(v) => onChange({ ...value, acquisition_method: String(v) })}>
              <Picker.Item value="" label="—" />
              {ACQUISITION_METHODS.map((a) => <Picker.Item key={a} value={a} label={m(`acq_${a}` as MessageKey)} />)}
            </Picker>
          </View>
        </View>
        {text("acquired_on", "acquiredOn", { date: true })}
        {text("term_end", "termEnd", { date: true, required: value.right_type === "LEASEHOLD" })}
      </Section>
      <Section title={m("sec06")} testID="sec06">
        {text("registration_book_no", "bookNo")}
        {text("sheet_no", "sheetNo")}
        {text("land_map_no", "mapNo")}
        {text("plot_no", "plotNo")}
        {text("land_type_printed_lo", "landTypePrinted")}
        {text("deed_area_sqm", "deedArea", { required: true, keyboard: "decimal-pad" })}
      </Section>
      <Section title={m("sec07")} testID="sec07" folded>
        {text("survey_area_sqm", "surveyArea", { keyboard: "decimal-pad" })}
        {text("map_scale_denominator", "mapScale", { keyboard: "number-pad" })}
        {text("boundary_description_lo", "boundaries")}
      </Section>
      <Section title={m("sec08")} testID="sec08" folded>
        {text("certification_date", "certificationDate", { date: true })}
        {text("certifying_officer_name_lo", "certifyingOfficer")}
      </Section>
    </View>
  );
}
