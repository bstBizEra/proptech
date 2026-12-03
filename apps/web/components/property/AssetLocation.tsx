"use client";

import { createReferenceApi, errorKey, type AssetDetail, type ConfirmedLocation, type GeoJsonFeatureCollection, type Point } from "@proptech/api-client";
import { displayName, type Lang, type MessageKey } from "@proptech/i18n";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";

import { bff } from "@/components/bff";
import { Notice } from "@/components/Field";
import { LocationPicker } from "@/components/LocationPicker";

const LocationMap = dynamic(() => import("@/components/LocationMap").then((x) => x.LocationMap), { ssr: false });

/** WP-0062 slice 1: where the asset is - address line, and the stored point on a read-only map. */
/** WP-0128: `onSaved` lets a related party correct the place (audited; locked once a reviewer verified it). */
export function AssetLocation({ asset, lang, m, onSaved, onReload }: {
  asset: AssetDetail; lang: Lang; m: (k: MessageKey) => string; onSaved?: (a: AssetDetail) => void; onReload?: () => void }) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const verified = ["LOCATION", "TITLE_IDENTITY"].some((d) => asset.title?.verification[d] === "VERIFIED");
  const save = async (loc: ConfirmedLocation) => {
    setError(null);
    const r = await bff<AssetDetail>(`assets/${asset.id}/location`, { method: "PUT",
      headers: { "If-Match": `"${asset.record_version}"` },
      body: { province_id: loc.province_id, district_id: loc.district_id, village_id: loc.village_id,
        village_missing_reason: loc.village_missing_reason, point: loc.point, point_source: loc.point_source } });
    if (r.ok) { setEditing(false); onSaved?.(r.data); } else setError(errorKey(r.status, r.data) as MessageKey);
  };
  const point = asset.point as Point | null;
  const hasPoint = point !== null;
  const provinceId = String(asset.province.id);
  const districtId = String(asset.district.id);
  const api = useMemo(() => createReferenceApi(typeof window === "undefined" ? "" : window.location.origin), []);
  const [provinces, setProvinces] = useState<GeoJsonFeatureCollection | null>(null);
  const [districts, setDistricts] = useState<GeoJsonFeatureCollection | null>(null);
  useEffect(() => {
    if (!hasPoint) return;
    // Boundaries are context only: if they fail to load, the point still shows on the plain background.
    api.boundaries("provinces").then(setProvinces).catch(() => undefined);
    api.boundaries("districts", provinceId).then(setDistricts).catch(() => undefined);
  }, [api, hasPoint, provinceId]);

  const village = asset.village ? displayName(asset.village, lang).text
    : asset.village_missing_reason ? m("villageNotListed") : null;
  const address = [village, displayName(asset.district, lang).text, displayName(asset.province, lang).text]
    .filter(Boolean).join(", ");

  return (
    <section className="rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4" aria-labelledby="location-h">
      <div className="flex items-center justify-between gap-2">
        <h2 id="location-h" className="font-semibold">{m("locationTitle")}</h2>
        {onSaved && !verified && !editing && (
          <button type="button" data-testid="edit-location" className="rounded-md border border-[var(--pt-line)] px-3 py-1 text-sm"
            onClick={() => setEditing(true)}>{m("editLocation")}</button>
        )}
      </div>
      {editing && (
        <div className="mt-3 flex flex-col gap-2" data-testid="location-editor">
          <p className="text-sm text-[var(--pt-muted)]">{m(asset.title ? "editLocationDeedHint" : "locationConfirmedHint")}</p>
          <LocationPicker embedded onConfirm={(loc) => void save(loc)} />
          {error && <Notice kind="error" testId="location-error">{m(error)}</Notice>}
          {error === "errVersionConflict" && (
            <button type="button" className="self-start text-sm underline"
              onClick={() => { setEditing(false); setError(null); onReload?.(); }}>{m("loadLatest")}</button>
          )}
          <button type="button" className="self-start rounded-md border border-[var(--pt-line)] px-3 py-1.5"
            onClick={() => { setEditing(false); setError(null); }}>{m("cancel")}</button>
        </div>
      )}
      <p className="mt-1 text-sm" data-testid="asset-address">{address}</p>
      {point ? (
        <div className="mt-3 flex flex-col gap-1">
          <LocationMap provinces={provinces} districts={districts} selectedProvinceId={provinceId}
            selectedDistrictId={districtId} point={point} label={m("locationTitle")} heightClass="h-[220px] md:h-[300px]" />
          <p className="text-xs text-[var(--pt-muted)]" data-testid="asset-point">
            {m(asset.location_source === "GPS" ? "pointFromGps" : "pointFromMap")} · {point.lat.toFixed(6)}, {point.lon.toFixed(6)}
          </p>
        </div>
      ) : (
        <p className="mt-2 text-sm text-[var(--pt-muted)]" data-testid="asset-no-point">{m("noMapPoint")}</p>
      )}
    </section>
  );
}
