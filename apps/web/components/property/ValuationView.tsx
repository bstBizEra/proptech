"use client";

import type { Evaluation } from "@proptech/api-client";
import { t, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useState, type ReactNode } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { when } from "@/components/DocumentsPanel";
import { Notice } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";
import { money } from "@/components/property/money";
import { useLang } from "@/components/useLang";

/**
 * One valuation, as issued (FR-VAL-04): the figure or why there is none, how it was calculated,
 * its limitations, every version and fingerprint, and the indicative-only notice in Lao and English.
 */
export function ValuationView({ path, children }: { path: string; children?: (v: Evaluation, lang: "lo" | "en") => ReactNode }) {
  const [lang] = useLang();
  const m = (k: MessageKey) => t(lang, k);
  const [v, setV] = useState<Evaluation | null>(null);
  const [missing, setMissing] = useState(false);
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const load = useCallback(async () => {
    const r = await bff<Evaluation>(path);
    // 404/403 is "not found"; anything else is a failed load the person can retry (WP-0040).
    setFailed(r.ok || r.status === 404 || r.status === 403 ? null : errorKey(r.status, r.data));
    if (r.ok) setV(r.data); else if (r.status === 404 || r.status === 403) setMissing(true);
  }, [path]);
  useEffect(() => { void load(); }, [load]);

  if (missing) return <main className="mx-auto max-w-3xl px-4 py-6"><Notice kind="error" testId="valuation-not-found">{t(lang, "notFoundHere")}</Notice></main>;
  if (!v) return <main className="mx-auto max-w-3xl px-4 py-6">
    {failed ? <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="valuation-view-load-error" /> : m("loading")}</main>;
  const card = "rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4";
  const dl = "grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm";
  const pct = (r: string) => `${Number(r) > 0 ? "+" : ""}${(Number(r) * 100).toFixed(0)}%`;

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-6">
      <header>
        <p className="text-sm text-[var(--pt-muted)]">{m("valuationNo")} <span data-testid="valuation-no">{v.evaluation_no}</span> ·{" "}
          {/* Staff are not parties to the asset: its page would 404 for them; the case file shows it (WP-0137). */}
          {path.startsWith("admin/") ? v.asset_code : <a className="underline" href={`/assets/${v.asset_id}`}>{v.asset_code}</a>} · {when(v.created_at, lang)}
          {v.superseded && <> · <strong>{m("superseded")}</strong></>}</p>
        <h1 className="text-2xl font-semibold">{m("valuationTitle")}</h1>
        <p className="text-sm" data-testid="valuation-type">{m(`type_${v.evaluation_type}` as MessageKey)}</p>
      </header>

      {/* Binding notice (Mandate §4.2): both languages, on every result. */}
      <div className="rounded-md border-2 border-[var(--pt-brand)] bg-[var(--pt-warn-bg)] p-3 text-sm" data-testid="disclaimer" role="note">
        <p lang="lo">{v.disclaimer.lo}</p>
        <p lang="en" className="mt-1">{v.disclaimer.en}</p>
      </div>

      {v.outcome === "ISSUED" ? (
        <section className={card} data-testid="valuation-result">
          <p className="text-sm text-[var(--pt-muted)]">{m("indicativeValue")}</p>
          <p className="text-3xl font-semibold" data-testid="indicative-value">{money(v.indicative_value, v.currency)}</p>
          <p className="mt-1 text-sm">{m("valueRange")}: <span data-testid="value-range">{money(v.range_low_value, v.currency)} – {money(v.range_high_value, v.currency)}</span></p>
          <p className="text-sm">{m("confidenceLabel")}: <strong data-testid="confidence">{m(`conf_${v.confidence}` as MessageKey)}</strong></p>
        </section>
      ) : (
        <Notice kind="error" testId="valuation-review">
          <strong>{m(`outcome_${v.outcome}` as MessageKey)}.</strong> {m(`review_${v.review_reason}` as MessageKey)}
        </Notice>
      )}

      <section className={card} aria-labelledby="inputs-h">
        <h2 id="inputs-h" className="mb-2 font-semibold">{m("inputsTitle")}</h2>
        <dl className={dl} data-testid="valuation-inputs">
          <dt>{m("eligibleArea")}</dt><dd>{Number(v.eligible_area_sqm).toLocaleString()} m²</dd>
          {v.market && (<>
            <dt>{m("zoneUsed")}</dt>
            <dd data-testid="zone">{v.market.zone_name_lo} ({m(`zone_${v.market.zone_level}` as MessageKey)}) · {v.market.eligible_count} {m("evidenceCount")} · {m(`conf_${v.market.confidence}` as MessageKey)}</dd>
          </>)}
          <dt>{m("referencePrice")}</dt><dd>{money(v.reference_unit_price, v.currency)}</dd>
          {v.market && <MarketRange v={v} m={m} />}
          {v.land_baseline && (<><dt>{m("landBaseline")}</dt><dd>{money(v.land_baseline, v.currency)}</dd></>)}
        </dl>
        <h3 className="mt-3 text-sm font-semibold">{m("adjustmentsTitle")}</h3>
        <ul className="text-sm" data-testid="valuation-adjustments">
          {Object.entries(v.criteria).map(([code, level]) => {
            const applied = v.adjustments.find((a) => a.criterion === code);
            return <li key={code}>{m(`crit_${code}` as MessageKey)}: {m(`lvl_${code}_${level}` as MessageKey)}
              {applied && <strong> {pct(applied.rate)}</strong>}</li>;
          })}
        </ul>
        {v.adjusted_land_value && (
          <dl className={`${dl} mt-3`}>
            <dt>{m("adjustedLand")}</dt><dd>{money(v.adjusted_land_value, v.currency)}</dd>
            <dt>{m("buildingValue")}</dt><dd>{money(v.building_value, v.currency)}</dd>
          </dl>
        )}
      </section>

      <section className={card} aria-labelledby="lim-h">
        <h2 id="lim-h" className="mb-2 font-semibold">{m("limitationsTitle")}</h2>
        <ul className="list-disc pl-5 text-sm" data-testid="valuation-limitations">
          {v.limitations.map((l) => <li key={l}>{m(`lim_${l}` as MessageKey)}</li>)}
        </ul>
      </section>

      <section className={card} aria-labelledby="ver-h">
        <h2 id="ver-h" className="mb-2 font-semibold">{m("versionsTitle")}</h2>
        <p className="mb-2 text-sm" data-testid="reproducible">{v.reproducible ? `✓ ${m("reproducibleOk")}` : `⚠ ${m("reproducibleFail")}`}</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 break-all font-mono text-xs" data-testid="valuation-versions">
          {Object.entries(v.versions).map(([k, val]) => <div key={k} className="contents"><dt>{k}</dt><dd>{val ?? "—"}</dd></div>)}
        </dl>
      </section>
      {children?.(v, lang)}
    </main>
  );
}

