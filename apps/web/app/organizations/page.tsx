"use client";

import { t, type MessageKey } from "@proptech/i18n";
import { useEffect, useMemo, useState } from "react";

import { DateInput } from "@/components/DateInput";
import { SignInRequired } from "@/components/SignInRequired";
import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { Field, inputClass, Notice } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";
import { ENTERPRISE_FORMS, MANDATE_ROLES, type Organization, type OrganizationSummary } from "@/components/orgTypes";
import { useLang } from "@/components/useLang";
import { StatusChip, WorkspaceShell } from "@/components/WorkspaceShell";

const EMPTY = { legal_name_lo: "", legal_name_en: "", enterprise_form: "LIMITED_COMPANY", registration_number: "",
                registration_date: "", tax_id: "", my_role: "OWNER" };

export default function OrganizationsPage() {
  const [lang] = useLang();
  const m = (k: MessageKey) => t(lang, k);
  const [orgs, setOrgs] = useState<OrganizationSummary[] | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState<MessageKey | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const [query, setQuery] = useState("");

  // A failed load is shown with Try again, never handed to the list as data (WP-0103).
  const load = async () => {
    const r = await bff<OrganizationSummary[]>("organizations");
    if (r.status === 401) { setSignedOut(true); return; }
    setFailed(r.ok ? null : errorKey(r.status, r.data));
    if (r.ok) setOrgs(r.data);
  };
  useEffect(() => { void load(); }, []);

  const submit = async () => {
    setError(null);
    const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v === "" ? null : v]));
    const r = await bff<Organization>("organizations", { method: "POST", body });
    if (r.ok) { window.location.href = `/organizations/${r.data.id}`; return; }
    setError(errorKey(r.status, r.data));
  };
  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  const name = (o: OrganizationSummary) => (lang === "lo" ? o.legal_name_lo : o.legal_name_en ?? o.legal_name_lo);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? orgs?.filter((o) => `${o.legal_name_lo} ${o.legal_name_en ?? ""}`.toLowerCase().includes(q)) : orgs;
  }, [orgs, query]);

  if (signedOut) return <SignInRequired lang={lang} />;

  return (
    <WorkspaceShell lang={lang} title={m("navOrganizations")} crumbs={[{ label: m("navGroupCompany") }, { label: m("navOrganizations") }]}
      status={orgs ? <StatusChip>{orgs.length}</StatusChip> : undefined}
      actions={<a href="/invitations/accept" data-testid="have-code"
        className="flex min-h-11 items-center rounded-md border border-[var(--pt-line)] px-3 text-sm font-medium lg:min-h-9">{m("haveCode")}</a>}>
    {/* ERP list view with a quick-create panel beside it (stacked below 1024 px). */}
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
      <section aria-labelledby="orgs-list-h" className="flex min-w-0 flex-col gap-3">
        <h2 id="orgs-list-h" className="sr-only">{m("navOrganizations")}</h2>
        {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="orgs-load-error" />}
        {orgs && orgs.length > 0 && (
          <input type="search" aria-label={m("searchCompanies")} placeholder={m("searchCompanies")} value={query}
            onChange={(e) => setQuery(e.target.value)} className={`${inputClass} sm:max-w-sm`} data-testid="org-search" />
        )}
        {orgs?.length === 0 && <p className="text-[var(--pt-muted)]" data-testid="no-orgs">{m("noOrganizations")}</p>}
        {shown && shown.length === 0 && orgs && orgs.length > 0 && <p className="text-[var(--pt-muted)]">{m("noMatches")}</p>}
        <div data-testid="org-list">
          {/* Wide screens: a table, one company per row. */}
          {shown && shown.length > 0 && (
            <div className="hidden overflow-hidden rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--pt-line)] bg-[var(--pt-brand-tint)] text-xs uppercase tracking-wide text-[var(--pt-muted)]">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-semibold">{m("colName")}</th>
                    <th scope="col" className="px-3 py-2 font-semibold">{m("enterpriseForm")}</th>
                    <th scope="col" className="px-3 py-2 font-semibold">{m("myRole")}</th>
                    <th scope="col" className="px-3 py-2 font-semibold">{m("verificationLevel")}</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((o) => (
                    <tr key={o.id} className="border-b border-[var(--pt-line)] last:border-0 hover:bg-[var(--pt-brand-tint)]">
                      <td className="px-3 py-2.5"><a href={`/organizations/${o.id}`} className="font-semibold text-[var(--pt-brand)] hover:underline">{name(o)}</a></td>
                      <td className="px-3 py-2.5">{m(`form_${o.enterprise_form}` as MessageKey)}</td>
                      <td className="px-3 py-2.5">{m(`role_${o.my_mandate.role}` as MessageKey)}
                        <span className="block text-xs text-[var(--pt-muted)]">{m(`mandate_${o.my_mandate.status}` as MessageKey)}</span></td>
                      <td className="px-3 py-2.5">{m(`level_${o.verification_level}` as MessageKey)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {/* Phones: the same rows as cards. */}
          <ul className="flex flex-col gap-2 md:hidden">
            {shown?.map((o) => (
              <li key={o.id}>
                <a href={`/organizations/${o.id}`}
                  className="block rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-3 hover:border-[var(--pt-brand)]">
                  <p className="font-semibold">{name(o)}</p>
                  <p className="text-sm text-[var(--pt-muted)]">
                    {m(`form_${o.enterprise_form}` as MessageKey)} · {m(`role_${o.my_mandate.role}` as MessageKey)} ·{" "}
                    {m(`mandate_${o.my_mandate.status}` as MessageKey)}
                  </p>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <form aria-labelledby="new-org-h" onSubmit={(e) => { e.preventDefault(); void submit(); }}
        className="flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4">
        <h2 id="new-org-h" className="text-lg font-semibold">{m("registerCompany")}</h2>
        <Field id="legal_name_lo" label={`${m("legalNameLo")} *`}>
          <input id="legal_name_lo" required className={inputClass} value={form.legal_name_lo} onChange={set("legal_name_lo")} />
        </Field>
        <Field id="legal_name_en" label={m("legalNameEn")}>
          <input id="legal_name_en" className={inputClass} value={form.legal_name_en} onChange={set("legal_name_en")} />
        </Field>
        <Field id="enterprise_form" label={`${m("enterpriseForm")} *`}>
          <select id="enterprise_form" className={inputClass} value={form.enterprise_form} onChange={set("enterprise_form")}>
            {ENTERPRISE_FORMS.map((f) => <option key={f} value={f}>{m(`form_${f}` as MessageKey)}</option>)}
          </select>
        </Field>
        <Field id="registration_number" label={`${m("registrationNumber")} *`}>
          <input id="registration_number" required className={inputClass} value={form.registration_number}
            onChange={set("registration_number")} />
        </Field>
        <Field id="tax_id" label={m("taxId")}>
          <input id="tax_id" inputMode="numeric" className={inputClass} value={form.tax_id} onChange={set("tax_id")}
            pattern="[0-9\s.\-]*" />
        </Field>
        <Field id="registration_date" label={m("registrationDate")}>
          <DateInput id="registration_date" value={form.registration_date} invalidText={m("dateInvalid")}
            onChange={(iso) => set("registration_date")({ target: { value: iso } })} />
        </Field>
        <Field id="my_role" label={m("myRole")}>
          <select id="my_role" className={inputClass} value={form.my_role} onChange={set("my_role")}>
            {MANDATE_ROLES.map((r) => <option key={r} value={r}>{m(`role_${r}` as MessageKey)}</option>)}
          </select>
        </Field>
        <button type="submit" className="rounded-md bg-[var(--pt-brand)] px-3 py-2 font-semibold text-[var(--pt-brand-ink)]">
          {m("registerCompany")}
        </button>
        {error && (
          <Notice kind="error" testId="org-error">
            {m(error)}{" "}
            {(error === "errNeedProfile" || error === "errNeedConsent") && <a className="underline" href="/profile">{m("navProfile")}</a>}
          </Notice>
        )}
      </form>
    </div>
    </WorkspaceShell>
  );
}
