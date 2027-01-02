"use client";

import { errorKey, type SharedValuation } from "@proptech/api-client";
import { t, type MessageKey } from "@proptech/i18n";
import { useEffect, useState } from "react";

import { when } from "@/components/DocumentsPanel";
import { Notice } from "@/components/Field";
import { money } from "@/components/property/money";
import { useLang } from "@/components/useLang";

type State = { kind: "loading" } | { kind: "missing" } | { kind: "failed"; key: MessageKey } | { kind: "ok"; v: SharedValuation };

/** What a lender sees from a share link (WP-0130): only the fields the API allowlists, plus the binding notice. */
export function SharedValuationView() {
  const [lang] = useLang();
  const m = (k: MessageKey) => t(lang, k);
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    const open = (first: boolean) => {
      const token = window.location.hash.slice(1);
      if (!first && !token) return;                            // our own replaceState below, not a new link
      window.history.replaceState(null, "", "/shared");        // keep the token out of the address bar and history
      if (token.length < 20) { setState({ kind: "missing" }); return; }
      setState({ kind: "loading" });
      void lookup(token);
    };
    // A second link pasted into this tab changes only the fragment, so the page does not reload: look it up again.
    const onHash = () => open(false);
    open(true);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const lookup = async (token: string) => {
      try {
        const r = await fetch("/api/v1/shared-valuation", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }), cache: "no-store",
        });
        const data = await r.json().catch(() => null);
        if (r.ok) setState({ kind: "ok", v: data as SharedValuation });
        else if (r.status === 404 || r.status === 422) setState({ kind: "missing" });
        else setState({ kind: "failed", key: errorKey(r.status, data) });
      } catch {
        setState({ kind: "failed", key: "networkError" });
      }
  };

  const shell = (body: React.ReactNode) => <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
    <h1 className="text-2xl font-semibold">{m("sharedTitle")}</h1>{body}</main>;
  if (state.kind === "loading") return shell(<p>{m("loading")}</p>);
  if (state.kind === "missing") return shell(<Notice kind="error" testId="shared-not-found">{m("sharedNotFound")}</Notice>);
  if (state.kind === "failed") return shell(<Notice kind="error" testId="shared-error">{m(state.key)}</Notice>);
  const v = state.v;
  const card = "rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4";
  const pct = (r: string) => `${Number(r) > 0 ? "+" : ""}${(Number(r) * 100).toFixed(0)}%`;
  return shell(<>
    <p className="text-sm text-[var(--pt-muted)]">{m("sharedIntro")}</p>
    <p className="text-sm text-[var(--pt-muted)]">
      {m("valuationNo")} <span data-testid="shared-no">{v.evaluation_no}</span> · {m(`atype_${v.asset_type}` as MessageKey)} ·{" "}
      {m("sharedIssued")} {when(v.issued_at, lang)} · {m("shareExpires")} {when(v.expires_at, lang)}
    </p>
    {v.superseded && <Notice kind="error" testId="shared-superseded">{m("sharedNewer")}</Notice>}
    <div className="rounded-md border-2 border-[var(--pt-brand)] bg-[var(--pt-warn-bg)] p-3 text-sm" data-testid="shared-disclaimer" role="note">
      <p lang="lo">{v.disclaimer.lo}</p>
      <p lang="en" className="mt-1">{v.disclaimer.en}</p>
    </div>
    <section className={card} data-testid="shared-result">
      <p className="text-sm text-[var(--pt-muted)]">{m("indicativeValue")}</p>
      <p className="text-3xl font-semibold" data-testid="shared-value">{money(v.indicative_value, v.currency)}</p>
      <p className="mt-1 text-sm">{m("valueRange")}: {money(v.range_low_value, v.currency)} – {money(v.range_high_value, v.currency)}</p>
      {v.confidence && <p className="text-sm">{m("confidenceLabel")}: <strong>{m(`conf_${v.confidence}` as MessageKey)}</strong></p>}
    </section>
    <section className={card} aria-labelledby="sh-loan">
      <h2 id="sh-loan" className="mb-2 font-semibold">{m("sharedLoanTitle")}</h2>
      <p className="text-sm" data-testid="shared-loan">{m(v.pledged ? "sharedLoanYes" : "sharedLoanNo")}</p>
      <p className="mt-1 text-sm text-[var(--pt-muted)]">{m("sharedLoanCheck")}</p>
    </section>
    <section className={card} aria-labelledby="sh-in">
      <h2 id="sh-in" className="mb-2 font-semibold">{m("inputsTitle")}</h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt>{m("eligibleArea")}</dt><dd>{Number(v.eligible_area_sqm).toLocaleString()} m²</dd>
        {v.zone_name_lo && (<><dt>{m("zoneUsed")}</dt>
          <dd>{v.zone_name_lo}{v.zone_level && <> ({m(`zone_${v.zone_level}` as MessageKey)})</>}</dd></>)}
      </dl>
      <h3 className="mt-3 text-sm font-semibold">{m("adjustmentsTitle")}</h3>
      <ul className="text-sm">
        {Object.entries(v.criteria).map(([code, level]) => {
          const applied = v.adjustments.find((a) => a.criterion === code);
          return <li key={code}>{m(`crit_${code}` as MessageKey)}: {m(`lvl_${code}_${level}` as MessageKey)}
            {applied && <strong> {pct(applied.rate)}</strong>}</li>;
        })}
      </ul>
    </section>
    <section className={card} aria-labelledby="sh-lim">
      <h2 id="sh-lim" className="mb-2 font-semibold">{m("limitationsTitle")}</h2>
      <ul className="list-disc pl-5 text-sm" data-testid="shared-limitations">
        {v.limitations.map((l) => <li key={l}>{m(`lim_${l}` as MessageKey)}</li>)}
      </ul>
      <p className="mt-2 text-sm">{v.reproducible ? `✓ ${m("reproducibleOk")}` : `⚠ ${m("reproducibleFail")}`}</p>
    </section>
  </>);
}
