"use client";

import { isoToDmy, type AssetSummary } from "@proptech/api-client";
import { displayName, t, type MessageKey } from "@proptech/i18n";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { AddressCard } from "@/components/AddressCard";
import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { Field, inputClass, Notice } from "@/components/Field";
import { DateInput } from "@/components/DateInput";
import { DocumentsPanel } from "@/components/DocumentsPanel";
import { InvitationsPanel } from "@/components/company/InvitationsPanel";
import { LoadFailed } from "@/components/LoadFailed";
import { ENTERPRISE_FORMS, type Organization, type Representative } from "@/components/orgTypes";
import { useLang } from "@/components/useLang";
import { StatusChip, WorkspaceShell } from "@/components/WorkspaceShell";

export default function OrganizationPage() {
  const { id } = useParams<{ id: string }>();
  const [lang] = useLang();
  const m = (k: MessageKey) => t(lang, k);
  const [org, setOrg] = useState<Organization | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const [reps, setReps] = useState<Representative[]>([]);
  const [assets, setAssets] = useState<AssetSummary[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Draft>(toDraft(null));
  const [message, setMessage] = useState<{ kind: "error" | "ok"; key: MessageKey } | null>(null);

  const load = useCallback(async () => {
    const r = await bff<Organization>(`organizations/${id}`);
    if (!r.ok) {                               // 404/403: not found; anything else can be retried (WP-0040)
      if (r.status === 404 || r.status === 403) setNotFound(true); else setFailed(errorKey(r.status, r.data));
      return;
    }
    setOrg(r.data);
    setDraft(toDraft(r.data));
    const reps = await bff<Representative[]>(`organizations/${id}/representatives`);
    setFailed(reps.ok ? null : errorKey(reps.status, reps.data));
    if (reps.ok) setReps(reps.data);
    // WP-0141: the company's properties are the caller's assets this company holds a relationship on.
    const a = await bff<AssetSummary[]>("assets");
    if (a.ok) setAssets(a.data.filter((x) => x.my_relationships.some((rel) => rel.party_id === r.data.id)));
    else setFailed(errorKey(a.status, a.data));
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  const saveEdit = async () => {
    // Send only changed fields: the API refuses registration_number/enterprise_form keys once verified.
    const before = toDraft(org);
    const body = Object.fromEntries((Object.keys(draft) as (keyof Draft)[])
      .filter((k) => draft[k] !== before[k]).map((k) => [k, draft[k] === "" ? null : draft[k]]));
    if (Object.keys(body).length === 0) { setEditing(false); return; }
    const r = await bff<Organization>(`organizations/${id}`, { method: "PATCH", body });
    if (r.ok) { setOrg(r.data); setEditing(false); setMessage({ kind: "ok", key: "saved" }); }
    else setMessage({ kind: "error", key: errorKey(r.status, r.data) });
  };

  const addressSaved = useCallback(async (ok: boolean, error?: ErrorKey) => {
    setMessage(ok ? { kind: "ok", key: "saved" } : { kind: "error", key: error! });
    if (ok) await load();
  }, [load]);

  if (notFound) return <main className="mx-auto max-w-3xl px-4 py-6"><Notice kind="error" testId="org-not-found">{m("notFoundHere")} <a className="font-semibold underline" href="/organizations">{m("backToList")}</a></Notice></main>;
  if (!org) return <main className="mx-auto max-w-3xl px-4 py-6">
    {failed ? <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="org-load-error" /> : m("loading")}</main>;
  const locked = org.verification_level !== "BASIC"; // mirrors the API lock on registration details
  const edit = (k: keyof Draft) => (e: { target: { value: string } }) => setDraft({ ...draft, [k]: e.target.value });

  return (
    <WorkspaceShell lang={lang} title={org.legal_name_lo} titleTestId="org-name"
      crumbs={[{ label: m("navGroupCompany") }, { label: m("navOrganizations"), href: "/organizations" }, { label: org.legal_name_lo }]}
      status={<StatusChip tone={org.verification_level === "BASIC" ? "muted" : "ok"}>{m(`level_${org.verification_level}` as MessageKey)}</StatusChip>}>
      {org.legal_name_en && <p className="-mt-2 text-[var(--pt-muted)]">{org.legal_name_en}</p>}
      {message && <Notice kind={message.kind} testId="org-message">{m(message.key)}</Notice>}
      {org.verification_level === "BASIC" && (
        <section className="rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4" data-testid="org-next">
          <h2 className="font-semibold">{m("orgNextSteps")}</h2>
          <ol className="list-decimal ps-5 text-sm">
            <li>{m("orgNextDocs")}</li><li>{m("orgNextAssets")}</li><li>{m("orgNextInvite")}</li>
          </ol>
        </section>
      )}

      <section className="grid gap-4 md:grid-cols-2">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4">
          <dt className="font-medium">{m("enterpriseForm")}</dt><dd>{m(`form_${org.enterprise_form}` as MessageKey)}</dd>
          <dt className="font-medium">{m("registrationNumber")}</dt><dd data-testid="org-reg">{org.registration_number}</dd>
          <dt className="font-medium">{m("registrationDate")}</dt><dd data-testid="org-rdate">{org.registration_date ? isoToDmy(org.registration_date) : "—"}</dd>
          <dt className="font-medium">{m("taxId")}</dt><dd data-testid="org-tin">{org.tax_id ?? "—"}</dd>
          <dt className="font-medium">{m("verificationLevel")}</dt>
          <dd data-testid="org-level">{m(`level_${org.verification_level}` as MessageKey)}</dd>
          <dt className="font-medium">{m("mandateStatus")}</dt>
          <dd data-testid="org-mandate">{m(`role_${org.my_mandate.role}` as MessageKey)} · {m(`mandate_${org.my_mandate.status}` as MessageKey)}</dd>
        </dl>

        <div className="flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4">
          {!editing ? (
            <button type="button" onClick={() => setEditing(true)} className="self-start rounded-md border border-[var(--pt-line)] px-3 py-1.5">
              {m("edit")}
            </button>
          ) : (
            <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void saveEdit(); }}>
              <Field id="edit_lo" label={`${m("legalNameLo")} *`}>
                <input id="edit_lo" required className={inputClass} value={draft.legal_name_lo} onChange={edit("legal_name_lo")} />
              </Field>
              <Field id="edit_en" label={m("legalNameEn")}>
                <input id="edit_en" className={inputClass} value={draft.legal_name_en} onChange={edit("legal_name_en")} />
              </Field>
              <Field id="edit_form" label={`${m("enterpriseForm")} *`}>
                <select id="edit_form" disabled={locked} className={inputClass} value={draft.enterprise_form} onChange={edit("enterprise_form")}>
                  {ENTERPRISE_FORMS.map((f) => <option key={f} value={f}>{m(`form_${f}` as MessageKey)}</option>)}
                </select>
              </Field>
              <Field id="edit_reg" label={`${m("registrationNumber")} *`}>
                <input id="edit_reg" required disabled={locked} className={inputClass} value={draft.registration_number}
                  onChange={edit("registration_number")} />
              </Field>
              {locked && <p className="text-sm text-[var(--pt-muted)]" data-testid="edit-locked">{m("errLocked")}</p>}
              <Field id="edit_rdate" label={m("registrationDate")}>
                <DateInput id="edit_rdate" value={draft.registration_date} invalidText={m("dateInvalid")}
                  onChange={(iso) => setDraft({ ...draft, registration_date: iso })} />
              </Field>
              <Field id="edit_tin" label={m("taxId")}>
                <input id="edit_tin" inputMode="numeric" className={inputClass} value={draft.tax_id} onChange={edit("tax_id")} />
              </Field>
              <div className="flex gap-2">
                <button type="submit" className="rounded-md bg-[var(--pt-brand)] px-3 py-1.5 text-[var(--pt-brand-ink)]">{m("save")}</button>
                <button type="button" onClick={() => setEditing(false)} className="rounded-md border border-[var(--pt-line)] px-3 py-1.5">{m("cancel")}</button>
              </div>
            </form>
          )}
          <h2 className="font-semibold">{m("representatives")}</h2>
          {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="org-load-error" />}
          <ul data-testid="reps">
            {reps.map((r) => (
              <li key={r.mandate_id}>{r.name_lo}{r.is_me ? ` (${m("you")})` : ""} — {m(`role_${r.role}` as MessageKey)}, {m(`mandate_${r.status}` as MessageKey)}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="flex flex-col gap-2 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4" data-testid="org-assets">
        <h2 className="font-semibold">{m("companyAssets")}</h2>
        {assets?.length === 0 && <p className="text-sm text-[var(--pt-muted)]">{m("noCompanyAssets")}</p>}
        <ul className="flex flex-col gap-1 text-sm">
          {assets?.map((a) => (
            <li key={a.id}>
              <a className="font-semibold underline" href={`/assets/${a.id}`}>{a.nickname || a.asset_code}</a>
              {" "}· {m(`atype_${a.asset_type}` as MessageKey)} · {displayName(a.district, lang).text}
            </li>
          ))}
        </ul>
        <a className="self-start text-sm font-semibold text-[var(--pt-brand)] underline" href="/assets/new" data-testid="add-company-asset">
          {m("addCompanyAsset")}</a>
      </section>

      <AddressCard lang={lang} title="registeredAddress" address={org.registered_address} testId="org-address"
        putPath={`organizations/${id}/registered-address`} onResult={addressSaved} />

      <section className="grid gap-4 md:grid-cols-2">
        <DocumentsPanel subjectType="PARTY" subjectId={org.id} lang={lang} testId="org-docs"
          types={["ENTERPRISE_REGISTRATION_CERTIFICATE", "TAX_REGISTRATION_CERTIFICATE", "OTHER"]}
          title="companyDocuments" hint="companyDocumentsHint" />
        <DocumentsPanel subjectType="MANDATE" subjectId={org.my_mandate.id} lang={lang} testId="role-docs"
          types={["AUTHORIZATION_LETTER", "PERSONAL_ID", "OTHER"]}
          title="myRoleDocuments" hint="myRoleDocumentsHint" />
      </section>

      <InvitationsPanel orgId={org.id} lang={lang} />
    </WorkspaceShell>
  );
}

type Draft = { legal_name_lo: string; legal_name_en: string; enterprise_form: string; registration_number: string;
               registration_date: string; tax_id: string };

function toDraft(o: Organization | null): Draft {
  return { legal_name_lo: o?.legal_name_lo ?? "", legal_name_en: o?.legal_name_en ?? "",
           enterprise_form: o?.enterprise_form ?? "", registration_number: o?.registration_number ?? "",
           registration_date: o?.registration_date ?? "", tax_id: o?.tax_id ?? "" };
}
