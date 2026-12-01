"use client";

import { formatDate } from "@proptech/api-client";
import type { ReferenceRevision, ReferenceUnitState, VillageSearchHit } from "@proptech/api-client";
import { displayName, t, type Lang, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useState } from "react";

import { DateInput } from "./DateInput";
import { bff, errorKey, type ErrorKey } from "./bff";
import { when } from "./DocumentsPanel";
import { Field, inputClass } from "./Field";
import { ConfirmAction } from "./ConfirmAction";
import { LoadFailed } from "./LoadFailed";

type Message = { kind: "error" | "ok"; key: MessageKey } | null;
type Unit = { id: string; name_lo?: string | null; name_en?: string | null; code?: string | null; verification_status?: string };
type Level = "provinces" | "districts" | "villages";
type VillageTab = "current" | "rejected" | "retired";
const TABS: VillageTab[] = ["current", "rejected", "retired"];
const tabOf = (v: ReferenceUnitState): VillageTab =>
  v.valid_to ? "retired" : v.verification_status === "REJECTED" ? "rejected" : "current";

const card = "rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4";
const primary = "rounded-md bg-[var(--pt-brand)] px-3 py-1.5 font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40";
const secondary = "rounded-md border border-[var(--pt-line)] px-3 py-1.5 disabled:opacity-40";

/**
 * Reference data (WP-0033, FR-AUD-02): administrators correct province, district and village names, add
 * and retire villages, and a different administrator verifies each change. The API and the database enforce
 * every rule (history, maker-checker, no deletion); this screen only shows them.
 */
