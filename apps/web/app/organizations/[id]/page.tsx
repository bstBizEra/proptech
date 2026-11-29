"use client";

import type { ConfirmedLocation } from "@proptech/api-client";
import { displayName, t, type MessageKey } from "@proptech/i18n";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { Field, inputClass, Notice } from "@/components/Field";
import { DocumentsPanel } from "@/components/DocumentsPanel";
import { InvitationsPanel } from "@/components/company/InvitationsPanel";
import { LoadFailed } from "@/components/LoadFailed";
import { LocationPicker } from "@/components/LocationPicker";
import type { Organization, Representative } from "@/components/orgTypes";
import { useLang } from "@/components/useLang";

export default function OrganizationPage() {
  const { id } = useParams<{ id: string }>();
  const [lang] = useLang();
  const m = (k: MessageKey) => t(lang, k);
  const [org, setOrg] = useState<Organization | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const [reps, setReps] = useState<Representative[]>([]);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ legal_name_en: "", tax_id: "" });
  const [pickingAddress, setPickingAddress] = useState(false);
  const [addressLine, setAddressLine] = useState("");
  const [message, setMessage] = useState<{ kind: "error" | "ok"; key: MessageKey } | null>(null);

  const load = useCallback(async () => {
    const r = await bff<Organization>(`organizations/${id}`);
    if (!r.ok) {                               // 404/403: not found; anything else can be retried (WP-0040)
      if (r.status === 404 || r.status === 403) setNotFound(true); else setFailed(errorKey(r.status, r.data));
      return;
    }
    setOrg(r.data);
    setDraft({ legal_name_en: r.data.legal_name_en ?? "", tax_id: r.data.tax_id ?? "" });
    setAddressLine(r.data.registered_address?.address_line ?? "");
    const reps = await bff<Representative[]>(`organizations/${id}/representatives`);
    setFailed(reps.ok ? null : errorKey(reps.status, reps.data));
    if (reps.ok) setReps(reps.data);
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  const saveEdit = async () => {
    const r = await bff<Organization>(`organizations/${id}`, { method: "PATCH",
      body: { legal_name_en: draft.legal_name_en || null, tax_id: draft.tax_id || null } });
    if (r.ok) { setOrg(r.data); setEditing(false); setMessage({ kind: "ok", key: "saved" }); }
    else setMessage({ kind: "error", key: errorKey(r.status, r.data) });
  };

  const saveAddress = useCallback(async (loc: ConfirmedLocation) => {
    const r = await bff(`organizations/${id}/registered-address`, { method: "PUT", body: {
      province_id: loc.province_id, district_id: loc.district_id, village_id: loc.village_id,
      village_missing_reason: loc.village_missing_reason, address_line: addressLine || null,
      point: loc.point, point_source: loc.point_source,
    } });
    if (r.ok) { setPickingAddress(false); setMessage({ kind: "ok", key: "saved" }); await load(); }
    else setMessage({ kind: "error", key: errorKey(r.status, r.data) });
  }, [id, addressLine, load]);

  if (notFound) return <main className="mx-auto max-w-3xl px-4 py-6"><Notice kind="error" testId="org-not-found">404</Notice></main>;
  if (!org) return <main className="mx-auto max-w-3xl px-4 py-6">
    {failed ? <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="org-load-error" /> : m("loading")}</main>;
  const addr = org.registered_address;
  const name = (u: { name_lo: string | null; name_en: string | null }) => displayName(u, lang).text;

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6">
      <header>
        <h1 className="text-2xl font-semibold" data-testid="org-name">{org.legal_name_lo}</h1>
        {org.legal_name_en && <p className="text-[var(--pt-muted)]">{org.legal_name_en}</p>}
      </header>
      {message && <Notice kind={message.kind} testId="org-message">{m(message.key)}</Notice>}

      <section className="grid gap-4 md:grid-cols-2">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4">
          <dt className="font-medium">{m("enterpriseForm")}</dt><dd>{m(`form_${org.enterprise_form}` as MessageKey)}</dd>
          <dt className="font-medium">{m("registrationNumber")}</dt><dd data-testid="org-reg">{org.registration_number}</dd>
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
              <Field id="edit_en" label={m("legalNameEn")}>
                <input id="edit_en" className={inputClass} value={draft.legal_name_en}
                  onChange={(e) => setDraft({ ...draft, legal_name_en: e.target.value })} />
              </Field>
              <Field id="edit_tin" label={m("taxId")}>
                <input id="edit_tin" className={inputClass} value={draft.tax_id}
                  onChange={(e) => setDraft({ ...draft, tax_id: e.target.value })} />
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

      <section aria-labelledby="addr-h" className="flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4">
        <h2 id="addr-h" className="font-semibold">{m("registeredAddress")}</h2>
        {addr ? (
          <p data-testid="org-address">
            {addr.address_line ? `${addr.address_line}, ` : ""}
            {addr.village ? `${name(addr.village)}, ` : ""}{name(addr.district)}, {name(addr.province)}
          </p>
        ) : <p className="text-[var(--pt-muted)]">{m("noAddress")}</p>}
        {!pickingAddress ? (
          <button type="button" onClick={() => setPickingAddress(true)} className="self-start rounded-md border border-[var(--pt-brand)] px-3 py-1.5 text-[var(--pt-brand)]">
            {m("setAddress")}
          </button>
        ) : (
          <>
            <Field id="address_line" label={m("addressLine")}>
              <input id="address_line" className={inputClass} value={addressLine} onChange={(e) => setAddressLine(e.target.value)} />
            </Field>
            <LocationPicker embedded onConfirm={saveAddress} />
          </>
        )}
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <DocumentsPanel subjectType="PARTY" subjectId={org.id} lang={lang} testId="org-docs"
          types={["ENTERPRISE_REGISTRATION_CERTIFICATE", "TAX_REGISTRATION_CERTIFICATE", "OTHER"]}
          title="companyDocuments" hint="companyDocumentsHint" />
        <DocumentsPanel subjectType="MANDATE" subjectId={org.my_mandate.id} lang={lang} testId="role-docs"
          types={["AUTHORIZATION_LETTER", "PERSONAL_ID", "OTHER"]}
          title="myRoleDocuments" hint="myRoleDocumentsHint" />
      </section>

      <InvitationsPanel orgId={org.id} canManage={org.my_mandate.status === "VERIFIED"} lang={lang} />
    </main>
  );
}
