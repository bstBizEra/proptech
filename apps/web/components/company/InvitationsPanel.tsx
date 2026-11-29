"use client";

import { t, type Lang, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { when } from "@/components/DocumentsPanel";
import { Field, inputClass, Notice } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";
import { INVITE_EXPIRY_HOURS, INVITE_ROLES, type Invitation, type InvitationCreated } from "@/components/orgTypes";

/**
 * Representative invitations (FR-PRO-02). Visible to members; only a VERIFIED representative
 * can create or cancel codes. The code is shown once and never stored in the browser.
 */
export function InvitationsPanel({ orgId, canManage, lang }: { orgId: string; canManage: boolean; lang: Lang }) {
  const m = (k: MessageKey) => t(lang, k);
  const [items, setItems] = useState<Invitation[]>([]);
  const [role, setRole] = useState<string>("DELEGATE");
  const [hours, setHours] = useState<number>(72);
  const [created, setCreated] = useState<InvitationCreated | null>(null);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState<{ kind: "error" | "ok"; key: MessageKey } | null>(null);
  const [failed, setFailed] = useState<ErrorKey | null>(null);

  const load = useCallback(async () => {
    const r = await bff<Invitation[]>(`organizations/${orgId}/invitations`);
    setFailed(r.ok ? null : errorKey(r.status, r.data));
    if (r.ok) setItems(r.data);
  }, [orgId]);
  useEffect(() => { void load(); }, [load]);

  const create = async () => {
    setMessage(null); setCopied(false);
    const r = await bff<InvitationCreated>(`organizations/${orgId}/invitations`,
      { method: "POST", body: { role, expires_in_hours: hours } });
    if (r.ok) { setCreated(r.data); await load(); }
    else setMessage({ kind: "error", key: errorKey(r.status, r.data) });
  };

  const revoke = async (id: string) => {
    const r = await bff(`organizations/${orgId}/invitations/${id}/revoke`, { method: "POST" });
    if (!r.ok) setMessage({ kind: "error", key: errorKey(r.status, r.data) });
    if (created?.id === id) setCreated(null);
    await load();
  };

  const copy = async () => {
    if (!created) return;
    try { await navigator.clipboard.writeText(created.code); setCopied(true); } catch { /* user can select the text */ }
  };

  const status = (i: Invitation) => (i.status === "PENDING" && i.expired ? "EXPIRED" : i.status);

  return (
    <section aria-labelledby="inv-h" className="flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4">
      <h2 id="inv-h" className="font-semibold">{m("invitations")}</h2>
      <p className="text-sm text-[var(--pt-muted)]">{m("invitationsHint")}</p>
      {!canManage && <p className="text-sm" data-testid="invite-locked">{m("invitationOnlyVerified")}</p>}

      {canManage && (
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void create(); }}>
          <Field id="inv-role" label={m("inviteRole")}>
            <select id="inv-role" className={inputClass} value={role} onChange={(e) => setRole(e.target.value)}>
              {INVITE_ROLES.map((r) => <option key={r} value={r}>{m(`role_${r}` as MessageKey)}</option>)}
            </select>
          </Field>
          <Field id="inv-expiry" label={m("inviteExpiry")}>
            <select id="inv-expiry" className={inputClass} value={hours} onChange={(e) => setHours(Number(e.target.value))}>
              {INVITE_EXPIRY_HOURS.map((h) => <option key={h} value={h}>{m(`expiry_${h}` as MessageKey)}</option>)}
            </select>
          </Field>
          <button type="submit" className="rounded-md bg-[var(--pt-brand)] px-3 py-2 font-semibold text-[var(--pt-brand-ink)]">
            {m("createInvitation")}
          </button>
        </form>
      )}

      {created && (
        <div className="flex flex-col gap-2 rounded-md border border-[var(--pt-brand)] bg-[var(--pt-warn-bg)] p-3" role="status">
          <p className="text-sm font-semibold">{m("codeOnce")}</p>
          <div className="flex flex-wrap items-center gap-3">
            <code data-testid="invite-code" className="select-all font-mono text-xl tracking-widest">{created.code}</code>
            <button type="button" onClick={() => void copy()} className="rounded-md border border-[var(--pt-line)] px-3 py-1.5">
              {copied ? m("copied") : m("copy")}
            </button>
          </div>
          <p className="text-xs">{m(`role_${created.role}` as MessageKey)} · {m("expires")} {when(created.expires_at, lang)}</p>
        </div>
      )}
      {message && <Notice kind={message.kind} testId="invite-message">{m(message.key)}</Notice>}

      {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="invite-load-error" />}
      {items.length > 0 && (
        <ul className="flex flex-col divide-y divide-[var(--pt-line)] text-sm" data-testid="invite-list">
          {items.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2" data-testid={`invite-${i.code_hint}`}>
              <span>
                {m("codeEnds")} …{i.code_hint} · {m(`role_${i.role}` as MessageKey)} ·{" "}
                <strong>{m(`inv_${status(i)}` as MessageKey)}</strong> · {m("expires")} {when(i.expires_at, lang)}
                <span className="text-[var(--pt-muted)]"> · {m("invitedBy")} {i.invited_by_name_lo}</span>
              </span>
              {canManage && status(i) === "PENDING" && (
                <button type="button" onClick={() => void revoke(i.id)} className="rounded-md border border-[var(--pt-line)] px-2 py-1">
                  {m("revokeInvitation")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
