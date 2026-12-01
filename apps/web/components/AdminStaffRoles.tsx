"use client";

import type { StaffGrant } from "@proptech/api-client";
import { t, type Lang, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useState } from "react";

import { bff, errorKey, type ErrorKey } from "./bff";
import { when } from "./DocumentsPanel";
import { Field, inputClass } from "./Field";
import { ConfirmAction } from "./ConfirmAction";
import { LoadFailed } from "./LoadFailed";

type Message = { kind: "error" | "ok"; key: MessageKey } | null;

/**
 * Valuation officers (WP-0031): PropTech is the record for the role. One administrator proposes a
 * person by their account reference, a different administrator approves or rejects, and any
 * administrator can remove the role at once. The API enforces every rule; this only shows them.
 */
export function AdminStaffRoles({ lang, onMessage }: { lang: Lang; onMessage: (m: Message) => void }) {
  const m = (k: MessageKey) => t(lang, k);
  const [grants, setGrants] = useState<StaffGrant[] | null>(null);
  const [account, setAccount] = useState("");
  const [reason, setReason] = useState("");
  const [why, setWhy] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState<ErrorKey | null>(null);

  const load = useCallback(async () => {
    const r = await bff<StaffGrant[]>("admin/staff-roles");
    setFailed(r.ok ? null : errorKey(r.status, r.data));
    if (r.ok) setGrants(r.data);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const act = async (path: string, body: unknown) => {
    onMessage(null);
    const r = await bff(path, { method: "POST", body });
    onMessage(r.ok ? { kind: "ok", key: "decided" } : { kind: "error", key: errorKey(r.status, r.data) });
    if (r.ok || r.status === 409) await load();
    return r.ok;
  };
  const propose = async () => {
    if (await act("admin/staff-roles", { account_id: account.trim(), role: "valuation_officer", reason: reason.trim() })) {
      setAccount(""); setReason("");
    }
  };
  const reasonOf = (id: string) => (why[id] ?? "").trim();

  const card = "rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4";
  const primary = "rounded-md bg-[var(--pt-brand)] px-3 py-1.5 font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40";
  const secondary = "rounded-md border border-[var(--pt-line)] px-3 py-1.5 disabled:opacity-40";
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  return (
    <section aria-labelledby="q-staff" className="flex flex-col gap-3" data-testid="staff-roles">
      <h2 id="q-staff" className="text-lg font-semibold">{m("queueStaffRoles")} {grants && `(${grants.length})`}</h2>
      <p className="text-sm text-[var(--pt-muted)]">{m("staffNote")}</p>

      <div className={`${card} flex flex-col gap-3`} data-testid="staff-propose">
        <Field id="staff-account" label={`${m("staffAccountRef")} *`} hint={m("staffAccountRefHint")}>
          <input id="staff-account" className={inputClass} value={account} onChange={(e) => setAccount(e.target.value)}
            placeholder="00000000-0000-0000-0000-000000000000" autoComplete="off" spellCheck={false} />
        </Field>
        <Field id="staff-reason" label={`${m("decisionReason")} *`}>
          <input id="staff-reason" className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <div>
          <button type="button" className={primary} disabled={!uuid.test(account.trim()) || reason.trim().length < 3}
            onClick={() => void propose()}>{m("staffPropose")}</button>
        </div>
      </div>

      {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="staff-load-error" />}
      {grants?.length === 0 && <p className="text-[var(--pt-muted)]">{m("queueEmpty")}</p>}
      <ul className="flex flex-col gap-3" data-testid="staff-grants">
        {grants?.map((g) => (
          <li key={g.id} className={card} data-testid={`staff-${g.account_id}`} data-status={g.status}>
            <p className="font-semibold">{g.person_name_lo ?? g.account_id} — {m(`staff_${g.status}` as MessageKey)}</p>
            <p className="text-xs text-[var(--pt-muted)]">
              {m("staffProposedBy")} {g.proposed_by_name_lo ?? "—"} · {when(g.proposed_at, lang)} · {g.proposal_reason}
              {g.decided_at && <> · {m("staffDecidedBy")} {g.decided_by_name_lo ?? "—"} · {when(g.decided_at, lang)}</>}
              {g.expires_at && <> · <span data-testid="staff-valid-until">{m("staffValidUntil")} {when(g.expires_at, lang)}</span></>}
            </p>
            {g.status === "PROPOSED" && g.proposed_by_me && <p className="mt-2 text-sm" data-testid="staff-waiting">{m("staffWaitingOther")}</p>}
            {(g.status === "ACTIVE" || (g.status === "PROPOSED" && !g.proposed_by_me)) && (
              <div className="mt-2 flex flex-wrap items-end gap-2">
                <Field id={`why-${g.id}`} label={`${m("decisionReason")} *`}>
                  <input id={`why-${g.id}`} className={inputClass} value={why[g.id] ?? ""}
                    onChange={(e) => setWhy({ ...why, [g.id]: e.target.value })} />
                </Field>
                {g.status === "PROPOSED" ? (<>
                  <button type="button" className={primary} disabled={reasonOf(g.id).length < 3}
                    onClick={() => void act(`admin/staff-roles/${g.id}/decision`, { decision: "APPROVE", reason: reasonOf(g.id) })}>{m("staffApprove")}</button>
                  <ConfirmAction label={m("staffReject")} className={secondary} disabled={reasonOf(g.id).length < 3} lang={lang}
                    onConfirm={() => void act(`admin/staff-roles/${g.id}/decision`, { decision: "REJECT", reason: reasonOf(g.id) })} />
                </>) : (
                  <ConfirmAction label={m("staffRevoke")} className={secondary} disabled={reasonOf(g.id).length < 3} lang={lang}
                    onConfirm={() => void act(`admin/staff-roles/${g.id}/revoke`, { reason: reasonOf(g.id) })} />
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
