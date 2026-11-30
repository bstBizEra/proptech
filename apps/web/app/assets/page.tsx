"use client";

import type { AssetSummary } from "@proptech/api-client";
import { displayName, t, type MessageKey } from "@proptech/i18n";
import { useEffect, useRef, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { Notice } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";
import { useLang } from "@/components/useLang";

/** Portfolio (FR-AST-04): only assets reached through my live relationships. */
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
  if (signedOut) return <main className="mx-auto max-w-3xl px-4 py-6"><Notice kind="error">{m("signInRequired")}</Notice></main>;

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold">{m("assetsTitle")}</h1>
        <a href="/assets/requests" data-testid="my-requests" className="text-sm text-[var(--pt-brand)] underline">{m("myRequests")}</a>
        <a href="/assets/new" data-testid="register-asset"
          className="rounded-md bg-[var(--pt-brand)] px-3 py-2 font-semibold text-[var(--pt-brand-ink)]">{m("registerAsset")}</a>
      </div>
      <p className="text-sm text-[var(--pt-muted)]">{m("registryDisclaimer")}</p>
      <button type="button" data-testid="toggle-archived" onClick={() => { setAssets(null); setShowArchived((v) => !v); }}
        className="self-start text-sm text-[var(--pt-brand)] underline">{m(showArchived ? "showCurrentAssets" : "showArchivedAssets")}</button>
      {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="assets-load-error" />}
      {assets?.length === 0 && <p className="text-[var(--pt-muted)]" data-testid="no-assets">{m(showArchived ? "noArchivedAssets" : "noAssets")}</p>}
      <ul className="flex flex-col gap-2" data-testid="asset-list">
        {assets?.map((a) => (
          <li key={a.id}>
            <a href={`/assets/${a.id}`} className="block rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-3 hover:border-[var(--pt-brand)]">
              <p className="font-semibold">{a.nickname || a.asset_code} <span className="text-sm font-normal text-[var(--pt-muted)]">· {m(`atype_${a.asset_type}` as MessageKey)}{a.status === "ARCHIVED" ? ` · ${m("archivedLabel")}` : ""}</span></p>
              <p className="text-sm">{a.ltd_display ? `${m("ltdNumber")} ${a.ltd_display}` : m("noDeedYet")}
                {a.deed_area_sqm ? ` · ${Number(a.deed_area_sqm).toLocaleString()} m²` : ""}</p>
              <p className="text-sm text-[var(--pt-muted)]">
                {a.village ? `${displayName(a.village, lang).text}, ` : ""}{displayName(a.district, lang).text}, {displayName(a.province, lang).text}
                {a.my_relationships.map((r) => ` · ${m(`arole_${r.role}` as MessageKey)}: ${m(`claim_${r.status}` as MessageKey)}`).join("")}
              </p>
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}
