import {
  applyDeedSuggestions, askingPriceValid, ASSET_ROLES, ASSET_TYPES, deedReady, emptyDeed, emptySource, errorKeyOf, sourcePayload,
  sourceUrlValid, submitKeys, toPayload, type AssetIn, type Source, type ConfirmedLocation, type DeedOcrResult, type ErrorKey,
} from "@proptech/api-client";
import type { MessageKey } from "@proptech/i18n";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView } from "react-native";
import { Text } from "../BrandText";
import { SafeAreaView } from "react-native-safe-area-context";

import type { Captured } from "../capture";
import { DeedFields } from "./DeedFields";
import { DeedScan } from "./DeedScan";
import { LocationPickerScreen } from "../LocationPickerScreen";
import { Button, Card, Check, Choice, Field, LoadFailed, Notice, styles } from "../ui";
import { useCustomer } from "../useCustomer";
import { useHolders } from "./useHolders";
import { AskingPrice } from "./AssetDetailsPanel";

type Role = (typeof ASSET_ROLES)[number];
type AssetType = (typeof ASSET_TYPES)[number];

/**
 * Register an asset (FR-AST-02) in three steps on a phone: who and what → where (the map
 * picker, embedded) → the deed, Sections 01–08. A deed already on BizProp+ is refused; no
 * link request is offered any more (WP-0125/WP-0126, same as the web).
 */
