"use client";

import { createReferenceApi, money, type AdminUnit, type GeoJsonFeatureCollection, type PriceMap } from "@proptech/api-client";
import { displayName, t, type MessageKey } from "@proptech/i18n";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import { Field, inputClass } from "@/components/Field";
import { LoadFailed } from "@/components/LoadFailed";
import { UnitSelect } from "@/components/LocationPicker";
import { PostFacts, useUnits } from "@/components/Posts";
import { PriceContributions } from "@/components/PriceContributions";
import { SignInRequired } from "@/components/SignInRequired";
import { useLang } from "@/components/useLang";
import { useMe } from "@/components/useMe";
import { StatusChip, WorkspaceShell } from "@/components/WorkspaceShell";

const LocationMap = dynamic(() => import("@/components/LocationMap").then((x) => x.LocationMap), { ssr: false });

// One hue, light to dark, checked for order and contrast on the map's own light ground.
const STEPS = ["#62b3a2", "#3a9484", "#176f63", "#0a463f"];

/** Up to four price bands over the whole country, so a colour means the same in every province. */
function bands(prices: number[]) {
  const levels = [...new Set(prices)].sort((a, b) => a - b);
  const step = (price: number) => Math.floor((levels.indexOf(price) * STEPS.length) / levels.length);
  const legend = STEPS.map((color, i) => ({ color, levels: levels.filter((l) => step(l) === i) })).filter((b) => b.levels.length > 0);
  return { color: (price: number) => STEPS[step(price)]!, legend };
}

