"use client";
import type { Building } from "@proptech/api-client";
import { t, type Lang, type MessageKey } from "@proptech/i18n";
import { useEffect, useState } from "react";
import { bff } from "@/components/bff";

/** The frozen facts a valuation rests on (valuation/router.py `_snapshot`). */
type Snapshot = {
  asset: { code: string; type: string; province_id: string; district_id: string; village_id: string | null;
    point: { lat: number; lon: number } | null };
  deed: { ltd_number: string; deed_area_sqm: string; survey_area_sqm: string | null; plot_no: string | null;
    verification: Record<string, string> };
  requesting_party: { role: string; relationship_status: string };
};
type Unit = { id: string; name_lo?: string | null; name_en?: string | null };

/**
 * WP-0137: what a valuer needs to price a case without opening the customer's asset page, which is
 * not theirs: the land and deed as frozen at request time, and the asset's current buildings.
 * The case's documents (deed image, photos) are listed by the review desk.
 */
export function CaseFile({ snapshot, buildings, lang }: { snapshot: unknown; buildings: Building[]; lang: Lang }) {
  const m = (k: MessageKey) => t(lang, k);
  const s = snapshot as Snapshot;
  const [place, setPlace] = useState<string[]>([]);
  useEffect(() => {
    const name = (u?: Unit) => (lang === "en" ? u?.name_en || u?.name_lo : u?.name_lo) ?? "";
    const { province_id: p, district_id: d, village_id: v } = s.asset;
    void Promise.all([bff<Unit[]>("reference/provinces"), bff<Unit[]>(`reference/provinces/${p}/districts`),
      v ? bff<Unit[]>(`reference/districts/${d}/villages`) : null]).then(([ps, ds, vs]) => setPlace([
        ps.ok ? name(ps.data.find((u) => u.id === p)) : "", ds.ok ? name(ds.data.find((u) => u.id === d)) : "",
        vs?.ok ? name(vs.data.find((u) => u.id === v)) : ""].filter(Boolean)));
  }, [s.asset, lang]);
  const num = (x: string | number | null | undefined) => (x === null || x === undefined ? m("notKnown") : Number(x).toLocaleString());
  const dl = "grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm";
  const pt = s.asset.point;
  return (
    <section className="rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4" aria-labelledby="case-land-h" data-testid="case-file">
      <h2 id="case-land-h" className="font-semibold">{m("caseLand")}</h2>
      <p className="mb-2 text-sm text-[var(--pt-muted)]">{m("caseLandHint")}</p>
      <dl className={dl}>
        <dt>{m("assetType")}</dt><dd>{m(`atype_${s.asset.type}` as MessageKey)} · {s.asset.code}</dd>
        <dt>{m("village")}</dt><dd data-testid="case-place">{place.join(", ") || m("loading")}</dd>
        <dt>{m("mapPoint")}</dt><dd data-testid="case-point">{pt ? `${pt.lat.toFixed(6)}, ${pt.lon.toFixed(6)}` : m("notKnown")}</dd>
        <dt>{m("ltdNumber")}</dt><dd data-testid="case-ltd">{s.deed.ltd_number}</dd>
        <dt>{m("deedArea")}</dt><dd>{num(s.deed.deed_area_sqm)}</dd>
        <dt>{m("surveyArea")}</dt><dd>{num(s.deed.survey_area_sqm)}</dd>
        <dt>{m("plotNo")}</dt><dd>{s.deed.plot_no ?? m("notKnown")}</dd>
        <dt>{m("requestedBy")}</dt>
        <dd>{m(`arole_${s.requesting_party.role}` as MessageKey)} · {m(`claim_${s.requesting_party.relationship_status}` as MessageKey)}</dd>
      </dl>
      <h3 className="mt-3 text-sm font-semibold">{m("deedChecks")}</h3>
      <ul className="text-sm" data-testid="case-deed-checks">
        {Object.entries(s.deed.verification).map(([d, st]) => (
          <li key={d}>{m(`dom_${d}` as MessageKey)}: {m(`vs_${st}` as MessageKey)}</li>
        ))}
      </ul>
      <h3 className="mt-3 text-sm font-semibold">{m("buildingsTitle")}</h3>
      {buildings.length === 0 ? <p className="text-sm text-[var(--pt-muted)]">{m("noBuildings")}</p> : (
        <ul className="text-sm" data-testid="case-buildings">
          {buildings.map((b) => (
            <li key={b.id}>{m(`btype_${b.building_type}` as MessageKey)}{b.name ? ` · ${b.name}` : ""} · {m("bld_floor_count")}: {num(b.floor_count)} ·{" "}
              {m("bld_gross_floor_area_sqm")}: {num(b.gross_floor_area_sqm)} · {m("bld_construction_year")}: {b.construction_year ?? m("notKnown")} ·{" "}
              {m("bld_condition")}: {b.condition ? m(`bcond_${b.condition}` as MessageKey) : m("notKnown")}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
