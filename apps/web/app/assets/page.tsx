"use client";

import type { AssetSummary } from "@proptech/api-client";
import { displayName, t, type MessageKey } from "@proptech/i18n";
import { useEffect, useMemo, useRef, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { SignInRequired } from "@/components/SignInRequired";
import { inputClass, Notice } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";
import { useLang } from "@/components/useLang";
import { primaryAction, WorkspaceShell } from "@/components/WorkspaceShell";

/** Portfolio (FR-AST-04): only assets reached through my live relationships. */
const COLS = "md:grid-cols-[minmax(0,1.6fr)_minmax(0,1.3fr)_minmax(0,1.6fr)_minmax(0,1.5fr)]";

export default function AssetsPage() {
  const [lang] = useLang();
  const m = (k: MessageKey) => t(lang, k);
  const [assets, setAssets] = useState<AssetSummary[] | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const [showArchived, setShowArchived] = useState(false);   // WP-0062: archived assets on request
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const latest = useRef(0);                   // only the newest load may fill the list (the filter can change mid-load)
  const load = async () => {
    const mine = ++latest.current;
    const r = await bff<AssetSummary[]>(showArchived ? "assets?status=ARCHIVED" : "assets");
    if (mine !== latest.current) return;
    if (r.status === 401) { setSignedOut(true); return; }
    setFailed(r.ok ? null : errorKey(r.status, r.data));
    if (r.ok) setAssets(r.data);              // a failed load is not "no assets"
  };
  useEffect(() => {
    void load();
  }, [showArchived]);
  // ERP list toolbar (WP-0148): a quick search and a type filter over the loaded list, no new request.
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assets?.filter((a) => (!type || a.asset_type === type) && (!q || [a.nickname, a.asset_code, a.ltd_display,
      a.village && displayName(a.village, lang).text, displayName(a.district, lang).text, displayName(a.province, lang).text]
      .some((v) => v?.toLowerCase().includes(q))));
  }, [assets, query, type, lang]);
  const area = assets?.reduce((sum, a) => sum + (a.deed_area_sqm ? Number(a.deed_area_sqm) : 0), 0) ?? 0;
  const titled = assets?.filter((a) => a.ltd_display).length ?? 0;

  if (signedOut) return <SignInRequired lang={lang} />;

  return (
    <WorkspaceShell lang={lang} title={m("assetsTitle")} subtitle={m("registryDisclaimer")}
      crumbs={[{ label: m("navGroupProperty") }, { label: m("assetsTitle") }]}
      actions={<a href="/assets/new" data-testid="register-asset" className={primaryAction}>{m("registerAsset")}</a>}>
      {/* Summary tiles: what the portfolio holds at a glance. */}
      {assets && assets.length > 0 && (
        <dl className="grid grid-cols-3 gap-2 md:gap-3">
          <Stat label={m("statAssets")} value={assets.length.toLocaleString()} />
          <Stat label={m("statDeedArea")} value={`${area.toLocaleString()} m²`} />
          <Stat label={m("statWithTitle")} value={`${titled} / ${assets.length}`} />
        </dl>
      )}

      {/* Breakdown (WP-0148): where the portfolio sits and what it holds; a row filters the list below. */}
      {assets && assets.length > 0 && (
        <section aria-label={m("breakdown")} className="grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-3 xl:grid-cols-5">
          <Breakdown title={m("byProvince")} rows={tally(assets, (a) => displayName(a.province, lang).text)} onPick={setQuery} />
          <Breakdown title={m("byDistrict")} rows={tally(assets, (a) => displayName(a.district, lang).text)} onPick={setQuery} />
          <Breakdown title={m("byVillage")} rows={tally(assets, (a) => a.village ? displayName(a.village, lang).text : m("noVillage"))}
            onPick={(v) => setQuery(v === m("noVillage") ? "" : v)} />
          <Breakdown title={m("byType")} rows={tally(assets, (a) => a.asset_type)} label={(v) => m(`atype_${v}` as MessageKey)} onPick={setType} />
          <Breakdown title={m("byRole")} rows={tally(assets, (a) => a.my_relationships.map((r) => r.role))} label={(v) => m(`arole_${v}` as MessageKey)} />
        </section>
      )}

      {/* Toolbar: search, type filter, current or archived. */}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <input type="search" aria-label={m("searchAssets")} placeholder={m("searchAssets")} value={query}
          onChange={(e) => setQuery(e.target.value)} className={`${inputClass} sm:max-w-xs`} data-testid="asset-search" />
        <div className="flex gap-2 sm:contents">
        <select aria-label={m("assetType")} value={type} onChange={(e) => setType(e.target.value)} className={`${inputClass} min-w-0 flex-1 sm:w-auto sm:flex-none`}>
          <option value="">{m("allTypes")}</option>
          {["LAND", "LAND_AND_BUILDING", "CONDO"].map((v) => <option key={v} value={v}>{m(`atype_${v}` as MessageKey)}</option>)}
        </select>
        <div role="group" aria-label={m("assetsView")} className="flex shrink-0 rounded-md border border-[var(--pt-control)] bg-[var(--pt-surface)] p-0.5 sm:ml-auto">
          {[false, true].map((arch) => (
            <button key={String(arch)} type="button" aria-pressed={showArchived === arch} data-testid={arch ? "toggle-archived" : "toggle-current"}
              onClick={() => { if (showArchived !== arch) { setAssets(null); setShowArchived(arch); } }}
              className={`min-h-10 rounded px-3 text-sm font-medium ${showArchived === arch
                ? "bg-[var(--pt-brand)] text-[var(--pt-brand-ink)]" : "text-[var(--pt-muted)] hover:text-[var(--pt-ink)]"}`}>
              {m(arch ? "assetsArchived" : "assetsCurrent")}
            </button>
          ))}
        </div>
        </div>
      </div>
      {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="assets-load-error" />}
      {assets?.length === 0 && <p className="text-[var(--pt-muted)]" data-testid="no-assets">{m(showArchived ? "noArchivedAssets" : "noAssets")}</p>}
      {!!assets?.length && shown?.length === 0 && <p className="text-[var(--pt-muted)]">{m("noMatches")}</p>}
      {/* ERP list view (WP-0148): one row per asset; the column header shows from 768 px, rows stack on phones. */}
      <div className="overflow-hidden rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)]">
        <div aria-hidden="true" className={`hidden border-b border-[var(--pt-line)] bg-[var(--pt-brand-tint)] px-3 py-2 text-xs font-semibold uppercase tracking-wide text-[var(--pt-muted)] md:grid ${COLS}`}>
          <span>{m("colName")}</span><span>{m("ltdNumber")}</span><span>{m("colLocation")}</span><span>{m("myRole")}</span>
        </div>
        <ul data-testid="asset-list">
          {shown?.map((a) => (
            <li key={a.id} className="border-b border-[var(--pt-line)] last:border-0">
              <a href={`/assets/${a.id}`} className={`grid gap-1 px-3 py-2.5 text-sm hover:bg-[var(--pt-brand-tint)] md:items-center md:gap-3 ${COLS}`}>
                <span><span className="font-semibold text-[var(--pt-brand)]">{a.nickname || a.asset_code}</span>
                  <span className="block text-xs text-[var(--pt-muted)]">{m(`atype_${a.asset_type}` as MessageKey)}{a.status === "ARCHIVED" ? ` · ${m("archivedLabel")}` : ""}{a.pledged ? ` · ${m("pledgedLabel")}` : ""}</span></span>
                <span>{a.ltd_display ? <><span className="md:hidden">{m("ltdNumber")} </span>{a.ltd_display}</> : m("noDeedYet")}
                  {a.deed_area_sqm ? <span className="block text-xs text-[var(--pt-muted)]">{Number(a.deed_area_sqm).toLocaleString()} m²</span> : null}</span>
                <span className="text-[var(--pt-muted)] md:text-[var(--pt-ink)]">{a.village ? `${displayName(a.village, lang).text}, ` : ""}{displayName(a.district, lang).text}, {displayName(a.province, lang).text}</span>
                <span className="text-[var(--pt-muted)]">{a.my_relationships.map((r) => `${m(`arole_${r.role}` as MessageKey)}: ${m(`claim_${r.status}` as MessageKey)}`).join(" · ")}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </WorkspaceShell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] px-3 py-2 md:px-4 md:py-3">
      <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--pt-muted)]">{label}</dt>
      <dd className="mt-1 text-lg font-semibold tabular-nums md:text-xl">{value}</dd>
    </div>
  );
}

