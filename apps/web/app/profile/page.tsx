"use client";

import { phoneValid } from "@proptech/api-client";
import { t, type MessageKey } from "@proptech/i18n";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { AddressCard } from "@/components/AddressCard";
import { SignInRequired } from "@/components/SignInRequired";
import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { Field, inputClass, Notice } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { type Address } from "@/components/orgTypes";
import { useLang } from "@/components/useLang";

interface Consent { document: "TERMS" | "PRIVACY"; version: string; accepted: boolean }
interface Person { name_lo: string; name_en: string | null; phone: string | null; occupation: string | null }
// Fields this form edits. The API rejects anything else (e.g. verification_level), so a
// loaded profile must be narrowed before it is sent back.
const EDITABLE = ["name_lo", "name_en", "phone", "occupation"] as const;
const pick = (data: Record<string, unknown>): Person =>
  Object.fromEntries(EDITABLE.map((k) => [k, (data[k] as string | null) ?? ""])) as unknown as Person;

export default function ProfilePage() {
  const [lang] = useLang();
  const m = (k: MessageKey) => t(lang, k);
  const [consents, setConsents] = useState<Consent[] | null>(null);
  const [person, setPerson] = useState<Person>({ name_lo: "", name_en: "", phone: "", occupation: "" });
  const [signedOut, setSignedOut] = useState(false);
  const [message, setMessage] = useState<{ kind: "error" | "ok"; key: MessageKey } | null>(null);
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const [hasProfile, setHasProfile] = useState(false);
  const [address, setAddress] = useState<Address | null>(null);

  // A failed load is shown and blocks saving: saving an empty form over an unloaded profile would erase it (WP-0040).
  // 404 on profile means "no profile yet" (first visit), not a failure.
  const load = async () => {
    const [c, p, a] = await Promise.all([bff<Consent[]>("consents"), bff<Record<string, unknown>>("profile"),
      bff<Address>("profile/address")]);
    if (c.status === 401) { setSignedOut(true); return; }
    // 404 on the home address likewise means "not set yet" (WP-0072).
    const bad = !c.ok ? c : !p.ok && p.status !== 404 ? p : !a.ok && a.status !== 404 ? a : null;
    setFailed(bad ? errorKey(bad.status, bad.data) : null);
    if (c.ok) setConsents(c.data);
    if (p.ok) setPerson(pick(p.data));
    setHasProfile(p.ok);
    setAddress(a.ok ? a.data : null);
  };
  useEffect(() => { void load(); }, []);

  const accept = async (c: Consent) => {
    const mark = (accepted: boolean) =>
      setConsents((cs) => cs?.map((x) => (x.document === c.document ? { ...x, accepted } : x)) ?? null);
    mark(true); // immediate feedback; reverted if the server does not record it
    const r = await bff("consents", { method: "POST", body: { document: c.document, version: c.version } });
    if (!r.ok) { mark(false); setMessage({ kind: "error", key: errorKey(r.status, r.data) }); }
  };

  const save = async () => {
    const body = Object.fromEntries(EDITABLE.map((k) => [k, person[k] === "" ? null : person[k]]));
    const r = await bff<Person>("profile", { method: "PUT", body });
    setMessage(r.ok ? { kind: "ok", key: "saved" } : { kind: "error", key: errorKey(r.status, r.data) });
    if (r.ok) setHasProfile(true);
  };

  const addressSaved = useCallback(async (ok: boolean, error?: ErrorKey) => {
    setMessage(ok ? { kind: "ok", key: "saved" } : { kind: "error", key: error! });
    if (ok) { const a = await bff<Address>("profile/address"); if (a.ok) setAddress(a.data); }
  }, []);

  if (signedOut) return <SignInRequired lang={lang} width="max-w-xl" />;
  const allAccepted = consents?.every((c) => c.accepted) ?? false;
  const phoneOk = phoneValid(person.phone ?? "");   // WP-0143

  const consentBox = (
    <section aria-labelledby="consent-h" data-testid="consents"
      className="flex flex-col gap-2 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4">
      <h2 id="consent-h" className="font-semibold">{m("consentTitle")}</h2>
      <p className="text-xs text-[var(--pt-muted)]">{m("draftNotice")}</p>
      {consents?.map((c) => (
        <label key={c.document} className="flex items-start gap-2">
          <input type="checkbox" className="mt-1 accent-[var(--pt-brand)]" checked={c.accepted} disabled={c.accepted}
            onChange={() => accept(c)} data-testid={`consent-${c.document}`} />
          <span className="flex flex-wrap items-baseline gap-x-2">
            <span>{m(`accept${c.document}` as MessageKey)}</span>
            {/* Accepted documents say so in words, so the locked box reads as done rather than broken. */}
            <span className="whitespace-nowrap text-xs text-[var(--pt-muted)]">
              {c.accepted ? `${m("consentsAccepted")} · ${c.version}` : `(${c.version})`}</span>
          </span>
        </label>
      ))}
    </section>
  );

  return (
    <WorkspaceShell lang={lang} title={m("navProfile")} crumbs={[{ label: m("navGroupMe") }, { label: m("navProfile") }]}
      actions={
        // ERP control panel: the form's one main action sits with the title, always in view.
        <button type="submit" form="profile-form" disabled={!allAccepted || !!failed || !phoneOk}
          className="min-h-11 rounded-md bg-[var(--pt-brand)] px-5 font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40 lg:min-h-9">
          {m("save")}
        </button>}>
      {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="profile-load-error" />}
      {message && <Notice kind={message.kind} testId="profile-message">{m(message.key)}</Notice>}

      {/* Desktop: details on the left, home address and its map on the right, both in view.
          Phone and tablet: one column - details, then address and map, then terms. */}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-[auto_1fr]">
        <div className="flex min-w-0 flex-col gap-5">
          {!allAccepted && consentBox}

          <form id="profile-form" aria-labelledby="details-h" className="flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4"
            onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <h2 id="details-h" className="font-semibold">{m("personalDetails")}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="name_lo" label={`${m("nameLo")} *`}>
                <input id="name_lo" required autoComplete="name" className={inputClass} value={person.name_lo ?? ""} disabled={!allAccepted}
                  onChange={(e) => setPerson({ ...person, name_lo: e.target.value })} />
              </Field>
              <Field id="name_en" label={m("nameEn")}>
                <input id="name_en" className={inputClass} value={person.name_en ?? ""} disabled={!allAccepted}
                  onChange={(e) => setPerson({ ...person, name_en: e.target.value })} />
              </Field>
              <Field id="phone" label={m("phone")}>
                <input id="phone" type="tel" inputMode="tel" autoComplete="tel" className={inputClass} value={person.phone ?? ""}
                  disabled={!allAccepted} aria-invalid={!phoneOk || undefined}
                  aria-describedby={phoneOk ? "phone-hint" : "phone-hint phone-error"}
                  onChange={(e) => setPerson({ ...person, phone: e.target.value })} />
                <p id="phone-hint" className="text-xs text-[var(--pt-muted)]">{m("phoneHint")}</p>
                {!phoneOk && <p id="phone-error" className="text-xs" role="alert" data-testid="phone-error">{m("phoneInvalid")}</p>}
              </Field>
              <Field id="occupation" label={m("occupation")}>
                <input id="occupation" className={inputClass} value={person.occupation ?? ""} disabled={!allAccepted}
                  onChange={(e) => setPerson({ ...person, occupation: e.target.value })} />
              </Field>
            </div>
          </form>

        </div>

        <div className="flex min-w-0 flex-col gap-2 lg:sticky lg:top-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          {/* Home address (WP-0072, gap G6): saved once the profile exists; the API answers 409 before that. */}
          <AddressCard lang={lang} title="homeAddress" address={address} testId="home-address" putPath="profile/address"
            disabled={!hasProfile || !!failed} onResult={addressSaved} />
          {!hasProfile && <p className="text-xs text-[var(--pt-muted)]" data-testid="home-address-needs-profile">{m("homeAddressNeedsProfile")}</p>}
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          {allAccepted && consentBox}
          {/* WP-0127: once the profile is saved, point to the next step of the guide (a link, so Save stays the one main button). */}
          {hasProfile && allAccepted && (
            <Link href="/start" data-testid="profile-next" className="self-start font-semibold text-[var(--pt-brand)] underline">
              {m("profileNext")}
            </Link>
          )}
        </div>

      </div>
    </WorkspaceShell>
  );
}
