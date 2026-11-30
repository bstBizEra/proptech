import { errorKeyOf, type AssetSummary } from "@proptech/api-client";
import { displayName, type MessageKey } from "@proptech/i18n";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Text } from "../BrandText";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button, Notice, styles } from "../ui";
import { useCustomer } from "../useCustomer";

/** Portfolio (FR-AST-04): only assets reached through my live relationships. */
export function AssetsScreen() {
  const { api, status, lang, m } = useCustomer();
  const router = useRouter();
  const [assets, setAssets] = useState<AssetSummary[] | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const [showArchived, setShowArchived] = useState(false);   // WP-0075: archived assets on request
  useEffect(() => {
    if (status !== "signedIn") return;
    setError(null);
    api.assets(showArchived ? "ARCHIVED" : undefined).then(setAssets).catch((e: unknown) => { setAssets([]); setError(errorKeyOf(e)); });
  }, [api, status, showArchived]);

  if (status === "signedOut") {
    return <SafeAreaView style={[styles.screen, styles.content]}><Notice kind="error" testID="signed-out">{m("signInRequired")}</Notice></SafeAreaView>;
  }
  return (
    <SafeAreaView style={styles.screen} edges={["bottom", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title} accessibilityRole="header">{m("assetsTitle")}</Text>
        <Text style={styles.small}>{m("registryDisclaimer")}</Text>
        <Button testID="register-asset" title={m("registerAsset")} onPress={() => router.push("/assets/new")} />
        <Pressable testID="my-requests" accessibilityRole="link" onPress={() => router.push("/assets/requests")}>
          <Text style={styles.link}>{m("myRequests")}</Text>
        </Pressable>
        <Pressable testID="toggle-archived" accessibilityRole="button" onPress={() => { setAssets(null); setShowArchived((v) => !v); }}>
          <Text style={styles.link}>{m(showArchived ? "showCurrentAssets" : "showArchivedAssets")}</Text>
        </Pressable>
        {error && <Notice kind="error">{m(error)}</Notice>}
        {assets?.length === 0 && !error && <Text testID="no-assets" style={styles.small}>{m(showArchived ? "noArchivedAssets" : "noAssets")}</Text>}
        <View testID="asset-list" style={{ gap: 8 }}>
          {assets?.map((a) => (
            <Pressable key={a.id} testID={`asset-${a.asset_code}`} accessibilityRole="button" style={styles.card}
              onPress={() => router.push(`/assets/${a.id}`)}>
              <Text style={styles.label}>{a.nickname || a.asset_code} · {m(`atype_${a.asset_type}` as MessageKey)}
                {a.status === "ARCHIVED" ? ` · ${m("archivedLabel")}` : ""}</Text>
              <Text>{a.ltd_display ? `${m("ltdNumber")} ${a.ltd_display}` : m("noDeedYet")}
                {a.deed_area_sqm ? ` · ${Number(a.deed_area_sqm).toLocaleString()} m²` : ""}</Text>
              <Text style={styles.small}>
                {a.village ? `${displayName(a.village, lang).text}, ` : ""}{displayName(a.district, lang).text}, {displayName(a.province, lang).text}
              </Text>
              {a.my_relationships.map((r) => (
                <Text key={r.id} testID="my-relationship" style={styles.small}>
                  {m(`arole_${r.role}` as MessageKey)}: {m(`claim_${r.status}` as MessageKey)}
                </Text>
              ))}
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
