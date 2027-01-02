"use client";

import {
  Map as MapLibreMap,
  NavigationControl,
  type ExpressionSpecification,
  type GeoJSONSource,
  type MapMouseEvent,
  type StyleSpecification,
  setWorkerUrl,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef } from "react";

import type { GeoJsonFeatureCollection, Point } from "@proptech/api-client";

// Served from public/ (copied by scripts/copy-maplibre-worker.mjs at build time).
setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

const LAOS_BOUNDS: [[number, number], [number, number]] = [[100.0, 13.9], [107.7, 22.5]];
const EMPTY: GeoJsonFeatureCollection = { type: "FeatureCollection", features: [] };

/**
 * Offline-capable default: draws only PropTech's own boundary layers (no third-party
 * tiles). Set NEXT_PUBLIC_MAP_STYLE_URL to a licensed vector-tile style for a base map;
 * the volunteer tile.openstreetmap.org servers must not be used in production (TCP-0001).
 */
const BASE_STYLE_URL = process.env.NEXT_PUBLIC_MAP_STYLE_URL;

const OWN_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: "background", type: "background", paint: { "background-color": "#e7efeb" } }],
};

interface Props {
  provinces: GeoJsonFeatureCollection | null;
  districts: GeoJsonFeatureCollection | null;
  selectedProvinceId: string | null;
  selectedDistrictId: string | null;
  point: Point | null;
  /** WP-0146: zoom to this place (a chosen village) instead of the whole district. */
  focus?: Point | null;
  /** Omit for a read-only map (the asset page): clicks then pick nothing. */
  onPick?: (point: Point) => void;
  /** WP-0160: a colour and a hover text per district id (the price map), and the district a click lands on. */
  shades?: Record<string, { color: string; text: string }>;
  onDistrict?: (id: string) => void;
  label: string;
  heightClass?: string;
}

function bbox(fc: GeoJsonFeatureCollection, id: string): [[number, number], [number, number]] | null {
  const feature = fc.features.find((f) => f.properties.id === id);
  if (!feature) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const walk = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === "number") {
      const [x, y] = c as [number, number];
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    } else if (Array.isArray(c)) c.forEach(walk);
  };
  walk(feature.geometry.coordinates);
  return Number.isFinite(minX) ? [[minX, minY], [maxX, maxY]] : null;
}

function setData(map: MapLibreMap, id: string, data: object) {
  (map.getSource(id) as GeoJSONSource | undefined)?.setData(data as GeoJSON.GeoJSON);
}

export function LocationMap({ provinces, districts, selectedProvinceId, selectedDistrictId, point, focus, onPick, shades, onDistrict, label,
  heightClass = "h-[320px] md:h-[560px]" }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const ready = useRef(false);
  // Latest layer update requested before the style finished loading; applied on load.
  const pending = useRef<(() => void) | null>(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;
  const district = useRef({ shades, onDistrict });
  district.current = { shades, onDistrict };

  useEffect(() => {
    if (!container.current) return;
    const map = new MapLibreMap({
      container: container.current,
      style: BASE_STYLE_URL ?? OWN_STYLE,
      bounds: LAOS_BOUNDS,
      fitBoundsOptions: { padding: 16 },
      attributionControl: { compact: true, customAttribution: "Boundaries © NGD / OCHA (CC BY 3.0 IGO) · Villages © NGD 2015 via Decide Info" },
    });
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    map.on("load", () => {
      map.addSource("provinces", { type: "geojson", data: EMPTY as GeoJSON.GeoJSON });
      map.addSource("districts", { type: "geojson", data: EMPTY as GeoJSON.GeoJSON });
      map.addSource("point", { type: "geojson", data: EMPTY as GeoJSON.GeoJSON });
      map.addLayer({ id: "province-fill", type: "fill", source: "provinces",
        paint: { "fill-color": ["case", ["==", ["get", "id"], ["literal", ""]], "#0b6259", "#ffffff"], "fill-opacity": 0.55 } });
      map.addLayer({ id: "province-line", type: "line", source: "provinces",
        paint: { "line-color": "#4e6267", "line-width": 1 } });
      map.addLayer({ id: "district-fill", type: "fill", source: "districts",
        paint: { "fill-color": "#0b6259", "fill-opacity": 0.08 } });
      map.addLayer({ id: "district-line", type: "line", source: "districts",
        paint: { "line-color": "#0b6259", "line-width": 0.8 } });
      map.addLayer({ id: "district-selected", type: "line", source: "districts",
        filter: ["==", ["get", "id"], ""], paint: { "line-color": "#1b8f5a", "line-width": 2.5 } });
      map.addLayer({ id: "point", type: "circle", source: "point",
        paint: { "circle-radius": 7, "circle-color": "#1b8f5a", "circle-stroke-color": "#ffffff", "circle-stroke-width": 2 } });
      ready.current = true;
      pending.current?.();
      pending.current = null;
    });
    map.on("click", (e: MapMouseEvent) => onPickRef.current?.({ lat: Number(e.lngLat.lat.toFixed(6)), lon: Number(e.lngLat.lng.toFixed(6)) }));
    map.on("click", "district-fill", (e) => district.current.onDistrict?.(String(e.features?.[0]?.properties.id)));
    map.on("mousemove", "district-fill", (e) => { map.getCanvas().title = district.current.shades?.[String(e.features?.[0]?.properties.id)]?.text ?? ""; });
    map.on("mouseleave", "district-fill", () => { map.getCanvas().title = ""; });
    mapRef.current = map;
    if (process.env.NEXT_PUBLIC_E2E === "1") (window as unknown as { __proptechMap: MapLibreMap }).__proptechMap = map;
    return () => { map.remove(); mapRef.current = null; ready.current = false; };
  }, []);

  // Keep layers in sync with props once the style has loaded.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const apply = () => {
      setData(map, "provinces", provinces ?? EMPTY);
      setData(map, "districts", districts ?? EMPTY);
      setData(map, "point", point
        ? { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [point.lon, point.lat] } }] }
        : EMPTY);
      map.setPaintProperty("province-fill", "fill-color",
        ["case", ["==", ["get", "id"], selectedProvinceId ?? ""], "#e4f2ec", "#ffffff"]);
      if (shades) {
        const colors = Object.entries(shades).flatMap(([id, s]) => [id, s.color]);
        map.setPaintProperty("district-fill", "fill-color", colors.length === 0 ? "#ffffff"
          : ["match", ["get", "id"], ...colors, "#ffffff"] as unknown as ExpressionSpecification);
        map.setPaintProperty("district-fill", "fill-opacity", 0.9);
      }
      map.setFilter("district-selected", ["==", ["get", "id"], selectedDistrictId ?? ""]);
      const target = (selectedDistrictId && districts && bbox(districts, selectedDistrictId))
        || (selectedProvinceId && provinces && bbox(provinces, selectedProvinceId));
      if (focus) { if (!point) map.easeTo({ center: [focus.lon, focus.lat], zoom: 15, duration: 400 }); }
      else if (target) map.fitBounds(target, { padding: 24, maxZoom: 13, duration: 400 });
    };
    if (ready.current) apply(); else pending.current = apply;
  }, [provinces, districts, selectedProvinceId, selectedDistrictId, point, focus?.lat, focus?.lon, shades]);

  return (
    <div
      ref={container}
      role="application"
      aria-label={label}
      data-testid="location-map"
      className={`${heightClass} w-full overflow-hidden rounded-lg border border-[var(--pt-line)]`}
    />
  );
}
