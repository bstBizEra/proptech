"use client";

import type { AssetDetail } from "@proptech/api-client";
import type { MessageKey } from "@proptech/i18n";
import { useState } from "react";

import { bff, errorKey } from "@/components/bff";
import { Field, inputClass, Notice } from "@/components/Field";

const ROAD = ["PAVED_MAIN_ROAD", "PAVED_SECONDARY", "UNPAVED", "FOOTPATH_ONLY", "NO_LEGAL_ACCESS"] as const;
const LAND_USE = ["RESIDENTIAL", "COMMERCIAL", "MIXED_USE", "AGRICULTURAL", "INDUSTRIAL", "VACANT"] as const;
const UTILITIES = ["utility_electricity", "utility_water", "utility_drainage", "utility_internet"] as const;
const METRES = ["frontage_m", "depth_m", "road_width_m"] as const;

type Facts = AssetDetail["site_facts"];
type Draft = Record<keyof Facts, string>;

const toDraft = (f: Facts): Draft =>
  Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v === null || v === undefined ? "" : String(v)])) as Draft;
// Empty means unknown: it is sent as null, never as 0 or "NO".
const toPayload = (d: Draft) =>
  Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v === "" ? null
    : (METRES as readonly string[]).includes(k) ? Number(v) : v]));
const metresValid = (d: Draft) => METRES.every((k) => d[k] === "" || (Number(d[k]) > 0 && Number.isFinite(Number(d[k]))));

/** WP-0062 slice 4: the owner's record of the plot; empty means not known. */
export function SiteFactsPanel({ asset, onSaved, onReload, m, readOnly }: {
  asset: AssetDetail; onSaved: (a: AssetDetail) => void; onReload: () => void; m: (k: MessageKey) => string; readOnly?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => toDraft(asset.site_facts));
  const [error, setError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const f = asset.site_facts;
  const set = (k: keyof Facts, v: string) => setDraft((d) => ({ ...d, [k]: v }));

  const save = async () => {
    setBusy(true); setError(null);
    const r = await bff<AssetDetail>(`assets/${asset.id}/site-facts`, { method: "PUT",
      headers: { "If-Match": `"${asset.record_version}"` }, body: toPayload(draft) });
    setBusy(false);
    if (r.ok) { onSaved(r.data); setEditing(false); } else setError(errorKey(r.status, r.data));
  };

  const show = (v: unknown, label?: (x: string) => string) =>
    v === null || v === undefined ? <span className="text-[var(--pt-muted)]">{m("notKnown")}</span> : label ? label(String(v)) : String(v);
  const metres = (v: unknown) => show(v, (x) => `${Number(x).toLocaleString()} m`);
  const select = (k: keyof Facts, label: string, options: readonly string[], text: (o: string) => string) => (
    <Field id={`sf-${k}`} label={label}>
      <select id={`sf-${k}`} className={inputClass} value={draft[k]} onChange={(e) => set(k, e.target.value)}>
        <option value="">{m("notKnown")}</option>
        {options.map((o) => <option key={o} value={o}>{text(o)}</option>)}
      </select>
    </Field>
  );

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4" aria-labelledby="site-facts-h"
      data-testid="site-facts">
      <div className="flex items-center justify-between">
        <h2 id="site-facts-h" className="font-semibold">{m("siteFactsTitle")}</h2>
        {!editing && !readOnly && <button type="button" data-testid="edit-site-facts" className="text-sm underline"
          onClick={() => { setDraft(toDraft(asset.site_facts)); setEditing(true); }}>{m("edit")}</button>}
      </div>
      <p className="text-xs text-[var(--pt-muted)]">{m("siteFactsHint")}</p>
      {editing ? (
        <>
          <div className="grid gap-3 md:grid-cols-3">
            {METRES.map((k) => (
              <Field key={k} id={`sf-${k}`} label={m(`sf_${k}` as MessageKey)}>
                <input id={`sf-${k}`} className={inputClass} type="number" inputMode="decimal" min="0" step="0.01"
                  value={draft[k]} onChange={(e) => set(k, e.target.value)} />
              </Field>
            ))}
            {select("road_access", m("crit_ROAD_ACCESS"), ROAD, (o) => m(`lvl_ROAD_ACCESS_${o}` as MessageKey))}
            {select("land_use", m("sf_land_use"), LAND_USE, (o) => m(`landuse_${o}` as MessageKey))}
          </div>
          <fieldset className="grid gap-3 md:grid-cols-4">
            <legend className="mb-1 text-sm font-medium">{m("sfUtilities")}</legend>
            {UTILITIES.map((k) => <div key={k}>{select(k, m(`sf_${k}` as MessageKey), ["YES", "NO"], (o) => m(o === "YES" ? "sfYes" : "sfNo"))}</div>)}
          </fieldset>
          {error && <Notice kind="error" testId="site-facts-error">{m(error)}</Notice>}
          {error === "errVersionConflict" && (
            <button type="button" className="self-start text-sm underline"
              onClick={() => { setEditing(false); setError(null); onReload(); }}>{m("loadLatest")}</button>
          )}
          <div className="flex gap-2">
            <button type="button" data-testid="save-site-facts" disabled={busy || !metresValid(draft)} onClick={() => void save()}
              className="rounded-md bg-[var(--pt-brand)] px-4 py-2 font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40">{m("save")}</button>
            <button type="button" className="rounded-md border border-[var(--pt-line)] px-4 py-2" onClick={() => setEditing(false)}>{m("cancel")}</button>
          </div>
        </>
      ) : (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm" data-testid="site-facts-view">
          <dt className="font-medium">{m("sf_frontage_m")}</dt><dd data-testid="sf-frontage">{metres(f.frontage_m)}</dd>
          <dt className="font-medium">{m("sf_depth_m")}</dt><dd>{metres(f.depth_m)}</dd>
          <dt className="font-medium">{m("crit_ROAD_ACCESS")}</dt><dd>{show(f.road_access, (x) => m(`lvl_ROAD_ACCESS_${x}` as MessageKey))}</dd>
          <dt className="font-medium">{m("sf_road_width_m")}</dt><dd>{metres(f.road_width_m)}</dd>
          {UTILITIES.map((k) => (
            <div key={k} className="contents">
              <dt className="font-medium">{m(`sf_${k}` as MessageKey)}</dt>
              <dd data-testid={`sf-${k}`}>{show(f[k], (x) => m(x === "YES" ? "sfYes" : "sfNo"))}</dd>
            </div>
          ))}
          <dt className="font-medium">{m("sf_land_use")}</dt><dd data-testid="sf-land-use">{show(f.land_use, (x) => m(`landuse_${x}` as MessageKey))}</dd>
        </dl>
      )}
    </section>
  );
}
