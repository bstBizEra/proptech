"use client";

import {
  ApiError,
  canConfirm,
  confirmedLocation,
  type ConfirmedLocation,
  createReferenceApi,
  savedPickerState,
  pickerReducer,
  type AdminUnit,
  type Village,
  type GeoJsonFeatureCollection,
  type PickerError,
  type Point,
  type ReferenceApi,
  errorKey,
  looksLikeMapsLink,
  type MapsLinkPoint,
  parseLatLon,
} from "@proptech/api-client";
import { displayName, sortByName, t, type Lang, type MessageKey } from "@proptech/i18n";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";

import { bff } from "./bff";
import { useLang } from "./useLang";

// MapLibre touches `window`; render it on the client only.
const LocationMap = dynamic(() => import("./LocationMap").then((m) => m.LocationMap), { ssr: false });

const FAILURE_MESSAGE: Record<PickerError, MessageKey> = {
  OUTSIDE_LAOS: "outsideLaos",
  NOT_FOUND: "noDistrict",
  UNAUTHORIZED: "signInRequired",
  FORBIDDEN: "signInRequired",
  NETWORK: "networkError",
  NO_POSITION: "noPosition",
  LOCATION_DENIED: "locationDenied",
};

export function UnitSelect({ id, label, units, value, onChange, lang, placeholder, disabled, hideLabel }: {
  id: string; label: string; units: AdminUnit[]; value: AdminUnit | null;
  onChange: (u: AdminUnit | null) => void; lang: Lang; placeholder: string; disabled?: boolean; hideLabel?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className={hideLabel ? "sr-only" : "text-sm font-medium"}>{label}</label>
      <select
        id={id}
        className="rounded-md border border-[var(--pt-line)] bg-[var(--pt-surface)] px-3 py-2 disabled:opacity-50"
        value={value?.id ?? ""}
        disabled={disabled}
        onChange={(e) => onChange(units.find((u) => u.id === e.target.value) ?? null)}
      >
        <option value="">{placeholder}</option>
        {units.map((u) => {
          const name = displayName(u, lang);
          return <option key={u.id} value={u.id}>{name.text}{name.fallback ? " (EN)" : ""}</option>;
        })}
      </select>
    </div>
  );
}

interface LocationPickerProps {
  /** Embedded use (e.g. a registered-address form): called once each time the user confirms. */
  onConfirm?: (location: ConfirmedLocation) => void;
  /** The place already saved: the picker opens on it (WP-0166). */
  saved?: Parameters<typeof savedPickerState>[0];
  /** Hide the page heading when embedded in another page. */
  embedded?: boolean;
}

