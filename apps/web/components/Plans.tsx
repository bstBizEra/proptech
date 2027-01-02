import { money, type Plan, type Subscription } from "@proptech/api-client";
import { t, type Lang, type MessageKey } from "@proptech/i18n";

import { when } from "./DocumentsPanel";
import { StatusChip } from "./WorkspaceShell";

/** Pieces the person's and the administrator's subscription pages share (WP-0163). */

export const SERVICES = ["VALUATION", "POSTS", "LAND_PROJECTS", "PRICES"] as const;
export const planName = (p: Plan, lang: Lang) => (lang === "lo" ? p.name_lo : p.name_en);

export function PlanFacts({ plan, lang }: { plan: Plan; lang: Lang }) {
  const m = (k: MessageKey) => t(lang, k);
  return (
    <>
      <h3 className="break-words font-semibold">{planName(plan, lang)}</h3>
      <p className="text-lg font-semibold tabular-nums">{money(plan.price, plan.currency)} · {plan.months} {m("planMonths")}</p>
      {plan.trial_days > 0 && <p className="text-sm font-medium text-[var(--pt-brand)]" data-testid="plan-trial">{m(`planTrial_${plan.trial_days as 7 | 14}`)}</p>}
      <p className="text-sm">{plan.services.map((s) => m(`service_${s}`)).join(" · ")}</p>
    </>
  );
}

export function SubscriptionFacts({ sub, lang }: { sub: Subscription; lang: Lang }) {
  const m = (k: MessageKey) => t(lang, k);
  const state = sub.status !== "ACTIVE" ? sub.status : sub.running ? "ACTIVE" : new Date(sub.starts_at!) > new Date() ? "LATER" : "ENDED";
  return (
    <>
      <StatusChip tone={state === "ACTIVE" ? "ok" : "muted"} testId="subscription-status">{m(state === "ACTIVE" && sub.trial ? "subscription_TRIAL" : `subscription_${state}`)}</StatusChip>
      <PlanFacts plan={sub.plan} lang={lang} />
      {sub.trial ? <p className="text-sm">{m("trialEndNote")}</p>
        : <p className="text-sm">{m("subscriptionCode")}: <span className="font-mono font-semibold" data-testid="subscription-code">{sub.code}</span></p>}
      {sub.starts_at && <p className="text-sm tabular-nums">{when(sub.starts_at, lang)} – {when(sub.ends_at!, lang)}</p>}
      {sub.note && <p className="break-words text-sm"><span className="font-medium">{m("postReviewNote")}:</span> {sub.note}</p>}
    </>
  );
}
