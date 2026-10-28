"use client";

import { t, type Lang, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useState, type ReactNode } from "react";

import { bff, errorKey } from "@/components/bff";
import { Field, inputClass, Notice } from "@/components/Field";
import {
  VERIFICATION_LEVELS, type Decision, type OrganizationReviewItem, type PendingMandate,
} from "@/components/orgTypes";
import { useLang } from "@/components/useLang";
import { useMe } from "@/components/useMe";

type Message = { kind: "error" | "ok"; key: MessageKey } | null;

const when = (iso: string, lang: Lang) =>
  new Date(iso).toLocaleString(lang === "lo" ? "lo-LA" : "en-GB", { dateStyle: "medium", timeStyle: "short" });

/** Evidence + reason form and the subject's decision history. Decisions are append-only server-side. */
function ReviewPanel({ subjectId, lang, children, onSubmit }: {
  subjectId: string; lang: Lang;
  children: (submit: (action: string) => void, ready: boolean) => ReactNode;
  onSubmit: (action: string, evidence_ref: string, reason: string) => Promise<void>;
}) {
  const m = (k: MessageKey) => t(lang, k);
  const [history, setHistory] = useState<Decision[] | null>(null);
  const [evidence, setEvidence] = useState("");
  const [reason, setReason] = useState("");
  useEffect(() => {
    bff<Decision[]>(`admin/decisions?subject_id=${subjectId}`).then((r) => setHistory(r.ok ? r.data : []));
  }, [subjectId]);
  const ready = evidence.trim().length >= 3 && reason.trim().length >= 3;
  return (
    <div className="mt-3 flex flex-col gap-3 border-t border-[var(--pt-line)] pt-3">
      <div>
        <h4 className="text-sm font-semibold">{m("history")}</h4>
        {history === null ? <p className="text-sm">{m("loading")}</p> : history.length === 0 ? (
          <p className="text-sm text-[var(--pt-muted)]">{m("noHistory")}</p>
        ) : (
          <ol className="text-sm" data-testid={`history-${subjectId}`}>
            {history.map((d) => (
              <li key={d.id}>{when(d.decided_at, lang)} · {d.from_value} → {d.to_value} · {d.evidence_ref} · {d.reason}</li>
            ))}
          </ol>
        )}
      </div>
      <Field id={`ev-${subjectId}`} label={`${m("evidenceRef")} *`} hint={m("evidenceHint")}>
        <input id={`ev-${subjectId}`} className={inputClass} value={evidence} maxLength={300}
          onChange={(e) => setEvidence(e.target.value)} />
      </Field>
      <Field id={`why-${subjectId}`} label={`${m("decisionReason")} *`}>
        <textarea id={`why-${subjectId}`} className={inputClass} value={reason} maxLength={1000} rows={2}
          onChange={(e) => setReason(e.target.value)} />
      </Field>
      <div className="flex flex-wrap items-end gap-2">
        {children((action) => void onSubmit(action, evidence.trim(), reason.trim()), ready)}
      </div>
    </div>
  );
}

