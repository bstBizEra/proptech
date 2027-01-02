"use client";

import type { Plan, Subscription } from "@proptech/api-client";
import { t, type Lang, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { ConfirmAction } from "@/components/ConfirmAction";
import { Field, inputClass } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";
import { PlanFacts, SERVICES, SubscriptionFacts } from "@/components/Plans";
import { AdminPage, type AdminMessage } from "@/components/staff/AdminPage";
import { primaryAction, secondaryAction } from "@/components/WorkspaceShell";

const TABS = ["REQUESTED", "ACTIVE", "DECLINED", "STOPPED"] as const;
const CARD = "flex flex-col items-start gap-2 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4";
const EMPTY = { name_lo: "", name_en: "", services: [] as string[], price: "", currency: "LAK", months: "1", trial_days: "14", how_to_pay: "" };

/** Plans and paid requests (WP-0163): the administrator finds the payment by its code, then starts the subscription. */
export default function AdminSubscriptionsPage() {
  return <AdminPage title="navSubscriptions">{(ctx) => <Desk {...ctx} />}</AdminPage>;
}

function Desk({ lang, onMessage }: { lang: Lang; onMessage: (m: AdminMessage) => void }) {
  const m = (k: MessageKey) => t(lang, k);
  const [status, setStatus] = useState<(typeof TABS)[number]>("REQUESTED");
  const [data, setData] = useState<{ plans: Plan[]; items: Subscription[] } | null>(null);
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const load = useCallback(async () => {
    const [plans, items] = await Promise.all([bff<Plan[]>("plans"), bff<Subscription[]>(`admin/subscriptions?status=${status}`)]);
    const bad = [plans, items].find((r) => !r.ok);
    setFailed(bad ? errorKey(bad.status, bad.data) : null);
    setData(bad ? null : { plans: plans.data, items: items.data });
  }, [status]);
  useEffect(() => { void load(); }, [load]);
  const act = async (path: string, body: unknown, done: MessageKey) => {
    onMessage(null);
    const r = await bff(path, { method: "POST", body });
    onMessage(r.ok ? { kind: "ok", key: done } : { kind: "error", key: errorKey(r.status, r.data) });
    await load();
    return r.ok;
  };

  return (
    <>
      {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="admin-subscriptions-load-error" />}
      <section className="flex flex-col gap-3" aria-label={m("subscriptionRequests")}>
        <h2 className="text-lg font-semibold">{m("subscriptionRequests")}</h2>
        <p className="text-sm text-[var(--pt-muted)]">{m("subscriptionRequestsNote")}</p>
        <div className="flex flex-wrap gap-1">
          {TABS.map((s) => (
            <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${status === s ? "bg-[var(--pt-brand-tint)] text-[var(--pt-brand)]" : "border border-[var(--pt-line)]"}`}>
              {m(`subscription_${s}`)}
            </button>
          ))}
        </div>
        {data?.items.length === 0 && <p className="text-[var(--pt-muted)]">{m("queueEmpty")}</p>}
        <ul className="flex flex-col gap-3">
          {data?.items.map((s) => (
            <li key={s.id} className={CARD} data-testid="admin-subscription">
              <SubscriptionFacts sub={s} lang={lang} />
              {(s.status === "REQUESTED" || s.running) && (
                <Decision sub={s} lang={lang} onDecide={(decision, note) => void act(`admin/subscriptions/${s.id}/decision`, { decision, note }, "decided")} />
              )}
            </li>
          ))}
        </ul>
      </section>
      <section className="flex flex-col gap-3" aria-label={m("plansTitle")}>
        <h2 className="text-lg font-semibold">{m("plansTitle")}</h2>
        <p className="text-sm text-[var(--pt-muted)]">{m("plansAdminNote")}</p>
        <ul className="grid gap-3 sm:grid-cols-2">
          {data?.plans.map((p) => (
            <li key={p.id} className={CARD} data-testid="admin-plan">
              <PlanFacts plan={p} lang={lang} />
              <p className="whitespace-pre-line break-words text-sm">{p.how_to_pay}</p>
              <ConfirmAction label={m("planClose")} className={secondaryAction} lang={lang} testId="plan-close" ask="planCloseAsk" yesLabel="planCloseYes"
                onConfirm={() => void act(`admin/plans/${p.id}/close`, undefined, "planClosed")} />
            </li>
          ))}
        </ul>
        <PlanForm lang={lang} onAdd={(body) => act("admin/plans", body, "planAdded")} />
      </section>
    </>
  );
}

function Decision({ sub, lang, onDecide }: { sub: Subscription; lang: Lang; onDecide: (d: "START" | "DECLINE" | "STOP", note: string | null) => void }) {
  const [note, setNote] = useState("");
  const waiting = sub.status === "REQUESTED";
  return (
    <form className="flex w-full flex-col gap-3 border-t border-[var(--pt-line)] pt-3" onSubmit={(e) => { e.preventDefault(); onDecide(waiting ? "DECLINE" : "STOP", note.trim()); }}>
      {waiting && <button type="button" className={`${primaryAction} self-start`} onClick={() => onDecide("START", null)}>{t(lang, "subscriptionStart")}</button>}
      <Field id={`note-${sub.id}`} label={t(lang, "subscriptionNote")}>
        <input id={`note-${sub.id}`} className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} required minLength={5} maxLength={500} />
      </Field>
      <button type="submit" disabled={note.trim().length < 5} className={`${secondaryAction} self-start disabled:opacity-40`}>{t(lang, waiting ? "subscriptionDecline" : "subscriptionStop")}</button>
    </form>
  );
}

function PlanForm({ lang, onAdd }: { lang: Lang; onAdd: (body: unknown) => Promise<boolean> }) {
  const m = (k: MessageKey) => t(lang, k);
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const input = (k: "name_lo" | "name_en" | "price" | "months", label: MessageKey, extra: object) => (
    <Field id={`plan-${k}`} label={`${m(label)} *`}>
      <input id={`plan-${k}`} className={inputClass} required value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...extra} />
    </Field>
  );
  const submit = async () => {
    setBusy(true);
    if (await onAdd({ ...f, months: Number(f.months), trial_days: Number(f.trial_days) })) setF(EMPTY);
    setBusy(false);
  };
  return (
    <form className="flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] p-4" data-testid="plan-form" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <h3 className="font-semibold">{m("planAdd")}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {input("name_lo", "planNameLo", { maxLength: 80 })}
        {input("name_en", "planNameEn", { maxLength: 80 })}
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{m("planServices")} *</legend>
        {SERVICES.map((s) => (
          <label key={s} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.services.includes(s)}
              onChange={(e) => setF({ ...f, services: e.target.checked ? [...f.services, s] : f.services.filter((x) => x !== s) })} />
            {m(`service_${s}`)}
          </label>
        ))}
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        {input("price", "planPrice", { type: "number", min: "0.01", step: "0.01" })}
        <Field id="plan-currency" label={m("planCurrency")}>
          <select id="plan-currency" className={inputClass} value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}>
            {["LAK", "USD", "THB"].map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        {input("months", "planLength", { type: "number", min: 1, max: 36, step: 1 })}
        <Field id="plan-trial" label={m("planTrialDays")}>
          <select id="plan-trial" className={inputClass} value={f.trial_days} onChange={(e) => setF({ ...f, trial_days: e.target.value })}>
            {(["0", "7", "14"] as const).map((d) => <option key={d} value={d}>{m(`planTrial_${d}`)}</option>)}
          </select>
        </Field>
      </div>
      <Field id="plan-how" label={`${m("planHowToPay")} *`} hint={m("planHowToPayHint")}>
        <textarea id="plan-how" className={inputClass} rows={3} required minLength={10} maxLength={1000} value={f.how_to_pay} onChange={(e) => setF({ ...f, how_to_pay: e.target.value })} />
      </Field>
      <button type="submit" disabled={busy || f.services.length === 0} className={`${primaryAction} self-start disabled:opacity-40`}>{m("planAdd")}</button>
    </form>
  );
}
