"use client";

import { t, type MessageKey } from "@proptech/i18n";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { AdminAssetClaims } from "@/components/property/AdminAssetClaims";
import { AdminContact } from "@/components/AdminContact";
import { AdminReferenceData } from "@/components/AdminReferenceData";
import { AdminStaffRoles } from "@/components/AdminStaffRoles";
import { ConfirmAction } from "@/components/ConfirmAction";
import { when } from "@/components/DocumentsPanel";
import { Field, inputClass, Notice } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";
import { VERIFICATION_LEVELS, type OrganizationReviewItem, type PendingMandate } from "@/components/orgTypes";
import { ReviewPanel, type Evidence } from "@/components/ReviewPanel";
import { useLang } from "@/components/useLang";
import { isPlatformAdmin, isValuationOfficer, useMe } from "@/components/useMe";

type Message = { kind: "error" | "ok"; key: MessageKey } | null;

export default function AdminPage() {
  const [lang] = useLang();
  const m = (k: MessageKey) => t(lang, k);
  const { me } = useMe();
  const isAdmin = isPlatformAdmin(me);
  const isValuer = isValuationOfficer(me);
  const [mandates, setMandates] = useState<PendingMandate[] | null>(null);
  const [orgs, setOrgs] = useState<OrganizationReviewItem[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [level, setLevel] = useState<string>("IDENTITY_VERIFIED");
  const [message, setMessage] = useState<Message>(null);
  const [mandatesFailed, setMandatesFailed] = useState<ErrorKey | null>(null);
  const [orgsFailed, setOrgsFailed] = useState<ErrorKey | null>(null);

  const router = useRouter();

  // Platform administration only (WP-0030): valuation work has its own desk at /valuer.
  const load = useCallback(async () => {
    const [ms, os] = await Promise.all([bff<PendingMandate[]>("admin/mandates?status=CLAIMED"),
      bff<OrganizationReviewItem[]>("admin/organizations?level=BASIC")]);
    setMandatesFailed(ms.ok ? null : errorKey(ms.status, ms.data));
    setOrgsFailed(os.ok ? null : errorKey(os.status, os.data));
    if (ms.ok) setMandates(ms.data);          // a failed load is not an empty queue
    if (os.ok) setOrgs(os.data);
  }, []);
  useEffect(() => { if (isAdmin) void load(); }, [isAdmin, load]);
  useEffect(() => { if (!isAdmin && isValuer) router.replace("/valuer"); }, [isAdmin, isValuer, router]);

  const after = async (r: { ok: boolean; status: number; data: unknown }) => {
    if (r.ok) { setOpen(null); setMessage({ kind: "ok", key: "decided" }); }
    else setMessage({ kind: "error", key: errorKey(r.status, r.data) });
    if (r.ok || r.status === 409) await load();
    return r.ok;
  };
  const decideMandate = (id: string) => async (decision: string, evidence: Evidence, reason: string) =>
    after(await bff(`admin/mandates/${id}/decision`, { method: "POST", body: { decision, ...evidence, reason } }));
  const decideLevel = (id: string) => async (lvl: string, evidence: Evidence, reason: string) =>
    after(await bff(`admin/parties/${id}/verification-level`, { method: "POST", body: { level: lvl, ...evidence, reason } }));
  const showError = (key: MessageKey) => setMessage({ kind: "error", key });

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
      {/* Sticky, so a result reported for a row far down the page stays in view (WP-0116, UI-01). */}
      {message && <div className="sticky top-2 z-10"><Notice kind={message.kind} testId="admin-message">{m(message.key)}</Notice></div>}

      <h2 className="mt-2 border-b border-[var(--pt-line)] pb-1 text-xl font-semibold">{m("navGroupCompany")}</h2>
      <section aria-labelledby="q-mandates" className="flex flex-col gap-3">
        <h3 id="q-mandates" className="text-lg font-semibold">{m("queueMandates")} {mandates && `(${mandates.length})`}</h3>
        {mandatesFailed && <LoadFailed lang={lang} error={mandatesFailed} onRetry={() => void load()} testId="mandates-load-error" />}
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
                <ReviewPanel subjectType="MANDATE" subjectId={x.id} lang={lang} onSubmit={decideMandate(x.id)} onError={showError}>
                  {(submit, ready) => (<>
                    <button type="button" className={primary} disabled={!ready} onClick={() => submit("VERIFY")}>{m("verify")}</button>
                    <ConfirmAction label={m("rejectDecision")} className={secondary} disabled={!ready} lang={lang} onConfirm={() => submit("REJECT")} />
                  </>)}
                </ReviewPanel>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="q-orgs" className="flex flex-col gap-3">
        <h3 id="q-orgs" className="text-lg font-semibold">{m("queueOrganizations")} {orgs && `(${orgs.length})`}</h3>
        {orgsFailed && <LoadFailed lang={lang} error={orgsFailed} onRetry={() => void load()} testId="orgs-load-error" />}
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
                <ReviewPanel subjectType="PARTY" subjectId={o.id} lang={lang} onSubmit={decideLevel(o.id)} onError={showError}>
                  {(submit, ready) => (<>
                    <Field id={`lvl-${o.id}`} label={m("verificationLevel")}>
                      <select id={`lvl-${o.id}`} className={inputClass} value={level} onChange={(e) => setLevel(e.target.value)}>
                        {VERIFICATION_LEVELS.filter((l) => l !== "BASIC").map((l) => (
                          <option key={l} value={l}>{m(`level_${l}` as MessageKey)}</option>
                        ))}
                      </select>
                    </Field>
                    <ConfirmAction label={m("setLevel")} className={primary} disabled={!ready} lang={lang} onConfirm={() => submit(level)} />
                  </>)}
                </ReviewPanel>
              )}
            </li>
          ))}
        </ul>
      </section>

      <h2 className="mt-2 border-b border-[var(--pt-line)] pb-1 text-xl font-semibold">{m("navGroupProperty")}</h2>
      <AdminAssetClaims lang={lang} onMessage={setMessage} />
      <AdminAssetClaims lang={lang} onMessage={setMessage} status="REQUESTED" />
      <h2 className="mt-2 border-b border-[var(--pt-line)] pb-1 text-xl font-semibold">{m("adminGroupPlatform")}</h2>
      <AdminStaffRoles lang={lang} onMessage={setMessage} />
      <AdminContact lang={lang} onMessage={setMessage} />
      <AdminReferenceData lang={lang} onMessage={setMessage} />
    </main>
  );
}
