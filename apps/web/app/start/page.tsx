"use client";

import { t, type MessageKey } from "@proptech/i18n";
import Link from "next/link";
import { useEffect, useState } from "react";

import { bff } from "@/components/bff";
import { useLang } from "@/components/useLang";
import { useMe } from "@/components/useMe";

/**
 * Guided onboarding (WP-0127, experience map fix A): account → verified email → terms and name → first property.
 * Each step is read from the same records the API enforces, so the guide cannot claim a step the API would refuse.
 */
type StepId = "account" | "verify" | "profile" | "property";
const STEPS: StepId[] = ["account", "verify", "profile", "property"];
const TITLE: Record<StepId, MessageKey> = { account: "startStep1", verify: "startStep2", profile: "startStep3", property: "startStep4" };
const BODY: Record<StepId, MessageKey> = { account: "startStep1Body", verify: "startStep2Body", profile: "startStep3Body", property: "startStep4Body" };

export default function StartPage() {
  const [lang] = useLang();
  const m = (k: MessageKey) => t(lang, k);
  const { me } = useMe();
  const [records, setRecords] = useState<{ profile: boolean; property: boolean } | null>(null);

  useEffect(() => {
    if (!me) return;
    void (async () => {
      const [c, p, a] = await Promise.all([
        bff<{ accepted: boolean }[]>("consents"), bff("profile"), bff<unknown[]>("assets")]);
      // The API needs both consents and a saved profile before it lets a customer add property.
      setRecords({ profile: c.ok && c.data.every((x) => x.accepted) && p.ok, property: a.ok && a.data.length > 0 });
    })();
  }, [me]);

  if (me === undefined || (me && !records)) return <main className="mx-auto max-w-xl px-4 py-6"><p>{m("loading")}</p></main>;

  const done: Record<StepId, boolean> = {
    account: !!me,
    verify: !!me && me.status !== "PENDING_VERIFICATION",
    profile: !!records?.profile,
    property: !!records?.property,
  };
  const next = STEPS.find((s) => !done[s]);
  const returnTo = encodeURIComponent("/start");
  const action: Record<StepId, { href: string; label: MessageKey }> = {
    account: { href: `/auth/login?returnTo=${returnTo}&lang=${lang}`, label: "startStep1Action" },
    verify: { href: `/auth/login?action=verify-email&returnTo=${returnTo}&lang=${lang}`, label: "verifyEmailAction" },
    profile: { href: "/profile", label: "startStep3Action" },
    property: { href: "/assets/new", label: "registerAsset" },
  };
  const count = STEPS.filter((s) => done[s]).length;

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-5 px-4 py-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{m("startTitle")}</h1>
        <p className="text-sm text-[var(--pt-muted)]">{m("startIntro")}</p>
      </header>
      <div className="flex items-center gap-3" data-testid="start-progress" data-done={count}>
        <div role="progressbar" aria-label={m("startProgress")} aria-valuemin={0} aria-valuemax={STEPS.length} aria-valuenow={count}
          className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--pt-line)]">
          <div className="h-full rounded-full bg-[var(--pt-green)]" style={{ width: `${(count / STEPS.length) * 100}%` }} />
        </div>
        <span className="text-sm font-medium tabular-nums">{count}/{STEPS.length}</span>
      </div>
      <ol className="flex flex-col gap-3">
        {STEPS.map((s, i) => {
          const current = s === next;
          return (
            <li key={s} data-testid={`start-step-${s}`} data-done={done[s]} aria-current={current ? "step" : undefined}
              className={`flex gap-3 rounded-lg border p-4 ${current ? "border-[var(--pt-brand)] bg-[var(--pt-surface)]" : "border-[var(--pt-line)]"}`}>
              <span aria-hidden="true" className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 text-sm font-bold ${done[s]
                ? "border-[var(--pt-green)] bg-[var(--pt-green)] text-white" : current
                  ? "border-[var(--pt-brand)] text-[var(--pt-brand)]" : "border-[var(--pt-control)] text-[var(--pt-muted)]"}`}>
                {done[s] ? "✓" : i + 1}
              </span>
              <div className="flex flex-col gap-1">
                <h2 className="font-semibold">
                  {m(TITLE[s])}{done[s] && <span className="sr-only"> ({m("startStepDone")})</span>}
                </h2>
                {!done[s] && <p className="text-sm text-[var(--pt-muted)]">{m(BODY[s])}</p>}
                {current && (
                  <a href={action[s].href} data-testid="start-next"
                    className="mt-1 self-start rounded-md bg-[var(--pt-brand)] px-3 py-2 font-semibold text-[var(--pt-brand-ink)]">
                    {m(action[s].label)}
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {!next && (
        <p role="status" className="rounded-md bg-[var(--pt-surface)] p-3 text-sm" data-testid="start-all-done">
          {m("startAllDone")} <Link href="/assets" className="font-semibold underline">{m("startOpenAssets")}</Link>
        </p>
      )}
    </main>
  );
}
