import { askingPriceValid, ASSET_TYPES, errorKeyOf, money, sourcePayload, sourceUrlValid, type AssetDetail, type AssetTypeCode, type Source } from "@proptech/api-client";
import type { MessageKey } from "@proptech/i18n";
import { useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { Text } from "../BrandText";

import { Button, Card, Choice, Field, Notice, styles } from "../ui";
import { useCustomer } from "../useCustomer";

/** WP-0084, as the web panel: type, name and capture source of an asset (PATCH /assets/{id}, audited). */
export function AssetDetailsPanel({ asset, onSaved, onReload, readOnly }: {
  asset: AssetDetail; onSaved: (a: AssetDetail) => void; onReload: () => void; readOnly: boolean;
}) {
  const { api, m } = useCustomer();
  const [editing, setEditing] = useState(false);
  const [assetType, setAssetType] = useState<AssetTypeCode>(asset.asset_type as AssetTypeCode);
  const [nickname, setNickname] = useState("");
  const [source, setSource] = useState<Source>({ url: "", note: "" });
  const [error, setError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);

  const open = () => {
    setAssetType(asset.asset_type as AssetTypeCode); setNickname(asset.nickname ?? "");
    setSource({ url: asset.source_url ?? "", note: asset.source_note ?? "", price: asset.asking_price ? String(Number(asset.asking_price)) : "",
      currency: (asset.asking_currency ?? "LAK") as Source["currency"] }); setError(null); setEditing(true);
  };
  const save = async () => {
    setBusy(true); setError(null);
    try {
      onSaved(await api.updateAsset(asset.id, { asset_type: assetType, nickname: nickname.trim() || null, ...sourcePayload(source) },
        asset.record_version));
      setEditing(false);
    } catch (e) { setError(errorKeyOf(e)); }
    finally { setBusy(false); }
  };
  const badUrl = !sourceUrlValid(source) || !askingPriceValid(source);

  return (
    <Card testID="asset-details">
      <Text style={styles.h2} accessibilityRole="header">{m("assetDetails")}</Text>
      {editing ? (
        <>
          <Choice testID="details-type" label={m("assetType")} value={assetType} onChange={setAssetType}
            options={ASSET_TYPES.map((t) => ({ value: t, label: m(`atype_${t}` as MessageKey) }))} />
          <Field testID="details-nickname" label={m("nickname")} value={nickname} onChangeText={setNickname} maxLength={120} />
          <Field testID="details-source-url" label={m("sourceUrl")} value={source.url} maxLength={500} keyboardType="url"
            autoCapitalize="none" placeholder="https://www.facebook.com/…" onChangeText={(url) => setSource({ ...source, url })} />
          {badUrl && <Text testID="details-source-url-error" style={styles.small}>{m("errSourceUrl")}</Text>}
          <Field testID="details-source-note" label={m("sourceNote")} value={source.note} maxLength={1000} multiline
            onChangeText={(note) => setSource({ ...source, note })} />
          <AskingPrice testID="details" source={source} onChange={setSource} />
          {error && <Notice kind="error" testID="details-error">{m(error)}</Notice>}
          {error === "errVersionConflict" && (
            <Button testID="details-load-latest" kind="secondary" title={m("loadLatest")}
              onPress={() => { setEditing(false); setError(null); onReload(); }} />
          )}
          <Button testID="save-details" title={m("save")} disabled={busy || badUrl} onPress={() => void save()} />
          <Button testID="cancel-details" kind="secondary" title={m("cancel")} onPress={() => setEditing(false)} />
        </>
      ) : (
        <>
          <View style={{ gap: 4 }}>
            <Text style={styles.label}>{m("assetType")}</Text>
            <Text testID="details-type-value">{m(`atype_${asset.asset_type}` as MessageKey)}</Text>
            <Text style={styles.label}>{m("sourceUrl")}</Text>
            {asset.source_url ? (
              <Pressable testID="source-url" accessibilityRole="link" onPress={() => void Linking.openURL(asset.source_url!)}>
                <Text style={styles.link}>{m("sourceOpen")} ↗</Text>
              </Pressable>
            ) : <Text testID="source-url">—</Text>}
            <Text style={styles.label}>{m("askingPrice")}</Text>
            <Text testID="asking-price">{asset.asking_price ? money(asset.asking_price, asset.asking_currency ?? "LAK") : "—"}</Text>
            <Text style={styles.label}>{m("sourceNote")}</Text>
            <Text testID="source-note">{asset.source_note || "—"}</Text>
          </View>
          {!readOnly && <Button testID="edit-details" kind="secondary" title={m("edit")} onPress={open} />}
        </>
      )}
    </Card>
  );
}

/** WP-0150, as the web form: the post's total asking price and its currency, which a valuer can add to the market survey. */
export function AskingPrice({ testID, source, onChange }: { testID: string; source: Source; onChange: (s: Source) => void }) {
  const { m } = useCustomer();
  return (
    <>
      <Field testID={`${testID}-asking-price`} label={m("askingPrice")} value={source.price ?? ""} keyboardType="decimal-pad"
        onChangeText={(v) => onChange({ ...source, price: v.replace(/[,\s]/g, "") })} />
      {!askingPriceValid(source) && <Text testID={`${testID}-asking-price-error`} style={styles.small}>{m("errAskingPrice")}</Text>}
      <Choice testID={`${testID}-asking-currency`} label={m("askingCurrency")} value={source.currency ?? "LAK"}
        onChange={(currency) => onChange({ ...source, currency })}
        options={(["LAK", "USD", "THB"] as const).map((c) => ({ value: c, label: c }))} />
    </>
  );
}
