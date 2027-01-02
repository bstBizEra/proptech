"use client";

import { assetChecklist, formatDate } from "@proptech/api-client";
import type { AssetDetail, EvaluationSummary, StoredDocument } from "@proptech/api-client";
import { displayName, t, type MessageKey } from "@proptech/i18n";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { AssetDetailsPanel } from "@/components/property/AssetDetailsPanel";
import { AssetLifecycle } from "@/components/property/AssetLifecycle";
import { AssetLocation } from "@/components/property/AssetLocation";
import { BuildingsPanel } from "@/components/property/BuildingsPanel";
import { SiteFactsPanel } from "@/components/property/SiteFactsPanel";
import { bff, bffUpload, errorKey, type ErrorKey } from "@/components/bff";
import { DeedForm, deedReady, emptyDeed, fromTitle, toPayload } from "@/components/property/DeedForm";
import { DeedScan, useScannedDeed } from "@/components/property/DeedScan";
import { DocumentsPanel } from "@/components/DocumentsPanel";
import { DEED_UPLOAD_FAILED_KEY, takeOnce } from "@/components/handoff";
import { Notice } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";
import { useLang } from "@/components/useLang";
import { secondaryAction, StatusChip, WorkspaceShell } from "@/components/WorkspaceShell";
import { PledgePanel } from "@/components/property/PledgePanel";
import { ValuationPanel } from "@/components/property/ValuationPanel";

const DOMAINS = ["TITLE_IDENTITY", "LOCATION", "ISSUE_AUTHORITY", "TITLEHOLDER", "SPOUSE_CO_OWNERS", "RIGHTS",
  "PARCEL_REGISTRY", "SURVEY", "CERTIFICATION"] as const;