export default function AdminPage() {
  const [lang] = useLang();
  const m = (k: MessageKey) => t(lang, k);
  const { me } = useMe();
  const isAdmin = me?.roles.includes("platform_admin") ?? false;
  const [mandates, setMandates] = useState<PendingMandate[] | null>(null);
  const [orgs, setOrgs] = useState<OrganizationReviewItem[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [level, setLevel] = useState<string>("IDENTITY_VERIFIED");
  const [message, setMessage] = useState<Message>(null);

  const load = useCallback(async () => {
    const [ms, os] = await Promise.all([bff<PendingMandate[]>("admin/mandates?status=CLAIMED"),
      bff<OrganizationReviewItem[]>("admin/organizations?level=BASIC")]);
    setMandates(ms.ok ? ms.data : []);
    setOrgs(os.ok ? os.data : []);
  }, []);
  useEffect(() => { if (isAdmin) void load(); }, [isAdmin, load]);

  const after = async (r: { ok: boolean; status: number; data: unknown }) => {
    if (r.ok) { setOpen(null); setMessage({ kind: "ok", key: "decided" }); }
    else setMessage({ kind: "error", key: errorKey(r.status, r.data) });
    if (r.ok || r.status === 409) await load();
  };
  const decideMandate = (id: string) => async (decision: string, evidence_ref: string, reason: string) =>
    after(await bff(`admin/mandates/${id}/decision`, { method: "POST", body: { decision, evidence_ref, reason } }));
  const decideLevel = (id: string) => async (lvl: string, evidence_ref: string, reason: string) =>
    after(await bff(`admin/parties/${id}/verification-level`, { method: "POST", body: { level: lvl, evidence_ref, reason } }));

  if (me === undefined) return <main className="mx-auto max-w-5xl px-4 py-6">{m("loading")}</main>;
  if (!me) return <main className="mx-auto max-w-5xl px-4 py-6"><Notice kind="error">{m("signInRequired")}</Notice></main>;
  if (!isAdmin) return <main className="mx-auto max-w-5xl px-4 py-6"><Notice kind="error" testId="admin-only">{m("adminOnly")}</Notice></main>;

  const card = "rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4";
  const primary = "rounded-md bg-[var(--pt-brand)] px-3 py-1.5 font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40";
  const secondary = "rounded-md border border-[var(--pt-line)] px-3 py-1.5 disabled:opacity-40";

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-5 px-4 py-6">
      <header>
        <h1 className="text-2xl font-semibold">{m("adminTitle")}</h1>
        <p className="text-sm text-[var(--pt-muted)]">{m("adminNote")}</p>
      </header>
      {message && <Notice kind={message.kind} testId="admin-message">{m(message.key)}</Notice>}

      <section aria-labelledby="q-mandates" className="flex flex-col gap-3">
        <h2 id="q-mandates" className="text-lg font-semibold">{m("queueMandates")} {mandates && `(${mandates.length})`}</h2>
        {mandates?.length === 0 && <p className="text-[var(--pt-muted)]">{m("queueEmpty")}</p>}
        <ul className="flex flex-col gap-3" data-testid="queue-mandates">
          {mandates?.map((x) => (
            <li key={x.id} className={card} data-testid={`mandate-${x.id}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{x.person_name_lo} — {m(`role_${x.role}` as MessageKey)}</p>
                  <p className="text-sm">{x.organization_name_lo} · {x.registration_number} · {m(`level_${x.organization_verification_level}` as MessageKey)}</p>
                  <p className="text-xs text-[var(--pt-muted)]">
                    {when(x.granted_at, lang)} · {x.invited_by_name_lo ? `${m("invitedBy")} ${x.invited_by_name_lo}` : m("selfClaimed")}
                  </p>
                </div>
                <button type="button" className={secondary} aria-expanded={open === x.id}
                  onClick={() => { setOpen(open === x.id ? null : x.id); setMessage(null); }}>{m("review")}</button>
              </div>
              {open === x.id && (
                <ReviewPanel subjectId={x.id} lang={lang} onSubmit={decideMandate(x.id)}>
                  {(submit, ready) => (<>
                    <button type="button" className={primary} disabled={!ready} onClick={() => submit("VERIFY")}>{m("verify")}</button>
                    <button type="button" className={secondary} disabled={!ready} onClick={() => submit("REJECT")}>{m("rejectDecision")}</button>
                  </>)}
                </ReviewPanel>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="q-orgs" className="flex flex-col gap-3">
        <h2 id="q-orgs" className="text-lg font-semibold">{m("queueOrganizations")} {orgs && `(${orgs.length})`}</h2>
        {orgs?.length === 0 && <p className="text-[var(--pt-muted)]">{m("queueEmpty")}</p>}
        <ul className="flex flex-col gap-3" data-testid="queue-organizations">
          {orgs?.map((o) => (
            <li key={o.id} className={card} data-testid={`org-${o.id}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{o.legal_name_lo}{o.legal_name_en ? ` · ${o.legal_name_en}` : ""}</p>
                  <p className="text-sm">{m(`form_${o.enterprise_form}` as MessageKey)} · {o.registration_number} · TIN {o.tax_id ?? "—"}</p>
                  <p className="text-xs text-[var(--pt-muted)]">
                    {when(o.created_at, lang)} · {m("representativesCount")}: {o.verified_mandates} / {o.live_mandates}
                  </p>
                </div>
                <button type="button" className={secondary} aria-expanded={open === o.id}
                  onClick={() => { setOpen(open === o.id ? null : o.id); setMessage(null); }}>{m("review")}</button>
              </div>
              {open === o.id && (
                <ReviewPanel subjectId={o.id} lang={lang} onSubmit={decideLevel(o.id)}>
                  {(submit, ready) => (<>
                    <Field id={`lvl-${o.id}`} label={m("verificationLevel")}>
                      <select id={`lvl-${o.id}`} className={inputClass} value={level} onChange={(e) => setLevel(e.target.value)}>
                        {VERIFICATION_LEVELS.filter((l) => l !== "BASIC").map((l) => (
                          <option key={l} value={l}>{m(`level_${l}` as MessageKey)}</option>
                        ))}
                      </select>
                    </Field>
                    <button type="button" className={primary} disabled={!ready} onClick={() => submit(level)}>{m("setLevel")}</button>
                  </>)}
                </ReviewPanel>
              )}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