/** Land prices by district, land for sale at or under them, and prices people add (WP-0160). */
export default function PricesPage() {
  const [lang] = useLang();
  const m = (k: MessageKey) => t(lang, k);
  const { me } = useMe();
  const [currency, setCurrency] = useState("LAK");
  const [data, setData] = useState<PriceMap | null>(null);
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  const [chosen, setChosen] = useState<AdminUnit | null>(null);
  const [district, setDistrict] = useState<string | null>(null);
  const [shapes, setShapes] = useState<{ provinces: GeoJsonFeatureCollection | null; districts: GeoJsonFeatureCollection | null }>({ provinces: null, districts: null });
  const api = useMemo(() => createReferenceApi(typeof window === "undefined" ? "" : window.location.origin), []);
  const { provinces } = useUnits(undefined);

  const load = useCallback(async () => {
    const r = await bff<PriceMap>(`market/price-map?currency=${currency}`);
    setFailed(r.ok ? null : errorKey(r.status, r.data));
    if (r.ok) setData(r.data);
  }, [currency]);
  const signedIn = !!me;
  useEffect(() => { if (signedIn) void load(); }, [signedIn, load]);

  // Until the reader chooses, the map opens where they have property, else on the first province with a price.
  const first = data?.districts.find((d) => d.mine) ?? data?.districts[0];
  const provinceId = chosen?.id ?? first?.province.id ?? null;
  useEffect(() => { api.boundaries("provinces").then((p) => setShapes((s) => ({ ...s, provinces: p }))).catch(() => undefined); }, [api]);
  useEffect(() => {
    let current = true;
    setShapes((s) => ({ ...s, districts: null }));
    if (provinceId) api.boundaries("districts", provinceId).then((d) => { if (current) setShapes((s) => ({ ...s, districts: d })); }).catch(() => undefined);
    return () => { current = false; };
  }, [api, provinceId]);

  const { shades, legend } = useMemo(() => {
    const scale = bands((data?.districts ?? []).map((d) => Number(d.unit_price)));
    return { legend: scale.legend, shades: Object.fromEntries((data?.districts ?? []).map((d) => [d.district.id, {
      color: scale.color(Number(d.unit_price)), text: `${displayName(d.district, lang).text}: ${money(d.unit_price, data!.currency)} / m²` }])) };
  }, [data, lang]);

  if (me === null) return <SignInRequired lang={lang} />;
  const card = "flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4";
  const link = "font-semibold text-[var(--pt-brand)] underline underline-offset-4";
  const swatch = (color: string) => <span aria-hidden="true" className="inline-block h-4 w-4 shrink-0 rounded-sm border border-[var(--pt-line)]" style={{ background: color }} />;
  return (
    <WorkspaceShell lang={lang} title={m("navPrices")} subtitle={m("pricesHint")} crumbs={[{ label: m("navGroupProperty") }, { label: m("navPrices") }]}>
      <div className="grid gap-3 sm:grid-cols-2 lg:max-w-xl">
        <UnitSelect id="pm-province" label={m("province")} units={provinces} value={provinces.find((p) => p.id === provinceId) ?? null} lang={lang}
          placeholder={m("choose")} onChange={(u) => { setChosen(u); setDistrict(null); }} />
        <Field id="pm-currency" label={m("currencyLabel")}>
          <select id="pm-currency" className={inputClass} value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {["LAK", "USD", "THB"].map((v) => <option key={v}>{v}</option>)}
          </select>
        </Field>
      </div>
      {failed && <LoadFailed lang={lang} error={failed} onRetry={() => void load()} testId="prices-load-error" />}

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <section className="flex flex-col gap-2" aria-label={m("pricesMap")}>
          <LocationMap provinces={shapes.provinces} districts={shapes.districts} selectedProvinceId={provinceId} selectedDistrictId={district}
            point={null} shades={shades} onDistrict={setDistrict} label={m("pricesMap")} heightClass="h-[320px] md:h-[460px]" />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm" data-testid="prices-legend">
            <span className="font-medium">{m("pricesLegend")}</span>
            {legend.map((b) => (
              <span key={b.color} className="flex items-center gap-1.5 tabular-nums">{swatch(b.color)}
                {[...new Set([b.levels[0]!, b.levels.at(-1)!])].map((l) => money(l, data!.currency)).join(" – ")}</span>
            ))}
            <span className="flex items-center gap-1.5">{swatch("#ffffff")}{m("pricesNoData")}</span>
          </div>
        </section>

        <section className={card} aria-labelledby="pm-table">
          <h2 id="pm-table" className="font-semibold">{m("pricesTable")}</h2>
          {data?.districts.length === 0 && <p className="text-sm" data-testid="prices-none">{m("pricesNone")}</p>}
          {!!data?.districts.length && (
            <div className="max-h-[460px] overflow-auto">
              <table className="w-full text-left text-sm" data-testid="prices-table">
                <thead><tr className="border-b border-[var(--pt-line)] text-[var(--pt-muted)]">
                  <th scope="col" className="py-2 pr-3 font-medium">{m("district")}</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">{m("unitPrice")}</th>
                  <th scope="col" className="py-2 font-medium">{m("confidenceLabel")}</th>
                </tr></thead>
                <tbody>
                  {data.districts.map((d) => (
                    <tr key={d.district.id} aria-current={d.district.id === district || undefined}
                      className={`border-b border-[var(--pt-line)] align-top last:border-0 ${d.district.id === district ? "bg-[var(--pt-brand-tint)]" : ""}`}>
                      <td className="py-2 pr-3">
                        <button type="button" className={`text-left ${link}`} onClick={() => {
                          setChosen(provinces.find((p) => p.id === d.province.id) ?? null); setDistrict(d.district.id);
                        }}>{displayName(d.district, lang).text}</button>
                        <span className="block text-[var(--pt-muted)]">{displayName(d.province, lang).text}</span>
                        {d.mine && <a href="/assets" className="mt-1 block text-[var(--pt-brand)] underline underline-offset-4">
                          {m("pricesMine")}. {m("pricesValueMine")}</a>}
                      </td>
                      <td className="whitespace-nowrap py-2 pr-3 text-right tabular-nums">{money(d.unit_price, data.currency)}</td>
                      <td className="py-2"><StatusChip>{m(`conf_${d.confidence}` as MessageKey)}</StatusChip></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-sm text-[var(--pt-muted)]">{m("pricesHow")}</p>
          {data && <p className="text-sm text-[var(--pt-muted)]" data-testid="prices-disclaimer">{data.disclaimer[lang]}</p>}
        </section>
      </div>

      {!!data?.districts.length && (
        <section className="flex flex-col gap-3" aria-labelledby="pm-suggest">
          <h2 id="pm-suggest" className="text-lg font-semibold">{m("pricesSuggest")}</h2>
          <p className="text-sm text-[var(--pt-muted)]">{m(data.suggestions.length ? "pricesSuggestHint" : "pricesSuggestNone")}</p>
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" data-testid="prices-suggestions">
            {data.suggestions.map((p) => (
              <li key={p.id} className={card}>
                <h3 className="break-words"><a href={`/posts/${p.id}`} className={link}>{p.title}</a></h3>
                <PostFacts post={p} lang={lang} />
                {p.price_per !== "SQM" && <p className="text-sm tabular-nums">{money(p.unit_price, data.currency)} / m²</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {signedIn && <PriceContributions lang={lang} provinces={provinces} />}
    </WorkspaceShell>
  );
}
