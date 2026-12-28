"use client";

import { t, type MessageKey } from "@proptech/i18n";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { bff, errorKey } from "@/components/bff";
import { SignInRequired } from "@/components/SignInRequired";
import { Field, inputClass, Notice } from "@/components/Field";
import type { OrganizationSummary } from "@/components/orgTypes";
import { useLang } from "@/components/useLang";
import { WorkspaceShell } from "@/components/WorkspaceShell";
import { useMe } from "@/components/useMe";

/** Redeem a representative invitation code (FR-PRO-02). The code is typed, never put in a URL. */
export default function AcceptInvitationPage() {
  const [lang] = useLang();
  const m = (k: MessageKey) => t(lang, k);
  const { me } = useMe();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);

  const submit = async () => {
    setBusy(true); setError(null);
    const r = await bff<OrganizationSummary>("invitations/accept", { method: "POST", body: { code } });
    setBusy(false);
    if (r.ok) { router.push(`/organizations/${r.data.id}`); return; }
    setError(errorKey(r.status, r.data));
  };

  if (me === null) return <SignInRequired lang={lang} width="max-w-xl" />;

  return (
    <WorkspaceShell lang={lang} title={m("acceptTitle")} subtitle={m("acceptHint")}
      crumbs={[{ label: m("navGroupCompany") }, { label: m("navJoinCompany") }]}>
      <form className="flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4"
        onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <Field id="invitation-code" label={m("invitationCode")}>
          <input id="invitation-code" className={`${inputClass} font-mono text-lg uppercase tracking-widest`}
            value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" autoCapitalize="characters"
            spellCheck={false} placeholder="XXXX-XXXX-XXXX" maxLength={40} required />
        </Field>
        <button type="submit" disabled={busy || code.replace(/[^0-9a-z]/gi, "").length < 12}
          className="rounded-md bg-[var(--pt-brand)] px-3 py-2 font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40">
          {m("acceptInvitation")}
        </button>
        {error && <Notice kind="error" testId="accept-error">{m(error)}</Notice>}
      </form>
    </WorkspaceShell>
  );
}
