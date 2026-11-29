"use client";

import type { Building } from "@proptech/api-client";
import type { Lang, MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { Field, inputClass, Notice } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";

const TYPES = ["HOUSE", "SHOPHOUSE", "APARTMENT", "OFFICE", "WAREHOUSE", "FACTORY", "OUTBUILDING", "OTHER"] as const;
const CONDITIONS = ["NEW", "GOOD", "FAIR", "POOR", "DERELICT"] as const;
const NUMBERS = ["construction_year", "renovation_year", "floor_count", "gross_floor_area_sqm", "usable_area_sqm",
  "footprint_area_sqm", "completion_percent"] as const;
type Key = "building_type" | "name" | "condition" | (typeof NUMBERS)[number];
type Draft = Record<Key, string>;

const empty = (): Draft => ({ building_type: "HOUSE", name: "", condition: "",
  ...Object.fromEntries(NUMBERS.map((k) => [k, ""])) } as Draft);
const toDraft = (b: Building): Draft => Object.fromEntries(
  (["building_type", "name", "condition", ...NUMBERS] as Key[]).map((k) => [k, b[k] === null || b[k] === undefined ? "" : String(b[k])])) as Draft;
// Empty is unknown and goes as null, never as 0.
const toPayload = (d: Draft) => Object.fromEntries(Object.entries(d).map(([k, v]) =>
  [k, v.trim() === "" ? null : (NUMBERS as readonly string[]).includes(k) ? Number(v) : v.trim()]));

/** WP-0062 slice 5: the asset's buildings; any number, unknown values left empty, removal keeps history. */
export function BuildingsPanel({ assetId, lang, m, readOnly }: {
  assetId: string; lang: Lang; m: (k: MessageKey) => string; readOnly?: boolean }) {
  const [list, setList] = useState<Building[] | null>(null);
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const [editing, setEditing] = useState<Building | "new" | null>(null);
  const [removing, setRemoving] = useState<Building | null>(null);
  const [draft, setDraft] = useState<Draft>(empty);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<MessageKey | null>(null);

  const load = useCallback(async () => {
    const r = await bff<Building[]>(`assets/${assetId}/buildings`);
    setFailed(r.ok ? null : errorKey(r.status, r.data));
    if (r.ok) setList(r.data);
  }, [assetId]);
  useEffect(() => { void load(); }, [load]);

  const close = () => { setEditing(null); setRemoving(null); setError(null); setReason(""); };
  // A conflict means the list is stale: reload it and close the form, so the next try uses the latest version.
  const failed409 = async (key: MessageKey) => {
    if (key === "errVersionConflict") { close(); setNotice(key); await load(); } else setError(key);
  };
  const save = async () => {
    setBusy(true); setError(null);
    const r = editing === "new"
      ? await bff<Building>(`assets/${assetId}/buildings`, { method: "POST", body: toPayload(draft) })
      : await bff<Building>(`assets/${assetId}/buildings/${editing!.id}`, { method: "PUT",
        headers: { "If-Match": `"${editing!.record_version}"` }, body: toPayload(draft) });
    setBusy(false);
    setNotice(null);
    if (r.ok) { close(); await load(); } else await failed409(errorKey(r.status, r.data));
  };
  const remove = async () => {
    setBusy(true); setError(null);
    const r = await bff<Building>(`assets/${assetId}/buildings/${removing!.id}/remove`, { method: "POST",
      headers: { "If-Match": `"${removing!.record_version}"` }, body: { reason: reason.trim() } });
    setBusy(false);
    setNotice(null);
    if (r.ok) { close(); await load(); } else await failed409(errorKey(r.status, r.data));
  };

  const fmt = (v: unknown) => v === null || v === undefined ? m("notKnown") : Number(v).toLocaleString();
  const set = (k: Key, v: string) => setDraft((d) => ({ ...d, [k]: v }));
  const label = (k: Key) => m(`bld_${k}` as MessageKey);

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4" aria-labelledby="buildings-h"
      data-testid="buildings">
      <div className="flex items-center justify-between">
        <h2 id="buildings-h" className="font-semibold">{m("buildingsTitle")}</h2>
        {!readOnly && !editing && !removing && (
          <button type="button" data-testid="add-building" className="text-sm underline"
            onClick={() => { setDraft(empty()); setEditing("new"); }}>{m("addBuilding")}</button>
        )}
      </div>
      {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="buildings-load-error" />}
      {notice && <Notice kind="error" testId="buildings-notice">{m(notice)}</Notice>}
      {list?.length === 0 && !editing && <p className="text-sm text-[var(--pt-muted)]" data-testid="no-buildings">{m("noBuildings")}</p>}

      {!editing && (
        <ul className="flex flex-col divide-y divide-[var(--pt-line)] text-sm">
          {list?.map((b) => (
            <li key={b.id} className="flex flex-wrap items-start justify-between gap-2 py-2" data-testid="building">
              <div>
                <p className="font-medium">{m(`btype_${b.building_type}` as MessageKey)}{b.name ? ` · ${b.name}` : ""}</p>
                <p className="text-[var(--pt-muted)]">
                  {label("floor_count")}: {fmt(b.floor_count)} · {label("gross_floor_area_sqm")}: {fmt(b.gross_floor_area_sqm)} ·{" "}
                  {label("construction_year")}: {b.construction_year ?? m("notKnown")} ·{" "}
                  {label("condition")}: {b.condition ? m(`bcond_${b.condition}` as MessageKey) : m("notKnown")}
                </p>
              </div>
              {!readOnly && !removing && (
                <div className="flex gap-3">
                  <button type="button" className="underline" onClick={() => { setDraft(toDraft(b)); setEditing(b); }}>{m("edit")}</button>
                  <button type="button" className="underline" onClick={() => setRemoving(b)}>{m("removeBuilding")}</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {removing && (
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void remove(); }}>
          <Field id="building-remove-reason" label={`${m("removeBuildingReason")} *`}>
            <textarea id="building-remove-reason" className={inputClass} rows={2} maxLength={500} value={reason}
              onChange={(e) => setReason(e.target.value)} />
          </Field>
          {error && <Notice kind="error" testId="buildings-error">{m(error)}</Notice>}
          <div className="flex gap-2">
            <button type="submit" data-testid="confirm-remove-building" disabled={busy || !reason.trim()}
              className="rounded-md bg-[var(--pt-brand)] px-4 py-2 font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40">{m("removeBuilding")}</button>
            <button type="button" className="rounded-md border border-[var(--pt-line)] px-4 py-2" onClick={close}>{m("cancel")}</button>
          </div>
        </form>
      )}

      {editing && (
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <p className="text-xs text-[var(--pt-muted)]">{m("buildingsHint")}</p>
          <div className="grid gap-3 md:grid-cols-3">
            <Field id="bld-type" label={`${label("building_type")} *`}>
              <select id="bld-type" className={inputClass} value={draft.building_type} onChange={(e) => set("building_type", e.target.value)}>
                {TYPES.map((t) => <option key={t} value={t}>{m(`btype_${t}` as MessageKey)}</option>)}
              </select>
            </Field>
            <Field id="bld-name" label={label("name")}>
              <input id="bld-name" className={inputClass} maxLength={120} value={draft.name} onChange={(e) => set("name", e.target.value)} />
            </Field>
            <Field id="bld-condition" label={label("condition")}>
              <select id="bld-condition" className={inputClass} value={draft.condition} onChange={(e) => set("condition", e.target.value)}>
                <option value="">{m("notKnown")}</option>
                {CONDITIONS.map((c) => <option key={c} value={c}>{m(`bcond_${c}` as MessageKey)}</option>)}
              </select>
            </Field>
            {NUMBERS.map((k) => (
              <Field key={k} id={`bld-${k}`} label={label(k)}>
                <input id={`bld-${k}`} className={inputClass} type="number" inputMode="decimal" min="0"
                  step={k.endsWith("_sqm") || k === "completion_percent" ? "0.01" : "1"}
                  value={draft[k]} onChange={(e) => set(k, e.target.value)} />
              </Field>
            ))}
          </div>
          {error && <Notice kind="error" testId="buildings-error">{m(error)}</Notice>}
          <div className="flex gap-2">
            <button type="submit" data-testid="save-building" disabled={busy}
              className="rounded-md bg-[var(--pt-brand)] px-4 py-2 font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40">{m("save")}</button>
            <button type="button" className="rounded-md border border-[var(--pt-line)] px-4 py-2" onClick={close}>{m("cancel")}</button>
          </div>
        </form>
      )}
    </section>
  );
}
