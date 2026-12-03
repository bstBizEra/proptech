"use client";

import type { Funnel } from "@proptech/api-client";
import { t, type Lang, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useState } from "react";

import { bff, errorKey, type ErrorKey } from "./bff";
import { LoadFailed } from "./LoadFailed";

const WINDOWS = [7, 30, 90] as const;
const STOPS: [string, MessageKey][] = [
  ["landing_view", "funnelLanding"], ["register_start", "funnelRegisterStart"], ["account_created", "funnelAccount"],
  ["profile_completed", "funnelProfile"], ["asset_registered", "funnelAsset"], ["valuation_requested", "funnelValuation"],
];

/** WP-0132 (experience map fix H): the route from landing page to valuation as counts, and SI-1 and SI-3 against
 *  their targets. Counts only; nothing here names a person. */
export function AdminFunnel({ lang }: { lang: Lang }) {
  const m = (k: MessageKey) => t(lang, k);
  const [days, setDays] = useState<number>(30);
  const [f, setF] = useState<Funnel | null>(null);
  const [failed, setFailed] = useState<ErrorKey | null>(null);

  const load = useCallback(async () => {
    const r = await bff<Funnel>(`admin/funnel?days=${days}`);
    setFailed(r.ok ? null : errorKey(r.status, r.data));
    if (r.ok) setF(r.data);
  }, [days]);
  useEffect(() => { void load(); }, [load]);

  const pct = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v * 100)}%`);
  const kpi = (code: "SI-1" | "SI-3", label: MessageKey) => {
    const k = f?.kpis[code];
    const met = k?.value != null && k.value >= k.target;
    return (
      <div className="rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4" data-testid={`kpi-${code}`}>
        <p className="text-sm text-[var(--pt-muted)]">{code} · {m(label)}</p>
        <p className="text-2xl font-semibold tabular-nums">{pct(k?.value)}</p>
        <p className="text-xs text-[var(--pt-muted)]">
          {k ? `${k.numerator} / ${k.denominator}` : "—"} · {m("funnelTarget")} {pct(k?.target)}
          {k?.value != null && <> · <strong>{m(met ? "funnelMet" : "funnelBelow")}</strong></>}
        </p>
      </div>
    );
  };

  return (
    <section aria-labelledby="q-funnel" className="flex flex-col gap-3" data-testid="admin-funnel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="q-funnel" className="text-lg font-semibold">{m("funnelTitle")}</h2>
        <div className="flex gap-1">
          {WINDOWS.map((d) => (
            <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${days === d ? "bg-[var(--pt-brand-tint)] text-[var(--pt-brand)]" : "border border-[var(--pt-line)]"}`}>
              {d} {m("days")}
            </button>
          ))}
        </div>
      </div>
      <p className="text-sm text-[var(--pt-muted)]">{m("funnelNote")}</p>
      {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="funnel-load-error" />}
      {f && (<>
        <div className="grid gap-3 sm:grid-cols-2">{kpi("SI-1", "funnelSi1")}{kpi("SI-3", "funnelSi3")}</div>
        <ol className="flex flex-col divide-y divide-[var(--pt-line)] rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] text-sm">
          {STOPS.map(([key, label]) => (
            <li key={key} className="flex justify-between px-4 py-2">
              <span>{m(label)}</span><span className="tabular-nums" data-testid={`funnel-${key}`}>{f.stops[key] ?? 0}</span>
            </li>
          ))}
        </ol>
      </>)}
    </section>
  );
}
