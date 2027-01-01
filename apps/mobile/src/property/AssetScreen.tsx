import { DEED_DOMAINS, deedReady, type ConfirmedLocation, emptyDeed, errorKeyOf, fromTitle, toPayload, type AssetDetail, type DeedDraft, formatDate } from "@proptech/api-client";
import { displayName, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Text } from "../BrandText";
import { SafeAreaView } from "react-native-safe-area-context";

import { LocationPickerScreen } from "../LocationPickerScreen";
import { DeedFields } from "./DeedFields";
import { AssetDetailsPanel } from "./AssetDetailsPanel";
import { AssetLifecycle } from "./AssetLifecycle";
import { BuildingsPanel } from "./BuildingsPanel";
import { DocumentsList } from "./DocumentsList";
import { Button, Card, colors, isNotFound, LoadFailed, Notice, styles } from "../ui";
import { SiteFactsPanel } from "./SiteFactsPanel";
import { ValuationPanel } from "./ValuationPanel";
import { useCustomer } from "../useCustomer";

/** One asset: parties, the deed as captured with its review status, valuation, deed images and site photos. */
export function AssetScreen({ id, deedUploadFailed = false }: { id: string; deedUploadFailed?: boolean }) {
  const { api, status, lang, m } = useCustomer();
  const [asset, setAsset] = useState<AssetDetail | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [picking, setPicking] = useState(false);   // WP-0142: correcting the place
  const [draft, setDraft] = useState<DeedDraft>(emptyDeed);
  const [message, setMessage] = useState<{ kind: "error" | "ok"; key: MessageKey } | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    try { setAsset(await api.asset(id)); } catch (e) { if (isNotFound(e)) setNotFound(true); else setFailed(true); }  // WP-0142
  }, [api, id]);
  useEffect(() => { if (status === "signedIn") void load(); }, [status, load]);

  const save = async () => {
    setMessage(null);
    try { setAsset(await api.saveTitle(id, toPayload(draft), asset!.record_version)); setEditing(false); setMessage({ kind: "ok", key: "saved" }); }
    catch (e) { setMessage({ kind: "error", key: errorKeyOf(e) }); }
  };

  if (status === "signedOut") {
    return <SafeAreaView style={[styles.screen, styles.content]}><Notice kind="error" testID="signed-out">{m("signInRequired")}</Notice></SafeAreaView>;
  }
  if (notFound) return <SafeAreaView style={[styles.screen, styles.content]}><Notice kind="error" testID="asset-not-found">{m("notFoundHere")}</Notice></SafeAreaView>;
  if (!asset) return <SafeAreaView style={[styles.screen, styles.content]}>
    {failed ? <LoadFailed m={m} onRetry={() => void load()} testID="asset-load-error" /> : <Text>{m("loading")}</Text>}</SafeAreaView>;

  const ti = asset.title;
  const archived = asset.status === "ARCHIVED";                                // WP-0075: kept with its history, read-only
  // Archive and restore are for owners (the API refuses others with OWNERS_ONLY); same rule as web.
  const owner = asset.my_relationships.some((r) => ["OWNER", "CO_OWNER", "BENEFICIAL_OWNER"].includes(r.role)
    && ["CLAIMED", "VERIFIED"].includes(r.status));
  const locked = archived || (!!ti && Object.values(ti.verification).includes("VERIFIED"));   // reviewed deeds are corrected by a reviewer
  const saved = (a: AssetDetail) => { setAsset(a); setMessage({ kind: "ok", key: "saved" }); };
  if (picking) {
    // WP-0142: the web's place correction (WP-0128); the API audits it and re-checks the deed's parcel.
    const save = async (loc: ConfirmedLocation) => {
      setPicking(false);
      try {
        saved(await api.saveAssetLocation(asset.id, { province_id: loc.province_id, district_id: loc.district_id,
          village_id: loc.village_id, village_missing_reason: loc.village_missing_reason, point: loc.point,
          point_source: loc.point_source }, asset.record_version));
      } catch (e) { setMessage({ kind: "error", key: errorKeyOf(e) }); }
    };
    return (
      <LocationPickerScreen initialLang={lang} title={m("editLocation")} resolveMapsLink={(url) => api.mapsLink(url)}
        headerRight={<Pressable testID="location-cancel" accessibilityRole="button" onPress={() => setPicking(false)}>
          <Text style={styles.link}>{m("back")}</Text></Pressable>}
        onConfirm={(l) => void save(l)} />
    );
  }
  const placeVerified = ["LOCATION", "TITLE_IDENTITY"].some((d) => ti?.verification[d] === "VERIFIED");   // then a reviewer's
  const lifecycle = <AssetLifecycle asset={asset} canChange={owner} onReload={() => void load()} onChanged={saved} />;
  const row = (label: MessageKey, value: unknown, testID?: string) => (
    <View style={{ flexDirection: "row", gap: 8 }}>
      <Text style={[styles.small, { width: 140 }]}>{m(label)}</Text>
      <Text testID={testID} style={{ flex: 1, lineHeight: 22 }}>{value === null || value === undefined || value === "" ? "—" : String(value)}</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.screen} edges={["bottom", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {deedUploadFailed && <Notice kind="error" testID="deed-upload-failed">{m("deedUploadFailed")}</Notice>}
        <View>
          <Text testID="asset-name" style={styles.title} accessibilityRole="header">{asset.nickname || asset.asset_code}</Text>
          <Text style={styles.small}>
            {m("assetCode")} <Text testID="asset-code">{asset.asset_code}</Text> · {m(`atype_${asset.asset_type}` as MessageKey)}
          </Text>
          <Text style={styles.small}>
            {asset.village ? `${displayName(asset.village, lang).text}, ` : ""}{displayName(asset.district, lang).text}, {displayName(asset.province, lang).text}
          </Text>
          {!archived && !placeVerified && (
            <Pressable testID="edit-location" accessibilityRole="button" onPress={() => setPicking(true)}>
              <Text style={styles.link}>{m("editLocation")}</Text>
            </Pressable>
          )}
          <Text style={[styles.small, { marginTop: 4 }]}>{m("registryDisclaimer")}</Text>
        </View>
        {message && <Notice kind={message.kind} testID="asset-message">{m(message.key)}</Notice>}
        {archived && lifecycle}

        <AssetDetailsPanel key={asset.id} asset={asset} readOnly={archived} onReload={() => void load()} onSaved={saved} />
        <SiteFactsPanel key={`sf:${asset.id}`} asset={asset} readOnly={archived} onReload={() => void load()} onSaved={saved} />
        {(asset.asset_type === "LAND_AND_BUILDING" || asset.asset_type === "CONDO") && (
          <BuildingsPanel assetId={asset.id} readOnly={archived} />
        )}

        <Card testID="relationships">
          <Text style={styles.h2}>{m("parties")}</Text>
          {asset.relationships.map((r) => (
            <Text key={r.id} style={{ lineHeight: 22 }}>
              {r.party_name_lo} — {m(`arole_${r.role}` as MessageKey)}, {m(`claim_${r.status}` as MessageKey)}
            </Text>
          ))}
        </Card>

        {!ti && !editing && !archived && (
          <Card>
            <Text style={styles.small}>{m("noDeedYet")}</Text>
            <Button testID="add-deed" kind="secondary" title={m("addDeed")} onPress={() => { setDraft(emptyDeed()); setEditing(true); }} />
          </Card>
        )}

        {ti && !editing && (
          <>
            <Card testID="deed">
              {ti.consistency_warnings.map((w) => <Notice key={w} kind="error" testID="deed-warning">{m(`warn_${w}` as MessageKey)}</Notice>)}
              {row("ltdNumber", ti.ltd_display, "deed-ltd")}
              {row("barcode", ti.barcode)}
              {row("issueNumber", ti.issue_number)}
              {row("issueDate", ti.issue_date ? formatDate(ti.issue_date) : null)}
              {row("authorityName", ti.authority_name_lo)}
              {row("rightType", m(`right_${ti.right_type}` as MessageKey))}
              {row("acquisitionMethod", ti.acquisition_method ? m(`acq_${ti.acquisition_method}` as MessageKey) : null)}
              {row("plotNo", ti.plot_no)}
              {row("deedArea", ti.deed_area_sqm ? `${Number(ti.deed_area_sqm).toLocaleString()} m²` : null, "deed-area")}
              {row("surveyArea", ti.survey_area_sqm)}
              <View testID="deed-parties">
                {ti.parties.map((p, i) => (
                  <Text key={i} style={{ lineHeight: 22 }}>
                    {m(`tprole_${p.role}` as MessageKey)}: {p.name_lo}{p.share_pct ? ` (${Number(p.share_pct)}%)` : ""}
                  </Text>
                ))}
              </View>
              {!locked && <Button testID="edit-deed" kind="secondary" title={m("editDeed")} onPress={() => { setDraft(fromTitle(ti)); setEditing(true); }} />}
            </Card>
            <Card testID="verification">
              <Text style={styles.h2}>{m("verificationTitle")}</Text>
              {DEED_DOMAINS.every((d) => (ti.verification[d] ?? "UNVERIFIED") === "UNVERIFIED") ? (
                <Text testID="verification-none" style={{ lineHeight: 22 }}>{m("verificationNone")}</Text>
              ) : DEED_DOMAINS.map((d) => (
                <View key={d} testID={`vs-${d}`} style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                  <Text style={{ flex: 1, lineHeight: 22 }}>{m(`dom_${d}` as MessageKey)}</Text>
                  <Text style={ti.verification[d] === "VERIFIED" ? { fontWeight: "600", color: colors.brand } : undefined}>
                    {m(`vs_${ti.verification[d] ?? "UNVERIFIED"}` as MessageKey)}
                  </Text>
                </View>
              ))}
            </Card>
          </>
        )}

        {editing && (
          <>
            <DeedFields value={draft} onChange={setDraft} lang={lang} />
            <Button testID="save-deed" title={m("saveDeed")} disabled={!deedReady(draft)} onPress={() => void save()} />
            <Button testID="cancel-deed" kind="secondary" title={m("cancel")} onPress={() => setEditing(false)} />
          </>
        )}

        {ti && !editing && <ValuationPanel key={asset.status} assetId={asset.id} lang={lang} readOnly={archived} siteFacts={asset.site_facts} />}
        {ti && <DocumentsList subjectType="TITLE" subjectId={ti.id} lang={lang} testID="deed-docs" title="deedDocuments" hint="deedDocumentsHint"
          types={archived ? undefined : ["LAND_TITLE_DEED", "OTHER"]} />}
        <DocumentsList subjectType="ASSET" subjectId={asset.id} lang={lang} testID="asset-docs" title="sitePhotos" hint="sitePhotosHint"
          types={archived ? undefined : ["SITE_PHOTO", "OTHER"]} />
        {!archived && owner && !editing && lifecycle}
      </ScrollView>
    </SafeAreaView>
  );
}
