"use client";

import type { AssetDetail } from "@proptech/api-client";
import type { MessageKey } from "@proptech/i18n";
import { useState } from "react";

import { bff, errorKey } from "@/components/bff";
import { Field, inputClass, Notice } from "@/components/Field";
import { money } from "@/components/property/money";
import { askingPriceValid, SourceFields, sourcePayload, sourceUrlValid, type Source } from "@/components/property/SourceFields";

const TYPES = ["LAND", "LAND_AND_BUILDING", "CONDO"] as const;

/** Type, name and capture source of an asset; a related party edits them (PATCH /assets/{id}, audited). */
export function AssetDetailsPanel({ asset, onSaved, onReload, m, readOnly }: {
  asset: AssetDetail; onSaved: (a: AssetDetail) => void; onReload: () => void; m: (k: MessageKey) => string; readOnly?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [assetType, setAssetType] = useState(asset.asset_type);
  const [nickname, setNickname] = useState(asset.nickname ?? "");
  const fromAsset = (): Source => ({ url: asset.source_url ?? "", note: asset.source_note ?? "",
    price: asset.asking_price ? String(Number(asset.asking_price)) : "", currency: (asset.asking_currency ?? "LAK") as Source["currency"] });
  const [source, setSource] = useState<Source>(fromAsset);
  const [error, setError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true); setError(null);
    // WP-0062: name the version this form was opened on, so a newer edit by someone else is not overwritten.
    const r = await bff<AssetDetail>(`assets/${asset.id}`, { method: "PATCH", headers: { "If-Match": `"${asset.record_version}"` },
      body: { asset_type: assetType, nickname: nickname.trim() || null, ...sourcePayload(source) } });
    setBusy(false);
    if (r.ok) { onSaved(r.data); setEditing(false); } else setError(errorKey(r.status, r.data));
  };

  const card = "flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4";
  return (
    <section className={card} aria-labelledby="details-h">
      <div className="flex items-center justify-between">
        <h2 id="details-h" className="font-semibold">{m("assetDetails")}</h2>
        {!editing && !readOnly && <button type="button" data-testid="edit-details" className="text-sm underline" onClick={() => { setAssetType(asset.asset_type); setNickname(asset.nickname ?? "");
          setSource(fromAsset()); setError(null); setEditing(true); }}>{m("edit")}</button>}
      </div>
      {editing ? (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            <Field id="edit-asset-type" label={m("assetType")}>
              <select id="edit-asset-type" className={inputClass} value={assetType} onChange={(e) => setAssetType(e.target.value)}>
                {TYPES.map((ty) => <option key={ty} value={ty}>{m(`atype_${ty}` as MessageKey)}</option>)}
              </select>
            </Field>
            <Field id="edit-nickname" label={m("nickname")}>
              <input id="edit-nickname" className={inputClass} value={nickname} maxLength={120} onChange={(e) => setNickname(e.target.value)} />
            </Field>
          </div>
          <SourceFields value={source} onChange={setSource} m={m} />
          {error && <Notice kind="error" testId="details-error">{m(error)}</Notice>}
          {error === "errVersionConflict" && (
            <button type="button" data-testid="load-latest" className="self-start text-sm underline"
              onClick={() => { setEditing(false); setError(null); onReload(); }}>{m("loadLatest")}</button>
          )}
          <div className="flex gap-2">
            <button type="button" data-testid="save-details" disabled={busy || !sourceUrlValid(source) || !askingPriceValid(source)} onClick={() => void save()}
              className="rounded-md bg-[var(--pt-brand)] px-4 py-2 font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40">{m("save")}</button>
            <button type="button" className="rounded-md border border-[var(--pt-line)] px-4 py-2" onClick={() => setEditing(false)}>{m("cancel")}</button>
          </div>
        </>
      ) : (
        <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-4 gap-y-1 text-sm">
          <dt className="font-medium">{m("assetType")}</dt><dd>{m(`atype_${asset.asset_type}` as MessageKey)}</dd>
          <dt className="font-medium">{m("sourceUrl")}</dt>
          <dd data-testid="source-url" className="break-all">
            {asset.source_url ? <a href={asset.source_url} target="_blank" rel="noopener noreferrer nofollow" className="text-[var(--pt-brand)] underline">{m("sourceOpen")} ↗</a> : "—"}
          </dd>
          <dt className="font-medium">{m("askingPrice")}</dt>
          <dd data-testid="asking-price">{asset.asking_price ? money(asset.asking_price, asset.asking_currency ?? "LAK") : "—"}</dd>
          <dt className="font-medium">{m("sourceNote")}</dt><dd data-testid="source-note" className="whitespace-pre-wrap">{asset.source_note || "—"}</dd>
        </dl>
      )}
    </section>
  );
}