export function NewAssetScreen() {
  const { api, status, lang, m } = useCustomer();
  const router = useRouter();
  const { holders, failed: holdersFailed, retry: retryHolders } = useHolders(api, status === "signedIn", m("myself"));
  const [step, setStep] = useState<"who" | "where" | "deed">("who");
  const [holder, setHolder] = useState("");
  const [role, setRole] = useState<Role>("OWNER");
  const [assetType, setAssetType] = useState<AssetType>("LAND");
  const [nickname, setNickname] = useState("");
  const [source, setSource] = useState<Source>({ ...emptySource, price: "" });   // WP-0142: where the person found the property, as on the web
  const [location, setLocation] = useState<ConfirmedLocation | null>(null);
  const [locationLabel, setLocationLabel] = useState("");
  const [withDeed, setWithDeed] = useState(true);
  const [deed, setDeed] = useState(emptyDeed);
  // WP-0051: the deed file read by Lao OCR; fields it filled stay marked until the person edits them.
  const [deedFile, setDeedFile] = useState<Captured | null>(null);
  const [suggested, setSuggested] = useState<Record<string, "HIGH" | "LOW">>({});
  const applyScan = (scan: DeedOcrResult) => {
    const { draft, filled } = applyDeedSuggestions(deed, scan);
    setDeed(draft);
    setSuggested(Object.fromEntries(filled.map((k) => [k, k.startsWith("people.") ? "HIGH" : scan.fields[k]?.confidence ?? "HIGH"])));
  };
  const editDeed = (next: typeof deed) => {
    setSuggested((marks) => Object.fromEntries(Object.entries(marks).filter(([k]) => {
      if (k.startsWith("people.")) { const i = Number(k.slice(7)); return next.people[i]?.name_lo === deed.people[i]?.name_lo; }
      return next[k as keyof typeof next] === deed[k as keyof typeof deed];
    })));
    setDeed(next);
  };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const keys = useRef(submitKeys()).current;   // WP-0100: trying again after an error cannot register the asset twice

  useEffect(() => {
    if (holders?.length === 0) setError("errNeedProfile");
    else if (holders?.length && !holder) setHolder(holders[0]!.id);
  }, [holders, holder]);

  const submit = async () => {
    if (!location) return;
    setBusy(true); setError(null);
    try {
      const body = {
        holder_party_id: holder, my_role: role, asset_type: assetType, nickname: nickname.trim() || null, ...sourcePayload(source),
        location: { province_id: location.province_id, district_id: location.district_id, village_id: location.village_id,
          village_missing_reason: location.village_missing_reason, point: location.point, point_source: location.point_source },
        title: withDeed ? toPayload(deed) : null,
      } as AssetIn;
      const a = await api.createAsset(body, keys.keyFor(body));
      keys.succeeded();
      // Attach the scanned deed file to the new deed; a failure here leaves the registration in place
      // (the asset screen can attach it again).
      let deedFailed = false;
      if (withDeed && deedFile && a.title) {
        await api.uploadDocument("TITLE", a.title.id, "LAND_TITLE_DEED", deedFile.name, deedFile.bytes).catch(() => { deedFailed = true; });
      }
      // WP-0142: say so on the asset screen, as the web does, instead of dropping the image silently.
      router.replace(deedFailed ? `/assets/${a.id}?deed=failed` : `/assets/${a.id}`);
    } catch (e) { setError(errorKeyOf(e)); }
    setBusy(false);
  };

  if (status === "signedOut") {
    return <SafeAreaView style={[styles.screen, styles.content]}><Notice kind="error" testID="signed-out">{m("signInRequired")}</Notice></SafeAreaView>;
  }
  if (step === "where") {
    return (
      <LocationPickerScreen initialLang={lang} title={m("stepWhere")} resolveMapsLink={(url) => api.mapsLink(url)}
        headerRight={<Pressable testID="back-to-who" accessibilityRole="button" onPress={() => setStep("who")}>
          <Text style={styles.link}>{m("back")}</Text></Pressable>}
        onConfirm={(l, label) => { setLocation(l); setLocationLabel(label); setStep("deed"); }} />
    );
  }

  return (
    <SafeAreaView style={styles.screen}>{/* no stack header: the map step draws its own */}
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title} accessibilityRole="header">{m("registerAsset")}</Text>
        {holdersFailed && <LoadFailed m={m} onRetry={retryHolders} testID="holders-load-error" />}
        <Text style={styles.small}>{m("registryDisclaimer")}</Text>

        {step === "who" && (
          <Card testID="step-who">
            <Text style={styles.h2}>{m("stepWho")}</Text>
            {holders && holders.length > 0 && (
              <Choice testID="holder" label={m("holder")} value={holder} onChange={setHolder}
                options={holders.map((h) => ({ value: h.id, label: h.label }))} />
            )}
            <Choice testID="my-role" label={m("myRoleOnAsset")} value={role} onChange={setRole}
              options={ASSET_ROLES.map((r) => ({ value: r, label: m(`arole_${r}` as MessageKey) }))} />
            <Choice testID="asset-type" label={m("assetType")} value={assetType} onChange={setAssetType}
              options={ASSET_TYPES.map((ty) => ({ value: ty, label: m(`atype_${ty}` as MessageKey) }))} />
            <Field testID="nickname" label={m("nickname")} value={nickname} maxLength={120} onChangeText={setNickname} />
            <Field testID="source-url" label={m("sourceUrl")} value={source.url} maxLength={500} keyboardType="url"
              autoCapitalize="none" placeholder="https://www.facebook.com/…" onChangeText={(url) => setSource({ ...source, url })} />
            {!sourceUrlValid(source) && <Text testID="source-url-error" style={styles.small}>{m("errSourceUrl")}</Text>}
            <Field testID="source-note" label={m("sourceNote")} value={source.note} maxLength={1000} multiline
              onChangeText={(note) => setSource({ ...source, note })} />
            <AskingPrice testID="new" source={source} onChange={setSource} />
            <Button testID="to-where" title={m("next")} disabled={!holder || !sourceUrlValid(source) || !askingPriceValid(source)} onPress={() => setStep("where")} />
          </Card>
        )}

        {step === "deed" && location && (
          <>
            <Card testID="location-ready">
              <Text style={styles.label}>✓ {m("locationReady")}</Text>
              <Text testID="location-label" style={styles.small}>{locationLabel}</Text>
              <Button testID="change-location" kind="secondary" title={m("edit")} onPress={() => setStep("where")} />
            </Card>
            <Card>
              <Text style={styles.h2}>{m("stepDeed")}</Text>
              <Check testID="have-deed" label={m("haveDeed")} checked={withDeed} onChange={setWithDeed} />
            </Card>
            {withDeed && <DeedScan api={api} m={m} file={deedFile} onFile={setDeedFile} onRead={applyScan} />}
            {withDeed && <DeedFields value={deed} onChange={editDeed} lang={lang} suggested={suggested} />}
            <Button testID="submit-asset" title={m("submitAsset")} disabled={busy || (withDeed && !deedReady(deed))}
              onPress={() => void submit()} />
            <Button testID="back-to-who-2" kind="secondary" title={m("back")} onPress={() => setStep("who")} />
          </>
        )}

        {error && <Notice kind="error" testID="asset-error">{m(error)}</Notice>}
      </ScrollView>
    </SafeAreaView>
  );
}