/** Counts per key, biggest first; a row may count under several keys (an owner who is also a representative). */
function tally(items: AssetSummary[], key: (a: AssetSummary) => string | string[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const a of items) for (const k of new Set([key(a)].flat())) counts.set(k, (counts.get(k) ?? 0) + 1);
  return [...counts].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]));
}

function Breakdown({ title, rows, label = (v) => v, onPick }: {
  title: string; rows: [string, number][]; label?: (v: string) => string; onPick?: (v: string) => void;
}) {
  const top = rows[0]?.[1] ?? 1;
  return (
    <div className="min-w-0 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-3">
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--pt-muted)]">{title}</h2>
      <ul className="flex max-h-44 flex-col gap-1 overflow-y-auto text-sm">
        {rows.map(([v, n]) => {
          const body = (
            <>
              <span className="relative z-10 min-w-0 truncate">{label(v)}</span>
              <span className="relative z-10 tabular-nums font-semibold">{n}</span>
              <span aria-hidden className="absolute inset-y-0 left-0 rounded bg-[var(--pt-brand)]/10" style={{ width: `${(n / top) * 100}%` }} />
            </>
          );
          const cls = "relative flex w-full items-center justify-between gap-2 overflow-hidden rounded px-2 py-1 text-left";
          return (
            <li key={v}>
              {onPick ? <button type="button" onClick={() => onPick(v)} className={`${cls} hover:bg-[var(--pt-bg)]`}>{body}</button>
                : <div className={cls}>{body}</div>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