export default function AssetPage() {
  const { id } = useParams<{ id: string }>();
  const [lang] = useLang();
  const m = (k: MessageKey) => t(lang, k);
  const [asset, setAsset] = useState<AssetDetail | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const [editing, setEditing] = useState(false);
  // WP-0128: a deed added or corrected here can be read by OCR too, and its file is attached on save.
  const { deed: draft, editDeed, applyScan, deedFile, setDeedFile, suggested, start } = useScannedDeed(emptyDeed);
  const [deedDocs, setDeedDocs] = useState(0);
  const [message, setMessage] = useState<{ kind: "error" | "ok"; key: MessageKey } | null>(null);

  const load = useCallback(async () => {
    const r = await bff<AssetDetail>(`assets/${id}`);
    // Not found (or not yours) is a 404/403; anything else is a failed load the person can retry (WP-0040).
    setFailed(r.ok || r.status === 404 || r.status === 403 ? null : errorKey(r.status, r.data));
    if (r.ok) setAsset(r.data); else if (r.status === 404 || r.status === 403) setNotFound(true);
  }, [id]);
  useEffect(() => { void load(); }, [load]);
  // WP-0151: the next-steps checklist needs the deed files and the valuation history, which the panels load for themselves.
  const [deedFiles, setDeedFiles] = useState(0);
  const [valuations, setValuations] = useState<EvaluationSummary[]>([]);
  const titleId = asset?.title?.id;
  const countDeedFiles = useCallback(async () => {
    if (!titleId) { setDeedFiles(0); return; }
    const r = await bff<StoredDocument[]>(`documents?subject_type=TITLE&subject_id=${titleId}`);
    if (r.ok) setDeedFiles(r.data.length);
  }, [titleId]);
  useEffect(() => { void countDeedFiles(); }, [countDeedFiles]);
  useEffect(() => { void bff<EvaluationSummary[]>(`assets/${id}/valuations`).then((r) => { if (r.ok) setValuations(r.data); }); }, [id]);
  // WP-0126: the deed image picked on the new-asset page did not upload; tell the person here, once.
  const [deedUploadFailed, setDeedUploadFailed] = useState<MessageKey | null>(null);
  useEffect(() => { setDeedUploadFailed(takeOnce(`${DEED_UPLOAD_FAILED_KEY}:${id}`) as MessageKey | null); }, [id]);

  const save = async () => {
    const r = await bff<AssetDetail>(`assets/${id}/title`, { method: "PUT",
      headers: { "If-Match": `"${asset!.record_version}"` }, body: toPayload(draft) });
    if (!r.ok) { setMessage({ kind: "error", key: errorKey(r.status, r.data) }); return; }
    setAsset(r.data); setEditing(false); setMessage({ kind: "ok", key: "saved" });
    if (deedFile && r.data.title) {
      const up = await bffUpload(`documents?subject_type=TITLE&subject_id=${r.data.title.id}&document_type=LAND_TITLE_DEED`
        + `&filename=${encodeURIComponent(deedFile.name)}`, deedFile).catch(() => null);
      if (up?.ok) { setDeedDocs((n) => n + 1); void countDeedFiles(); }   // remount the deed documents so the file shows
      else setDeedUploadFailed(up ? errorKey(up.status, up.data) as MessageKey : "networkError");
    }
  };

  if (notFound) return <main className="mx-auto max-w-3xl px-4 py-6"><Notice kind="error" testId="asset-not-found">{m("notFoundHere")} <a className="font-semibold underline" href="/assets">{m("backToList")}</a></Notice></main>;
  if (!asset) return <main className="mx-auto max-w-3xl px-4 py-6">
    {failed ? <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="asset-load-error" /> : m("loading")}</main>;
  const ti = asset.title;
  const archived = asset.status === "ARCHIVED";
  // Archive and restore are for owners (the API refuses others with OWNERS_ONLY).
  const owner = asset.my_relationships.some((r) => ["OWNER", "CO_OWNER", "BENEFICIAL_OWNER"].includes(r.role)
    && ["CLAIMED", "VERIFIED"].includes(r.status));                 // WP-0062: kept with its history, read-only
  const locked = archived || (!!ti && Object.values(ti.verification).includes("VERIFIED"));
  const row = (label: MessageKey, value: unknown, testId?: string) => (
    <div className="min-w-0"><dt className="text-xs font-medium text-[var(--pt-muted)]">{m(label)}</dt>
      <dd data-testid={testId} className="break-words">{value === null || value === undefined || value === "" ? "—" : String(value)}</dd></div>
  );
  const card = "@container rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4";
  const dl = "grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm";

  return (
    <WorkspaceShell lang={lang} title={asset.nickname || asset.asset_code} titleTestId="asset-name"
      crumbs={[{ label: m("navGroupProperty") }, { label: m("assetsTitle"), href: "/assets" }, { label: asset.asset_code }]}
      actions={owner && !archived && <>
        <a href={`/my-posts?asset=${asset.id}`} className={secondaryAction}>{m("sellOrRent")}</a>
        <a href={`/prices?asset=${asset.id}`} className={secondaryAction}>{m("addAPrice")}</a>
      </>}
      status={<StatusChip>{m(`atype_${asset.asset_type}` as MessageKey)}</StatusChip>}
      subtitle={<>
        <p>{m("assetCode")} <span data-testid="asset-code">{asset.asset_code}</span> ·{" "}
          {asset.village ? `${displayName(asset.village, lang).text}, ` : ""}{displayName(asset.district, lang).text}, {displayName(asset.province, lang).text}</p>
        <p className="mt-1 text-xs">{m("registryDisclaimer")}</p>
      </>}>
      {message && <Notice kind={message.kind} testId="asset-message">{m(message.key)}</Notice>}
      {!archived && <NextSteps items={assetChecklist(asset, deedFiles, valuations)} m={m} />}
      {archived && <AssetLifecycle asset={asset} m={m} canChange={owner} onReload={() => void load()} onChanged={(a) => { setAsset(a); setMessage({ kind: "ok", key: "saved" }); }} />}

      {/* ERP record layout (WP-0148): the record's own sections in the main column; where it is, who holds it,
          what was checked and its lifecycle in a side panel from 1280 px. Narrower, the panel follows the main column. */}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex min-w-0 flex-col gap-4">
      {/* Full width (WP-0148): from 1536 px the details and site facts sit side by side. */}
      <div className="grid items-start gap-4 2xl:grid-cols-2">
      <AssetDetailsPanel key={asset.id} asset={asset} m={m} onReload={() => void load()} readOnly={archived}
        onSaved={(a) => { setAsset(a); setMessage({ kind: "ok", key: "saved" }); }} />

      <SiteFactsPanel key={`sf:${asset.id}`} asset={asset} m={m} readOnly={archived} onReload={() => void load()}
        onSaved={(a) => { setAsset(a); setMessage({ kind: "ok", key: "saved" }); }} />
      </div>

      {(asset.asset_type === "LAND_AND_BUILDING" || asset.asset_type === "CONDO") && (
        <BuildingsPanel assetId={asset.id} lang={lang} m={m} readOnly={archived} />
      )}

      {!ti && !editing && !archived && (
        <section id="deed" className={card}>
          <p className="text-[var(--pt-muted)]">{m("noDeedYet")}</p>
          <button type="button" className="mt-2 rounded-md border border-[var(--pt-brand)] px-3 py-1.5 text-[var(--pt-brand)]"
            onClick={() => { start(emptyDeed()); setEditing(true); }}>{m("addDeed")}</button>
        </section>
      )}

      {ti && !editing && (
        <section id="deed" className="grid gap-4">
          <div className={`${card} flex flex-col gap-3`} data-testid="deed">
            {ti.consistency_warnings.map((w) => (
              <Notice key={w} kind="error" testId="deed-warning">{m(`warn_${w}` as MessageKey)}</Notice>
            ))}
            {/* WP-0148: the deed as a form sheet - labels over values, two or three a row, so the deed fits one screen. */}
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm @xl:grid-cols-3 @5xl:grid-cols-4">
              {row("ltdNumber", ti.ltd_display, "deed-ltd")}
              {row("barcode", ti.barcode)}
              {row("cadastralRef", ti.cadastral_ref)}
              {row("issueNumber", ti.issue_number)}
              {row("issueDate", ti.issue_date ? formatDate(ti.issue_date) : null)}
              {row("authorityName", ti.authority_name_lo)}
              {row("rightType", m(`right_${ti.right_type}` as MessageKey))}
              {row("acquisitionMethod", ti.acquisition_method ? m(`acq_${ti.acquisition_method}` as MessageKey) : null)}
              {row("plotNo", ti.plot_no)}
              {row("deedArea", ti.deed_area_sqm ? `${Number(ti.deed_area_sqm).toLocaleString()} m²` : null, "deed-area")}
              {row("surveyArea", ti.survey_area_sqm)}
            </dl>
            <ul data-testid="deed-parties" className="text-sm">
              {ti.parties.map((p, i) => (
                <li key={i}>{m(`tprole_${p.role}` as MessageKey)}: {p.name_lo}{p.share_pct ? ` (${Number(p.share_pct)}%)` : ""}</li>
              ))}
            </ul>
            {!locked && (
              <button type="button" className="self-start rounded-md border border-[var(--pt-line)] px-3 py-1.5"
                onClick={() => { start(fromTitle(ti)); setEditing(true); }}>{m("editDeed")}</button>
            )}
          </div>
        </section>
      )}

      {editing && (
        <section className={`${card} flex flex-col gap-3`}>
          <DeedScan lang={lang} file={deedFile} onFile={setDeedFile} onRead={applyScan} />
          <DeedForm value={draft} onChange={editDeed} lang={lang} suggested={suggested} />
          <div className="flex gap-2">
            <button type="button" disabled={!deedReady(draft)} onClick={() => void save()} data-testid="save-deed"
              className="rounded-md bg-[var(--pt-brand)] px-3 py-2 font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40">{m("saveDeed")}</button>
            <button type="button" onClick={() => setEditing(false)} className="rounded-md border border-[var(--pt-line)] px-3 py-2">{m("cancel")}</button>
          </div>
        </section>
      )}

      <ValuationPanel key={`${asset.status}:${asset.record_version}`} assetId={asset.id} lang={lang} readOnly={archived} siteFacts={asset.site_facts} />

      {deedUploadFailed && (
        <Notice kind="error" testId="deed-upload-failed">{m("deedUploadFailed")} {m(deedUploadFailed)}</Notice>
      )}
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
        {ti && (
          <DocumentsPanel key={`deed-docs:${deedDocs}`} subjectType="TITLE" subjectId={ti.id} lang={lang} testId="deed-docs" readOnly={archived}
            types={["LAND_TITLE_DEED", "OTHER"]} title="deedDocuments" hint="deedDocumentsHint" onUploaded={() => void countDeedFiles()} />
        )}
        <DocumentsPanel subjectType="ASSET" subjectId={asset.id} lang={lang} testId="asset-docs" readOnly={archived}
          types={["SITE_PHOTO", "OTHER"]} title="sitePhotos" hint="sitePhotosHint" />
      </section>

      </div>

      <aside className="flex min-w-0 flex-col gap-4">
      <AssetLocation key={`loc:${asset.record_version}`} asset={asset} lang={lang} m={m} onReload={() => void load()}
        onSaved={archived ? undefined : (a) => { setAsset(a); setMessage({ kind: "ok", key: "saved" }); }} />

      <section className={card} aria-labelledby="parties-h">
        <h2 id="parties-h" className="font-semibold">{m("parties")}</h2>
        <ul data-testid="relationships" className="text-sm">
          {asset.relationships.map((r) => (
            <li key={r.id}>{r.party_name_lo} — {m(`arole_${r.role}` as MessageKey)}, {m(`claim_${r.status}` as MessageKey)}</li>
          ))}
        </ul>
      </section>

      <PledgePanel assetId={asset.id} lang={lang} readOnly={archived} />

      {ti && !editing && (
          <div className={card} data-testid="verification-card">
            <h2 className="mb-2 font-semibold">{m("verificationTitle")}</h2>
            {/* WP-0131: with no admin review (WP-0125), nine "not checked" rows said nothing; one sentence does. */}
            {DOMAINS.every((d) => (ti.verification[d] ?? "UNVERIFIED") === "UNVERIFIED") ? (
              <p className="text-sm" data-testid="verification-none">{m("verificationNone")}</p>
            ) : (
            <dl className={dl} data-testid="verification">
              {DOMAINS.map((d) => (
                <div key={d} className="contents" data-testid={`vs-${d}`}>
                  <dt>{m(`dom_${d}` as MessageKey)}</dt>
                  <dd className={ti.verification[d] === "VERIFIED" ? "font-semibold text-[var(--pt-brand)]" : ""}>
                    {m(`vs_${ti.verification[d] ?? "UNVERIFIED"}` as MessageKey)}</dd>
                </div>
              ))}
            </dl>
            )}
          </div>
      )}

      {!archived && owner && <AssetLifecycle asset={asset} m={m} canChange onReload={() => void load()} onChanged={(a) => { setAsset(a); setMessage({ kind: "ok", key: "saved" }); }} />}
      </aside>
      </div>
    </WorkspaceShell>
  );
}

