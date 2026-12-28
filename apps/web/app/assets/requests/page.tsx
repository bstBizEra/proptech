"use client";

import type { ClaimRequest } from "@proptech/api-client";
import { t, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { DocumentsPanel, when } from "@/components/DocumentsPanel";
import { Field, inputClass, Notice } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";
import { useHolders } from "@/components/property/useHolders";
import { useLang } from "@/components/useLang";
import { WorkspaceShell } from "@/components/WorkspaceShell";

const ROLES = ["CO_OWNER", "SPOUSE", "OWNER", "BENEFICIAL_OWNER", "AUTHORIZED_REPRESENTATIVE", "BORROWER",
  "VALUATION_REQUESTER", "PROPERTY_MANAGER"] as const;

/**
 * Requests to be linked to an asset that is already registered (FR-AST-02 claim path).
 * While a request is open the requester sees only their own request — nothing of the asset.
 */
export default function AssetRequestsPage() {
  const [lang] = useLang();
  const m = (k: MessageKey) => t(lang, k);
  const { holders, failed: holdersFailed } = useHolders(m("myself"));
  const [requests, setRequests] = useState<ClaimRequest[] | null>(null);
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const [holder, setHolder] = useState("");
  const [role, setRole] = useState<string>("CO_OWNER");
  const [ltd, setLtd] = useState("");
  const [message, setMessage] = useState<{ kind: "error" | "ok"; key: MessageKey } | null>(null);

  const load = useCallback(async () => {
    const r = await bff<ClaimRequest[]>("asset-claims");
    setFailed(r.ok ? null : errorKey(r.status, r.data));
    if (r.ok) setRequests(r.data);
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (holders?.length && !holder) setHolder(holders[0]!.id); }, [holders, holder]);

  const send = async () => {
    setMessage(null);
    const r = await bff("asset-claims", { method: "POST", body: { ltd_number: ltd, holder_party_id: holder, my_role: role } });
    if (r.ok) { setLtd(""); setMessage({ kind: "ok", key: "saved" }); await load(); }
    else setMessage({ kind: "error", key: errorKey(r.status, r.data) });
  };
  const withdraw = async (id: string) => {
    const r = await bff(`asset-claims/${id}/withdraw`, { method: "POST" });
    if (!r.ok) setMessage({ kind: "error", key: errorKey(r.status, r.data) });
    await load();
  };

  const card = "flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4";
  return (
    <WorkspaceShell lang={lang} title={m("requestsTitle")} subtitle={m("requestsHint")}
      crumbs={[{ label: m("navGroupProperty") }, { label: m("navLinkRequests") }]}>
      {message && <Notice kind={message.kind} testId="request-message">{m(message.key)}</Notice>}
      {holdersFailed && <LoadFailed lang={lang} error={holdersFailed} onRetry={() => window.location.reload()} testId="holders-load-error" />}

      <form className={card} onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <h2 className="font-semibold">{m("newRequest")}</h2>
        <div className="grid gap-3 md:grid-cols-3">
          <Field id="req-ltd" label={`${m("ltdNumber")} *`} hint={m("ltdHint")}>
            <input id="req-ltd" className={inputClass} inputMode="numeric" value={ltd} onChange={(e) => setLtd(e.target.value)} />
          </Field>
          <Field id="req-holder" label={m("holder")}>
            <select id="req-holder" className={inputClass} value={holder} onChange={(e) => setHolder(e.target.value)}>
              {holders?.map((h) => <option key={h.id} value={h.id}>{h.label}</option>)}
            </select>
          </Field>
          <Field id="req-role" label={m("myRoleOnAsset")}>
            <select id="req-role" className={inputClass} value={role} onChange={(e) => setRole(e.target.value)}>
              {ROLES.map((r) => <option key={r} value={r}>{m(`arole_${r}` as MessageKey)}</option>)}
            </select>
          </Field>
        </div>
        <button type="submit" disabled={ltd.replace(/[\s\-./]/g, "").length !== 15 || !holder}
          className="self-start rounded-md bg-[var(--pt-brand)] px-3 py-2 font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40">
          {m("sendRequest")}
        </button>
      </form>

      {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="requests-load-error" />}
      {requests?.length === 0 && <p className="text-[var(--pt-muted)]" data-testid="no-requests">{m("noRequests")}</p>}
      <ul className="flex flex-col gap-3" data-testid="request-list">
        {requests?.map((q) => (
          <li key={q.id} className={card} data-testid={`request-${q.ltd_display.replaceAll(" ", "")}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-semibold">{m("ltdNumber")} {q.ltd_display}</p>
                <p className="text-sm">{q.party_name_lo} — {m(`arole_${q.role}` as MessageKey)}</p>
                <p className="text-sm"><strong data-testid="request-status">{m(`req_${q.status}` as MessageKey)}</strong>
                  <span className="text-[var(--pt-muted)]"> · {when(q.created_at, lang)}</span></p>
              </div>
              {q.status === "REQUESTED" && (
                <button type="button" onClick={() => void withdraw(q.id)} className="rounded-md border border-[var(--pt-line)] px-3 py-1.5">{m("withdraw")}</button>
              )}
              {q.asset_id && (
                <a href={`/assets/${q.asset_id}`} data-testid="open-asset" className="rounded-md border border-[var(--pt-brand)] px-3 py-1.5 text-[var(--pt-brand)]">{m("openAsset")}</a>
              )}
            </div>
            {q.status === "REQUESTED" && (
              <DocumentsPanel subjectType="ASSET_RELATIONSHIP" subjectId={q.id} lang={lang} testId={`req-docs-${q.ltd_display.replaceAll(" ", "")}`}
                types={["LAND_TITLE_DEED", "PERSONAL_ID", "AUTHORIZATION_LETTER", "OTHER"]} title="requestEvidence" hint="requestEvidenceHint" />
            )}
          </li>
        ))}
      </ul>
    </WorkspaceShell>
  );
}
