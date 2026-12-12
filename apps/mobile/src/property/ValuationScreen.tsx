import { money, type Evaluation } from "@proptech/api-client";
import { type MessageKey } from "@proptech/i18n";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Text } from "../BrandText";
import { SafeAreaView } from "react-native-safe-area-context";

import { Card, colors, isNotFound, LoadFailed, Notice, styles, when } from "../ui";
import { SharePanel } from "./SharePanel";
import { useCustomer } from "../useCustomer";

/**
 * One valuation as issued (FR-VAL-04), same content as the web page: the figure or why there is
 * none, how it was calculated, its limitations, every version, and the indicative-only notice in
 * Lao and English. Read-only: a result is never edited, only superseded by a newer one.
 */
export function ValuationScreen({ id }: { id: string }) {
  const { api, status, lang, m } = useCustomer();
  const router = useRouter();
  const [v, setV] = useState<Evaluation | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    api.valuation(id).then(setV).catch((e) => { if (isNotFound(e)) setNotFound(true); else setFailed(true); });   // WP-0142
  }, [api, id]);
  useEffect(() => { if (status === "signedIn") load(); }, [status, load]);

  if (status === "signedOut") {
    return <SafeAreaView style={[styles.screen, styles.content]}><Notice kind="error" testID="signed-out">{m("signInRequired")}</Notice></SafeAreaView>;
  }
  if (notFound) return <SafeAreaView style={[styles.screen, styles.content]}><Notice kind="error" testID="valuation-not-found">{m("notFoundHere")}</Notice></SafeAreaView>;
  if (!v) return <SafeAreaView style={[styles.screen, styles.content]}>
    {failed ? <LoadFailed m={m} onRetry={load} testID="valuation-load-error" /> : <Text>{m("loading")}</Text>}</SafeAreaView>;

  const pct = (r: string) => `${Number(r) > 0 ? "+" : ""}${(Number(r) * 100).toFixed(0)}%`;
  const row = (label: MessageKey, value: string, testID?: string) => (
    <View style={{ flexDirection: "row", gap: 8 }}>
      <Text style={[styles.small, { width: 140 }]}>{m(label)}</Text>
      <Text testID={testID} style={{ flex: 1, lineHeight: 22 }}>{value}</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.screen} edges={["bottom", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.small}>
            {m("valuationNo")} <Text testID="valuation-no">{v.evaluation_no}</Text> · {when(v.created_at, lang)}
            {v.superseded ? ` · ${m("superseded")}` : ""}
          </Text>
          <Text style={styles.title} accessibilityRole="header">{m("valuationTitle")}</Text>
          <Text testID="valuation-type">{m(`type_${v.evaluation_type}` as MessageKey)}</Text>
          <Pressable testID="valuation-asset" accessibilityRole="link" onPress={() => router.push(`/assets/${v.asset_id}`)}>
            <Text style={styles.link}>{v.asset_code}</Text>
          </Pressable>
        </View>

        {/* Binding notice (Mandate §4.2): both languages, on every result. */}
        <View testID="disclaimer" accessibilityRole="summary"
          style={{ borderWidth: 2, borderColor: colors.brand, backgroundColor: colors.warn, borderRadius: 6, padding: 10, gap: 4 }}>
          <Text style={{ lineHeight: 22 }}>{v.disclaimer.lo}</Text>
          <Text style={{ lineHeight: 22 }}>{v.disclaimer.en}</Text>
        </View>

        {v.outcome === "ISSUED" ? (
          <Card testID="valuation-result">
            <Text style={styles.small}>{m("indicativeValue")}</Text>
            <Text testID="indicative-value" style={{ fontSize: 26, fontWeight: "600", lineHeight: 36 }}>{money(v.indicative_value, v.currency)}</Text>
            <Text>{m("valueRange")}: <Text testID="value-range">{money(v.range_low_value, v.currency)} – {money(v.range_high_value, v.currency)}</Text></Text>
            <Text>{m("confidenceLabel")}: <Text testID="confidence" style={{ fontWeight: "600" }}>{m(`conf_${v.confidence}` as MessageKey)}</Text></Text>
          </Card>
        ) : (
          <Notice kind="error" testID="valuation-review">
            {m(`outcome_${v.outcome}` as MessageKey)}. {m(`review_${v.review_reason}` as MessageKey)}
          </Notice>
        )}

        <Card testID="valuation-inputs">
          <Text style={styles.h2}>{m("inputsTitle")}</Text>
          {row("eligibleArea", `${Number(v.eligible_area_sqm).toLocaleString()} m²`)}
          {v.market && row("zoneUsed", `${v.market.zone_name_lo} (${m(`zone_${v.market.zone_level}` as MessageKey)}) · ${v.market.eligible_count} ${m("evidenceCount")} · ${m(`conf_${v.market.confidence}` as MessageKey)}`, "zone")}
          {row("referencePrice", money(v.reference_unit_price, v.currency))}
          {v.land_baseline && row("landBaseline", money(v.land_baseline, v.currency))}
          <Text style={styles.label}>{m("adjustmentsTitle")}</Text>
          <View testID="valuation-adjustments">
            {Object.entries(v.criteria).map(([code, level]) => {
              const applied = v.adjustments.find((a) => a.criterion === code);
              return (
                <Text key={code} style={{ lineHeight: 22 }}>
                  {m(`crit_${code}` as MessageKey)}: {m(`lvl_${code}_${level}` as MessageKey)}
                  {applied ? <Text style={{ fontWeight: "600" }}> {pct(applied.rate)}</Text> : null}
                </Text>
              );
            })}
          </View>
          {v.adjusted_land_value && row("adjustedLand", money(v.adjusted_land_value, v.currency))}
          {v.adjusted_land_value && row("buildingValue", money(v.building_value, v.currency))}
        </Card>

        <Card testID="valuation-limitations">
          <Text style={styles.h2}>{m("limitationsTitle")}</Text>
          {v.limitations.map((l) => <Text key={l} style={{ lineHeight: 22 }}>• {m(`lim_${l}` as MessageKey)}</Text>)}
        </Card>

        <Card testID="valuation-versions">
          <Text style={styles.h2}>{m("versionsTitle")}</Text>
          <Text testID="reproducible">{v.reproducible ? `✓ ${m("reproducibleOk")}` : `⚠ ${m("reproducibleFail")}`}</Text>
          {Object.entries(v.versions).map(([k, val]) => (
            <Text key={k} style={[styles.small, { fontFamily: "monospace" }]} selectable>{k}: {val ?? "—"}</Text>
          ))}
        </Card>
        {v.outcome === "ISSUED" && <SharePanel evaluationId={v.id} />}
      </ScrollView>
    </SafeAreaView>
  );
}