/**
 * Where this asset sits among the surveyed prices of its zone (WP-0148): the zone's low-high range per m²,
 * a tick at the zone reference, a marker at this asset's adjusted land price per m², and the sources counted.
 */
function MarketRange({ v, m }: { v: Evaluation; m: (k: MessageKey) => string }) {
  const mk = v.market!;
  const low = Number(mk.range_low), high = Number(mk.range_high);
  if (!mk.range_low || !mk.range_high || !(high > low)) return null;
  const area = Number(v.eligible_area_sqm);
  const own = v.adjusted_land_value && area > 0 ? Number(v.adjusted_land_value) / area : null;
  const at = (x: number) => `${Math.min(100, Math.max(0, ((x - low) / (high - low)) * 100))}%`;
  const place = own === null ? null : own < low ? "marketBelow" : own > high ? "marketAbove" : "marketWithin";
  return (
    <div className="col-span-2 mt-2 flex flex-col gap-1" data-testid="market-range">
      <p className="font-medium">{m("marketRangeTitle")}</p>
      <div className="relative mt-5 h-2 rounded-full bg-[var(--pt-brand)]/20" role="img"
        aria-label={`${money(mk.range_low, v.currency)} – ${money(mk.range_high, v.currency)}${place ? `. ${m(place)}` : ""}`}>
        {mk.reference_unit_price && <span className="absolute top-[-3px] h-3.5 w-0.5 bg-[var(--pt-muted)]" style={{ left: at(Number(mk.reference_unit_price)) }} />}
        {own !== null && (
          <>
            {/* The label slides with its marker so it never runs off either end of the bar. */}
            <span className="absolute -top-5 whitespace-nowrap text-xs font-semibold text-[var(--pt-brand)]"
              style={{ left: at(own), transform: `translateX(-${at(own)})` }}>{m("marketThisAsset")}</span>
            <span className="absolute top-[-3px] h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-[var(--pt-surface)] bg-[var(--pt-brand)]" style={{ left: at(own) }} />
          </>
        )}
      </div>
      <div className="flex justify-between text-xs text-[var(--pt-muted)]">
        <span>{money(mk.range_low, v.currency)}</span><span>{money(mk.range_high, v.currency)}</span>
      </div>
      {place && <p data-testid="market-place">{m(place)}: {money(own!.toFixed(0), v.currency)} / m²</p>}
      <p className="text-xs text-[var(--pt-muted)]" data-testid="market-sources">{m("marketSources")}:{" "}
        {Object.entries(mk.source_mix).filter(([, n]) => n > 0).map(([k, n]) => `${m(`src_${k}` as MessageKey)} ${n}`).join(" · ")}</p>
    </div>
  );
}
