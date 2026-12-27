"use client";

import { createReferenceApi, type GeoJsonFeatureCollection, type Point } from "@proptech/api-client";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";

const LocationMap = dynamic(() => import("@/components/LocationMap").then((x) => x.LocationMap), { ssr: false });

/** A stored point on a read-only map, with its province and district outlined (asset page, home address). */
export function PointMap({ point, provinceId, districtId, label, heightClass }: {
  point: Point; provinceId: string; districtId: string; label: string; heightClass?: string }) {
  const api = useMemo(() => createReferenceApi(typeof window === "undefined" ? "" : window.location.origin), []);
  const [provinces, setProvinces] = useState<GeoJsonFeatureCollection | null>(null);
  const [districts, setDistricts] = useState<GeoJsonFeatureCollection | null>(null);
  useEffect(() => {
    // Boundaries are context only: if they fail to load, the point still shows on the plain background.
    api.boundaries("provinces").then(setProvinces).catch(() => undefined);
    api.boundaries("districts", provinceId).then(setDistricts).catch(() => undefined);
  }, [api, provinceId]);
  return (
    <LocationMap provinces={provinces} districts={districts} selectedProvinceId={provinceId}
      selectedDistrictId={districtId} point={point} label={label} heightClass={heightClass} />
  );
}
