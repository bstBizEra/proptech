import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  type LngLatBounds,
  type StyleSpecification,
} from "@maplibre/maplibre-react-native";
import {
  ApiError,
  canConfirm,
  confirmedLocation,
  createReferenceApi,
  initialPickerState,
  pickerReducer,
  type AdminUnit,
  type ConfirmedLocation,
  type GeoJsonFeatureCollection,
  type PickerError,
  type Point,
  errorKeyOf,
  looksLikeMapsLink,
  parseLatLon,
} from "@proptech/api-client";
import { displayName, type Lang, type MessageKey, sortByName, t } from "@proptech/i18n";
import { Picker } from "@react-native-picker/picker";
import * as Location from "expo-location";
import { useCallback, useEffect, useMemo, useReducer, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { LAO_REGULAR, Text } from "./BrandText";
import { SafeAreaView } from "react-native-safe-area-context";

import { API_BASE_URL, MAP_STYLE_URL } from "./config";
import { devicePosition } from "./devicePosition";

const LAOS: LngLatBounds = [100.0, 13.9, 107.7, 22.5];
const EMPTY: GeoJsonFeatureCollection = { type: "FeatureCollection", features: [] };
const OWN_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: "background", type: "background", paint: { "background-color": "#e7efeb" } }],
};

const FAILURE_MESSAGE: Record<PickerError, MessageKey> = {
  OUTSIDE_LAOS: "outsideLaos",
  NOT_FOUND: "noDistrict",
  UNAUTHORIZED: "signInRequired",
  FORBIDDEN: "signInRequired",
  NETWORK: "networkError",
  NO_POSITION: "noPosition",
  LOCATION_DENIED: "locationDenied",
};

function boundsOf(fc: GeoJsonFeatureCollection | null, id: string | null): LngLatBounds | null {
  const feature = id ? fc?.features.find((f) => f.properties.id === id) : undefined;
  if (!feature) return null;
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  const walk = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === "number") {
      const [x, y] = c as [number, number];
      w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y);
    } else if (Array.isArray(c)) c.forEach(walk);
  };
  walk(feature.geometry.coordinates);
  return Number.isFinite(w) ? [w, s, e, n] : null;
}

function UnitPicker({ testID, label, units, value, onChange, lang, placeholder, enabled = true, hideLabel = false }: {
  testID: string; label: string; units: AdminUnit[]; value: AdminUnit | null;
  onChange: (u: AdminUnit | null) => void; lang: Lang; placeholder: string; enabled?: boolean; hideLabel?: boolean;
}) {
  return (
    <View style={styles.field}>
      {!hideLabel && <Text style={styles.label}>{label}</Text>}
      <View style={[styles.pickerBox, !enabled && styles.disabled]}>
        <Picker
          testID={testID}
          accessibilityLabel={label}
          enabled={enabled}
          selectedValue={value?.id ?? ""}
          onValueChange={(id) => onChange(units.find((u) => u.id === id) ?? null)}
        >
          <Picker.Item label={placeholder} value="" />
          {units.map((u) => {
            const name = displayName(u, lang);
            return <Picker.Item key={u.id} label={`${name.text}${name.fallback ? " (EN)" : ""}`} value={u.id} />;
          })}
        </Picker>
      </View>
    </View>
  );
}

/**
 * Standalone (home screen) or embedded in a flow: with `onConfirm`, the confirmed location is
 * handed to the caller instead of being shown, and the caller's language and title are used.
 */
