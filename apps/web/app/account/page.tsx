"use client";

import { t, type MessageKey } from "@proptech/i18n";
import { useState } from "react";

import { useLang } from "@/components/useLang";
import { useMe } from "@/components/useMe";

const STATUS: Record<string, MessageKey> = {
  ACTIVE: "statusActive",
  PENDING_VERIFICATION: "statusPending",
  SUSPENDED: "statusSuspended",
};

export default function AccountPage() {
  const [lang] = useLang();
  const { me, setMe } = useMe();
  const [saving, setSaving] = useState(false);
  const m = (k: MessageKey) => t(lang, k);

  const setPreferred = async (preferred_language: "lo" | "en") => {
    setSaving(true);
    const r = await fetch("/bff/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preferred_language }),
    });
    if (r.ok) setMe(await r.json());
    setSaving(false);
  };

  return (
    <main className="mx-auto max-w-xl px-4 py-6">
      <h1 className="mb-4 text-2xl font-semibold">{m("account")}</h1>
      {me === undefined && <p>{m("loading")}</p>}
      {me === null && (
        <p data-testid="signed-out">
          {m("signInRequired")}{" "}
          <a className="underline" href={`/auth/login?returnTo=/account&lang=${lang}`}>{m("signIn")}</a>
        </p>
      )}
      {me && (
        <dl data-testid="account" className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4">
          <dt className="font-medium">{m("accountStatus")}</dt>
          <dd data-testid="account-status" data-status={me.status}>{m(STATUS[me.status] ?? "statusSuspended")}</dd>
          <dt className="font-medium">{m("accountRef")}</dt>
          <dd><code data-testid="account-ref" className="select-all break-all text-sm">{me.account_id}</code></dd>
          <dt className="font-medium">{m("roles")}</dt>
          <dd>{me.roles.filter((r) => ["customer", "valuation_officer", "platform_admin"].includes(r)).map((r) => m(`accountRole_${r}` as MessageKey)).join(", ")}</dd>
          <dt className="font-medium">{m("preferredLanguage")}</dt>
          <dd className="flex gap-2">
            {(["lo", "en"] as const).map((l) => (
              <button key={l} type="button" disabled={saving} aria-pressed={me.preferred_language === l}
                onClick={() => setPreferred(l)}
                className={`rounded-md border px-3 py-1 ${me.preferred_language === l
                  ? "border-[var(--pt-brand)] bg-[var(--pt-brand)] text-[var(--pt-brand-ink)]"
                  : "border-[var(--pt-line)]"}`}>
                {l === "lo" ? "ລາວ" : "English"}
              </button>
            ))}
          </dd>
        </dl>
      )}
      {me?.status === "PENDING_VERIFICATION" && (
        <p role="status" className="mt-3 rounded-md bg-[var(--pt-warn-bg)] p-3 text-sm">{m("pendingHelp")}</p>
      )}
    </main>
  );
}
