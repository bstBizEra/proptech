import {
  errorKeyOf, LAND_USES, ROAD_ACCESS, SITE_ANSWERS, SITE_METRES, siteFactsDraft, siteFactsPayload, siteMetresValid, UTILITIES,
  type AssetDetail, type SiteFacts, type SiteFactsDraft,
} from "@proptech/api-client";
import type { MessageKey } from "@proptech/i18n";
import { useState } from "react";
import { View } from "react-native";
import { Text } from "../BrandText";

import { Button, Card, Choice, Field, Notice, styles } from "../ui";
import { useCustomer } from "../useCustomer";

/** WP-0084, as the web panel: the owner's record of the plot; empty means not known. */
export function SiteFactsPanel({ asset, onSaved, onReload, readOnly }: {
  asset: AssetDetail; onSaved: (a: AssetDetail) => void; onReload: () => void; readOnly: boolean;
}) {
  const { api, m } = useCustomer();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<SiteFactsDraft>(() => siteFactsDraft(asset.site_facts));
  const [error, setError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const f = asset.site_facts;
  const set = (k: keyof SiteFacts, v: string) => setDraft((d) => ({ ...d, [k]: v }));

  const save = async () => {
    setBusy(true); setError(null);
    try { onSaved(await api.saveSiteFacts(asset.id, siteFactsPayload(draft), asset.record_version)); setEditing(false); }
    catch (e) { setError(errorKeyOf(e)); }
    finally { setBusy(false); }
  };

  const show = (v: unknown, label?: (x: string) => string) =>
    v === null || v === undefined ? m("notKnown") : label ? label(String(v)) : String(v);
  const metres = (v: unknown) => show(v, (x) => `${Number(x).toLocaleString()} m`);
  const yesNo = (x: string) => m(x === "YES" ? "sfYes" : "sfNo");
  // "" is the Not known chip, so a person can take an answer back.
  const choice = (k: keyof SiteFacts, label: string, options: readonly string[], text: (o: string) => string) => (
    <Choice key={k} testID={`sf-${k}`} label={label} value={draft[k]} onChange={(v) => set(k, v)}
      options={[{ value: "", label: m("notKnown") }, ...options.map((o) => ({ value: o, label: text(o) }))]} />
  );
  const row = (label: string, value: string, testID?: string) => (
    <View key={label} style={{ flexDirection: "row", gap: 8 }}>
      <Text style={[styles.small, { width: 140 }]}>{label}</Text>
      <Text testID={testID} style={{ flex: 1, lineHeight: 22 }}>{value}</Text>
    </View>
  );

  return (
    <Card testID="site-facts">
      <Text style={styles.h2} accessibilityRole="header">{m("siteFactsTitle")}</Text>
      <Text style={styles.small}>{m("siteFactsHint")}</Text>
      {editing ? (
        <>
          {SITE_METRES.map((k) => (
            <Field key={k} testID={`sf-${k}`} label={m(`sf_${k}` as MessageKey)} value={draft[k]} keyboardType="decimal-pad"
              onChangeText={(v) => set(k, v)} />
          ))}
          {choice("road_access", m("crit_ROAD_ACCESS"), ROAD_ACCESS, (o) => m(`lvl_ROAD_ACCESS_${o}` as MessageKey))}
          {choice("land_use", m("sf_land_use"), LAND_USES, (o) => m(`landuse_${o}` as MessageKey))}
          <Text style={styles.label}>{m("sfUtilities")}</Text>
          {UTILITIES.map((k) => choice(k, m(`sf_${k}` as MessageKey), ["YES", "NO"], yesNo))}
          {/* WP-0154: the valuation's other questions, answered once here. */}
          {Object.entries(SITE_ANSWERS).map(([k, { code, levels }]) =>
            choice(k as keyof SiteFacts, m(`crit_${code}` as MessageKey), levels, (o) => m(`lvl_${code}_${o}` as MessageKey)))}
          {error && <Notice kind="error" testID="site-facts-error">{m(error)}</Notice>}
          {error === "errVersionConflict" && (
            <Button testID="site-facts-load-latest" kind="secondary" title={m("loadLatest")}
              onPress={() => { setEditing(false); setError(null); onReload(); }} />
          )}
          <Button testID="save-site-facts" title={m("save")} disabled={busy || !siteMetresValid(draft)} onPress={() => void save()} />
          <Button testID="cancel-site-facts" kind="secondary" title={m("cancel")} onPress={() => setEditing(false)} />
        </>
      ) : (
        <>
          {row(m("sf_frontage_m"), metres(f.frontage_m), "sf-frontage")}
          {row(m("sf_depth_m"), metres(f.depth_m))}
          {row(m("crit_ROAD_ACCESS"), show(f.road_access, (x) => m(`lvl_ROAD_ACCESS_${x}` as MessageKey)))}
          {row(m("sf_road_width_m"), metres(f.road_width_m))}
          {UTILITIES.map((k) => row(m(`sf_${k}` as MessageKey), show(f[k], yesNo), `sf-view-${k}`))}
          {row(m("sf_land_use"), show(f.land_use, (x) => m(`landuse_${x}` as MessageKey)), "sf-land-use")}
          {Object.entries(SITE_ANSWERS).map(([k, { code }]) =>
            row(m(`crit_${code}` as MessageKey), show(f[k as keyof SiteFacts], (x) => m(`lvl_${code}_${x}` as MessageKey)), `sf-view-${k}`))}
          {!readOnly && <Button testID="edit-site-facts" kind="secondary" title={m("edit")}
            onPress={() => { setDraft(siteFactsDraft(asset.site_facts)); setError(null); setEditing(true); }} />}
        </>
      )}
    </Card>
  );
}