// WP-0151: where each step is done on this page (the headings' ids), so a step opens its card.
const STEP_TARGET = { deed: "#deed", deedPhoto: "#deed-docs-h", place: "#location-h", siteFacts: "#site-facts-h", valuation: "#valuation-h" };

/** What the record still needs: done or to do in words (never colour alone), each step linking to its card. */
function NextSteps({ items, m }: { items: ReturnType<typeof assetChecklist>; m: (k: MessageKey) => string }) {
  const done = items.filter((i) => i.done).length;
  if (done === items.length) return (
    <p className="rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] px-4 py-3 text-sm font-semibold" data-testid="asset-complete">
      {m("assetComplete")}</p>
  );
  return (
    <section className="rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4" aria-labelledby="next-steps-h" data-testid="asset-next">
      <h2 id="next-steps-h" className="font-semibold">{m("assetNextSteps")} <span className="text-sm font-normal text-[var(--pt-muted)]" data-numeric>{done} / {items.length}</span></h2>
      <ol className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        {items.map((i) => (
          <li key={i.key} data-testid={`next-${i.key}`} data-done={i.done}>
            {/* The whole step is the link: a large target on a phone, one row there and a small card from 640 px. */}
            <a href={STEP_TARGET[i.key]} className="flex h-full min-h-11 items-center gap-2 rounded-md border border-[var(--pt-line)] px-3 py-2 sm:flex-col sm:items-start">
              <StatusChip tone={i.done ? "ok" : "muted"}>{m(i.done ? "chkDone" : "chkTodo")}</StatusChip>
              <span className={i.done ? "text-sm" : "text-sm font-semibold text-[var(--pt-brand)] underline"}>
                {m(`chk_${i.key}` as MessageKey)}
                {i.state === "REVIEW_REQUIRED" || i.state === "DECLINED" ? ` · ${m(`chk_valuation_${i.state}` as MessageKey)}` : ""}
              </span>
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}
