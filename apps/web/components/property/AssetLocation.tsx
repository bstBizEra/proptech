"use client";

import { createReferenceApi, type AssetDetail, type GeoJsonFeatureCollection, type Point } from "@proptech/api-client";
import { displayName, type Lang, type MessageKey } from "@proptech/i18n";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";

const LocationMap = dynamic(() => import("@/components/LocationMap").then((x) => x.LocationMap), { ssr: false });

/** WP-0062 slice 1: where the asset is - address line, and the stored point on a read-only map. */
export function AssetLocation({ asset, lang, m }: { asset: AssetDetail; lang: Lang; m: (k: MessageKey) => string }) {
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
      <h2 id="location-h" className="font-semibold">{m("locationTitle")}</h2>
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
