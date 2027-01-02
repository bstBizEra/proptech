"use client";

import type { Plan, Subscription } from "@proptech/api-client";
import { t, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { ConfirmAction } from "@/components/ConfirmAction";
import { Notice } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";
import { PlanFacts, SubscriptionFacts } from "@/components/Plans";
import { SignInRequired } from "@/components/SignInRequired";
import { useLang } from "@/components/useLang";
import { useMe } from "@/components/useMe";
import { primaryAction, secondaryAction, WorkspaceShell } from "@/components/WorkspaceShell";

const CARD = "flex flex-col items-start gap-2 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4";

/** Plans on offer and my subscriptions (WP-0163). BizProp+ takes no money: the plan says how to pay. */
export default function SubscriptionsPage() {
  const [lang] = useLang();
  const m = (k: MessageKey) => t(lang, k);
  const { me } = useMe();
  const [data, setData] = useState<{ plans: Plan[]; mine: Subscription[] } | null>(null);
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const [message, setMessage] = useState<{ kind: "error" | "ok"; key: MessageKey } | null>(null);
  const load = useCallback(async () => {
    const [plans, mine] = await Promise.all([bff<Plan[]>("plans"), bff<Subscription[]>("my/subscriptions")]);
    const bad = [plans, mine].find((r) => !r.ok);
    setFailed(bad ? errorKey(bad.status, bad.data) : null);
    if (!bad) setData({ plans: plans.data, mine: mine.data });
  }, []);
  const signedIn = !!me;
  useEffect(() => { if (signedIn) void load(); }, [signedIn, load]);
  const act = async (path: string, init: { method: string; body?: unknown }, done: MessageKey) => {
    const r = await bff(path, init);
    setMessage(r.ok ? { kind: "ok", key: done } : { kind: "error", key: errorKey(r.status, r.data) });
    await load();
  };

  if (me === null) return <SignInRequired lang={lang} />;
  return (
    <WorkspaceShell lang={lang} title={m("navSubscriptions")} crumbs={[{ label: m("navGroupMe") }, { label: m("navSubscriptions") }]}>
      {message && <Notice kind={message.kind} testId="subscriptions-message">{m(message.key)}</Notice>}
      {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="subscriptions-load-error" />}
      {data && data.mine.length > 0 && (
        <section className="flex flex-col gap-3" aria-label={m("subscriptionsMine")}>
          <h2 className="text-lg font-semibold">{m("subscriptionsMine")}</h2>
          <ul className="flex flex-col gap-3">
            {data.mine.map((s) => (
              <li key={s.id} className={CARD} data-testid="my-subscription">
                <SubscriptionFacts sub={s} lang={lang} />
                {s.status === "REQUESTED" && (
                  <>
                    <div className="w-full rounded-md bg-[var(--pt-brand-tint)] p-3 text-sm">
                      <p className="font-medium">{m("planHowToPay")}</p>
                      <p className="whitespace-pre-line break-words">{s.plan.how_to_pay}</p>
                      <p className="mt-2">{m("subscriptionPayNote")}</p>
                    </div>
                    <ConfirmAction label={m("plotCancel")} className={secondaryAction} lang={lang} testId="subscription-cancel" ask="subscriptionCancelAsk" yesLabel="plotCancelYes"
                      onConfirm={() => void act(`my/subscriptions/${s.id}`, { method: "DELETE" }, "plotCancelled")} />
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {data && (
        <section className="flex flex-col gap-3" aria-label={m("plansTitle")} data-testid="plans">
          <h2 className="text-lg font-semibold">{m("plansTitle")}</h2>
          <p className="text-sm text-[var(--pt-muted)]">{m(data.plans.length ? "plansNote" : "plansNone")}</p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {data.plans.map((p) => (
              <li key={p.id} className={CARD} data-testid="plan">
                <PlanFacts plan={p} lang={lang} />
                {p.trial_days > 0 && !data.mine.some((s) => s.starts_at && s.plan.services.some((x) => p.services.includes(x))) && (
                  <button type="button" className={primaryAction}
                    onClick={() => void act("my/subscriptions", { method: "POST", body: { plan_id: p.id, trial: true } }, "trialStarted")}>{m("planTry")}</button>
                )}
                {!data.mine.some((s) => s.plan.id === p.id && s.status === "REQUESTED") && (
                  <button type="button" className={primaryAction}
                    onClick={() => void act("my/subscriptions", { method: "POST", body: { plan_id: p.id } }, "subscriptionAsked")}>{m("planAsk")}</button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </WorkspaceShell>
  );
}
