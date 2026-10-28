import {
  ASSET_ROLES, ASSET_TYPES, deedReady, emptyDeed, errorKeyOf, toPayload,
  type AssetIn, type ConfirmedLocation, type ErrorKey,
} from "@proptech/api-client";
import type { MessageKey } from "@proptech/i18n";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { DeedFields } from "./DeedFields";
import { LocationPickerScreen } from "./LocationPickerScreen";
import { Button, Card, Check, Choice, Field, Notice, styles } from "./ui";
import { useCustomer } from "./useCustomer";
import { useHolders } from "./useHolders";

type Role = (typeof ASSET_ROLES)[number];
type AssetType = (typeof ASSET_TYPES)[number];

/**
 * Register an asset (FR-AST-02) in three steps on a phone: who and what → where (the map
 * picker, embedded) → the deed, Sections 01–08. A deed already on PropTech turns into a
 * request to be linked instead (claim path).
 */
export function NewAssetScreen() {
  const { api, status, lang, m } = useCustomer();
  const router = useRouter();
  const holders = useHolders(api, status === "signedIn", m("myself"));
  const [step, setStep] = useState<"who" | "where" | "deed">("who");
  const [holder, setHolder] = useState("");
  const [role, setRole] = useState<Role>("OWNER");
  const [assetType, setAssetType] = useState<AssetType>("LAND");
  const [nickname, setNickname] = useState("");
  const [location, setLocation] = useState<ConfirmedLocation | null>(null);
  const [locationLabel, setLocationLabel] = useState("");
  const [withDeed, setWithDeed] = useState(true);
  const [deed, setDeed] = useState(emptyDeed);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);

  useEffect(() => {
    if (holders?.length === 0) setError("errNeedProfile");
    else if (holders?.length && !holder) setHolder(holders[0]!.id);
  }, [holders, holder]);

  const submit = async () => {
    if (!location) return;
    setBusy(true); setError(null);
    try {
      const a = await api.createAsset({
        holder_party_id: holder, my_role: role, asset_type: assetType, nickname: nickname.trim() || null,
        location: { province_id: location.province_id, district_id: location.district_id, village_id: location.village_id,
          village_missing_reason: location.village_missing_reason, point: location.point, point_source: location.point_source },
        title: withDeed ? toPayload(deed) : null,
      } as AssetIn);
      router.replace(`/assets/${a.id}`);
    } catch (e) { setError(errorKeyOf(e)); }
    setBusy(false);
  };

  const requestLink = async () => {
    try { await api.requestLink({ ltd_number: deed.ltd_number, holder_party_id: holder, my_role: role }); router.replace("/assets/requests"); }
    catch (e) { setError(errorKeyOf(e)); }
  };

  if (status === "signedOut") {
    return <SafeAreaView style={[styles.screen, styles.content]}><Notice kind="error" testID="signed-out">{m("signInRequired")}</Notice></SafeAreaView>;
  }
  if (step === "where") {
    return (
      <LocationPickerScreen initialLang={lang} title={m("stepWhere")}
        headerRight={<Pressable testID="back-to-who" accessibilityRole="button" onPress={() => setStep("who")}>
          <Text style={styles.link}>{m("back")}</Text></Pressable>}
        onConfirm={(l, label) => { setLocation(l); setLocationLabel(label); setStep("deed"); }} />
    );
  }

  return (
    <SafeAreaView style={styles.screen}>{/* no stack header: the map step draws its own */}
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title} accessibilityRole="header">{m("registerAsset")}</Text>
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
            <Button testID="to-where" title={m("next")} disabled={!holder} onPress={() => setStep("where")} />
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
            {withDeed && <DeedFields value={deed} onChange={setDeed} lang={lang} />}
            <Button testID="submit-asset" title={m("submitAsset")} disabled={busy || (withDeed && !deedReady(deed))}
              onPress={() => void submit()} />
            <Button testID="back-to-who-2" kind="secondary" title={m("back")} onPress={() => setStep("who")} />
          </>
        )}

        {error && <Notice kind="error" testID="asset-error">{m(error)}</Notice>}
        {error === "errTitleTaken" && (
          <Button testID="request-link" kind="secondary" title={m("requestLink")} onPress={() => void requestLink()} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
