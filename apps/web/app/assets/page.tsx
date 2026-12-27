"use client";

import type { AssetSummary } from "@proptech/api-client";
import { displayName, t, type MessageKey } from "@proptech/i18n";
import { useEffect, useRef, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { SignInRequired } from "@/components/SignInRequired";
import { Notice } from "@/components/Field";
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
  if (signedOut) return <SignInRequired lang={lang} />;

  return (
    <WorkspaceShell lang={lang} title={m("assetsTitle")} subtitle={m("registryDisclaimer")}
      crumbs={[{ label: m("navGroupProperty") }, { label: m("assetsTitle") }]}
      actions={<a href="/assets/new" data-testid="register-asset" className={primaryAction}>{m("registerAsset")}</a>}>
      <button type="button" data-testid="toggle-archived" onClick={() => { setAssets(null); setShowArchived((v) => !v); }}
        className="self-start text-sm text-[var(--pt-brand)] underline">{m(showArchived ? "showCurrentAssets" : "showArchivedAssets")}</button>
      {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="assets-load-error" />}
      {assets?.length === 0 && <p className="text-[var(--pt-muted)]" data-testid="no-assets">{m(showArchived ? "noArchivedAssets" : "noAssets")}</p>}
      {/* ERP list view (WP-0148): one row per asset; the column header shows from 768 px, rows stack on phones. */}
      <div className="overflow-hidden rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)]">
        <div aria-hidden="true" className={`hidden border-b border-[var(--pt-line)] bg-[var(--pt-brand-tint)] px-3 py-2 text-xs font-semibold uppercase tracking-wide text-[var(--pt-muted)] md:grid ${COLS}`}>
          <span>{m("colName")}</span><span>{m("ltdNumber")}</span><span>{m("colLocation")}</span><span>{m("myRole")}</span>
        </div>
        <ul data-testid="asset-list">
          {assets?.map((a) => (
            <li key={a.id} className="border-b border-[var(--pt-line)] last:border-0">
              <a href={`/assets/${a.id}`} className={`grid gap-1 px-3 py-2.5 text-sm hover:bg-[var(--pt-brand-tint)] md:items-center md:gap-3 ${COLS}`}>
                <span><span className="font-semibold text-[var(--pt-brand)]">{a.nickname || a.asset_code}</span>
                  <span className="block text-xs text-[var(--pt-muted)]">{m(`atype_${a.asset_type}` as MessageKey)}{a.status === "ARCHIVED" ? ` · ${m("archivedLabel")}` : ""}</span></span>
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