export function AdminReferenceData({ lang, onMessage }: { lang: Lang; onMessage: (m: Message) => void }) {
  const m = (k: MessageKey) => t(lang, k);
  const [provinces, setProvinces] = useState<Unit[]>([]);
  const [province, setProvince] = useState("");
  const [districts, setDistricts] = useState<Unit[]>([]);
  const [district, setDistrict] = useState("");
  const [villages, setVillages] = useState<ReferenceUnitState[] | null>(null);
  const [tab, setTab] = useState<VillageTab>("current");
  const [open, setOpen] = useState<string | null>(null);
  const [nameLo, setNameLo] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [reason, setReason] = useState("");

  // A failed load is shown with Try again, never as an empty list (WP-0040).
  const [failed, setFailed] = useState<{ key: ErrorKey; retry: () => void } | null>(null);
  const loadProvinces = useCallback(async () => {
    const r = await bff<Unit[]>("reference/provinces");
    setFailed(r.ok ? null : { key: errorKey(r.status, r.data), retry: () => void loadProvinces() });
    if (r.ok) setProvinces(r.data);
  }, []);
  useEffect(() => { void loadProvinces(); }, [loadProvinces]);
  const loadDistricts = useCallback(async (p: string) => {
    const r = await bff<Unit[]>(`reference/provinces/${p}/districts`);
    setFailed(r.ok ? null : { key: errorKey(r.status, r.data), retry: () => void loadDistricts(p) });
    if (r.ok) setDistricts(r.data);
  }, []);
  const loadVillages = useCallback(async (d: string) => {
    // Administrators see every village, including the rejected and retired ones customers no longer see (WP-0035).
    const r = await bff<ReferenceUnitState[]>(`admin/reference/districts/${d}/villages`);
    setFailed(r.ok ? null : { key: errorKey(r.status, r.data), retry: () => void loadVillages(d) });
    if (r.ok) setVillages(r.data);
  }, []);
  useEffect(() => { setDistrict(""); setDistricts([]); if (province) void loadDistricts(province); }, [province, loadDistricts]);
  useEffect(() => { setVillages(null); setOpen(null); setTab("current"); if (district) void loadVillages(district); }, [district, loadVillages]);

  const changed = async () => {
    if (province) await loadDistricts(province);
    if (district) await loadVillages(district);
  };
  const addVillage = async () => {
    onMessage(null);
    const r = await bff<ReferenceUnitState>(`admin/reference/districts/${district}/villages`, {
      method: "POST", body: { name_lo: nameLo.trim(), name_en: nameEn.trim() || undefined, reason: reason.trim() } });
    onMessage(r.ok ? { kind: "ok", key: "saved" } : { kind: "error", key: errorKey(r.status, r.data) });
    if (r.ok) { setNameLo(""); setNameEn(""); setReason(""); setTab("current"); await loadVillages(district); setOpen(r.data.id); }
  };
  const label = (u: Unit) => displayName(u, lang).text;

  return (
    <section aria-labelledby="q-reference" className="flex flex-col gap-3" data-testid="reference-data">
      <h3 id="q-reference" className="text-lg font-semibold">{m("refTitle")}</h3>
      <p className="text-sm text-[var(--pt-muted)]">{m("refNote")}</p>
      <VillageSearch lang={lang} onMessage={onMessage} onChanged={changed} />
      <div className="flex flex-wrap gap-3">
        <Field id="ref-province" label={m("province")}>
          <select id="ref-province" className={inputClass} value={province} onChange={(e) => setProvince(e.target.value)}>
            <option value="">{m("choose")}</option>
            {provinces.map((p) => <option key={p.id} value={p.id}>{label(p)}</option>)}
          </select>
        </Field>
        <Field id="ref-district" label={m("district")}>
          <select id="ref-district" className={inputClass} value={district} disabled={!province}
            onChange={(e) => setDistrict(e.target.value)}>
            <option value="">{m("choose")}</option>
            {districts.map((d) => <option key={d.id} value={d.id}>{label(d)} · {m(`refStatus_${d.verification_status}` as MessageKey)}</option>)}
          </select>
        </Field>
      </div>

      {failed && <LoadFailed lang={lang} error={failed.key} onRetry={failed.retry} testId="ref-load-error" />}
      {province && <UnitPanel key={`p-${province}`} level="provinces" id={province} lang={lang} onMessage={onMessage} onChanged={changed} />}
      {district && <UnitPanel key={`d-${district}`} level="districts" id={district} lang={lang} onMessage={onMessage} onChanged={changed} />}

      {district && villages && (
        <div className="flex flex-col gap-3" data-testid="ref-villages">
          <h4 className="font-semibold">{m("refVillages")}</h4>
          <div role="tablist" aria-label={m("refVillages")} className="flex flex-wrap gap-2">
            {TABS.map((x) => (
              <button key={x} type="button" role="tab" aria-selected={tab === x} data-testid={`ref-tab-${x}`}
                className={tab === x ? primary : secondary} onClick={() => { setTab(x); setOpen(null); }}>
                {m(`refTab_${x}` as MessageKey)} ({villages.filter((v) => tabOf(v) === x).length})
              </button>
            ))}
          </div>
          {tab !== "current" && <p className="text-sm text-[var(--pt-muted)]">{m(`refTabNote_${tab}` as MessageKey)}</p>}
          {villages.filter((v) => tabOf(v) === tab).length === 0 && (
            <p className="text-[var(--pt-muted)]">{m(tab === "current" ? "refNoVillages" : "refNoneHere")}</p>
          )}
          <ul className="flex flex-col gap-2" role="tabpanel">
            {villages.filter((v) => tabOf(v) === tab).map((v) => (
              <li key={v.id} className={card} data-testid={`ref-village-${v.id}`} data-state={tabOf(v)}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p>{label(v)}{v.code ? ` · ${v.code}` : ""} · {m(`refStatus_${v.verification_status}` as MessageKey)}
                    {v.valid_to && <> · {m("refRetiredFrom")} {formatDate(v.valid_to)}</>}</p>
                  <button type="button" className={secondary} aria-expanded={open === v.id}
                    onClick={() => setOpen(open === v.id ? null : v.id)}>{open === v.id ? m("refClose") : m("refOpen")}</button>
                </div>
                {open === v.id && <UnitPanel level="villages" id={v.id} lang={lang} onMessage={onMessage} onChanged={changed} bare />}
              </li>
            ))}
          </ul>
          <div className={`${card} flex flex-col gap-3`} data-testid="ref-add-village">
            <h4 className="font-semibold">{m("refAddVillage")}</h4>
            <div className="flex flex-wrap gap-3">
              <Field id="ref-new-lo" label={`${m("refNameLo")} *`}>
                <input id="ref-new-lo" lang="lo" className={inputClass} value={nameLo} onChange={(e) => setNameLo(e.target.value)} />
              </Field>
              <Field id="ref-new-en" label={m("refNameEn")}>
                <input id="ref-new-en" lang="en" className={inputClass} value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
              </Field>
              <Field id="ref-new-why" label={`${m("decisionReason")} *`}>
                <input id="ref-new-why" className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} />
              </Field>
            </div>
            <div>
              <button type="button" className={primary} disabled={!nameLo.trim() || reason.trim().length < 3}
                onClick={() => void addVillage()}>{m("refAddVillage")}</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/** One unit: its state, a correction form, verify/reject (hidden from the latest change's author), retire, history. */
function UnitPanel({ level, id, lang, onMessage, onChanged, bare }: {
  level: Level; id: string; lang: Lang; onMessage: (m: Message) => void; onChanged: () => Promise<void>; bare?: boolean;
}) {
  const m = (k: MessageKey) => t(lang, k);
  const [unit, setUnit] = useState<ReferenceUnitState | null>(null);
  const [history, setHistory] = useState<ReferenceRevision[] | null>(null);
  const [nameLo, setNameLo] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [reason, setReason] = useState("");
  const [retireOn, setRetireOn] = useState("");
  const [unitFailed, setUnitFailed] = useState<ErrorKey | null>(null);
  const [historyFailed, setHistoryFailed] = useState<ErrorKey | null>(null);

  const load = useCallback(async () => {
    const r = await bff<ReferenceUnitState>(`admin/reference/${level}/${id}`);
    setUnitFailed(r.ok ? null : errorKey(r.status, r.data));
    if (r.ok) { setUnit(r.data); setNameLo(r.data.name_lo ?? ""); setNameEn(r.data.name_en ?? ""); }
  }, [level, id]);
  useEffect(() => { void load(); }, [load]);
  const loadHistory = async () => {
    const r = await bff<ReferenceRevision[]>(`admin/reference/${level}/${id}/revisions`);
    setHistoryFailed(r.ok ? null : errorKey(r.status, r.data));
    if (r.ok) setHistory(r.data);
  };

  const act = async (path: string, method: string, body: unknown) => {
    onMessage(null);
    const r = await bff<ReferenceUnitState>(path, { method, body });
    onMessage(r.ok ? { kind: "ok", key: "saved" } : { kind: "error", key: errorKey(r.status, r.data) });
    if (r.ok) { setReason(""); setRetireOn(""); }
    if (r.ok || r.status === 409) { await load(); if (history) await loadHistory(); await onChanged(); }
  };
  if (!unit) return unitFailed
    ? <LoadFailed lang={lang} error={unitFailed} onRetry={() => void load()} testId={`ref-unit-load-error-${level}`} />
    : null;

  const why = reason.trim();
  const edits: Record<string, string> = {};
  if (nameLo.trim() && nameLo.trim() !== (unit.name_lo ?? "")) edits.name_lo = nameLo.trim();
  if (nameEn.trim() && nameEn.trim() !== (unit.name_en ?? "")) edits.name_en = nameEn.trim();
  const current = unit.valid_to === null || unit.valid_to === undefined;
  const levelLabel = m(level === "provinces" ? "province" : level === "districts" ? "district" : "village");

  return (
    <div className={bare ? "mt-3 flex flex-col gap-3" : `${card} flex flex-col gap-3`} data-testid={`ref-unit-${level}`}
      data-status={unit.verification_status} data-version={unit.record_version}>
      <p className="font-semibold">
        {levelLabel}: {displayName(unit, lang).text}{unit.code ? ` · ${unit.code}` : ""} ·{" "}
        <span data-testid="ref-status">{m(`refStatus_${unit.verification_status}` as MessageKey)}</span>
      </p>
      <p className="text-xs text-[var(--pt-muted)]">
        {m("refVersion")} {unit.record_version} · {m("refSource")} {unit.source_id}
        {!current && <> · {m("refRetiredFrom")} {formatDate(unit.valid_to)}</>}
      </p>
      {current && (<>
        <div className="flex flex-wrap items-end gap-3">
          <Field id={`ref-lo-${id}`} label={m("refNameLo")}>
            <input id={`ref-lo-${id}`} lang="lo" className={inputClass} value={nameLo} onChange={(e) => setNameLo(e.target.value)} />
          </Field>
          <Field id={`ref-en-${id}`} label={m("refNameEn")}>
            <input id={`ref-en-${id}`} lang="en" className={inputClass} value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
          </Field>
          <Field id={`ref-why-${id}`} label={`${m("decisionReason")} *`}>
            <input id={`ref-why-${id}`} className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <button type="button" className={primary} disabled={Object.keys(edits).length === 0 || why.length < 3}
            onClick={() => void act(`admin/reference/${level}/${id}`, "PATCH", { ...edits, reason: why })}>{m("refSave")}</button>
          {unit.last_changed_by_me ? (
            unit.verification_status === "UNVERIFIED" && <p className="text-sm" data-testid="ref-waiting">{m("refWaitingOther")}</p>
          ) : (<>
            {unit.verification_status !== "VERIFIED" && (
              <button type="button" className={secondary} disabled={why.length < 3}
                onClick={() => void act(`admin/reference/${level}/${id}/verification`, "POST", { status: "VERIFIED", reason: why })}>{m("refVerify")}</button>
            )}
            {unit.verification_status !== "REJECTED" && (
              <ConfirmAction label={m("refReject")} className={secondary} disabled={why.length < 3} lang={lang}
                onConfirm={() => void act(`admin/reference/${level}/${id}/verification`, "POST", { status: "REJECTED", reason: why })} />
            )}
          </>)}
        </div>
        {level === "villages" && (
          <div className="flex flex-wrap items-end gap-2">
            <Field id={`ref-retire-${id}`} label={m("refRetireFrom")}>
              <DateInput id={`ref-retire-${id}`} value={retireOn} invalidText={m("dateInvalid")} onChange={setRetireOn} />
            </Field>
            <ConfirmAction label={m("refRetire")} className={secondary} disabled={!retireOn || why.length < 3} lang={lang}
              onConfirm={() => void act(`admin/reference/villages/${id}/retire`, "POST", { valid_to: retireOn, reason: why })} />
          </div>
        )}
      </>)}
      <div>
        <button type="button" className={secondary} aria-expanded={history !== null}
          onClick={() => (history ? setHistory(null) : void loadHistory())}>{history ? m("refHideHistory") : m("refHistory")}</button>
      </div>
      {historyFailed && !history && <LoadFailed lang={lang} error={historyFailed} onRetry={() => void loadHistory()} testId="ref-history-load-error" />}
      {history && (
        <ol className="flex flex-col gap-1 text-sm" data-testid="ref-history">
          {history.length === 0 && <li className="text-[var(--pt-muted)]">{m("refNoHistory")}</li>}
          {history.map((h) => (
            <li key={h.record_version} data-action={h.action}>
              {m("refVersion")} {h.record_version} · {m(`refAction_${h.action}` as MessageKey)} · {h.changed_by_name_lo ?? "—"} ·{" "}
              {when(h.changed_at, lang)} · {h.reason}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/**
 * Find a village by name or code in every district (WP-0036), including rejected and retired ones, with where it
 * is filed. Each hit opens the same panel as the district lists, so it can be corrected, verified or retired here.
 */
function VillageSearch({ lang, onMessage, onChanged }: {
  lang: Lang; onMessage: (m: Message) => void; onChanged: () => Promise<void>;
}) {
  const m = (k: MessageKey) => t(lang, k);
  const [q, setQ] = useState("");
  const [asked, setAsked] = useState("");
  const [hits, setHits] = useState<VillageSearchHit[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const term = q.trim().split(/\s+/).join(" ");

  const run = async (text: string) => {
    const r = await bff<VillageSearchHit[]>(`admin/reference/villages?q=${encodeURIComponent(text)}`);
    if (r.ok) setHits(r.data); else { setHits(null); onMessage({ kind: "error", key: errorKey(r.status, r.data) }); }
  };
  const search = async () => { onMessage(null); setOpen(null); setAsked(term); await run(term); };
  const refreshed = async () => { if (asked) await run(asked); await onChanged(); };
  const where = (h: VillageSearchHit) =>
    `${displayName({ name_lo: h.district_name_lo, name_en: h.district_name_en }, lang).text} · ` +
    displayName({ name_lo: h.province_name_lo, name_en: h.province_name_en }, lang).text;

  return (
    <div className={`${card} flex flex-col gap-3`} data-testid="ref-search">
      <form className="flex flex-wrap items-end gap-2" role="search" onSubmit={(e) => { e.preventDefault(); void search(); }}>
        <Field id="ref-search-q" label={m("refSearch")} hint={m("refSearchHint")}>
          <input id="ref-search-q" type="search" className={inputClass} value={q} maxLength={100}
            onChange={(e) => setQ(e.target.value)} />
        </Field>
        <button type="submit" className={primary} disabled={term.length < 2}>{m("refSearchButton")}</button>
      </form>
      {hits && hits.length === 0 && <p className="text-[var(--pt-muted)]" data-testid="ref-search-none">{m("refSearchNone")}</p>}
      {hits && hits.length >= 50 && <p className="text-sm text-[var(--pt-muted)]">{m("refSearchMax")}</p>}
      {hits && hits.length > 0 && (
        <ul className="flex flex-col gap-2" data-testid="ref-search-hits" aria-live="polite">
          {hits.map((h) => (
            <li key={h.id} className="rounded-md border border-[var(--pt-line)] p-3" data-testid={`ref-hit-${h.id}`}
              data-state={h.valid_to ? "retired" : h.verification_status === "REJECTED" ? "rejected" : "current"}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold">{displayName(h, lang).text}{h.code ? ` · ${h.code}` : ""}</p>
                  <p className="text-sm text-[var(--pt-muted)]">
                    {where(h)} · {m(`refStatus_${h.verification_status}` as MessageKey)}
                    {h.valid_to && <> · {m("refRetiredFrom")} {formatDate(h.valid_to)}</>}
                  </p>
                </div>
                <button type="button" className={secondary} aria-expanded={open === h.id}
                  onClick={() => setOpen(open === h.id ? null : h.id)}>{open === h.id ? m("refClose") : m("refOpen")}</button>
              </div>
              {open === h.id && <UnitPanel level="villages" id={h.id} lang={lang} onMessage={onMessage} onChanged={refreshed} bare />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
