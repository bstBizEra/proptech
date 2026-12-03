"use client";

import type { ValuationShare, ValuationShareCreated } from "@proptech/api-client";
import { t, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { when } from "@/components/DocumentsPanel";
import { Field, inputClass, Notice } from "@/components/Field";

const DAYS = [1, 7, 14, 30] as const;

/** WP-0130 (experience map fix F): the owner makes a read-only link for a lender, sees its views and revokes it.
 *  The token is shown once; the link carries it in the fragment (#), which browsers send to no server. */
export function SharePanel({ evaluationId, lang }: { evaluationId: string; lang: "lo" | "en" }) {
  const m = (k: MessageKey) => t(lang, k);
  const path = `valuations/${evaluationId}/shares`;
  const [shares, setShares] = useState<ValuationShare[]>([]);
  const [days, setDays] = useState<number>(7);
  const [label, setLabel] = useState("");
  const [created, setCreated] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await bff<ValuationShare[]>(path);
    if (r.ok) setShares(r.data); else setError(errorKey(r.status, r.data));
  }, [path]);
  useEffect(() => { void load(); }, [load]);

  const create = async () => {
    setBusy(true); setError(null); setCopied(false);
    const r = await bff<ValuationShareCreated>(path, { method: "POST", body: { days, label: label.trim() || null } });
    setBusy(false);
    if (!r.ok) { setError(errorKey(r.status, r.data)); return; }
    setCreated(`${window.location.origin}/shared#${r.data.token}`);
    setLabel("");
    await load();
  };

  const revoke = async (id: string) => {
    const r = await bff(`${path}/${id}/revoke`, { method: "POST" });
    if (!r.ok) setError(errorKey(r.status, r.data));
    await load();
  };

  const copy = async () => {
    if (!created) return;
    try { await navigator.clipboard.writeText(created); setCopied(true); } catch { /* the person can select the text */ }
  };

  const state = (s: ValuationShare) => (s.revoked_at ? m("shareRevoked") : s.active ? null : m("shareExpired"));

  return (
    <section aria-labelledby="share-h" className="flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4"
      data-testid="share-panel">
      <h2 id="share-h" className="font-semibold">{m("shareTitle")}</h2>
      <p className="text-sm text-[var(--pt-muted)]">{m("shareLinkHint")}</p>
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void create(); }}>
        <Field id="share-days" label={m("shareDays")}>
          <select id="share-days" className={inputClass} value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {DAYS.map((d) => <option key={d} value={d}>{d} {m("days")}</option>)}
          </select>
        </Field>
        <Field id="share-label" label={m("shareLabel")}>
          <input id="share-label" className={inputClass} maxLength={80} value={label} onChange={(e) => setLabel(e.target.value)} />
        </Field>
        <button type="submit" disabled={busy} data-testid="share-create"
          className="rounded-md bg-[var(--pt-brand)] px-3 py-2 font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40">
          {m("shareCreate")}
        </button>
      </form>
      {error && <Notice kind="error" testId="share-error">{m(error)}</Notice>}
      {created && (
        <div className="flex flex-col gap-2 rounded-md bg-[var(--pt-ok-bg)] p-3 text-sm" role="status">
          <p>{m("shareCreated")}</p>
          <div className="flex flex-wrap items-center gap-2">
            <input readOnly aria-label={m("shareLink")} className={`${inputClass} flex-1 font-mono text-xs`} value={created}
              data-testid="share-url" onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className="rounded-md border border-[var(--pt-line)] px-3 py-2" onClick={() => void copy()}>
              {copied ? m("copied") : m("copy")}
            </button>
          </div>
        </div>
      )}
      {shares.length === 0 ? <p className="text-sm text-[var(--pt-muted)]">{m("shareNone")}</p> : (
        <ul className="flex flex-col divide-y divide-[var(--pt-line)] text-sm" data-testid="share-list">
          {shares.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2" data-testid={`share-${s.id}`}>
              <span>
                <strong>{s.label ?? m("shareLink")}</strong> · {m("shareExpires")} {when(s.expires_at, lang)} ·{" "}
                {m("shareViews")}: <span data-testid="share-views">{s.view_count}</span>
                {s.last_viewed_at && <> ({m("shareLastViewed")} {when(s.last_viewed_at, lang)})</>}
                {state(s) && <> · <em>{state(s)}</em></>}
              </span>
              {s.active && (
                <button type="button" className="text-sm underline" data-testid="share-revoke" onClick={() => void revoke(s.id)}>
                  {m("shareRevoke")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