export function LocationPickerScreen({ headerRight, onConfirm, initialLang = "lo", title, resolveMapsLink }: {
  headerRight?: ReactNode; onConfirm?: (location: ConfirmedLocation, label: string) => void; initialLang?: Lang; title?: string;
  /** Signed-in callers pass the API's Google Maps link reader (WP-0051); typed coordinates work without it. */
  resolveMapsLink?: (url: string) => Promise<Point>;
} = {}) {
  const [lang, setLang] = useState<Lang>(initialLang);
  const [state, dispatch] = useReducer(pickerReducer, initialPickerState);
  const [provinces, setProvinces] = useState<AdminUnit[]>([]);
  const [districts, setDistricts] = useState<AdminUnit[]>([]);
  const [villages, setVillages] = useState<AdminUnit[]>([]);
  const [villageQuery, setVillageQuery] = useState("");
  const [provinceShapes, setProvinceShapes] = useState<GeoJsonFeatureCollection | null>(null);
  const [districtShapes, setDistrictShapes] = useState<GeoJsonFeatureCollection | null>(null);
  const api = useMemo(() => createReferenceApi(API_BASE_URL), []);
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
    }, villageQuery ? 300 : 0);
    return () => clearTimeout(handle);
  }, [api, districtId, villageQuery]);

  const pick = useCallback((point: Point, source: "MAP" | "GPS") => {
    dispatch({ type: "PICK_POINT", point, source });
    api.locate(point.lat, point.lon)
      .then((result) => dispatch({ type: "LOCATE_SUCCEEDED", point, result }))
      .catch((e: unknown) => dispatch({ type: "LOCATE_FAILED", point,
        error: e instanceof ApiError ? e.failure : "NETWORK" }));
  }, [api]);

  // WP-0051: a pasted Google Maps link or typed "lat, long" becomes a point like a map tap does.
  const [pasted, setPasted] = useState("");
  const [pasteBusy, setPasteBusy] = useState(false);
  const [pasteError, setPasteError] = useState<MessageKey | null>(null);
  const usePasted = async () => {
    setPasteError(null);
    const typed = parseLatLon(pasted);
    if (typed) { pick(typed, "MAP"); return; }
    if (!looksLikeMapsLink(pasted)) { setPasteError("coordsInvalid"); return; }
    if (!resolveMapsLink) { setPasteError("signInRequired"); return; }
    setPasteBusy(true);
    try { pick(await resolveMapsLink(pasted.trim()), "MAP"); } catch (e) { setPasteError(errorKeyOf(e)); }
    finally { setPasteBusy(false); }
  };

  const useGps = async () => {
    dispatch({ type: "POSITION_REQUESTED" });
    const position = await devicePosition(Location);
    if (typeof position === "string") dispatch({ type: "POSITION_FAILED", reason: position });
    else pick(position, "GPS");
  };

  const cameraBounds = boundsOf(districtShapes, districtId) ?? boundsOf(provinceShapes, provinceId) ?? LAOS;
  const pointShape: GeoJSON.FeatureCollection = state.point
    ? { type: "FeatureCollection", features: [{ type: "Feature", properties: {},
        geometry: { type: "Point", coordinates: [state.point.lon, state.point.lat] } }] }
    : EMPTY as unknown as GeoJSON.FeatureCollection;
  const suggestion = state.suggestion?.result;
  const confirmed = useMemo(() => confirmedLocation(state), [state]);
  useEffect(() => {
    if (!confirmed || !onConfirm) return;
    const names = [state.village, state.district, state.province].filter(Boolean).map((u) => displayName(u!, lang).text);
    onConfirm(confirmed, names.join(", "));
  }, [confirmed]); // eslint-disable-line react-hooks/exhaustive-deps -- report each confirmation once

  return (
    <SafeAreaView style={styles.screen} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">{title ?? m("title")}</Text>
        {headerRight}
        <Pressable accessibilityRole="button" accessibilityLabel="Switch language"
          onPress={() => setLang(lang === "lo" ? "en" : "lo")} style={styles.langButton}>
          <Text>{m("language")}</Text>
        </Pressable>
      </View>

      <View style={styles.mapBox}>
        <Map
          testID="location-map"
          style={StyleSheet.absoluteFill}
          mapStyle={MAP_STYLE_URL ?? OWN_STYLE}
          onPress={(e) => {
            const [lon, lat] = e.nativeEvent.lngLat;
            pick({ lat: Number(lat.toFixed(6)), lon: Number(lon.toFixed(6)) }, "MAP");
          }}
          accessibilityLabel={m("mapHint")}
        >
          <Camera bounds={cameraBounds} padding={{ top: 16, right: 16, bottom: 16, left: 16 }} duration={400} />
          <GeoJSONSource id="provinces" data={(provinceShapes ?? EMPTY) as unknown as GeoJSON.GeoJSON}>
            <Layer id="province-fill" type="fill"
              paint={{ "fill-color": ["case", ["==", ["get", "id"], provinceId ?? ""], "#e4f2ec", "#ffffff"], "fill-opacity": 0.6 }} />
            <Layer id="province-line" type="line" paint={{ "line-color": "#4e6267", "line-width": 1 }} />
          </GeoJSONSource>
          <GeoJSONSource id="districts" data={(districtShapes ?? EMPTY) as unknown as GeoJSON.GeoJSON}>
            <Layer id="district-line" type="line" paint={{ "line-color": "#0b6259", "line-width": 0.8 }} />
            <Layer id="district-selected" type="line" filter={["==", ["get", "id"], districtId ?? ""]}
              paint={{ "line-color": "#1b8f5a", "line-width": 2.5 }} />
          </GeoJSONSource>
          <GeoJSONSource id="point" data={pointShape}>
            <Layer id="point" type="circle"
              paint={{ "circle-radius": 7, "circle-color": "#1b8f5a", "circle-stroke-color": "#ffffff", "circle-stroke-width": 2 }} />
          </GeoJSONSource>
        </Map>
      </View>
      <Text style={styles.hint}>{m("mapHint")} · {m("attribution")}</Text>

      <ScrollView contentContainerStyle={styles.panel} keyboardShouldPersistTaps="handled">
        {state.locating && <Text testID="locating">{m("locating")}</Text>}
        {state.error && (
          <Text testID="locate-error" accessibilityRole="alert" style={styles.warn}>{m(FAILURE_MESSAGE[state.error])}</Text>
        )}
        {suggestion && (
          <View testID="suggestion" style={styles.suggestion} accessibilityLiveRegion="polite">
            <Text style={styles.bold}>{m("suggestionTitle")}</Text>
            <Text>
              {displayName(suggestion.province, lang).text} › {displayName(suggestion.district, lang).text}
              {suggestion.village ? ` › ${displayName(suggestion.village, lang).text}` : ""}
            </Text>
            <Text style={styles.small}>{m("suggestionNote")}</Text>
            <View style={styles.row}>
              <Pressable testID="accept" accessibilityRole="button" style={styles.primary}
                onPress={() => dispatch({ type: "ACCEPT_SUGGESTION" })}>
                <Text style={styles.primaryText}>{m("accept")}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" style={styles.secondary}
                onPress={() => dispatch({ type: "REJECT_SUGGESTION" })}>
                <Text>{m("reject")}</Text>
              </Pressable>
            </View>
          </View>
        )}

        <UnitPicker testID="province" label={m("province")} units={provinces} value={state.province} lang={lang}
          placeholder={m("choose")} onChange={(unit) => dispatch({ type: "SELECT_PROVINCE", unit })} />
        <UnitPicker testID="district" label={m("district")} units={districts} value={state.district} lang={lang}
          placeholder={m("choose")} enabled={Boolean(state.province)}
          onChange={(unit) => dispatch({ type: "SELECT_DISTRICT", unit })} />
        <View style={styles.field}>
          <Text style={styles.label}>{m("village")}</Text>
          <TextInput
            testID="village-search"
            accessibilityLabel={m("villageSearch")}
            placeholder={m("villageSearch")}
            editable={Boolean(state.district)}
            value={villageQuery}
            onChangeText={setVillageQuery}
            style={[styles.input, !state.district && styles.disabled]}
          />
        </View>
        <UnitPicker testID="village" label={m("village")} hideLabel units={sortByName(villages, lang)} value={state.village} lang={lang}
          placeholder={m("choose")} enabled={villages.length > 0}
          onChange={(unit) => dispatch({ type: "SELECT_VILLAGE", unit })} />
        {state.villagesAvailable === false && <Text testID="no-villages" style={styles.small}>{m("noVillages")}</Text>}

        <Pressable testID="use-gps" accessibilityRole="button" style={styles.secondary} onPress={useGps}>
          <Text style={styles.link}>{m("useGps")}</Text>
        </Pressable>
        <View style={styles.field}>
          <Text style={styles.label}>{m("mapsLinkLabel")}</Text>
          <TextInput testID="maps-link" accessibilityLabel={m("mapsLinkLabel")} value={pasted}
            onChangeText={(v) => { setPasted(v); setPasteError(null); }} placeholder="17.975706, 102.633103"
            autoCapitalize="none" autoCorrect={false} keyboardType="url" style={[styles.input, { borderColor: "#829690" }]}
            onSubmitEditing={() => { if (pasted.trim()) void usePasted(); }} />
          <Text style={styles.small}>{m("mapsLinkHint")}</Text>
          <Pressable testID="maps-link-use" accessibilityRole="button" accessibilityState={{ disabled: !pasted.trim() || pasteBusy }}
            disabled={!pasted.trim() || pasteBusy} onPress={() => void usePasted()}
            style={[styles.secondary, (!pasted.trim() || pasteBusy) && styles.disabled]}>
            <Text style={styles.link}>{pasteBusy ? m("mapsLinkReading") : m("mapsLinkUse")}</Text>
          </Pressable>
          {pasteError && <Text testID="maps-link-error" accessibilityRole="alert" style={styles.warn}>{m(pasteError)}</Text>}
        </View>
        <Pressable
          testID="confirm"
          accessibilityRole="button"
          accessibilityState={{ disabled: !canConfirm(state) }}
          disabled={!canConfirm(state)}
          onPress={() => dispatch({ type: "CONFIRM" })}
          style={[styles.primary, !canConfirm(state) && styles.disabled]}
        >
          <Text style={styles.primaryText}>{m("confirm")}</Text>
        </Pressable>
        {confirmed && !onConfirm && (
          <View testID="confirmed" style={styles.ok}>
            <Text style={styles.bold}>✓ {m("confirmed")}</Text>
            {/* WP-0142: the place in words and the point with its source, not the raw record. */}
            <Text testID="confirmed-place">
              {[state.village, state.district, state.province].filter(Boolean).map((u) => displayName(u!, lang).text).join(", ")}
            </Text>
            {confirmed.point && (
              <Text testID="confirmed-point" style={styles.small}>
                {confirmed.point.lat.toFixed(6)}, {confirmed.point.lon.toFixed(6)}
                {confirmed.point_source ? ` · ${m(`ptsrc_${confirmed.point_source}` as MessageKey)}` : ""}
              </Text>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f4f7f6" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 8 },
  title: { fontSize: 20, fontWeight: "600", lineHeight: 32, flexShrink: 1 },
  langButton: { borderWidth: 1, borderColor: "#d8e4e0", borderRadius: 6, paddingHorizontal: 12, paddingVertical: 6 },
  mapBox: { height: 280, marginHorizontal: 16, borderRadius: 8, overflow: "hidden", borderWidth: 1, borderColor: "#d8e4e0" },
  hint: { fontSize: 11, color: "#4e6267", marginHorizontal: 16, marginTop: 4 },
  panel: { padding: 16, gap: 12 },
  field: { gap: 4 },
  label: { fontSize: 14, fontWeight: "500", lineHeight: 22 },
  pickerBox: { borderWidth: 1, borderColor: "#d8e4e0", borderRadius: 6, backgroundColor: "#ffffff" },
  input: { fontFamily: LAO_REGULAR, borderWidth: 1, borderColor: "#d8e4e0", borderRadius: 6, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: "#ffffff" },
  disabled: { opacity: 0.45 },
  suggestion: { borderWidth: 1, borderColor: "#0b6259", backgroundColor: "#fff0d2", borderRadius: 8, padding: 12, gap: 4 },
  row: { flexDirection: "row", gap: 8, marginTop: 6 },
  primary: { backgroundColor: "#0b6259", borderRadius: 6, paddingVertical: 12, paddingHorizontal: 14, alignItems: "center" },
  primaryText: { color: "#ffffff", fontWeight: "600" },
  secondary: { borderWidth: 1, borderColor: "#0b6259", borderRadius: 6, paddingVertical: 12, paddingHorizontal: 14, alignItems: "center" },
  link: { color: "#0b6259" },
  warn: { backgroundColor: "#fff0d2", padding: 8, borderRadius: 6 },
  ok: { backgroundColor: "#e3f3eb", padding: 10, borderRadius: 6, gap: 4 },
  bold: { fontWeight: "600" },
  small: { fontSize: 12, color: "#4e6267", lineHeight: 20 },
});
