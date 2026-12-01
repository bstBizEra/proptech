"use client";

import { formatDate } from "@proptech/api-client";
import type { AdminTitle, AssetClaim } from "@proptech/api-client";
import { t, type Lang, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { when } from "@/components/DocumentsPanel";
import { Field, inputClass } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";
import { ConfirmAction } from "@/components/ConfirmAction";
import { ReviewPanel, type Evidence } from "@/components/ReviewPanel";

const DOMAINS = ["TITLE_IDENTITY", "LOCATION", "ISSUE_AUTHORITY", "TITLEHOLDER", "SPOUSE_CO_OWNERS", "RIGHTS",
  "PARCEL_REGISTRY", "SURVEY", "CERTIFICATION"] as const;
const FIELD_STATUSES = ["VERIFIED", "REVIEW_REQUIRED", "REJECTED"] as const;
const OWNERSHIP_ROLES = new Set(["OWNER", "CO_OWNER", "BENEFICIAL_OWNER"]);
// Duplicate-match fields → catalog labels (FR-TTL-06 flags are shown to reviewers only).
const MATCH_FIELDS: Record<string, MessageKey> = {
  barcode: "barcode", issue_number: "issueNumber", issue_date: "issueDate", district: "district",
  cadastral_ref: "cadastralRef", plot_no: "plotNo", location: "village", deed_area: "deedArea", holder_name: "tprole_TITLEHOLDER",
};
type Message = { kind: "error" | "ok"; key: MessageKey } | null;
type Reply = { ok: boolean; status: number; data: unknown };

/** The deed as captured, with what a reviewer needs next to it: duplicates, warnings, per-section status. */
function DeedReview({ titleId, lang, onMessage }: { titleId: string; lang: Lang; onMessage: (m: Message) => void }) {
  const m = (k: MessageKey) => t(lang, k);
  const [title, setTitle] = useState<AdminTitle | null>(null);
  const [domain, setDomain] = useState<string>("TITLEHOLDER");
  const [status, setStatus] = useState<string>("VERIFIED");
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const load = useCallback(async () => {
    const r = await bff<AdminTitle>(`admin/titles/${titleId}`);
    setFailed(r.ok ? null : errorKey(r.status, r.data));
    if (r.ok) setTitle(r.data);
  }, [titleId]);
  useEffect(() => { void load(); }, [load]);

  const record = async (_: string, evidence: Evidence, reason: string) => {
    const r: Reply = await bff(`admin/titles/${titleId}/verification`, { method: "POST", body: { domain, status, expected_status: title?.verification[domain] ?? "UNVERIFIED", ...evidence, reason } });
    onMessage(r.ok ? { kind: "ok", key: "decided" } : { kind: "error", key: errorKey(r.status, r.data) });
    if (r.ok || r.status === 409) await load();         // a stale decision shows the other reviewer's status (WP-0121)
    return r.ok;
  };

  if (!title) return failed
    ? <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="deed-load-error" />
    : <p className="text-sm">{m("loading")}</p>;
  const row = (label: MessageKey, value: unknown) => (
    <><dt className="font-medium">{m(label)}</dt><dd>{value === null || value === undefined || value === "" ? "—" : String(value)}</dd></>
  );
  return (
    <div className="flex flex-col gap-3" data-testid={`deed-review-${titleId}`}>
      <h3 className="font-semibold">{m("deedReview")}</h3>
      <div className="grid gap-3 md:grid-cols-[1fr_280px]">
        <div className="flex flex-col gap-2 text-sm">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            {row("ltdNumber", title.ltd_display)}
            {row("barcode", title.barcode)}
            {row("issueNumber", title.issue_number)}
            {row("issueDate", title.issue_date ? formatDate(title.issue_date) : null)}
            {row("authorityName", title.authority_name_lo)}
            {row("rightType", m(`right_${title.right_type}` as MessageKey))}
            {row("plotNo", title.plot_no)}
            {row("deedArea", title.deed_area_sqm ? `${Number(title.deed_area_sqm).toLocaleString()} m²` : null)}
          </dl>
          <ul>
            {title.parties.map((p, i) => (
              <li key={i}>{m(`tprole_${p.role}` as MessageKey)}: {p.name_lo}{p.share_pct ? ` (${Number(p.share_pct)}%)` : ""}</li>
            ))}
          </ul>
          {title.consistency_warnings.length > 0 && (
            <ul className="rounded-md bg-[var(--pt-warn-bg)] p-2" data-testid="review-warnings">
              {title.consistency_warnings.map((w) => <li key={w}>⚠ {m(`warn_${w}` as MessageKey)}</li>)}
            </ul>
          )}
          <div>
            <h5 className="font-semibold">{m("duplicatesTitle")}</h5>
            {title.duplicates.length === 0 ? <p className="text-[var(--pt-muted)]">{m("noDuplicates")}</p> : (
              <ul data-testid="review-duplicates">
                {title.duplicates.map((d) => (
                  <li key={d.matched_title_id} className="rounded-md bg-[var(--pt-warn-bg)] p-2">
                    ⚠ <strong>{m(`dup_${d.match_class}` as MessageKey)}</strong> · {d.matched_ltd_display} · {d.matched_asset_codes.join(", ")}
                    {" "}· {m("matchedOn")}: {d.matched_on.map((f) => m(MATCH_FIELDS[f] ?? "warnings")).join(", ")}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-sm" data-testid="review-verification">
          {DOMAINS.map((d) => (
            <div key={d} className="contents" data-testid={`rv-${d}`}>
              <dt>{m(`dom_${d}` as MessageKey)}</dt>
              <dd className={title.verification[d] === "VERIFIED" ? "font-semibold text-[var(--pt-brand)]" : ""}>
                {m(`vs_${title.verification[d] ?? "UNVERIFIED"}` as MessageKey)}</dd>
            </div>
          ))}
        </dl>
      </div>
      <ReviewPanel subjectType="TITLE" subjectId={titleId} lang={lang} onSubmit={record}
        onError={(key) => onMessage({ kind: "error", key })}>
        {(submit, ready) => (<>
          <Field id={`dom-${titleId}`} label={m("fieldDomain")}>
            <select id={`dom-${titleId}`} className={inputClass} value={domain} onChange={(e) => setDomain(e.target.value)}>
              {DOMAINS.map((d) => <option key={d} value={d}>{m(`dom_${d}` as MessageKey)}</option>)}
            </select>
          </Field>
          <Field id={`st-${titleId}`} label={m("newStatus")}>
            <select id={`st-${titleId}`} className={inputClass} value={status} onChange={(e) => setStatus(e.target.value)}>
              {FIELD_STATUSES.map((s) => <option key={s} value={s}>{m(`vs_${s}` as MessageKey)}</option>)}
            </select>
          </Field>
          <button type="button" disabled={!ready} onClick={() => submit("FIELD")}
            className="rounded-md bg-[var(--pt-brand)] px-3 py-1.5 font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40">
            {m("recordFieldDecision")}
          </button>
        </>)}
      </ReviewPanel>
    </div>
  );
}

/** Asset claims queue (FR-AST-03): review the deed field by field, then decide the claim on evidence. */
export function AdminAssetClaims({ lang, onMessage, status = "CLAIMED" }: {
  lang: Lang; onMessage: (m: Message) => void; status?: "CLAIMED" | "REQUESTED";
}) {
  const m = (k: MessageKey) => t(lang, k);
  const [claims, setClaims] = useState<AssetClaim[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const load = useCallback(async () => {
    const r = await bff<AssetClaim[]>(`admin/asset-claims?status=${status}`);
    setFailed(r.ok ? null : errorKey(r.status, r.data));
    if (r.ok) setClaims(r.data);              // a failed load is not an empty queue
  }, [status]);
  useEffect(() => { void load(); }, [load]);

  const decide = (id: string) => async (decision: string, evidence: Evidence, reason: string) => {
    const r: Reply = await bff(`admin/asset-claims/${id}/decision`, { method: "POST", body: { decision, ...evidence, reason } });
    onMessage(r.ok ? { kind: "ok", key: "decided" } : { kind: "error", key: errorKey(r.status, r.data) });
    if (r.ok) {                                   // the next claim in this queue opens (WP-0121)
      const i = claims?.findIndex((x) => x.id === id) ?? -1;
      setOpen((i >= 0 && claims?.[i + 1]?.id) || null);
    }
    if (r.ok || r.status === 409) await load();
    return r.ok;
  };

  const card = "rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4";
  return (
    <section aria-labelledby={`q-assets-${status}`} className="flex flex-col gap-3">
      <h2 id={`q-assets-${status}`} className="text-lg font-semibold">
        {m(status === "REQUESTED" ? "queueAssetRequests" : "queueAssetClaims")} {claims && `(${claims.length})`}</h2>
      {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()}
        testId={status === "REQUESTED" ? "requests-load-error" : "claims-load-error"} />}
      {claims?.length === 0 && <p className="text-[var(--pt-muted)]">{m("queueEmpty")}</p>}
      <ul className="flex flex-col gap-3" data-testid={status === "REQUESTED" ? "queue-asset-requests" : "queue-asset-claims"}>
        {claims?.map((c) => {
          const ownership = OWNERSHIP_ROLES.has(c.role);
          return (
            <li key={c.id} className={card} data-testid={status === "REQUESTED" ? `request-${c.asset_code}` : `claim-${c.asset_code}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{c.asset_code} · {m(`atype_${c.asset_type}` as MessageKey)}</p>
                  <p className="text-sm">{m("claimedBy")} {c.party_name_lo} — {m(`arole_${c.role}` as MessageKey)}</p>
                  <p className="text-sm">{c.ltd_display ? `${m("ltdNumber")} ${c.ltd_display} · ${m("tprole_TITLEHOLDER")}: ${c.titleholder_name_lo ?? "—"}` : m("noDeedOnClaim")}</p>
                  <p className="text-xs text-[var(--pt-muted)]">{when(c.created_at, lang)}</p>
                  <div className="mt-1 flex flex-wrap gap-1 text-xs">
                    {c.origin === "CLAIM_EXISTING" && (
                      <span className="rounded bg-[var(--pt-ok-bg)] px-1.5" data-testid="claim-origin">{m("originRequest")}</span>
                    )}
                    {c.worst_duplicate && (
                      <span className="rounded bg-[var(--pt-warn-bg)] px-1.5" data-testid="claim-duplicate">⚠ {m(`dup_${c.worst_duplicate}` as MessageKey)}</span>
                    )}
                    {c.consistency_warnings.length > 0 && (
                      <span className="rounded bg-[var(--pt-warn-bg)] px-1.5">⚠ {m("warnings")}: {c.consistency_warnings.length}</span>
                    )}
                  </div>
                </div>
                <button type="button" className="rounded-md border border-[var(--pt-line)] px-3 py-1.5" aria-expanded={open === c.id}
                  onClick={() => { setOpen(open === c.id ? null : c.id); onMessage(null); }}>{m("review")}</button>
              </div>
              {open === c.id && (
                <div className="mt-3 flex flex-col gap-4 border-t border-[var(--pt-line)] pt-3">
                  {c.title_id && <DeedReview titleId={c.title_id} lang={lang} onMessage={onMessage} />}
                  <div className="flex flex-col gap-2 border-t border-[var(--pt-line)] pt-3" data-testid={`claim-decision-${c.asset_code}`}>
                    <h3 className="font-semibold">{m("claimDecision")}</h3>
                    {ownership && <p className="text-sm text-[var(--pt-muted)]">{m("ownershipHint")}</p>}
                    <ReviewPanel subjectType="ASSET_RELATIONSHIP" subjectId={c.id} lang={lang} compact needsCited={ownership} onSubmit={decide(c.id)}
                      onError={(key) => onMessage({ kind: "error", key })}>
                      {(submit, ready, cited) => (<>
                        <button type="button" disabled={!ready || (ownership && cited === 0)} onClick={() => submit("VERIFY")}
                          className="rounded-md bg-[var(--pt-brand)] px-3 py-1.5 font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40">
                          {m("verify")}
                        </button>
                        <ConfirmAction label={m("rejectDecision")} disabled={!ready} lang={lang} onConfirm={() => submit("REJECT")}
                          className="rounded-md border border-[var(--pt-line)] px-3 py-1.5 disabled:opacity-40" />
                      </>)}
                    </ReviewPanel>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