export function LocationPicker({ onConfirm, saved, embedded = false }: LocationPickerProps = {}) {
  const [lang] = useLang();
  const [state, dispatch] = useReducer(pickerReducer, saved, savedPickerState);
  // The saved point belongs to the saved place: choosing another place drops it. A point tapped now stays.
  const [savedPoint] = useState(state.point);
  const choose = (action: Parameters<typeof dispatch>[0]) => {
    dispatch(action);
    if (savedPoint && state.point === savedPoint) dispatch({ type: "CLEAR_POINT" });
  };
  const [provinces, setProvinces] = useState<AdminUnit[]>([]);
  const [districts, setDistricts] = useState<AdminUnit[]>([]);
  const [villages, setVillages] = useState<Village[]>([]);
  const [villageQuery, setVillageQuery] = useState("");
  const [provinceShapes, setProvinceShapes] = useState<GeoJsonFeatureCollection | null>(null);
  const [districtShapes, setDistrictShapes] = useState<GeoJsonFeatureCollection | null>(null);
  const api: ReferenceApi = useMemo(() => createReferenceApi(typeof window === "undefined" ? "" : window.location.origin), []);
  const m = (key: MessageKey) => t(lang, key);

  useEffect(() => {
    api.provinces().then(setProvinces).catch(() => undefined);
    api.boundaries("provinces").then(setProvinceShapes).catch(() => undefined);
  }, [api]);

  const provinceId = state.province?.id ?? null;
  const districtId = state.district?.id ?? null;

  useEffect(() => {
    setDistricts([]); setDistrictShapes(null);
    if (!provinceId) return;
    api.districts(provinceId).then(setDistricts).catch(() => undefined);
    api.boundaries("districts", provinceId).then(setDistrictShapes).catch(() => undefined);
  }, [api, provinceId]);

  useEffect(() => {
    setVillages([]);
    if (!districtId) return;
    const handle = setTimeout(() => {
      api.villages(districtId, villageQuery || undefined).then((vs) => {
        setVillages(vs);
        if (!villageQuery) dispatch({ type: "VILLAGES_LOADED", count: vs.length });
      }).catch(() => undefined);
    }, villageQuery ? 250 : 0);
    return () => clearTimeout(handle);
  }, [api, districtId, villageQuery]);

  const pick = useCallback((point: Point, source: "MAP" | "GPS") => {
    dispatch({ type: "PICK_POINT", point, source });
    api.locate(point.lat, point.lon)
      .then((result) => dispatch({ type: "LOCATE_SUCCEEDED", point, result }))
      .catch((e: unknown) => dispatch({ type: "LOCATE_FAILED", point,
        error: e instanceof ApiError ? e.failure : "NETWORK" }));
  }, [api]);

  // Always ends visibly (WP-0038): a point, a refused permission, or no fix within 20 s. The old error path sent a
  // LOCATE_FAILED for a point that did not exist, which the picker ignores, so a failure showed nothing.
  const useGps = () => {
    if (!navigator.geolocation) { dispatch({ type: "POSITION_FAILED", reason: "NO_POSITION" }); return; }
    dispatch({ type: "POSITION_REQUESTED" });
    navigator.geolocation.getCurrentPosition(
      (pos) => pick({ lat: Number(pos.coords.latitude.toFixed(6)), lon: Number(pos.coords.longitude.toFixed(6)) }, "GPS"),
      (err) => dispatch({ type: "POSITION_FAILED", reason: err.code === err.PERMISSION_DENIED ? "LOCATION_DENIED" : "NO_POSITION" }),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 120_000 },
    );
  };

  // WP-0051: a pasted Google Maps link or typed "lat, long" becomes a point like a map tap does.
  const [pasted, setPasted] = useState("");
  const [pasteBusy, setPasteBusy] = useState(false);
  const [pasteError, setPasteError] = useState<MessageKey | null>(null);
  const usePasted = async () => {
    setPasteError(null);
    const typed = parseLatLon(pasted);
    if (typed) { pick(typed, "MAP"); return; }
    if (!looksLikeMapsLink(pasted)) { setPasteError("coordsInvalid"); return; }
    setPasteBusy(true);
    const r = await bff<MapsLinkPoint>(`reference/maps-link?url=${encodeURIComponent(pasted.trim())}`);
    setPasteBusy(false);
    if (r.ok) pick({ lat: r.data.lat, lon: r.data.lon }, "MAP");
    else setPasteError(errorKey(r.status, r.data));
  };

  const villageList = useMemo(() => sortByName(villages, lang), [villages, lang]);
  // WP-0146: move the map to the chosen village's reference point; the owner still taps their own plot.
  const chosen = villages.find((v) => v.id === state.village?.id);
  const focus = chosen && chosen.lat != null && chosen.lon != null ? { lat: chosen.lat, lon: chosen.lon } : null;

  const suggestion = state.suggestion?.result;
  const suggestionRef = useRef<HTMLDivElement>(null);
  // On phones the map sits above the form; bring the suggestion into view after a tap.
  useEffect(() => {
    if (suggestion) suggestionRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [suggestion]);
  const result = confirmedLocation(state);
  const onConfirmRef = useRef(onConfirm);
  onConfirmRef.current = onConfirm;
  useEffect(() => {
    if (state.confirmed) {
      const confirmed = confirmedLocation(state);
      if (confirmed) onConfirmRef.current?.(confirmed);
    }
    // Fire on the transition to confirmed only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.confirmed]);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          {embedded ? <h2 className="text-lg font-semibold">{m("title")}</h2>
            : <h1 className="text-2xl font-semibold">{m("title")}</h1>}
          <p className="text-[var(--pt-muted)]">{m("subtitle")}</p>
        </div>
      </header>

      {/* Columns follow the space the picker gets, not the window: it also sits in half-width page columns. */}
      <div className="@container"><div className="grid gap-4 @3xl:grid-cols-[340px_1fr]">
        <section className="flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4" aria-label={m("title")}>
          <UnitSelect id="province" label={m("province")} units={provinces} value={state.province} lang={lang}
            placeholder={m("choose")} onChange={(unit) => choose({ type: "SELECT_PROVINCE", unit })} />
          <UnitSelect id="district" label={m("district")} units={districts} value={state.district} lang={lang}
            placeholder={m("choose")} disabled={!state.province}
            onChange={(unit) => choose({ type: "SELECT_DISTRICT", unit })} />
          <div className="flex flex-col gap-1">
            <label htmlFor="village-search" className="text-sm font-medium">{m("village")}</label>
            <input
              id="village-search"
              type="search"
              placeholder={m("villageSearch")}
              value={villageQuery}
              disabled={!state.district}
              onChange={(e) => setVillageQuery(e.target.value)}
              className="rounded-md border border-[var(--pt-line)] bg-[var(--pt-surface)] px-3 py-2 disabled:opacity-50"
            />
            <UnitSelect id="village" label={m("village")} hideLabel units={villageList} value={state.village} lang={lang}
              placeholder={m("choose")} disabled={!state.district || villages.length === 0}
              onChange={(unit) => choose({ type: "SELECT_VILLAGE", unit })} />
            {state.villagesAvailable === false && (
              <p className="text-sm text-[var(--pt-muted)]" data-testid="no-villages">{m("noVillages")}</p>
            )}
          </div>

          <button type="button" onClick={useGps}
            className="rounded-md border border-[var(--pt-brand)] px-3 py-2 text-[var(--pt-brand)]">
            {m("useGps")}
          </button>

          <div className="flex flex-col gap-1">
            <label htmlFor="maps-link" className="text-sm font-medium">{m("mapsLinkLabel")}</label>
            <div className="flex gap-2">
              <input id="maps-link" data-testid="maps-link" type="text" inputMode="url" autoComplete="off" spellCheck={false}
                value={pasted} onChange={(e) => { setPasted(e.target.value); setPasteError(null); }}
                onKeyDown={(e) => { if (e.key === "Enter" && pasted.trim()) { e.preventDefault(); void usePasted(); } }}
                aria-describedby="maps-link-hint" aria-invalid={pasteError ? true : undefined}
                placeholder="17.975706, 102.633103"
                className="min-w-0 flex-1 rounded-md border border-[var(--pt-control)] bg-[var(--pt-surface)] px-3 py-2" />
              <button type="button" data-testid="maps-link-use" onClick={() => void usePasted()} disabled={!pasted.trim() || pasteBusy}
                className="shrink-0 rounded-md border border-[var(--pt-brand)] px-3 py-2 text-[var(--pt-brand)] disabled:opacity-40">
                {pasteBusy ? m("mapsLinkReading") : m("mapsLinkUse")}
              </button>
            </div>
            <p id="maps-link-hint" className="text-xs text-[var(--pt-muted)]">{m("mapsLinkHint")}</p>
            {pasteError && <p role="alert" data-testid="maps-link-error" className="rounded-md bg-[var(--pt-warn-bg)] p-2 text-sm">{m(pasteError)}</p>}
          </div>

          <div aria-live="polite" className="flex flex-col gap-2">
            {state.locating && <p className="text-sm">{m("locating")}</p>}
            {state.error && (
              <p role="alert" data-testid="locate-error" className="rounded-md bg-[var(--pt-warn-bg)] p-2 text-sm">{m(FAILURE_MESSAGE[state.error])}</p>
            )}
            {suggestion && (
              <div ref={suggestionRef} data-testid="suggestion" className="rounded-md border border-[var(--pt-brand)] bg-[var(--pt-warn-bg)] p-3">
                <p className="font-semibold">{m("suggestionTitle")}</p>
                <p>{displayName(suggestion.province, lang).text} › {displayName(suggestion.district, lang).text}
                  {suggestion.village && <> › {displayName(suggestion.village, lang).text}{" "}
                    <span className="text-sm text-[var(--pt-muted)]">
                      ({suggestion.village_match === "BOUNDARY" ? m("insideVillage")
                        : `${m("nearestVillage")} ${Math.round(suggestion.village_distance_m ?? 0)} m`})
                    </span></>}
                </p>
                <p className="mt-1 text-xs text-[var(--pt-muted)]">{m("suggestionNote")}</p>
                <div className="mt-2 flex gap-2">
                  <button type="button" onClick={() => dispatch({ type: "ACCEPT_SUGGESTION" })}
                    className="rounded-md bg-[var(--pt-brand)] px-3 py-1.5 text-[var(--pt-brand-ink)]">{m("accept")}</button>
                  <button type="button" onClick={() => dispatch({ type: "REJECT_SUGGESTION" })}
                    className="rounded-md border border-[var(--pt-line)] px-3 py-1.5">{m("reject")}</button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!canConfirm(state)}
            onClick={() => dispatch({ type: "CONFIRM" })}
            className="rounded-md bg-[var(--pt-brand)] px-3 py-2 font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40"
          >
            {m("confirm")}
          </button>
          {result && (
            <div data-testid="confirmed" className="rounded-md bg-[var(--pt-ok-bg)] p-3 text-sm">
              <p className="font-semibold">✓ {m("confirmed")}</p>
              {/* WP-0140: the place in words, not the raw record handed to the form. */}
              <p className="mt-1" data-testid="confirmed-place">
                {[state.village, state.district, state.province].filter(Boolean).map((u) => displayName(u!, lang).text).join(", ")}
                {!state.village && ` · ${m("noVillages")}`}
              </p>
              {result.point && (
                <p className="text-xs text-[var(--pt-muted)]" data-testid="confirmed-point">
                  {result.point.lat.toFixed(6)}, {result.point.lon.toFixed(6)}
                  {result.point_source && ` · ${m(`ptsrc_${result.point_source}` as MessageKey)}`}
                </p>
              )}
            </div>
          )}
        </section>

        <section className="order-first flex flex-col gap-1 @3xl:order-none">
          <LocationMap
            provinces={provinceShapes}
            districts={districtShapes}
            selectedProvinceId={provinceId}
            selectedDistrictId={districtId}
            point={state.point}
            focus={focus}
            onPick={(p) => pick(p, "MAP")}
            label={m("mapHint")}
            heightClass="h-[45vh] min-h-[260px] max-h-[560px] @3xl:h-[560px]"
          />
          <p className="text-xs text-[var(--pt-muted)]">{m("mapHint")} · {m("attribution")}</p>
        </section>
      </div></div>
    </div>
  );
}
