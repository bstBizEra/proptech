import { errorKeyOf, type Address, type ConfirmedLocation, type ConsentStatus } from "@proptech/api-client";
import { displayName, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Text } from "../BrandText";
import { SafeAreaView } from "react-native-safe-area-context";

import { LocationPickerScreen } from "../LocationPickerScreen";
import { Button, Card, Field, Notice, styles } from "../ui";
import { useCustomer } from "../useCustomer";

// Fields this screen edits; the API rejects anything else (no self-escalation).
interface Draft { name_lo: string; name_en: string; phone: string; occupation: string }
const EMPTY: Draft = { name_lo: "", name_en: "", phone: "", occupation: "" };

export function ProfileScreen() {
  const { api, status, lang, m } = useCustomer();
  const [consents, setConsents] = useState<ConsentStatus[] | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [message, setMessage] = useState<{ kind: "error" | "ok"; key: MessageKey } | null>(null);
  // Home address (WP-0072, gap G6): set once the profile exists; the API answers 409 before that.
  const [hasProfile, setHasProfile] = useState(false);
  const [address, setAddress] = useState<Address | null>(null);
  const [line, setLine] = useState("");
  const [picking, setPicking] = useState(false);

  const load = useCallback(async () => {
    try {
      setConsents(await api.consents());
      const p = await api.profile();
      if (p) setDraft({ name_lo: p.name_lo, name_en: p.name_en ?? "", phone: p.phone ?? "", occupation: p.occupation ?? "" });
      setHasProfile(p !== null);
      const a = p ? await api.homeAddress() : null;
      setAddress(a);
      setLine(a?.address_line ?? "");
    } catch (e) { setMessage({ kind: "error", key: errorKeyOf(e) }); }
  }, [api]);
  useEffect(() => { if (status === "signedIn") void load(); }, [status, load]);

  const accept = async (c: ConsentStatus) => {
    const mark = (accepted: boolean) =>
      setConsents((cs) => cs?.map((x) => (x.document === c.document ? { ...x, accepted } : x)) ?? null);
    mark(true); // immediate feedback; reverted if the server does not record it
    try { await api.acceptConsent(c.document as "TERMS" | "PRIVACY", c.version); }
    catch (e) { mark(false); setMessage({ kind: "error", key: errorKeyOf(e) }); }
  };

  const save = async () => {
    const opt = (v: string) => (v.trim() === "" ? null : v.trim());
    try {
      await api.saveProfile({ name_lo: draft.name_lo.trim(), name_en: opt(draft.name_en), phone: opt(draft.phone),
        occupation: opt(draft.occupation) });
      setMessage({ kind: "ok", key: "saved" });
      setHasProfile(true);
    } catch (e) { setMessage({ kind: "error", key: errorKeyOf(e) }); }
  };

  const saveAddress = async (loc: ConfirmedLocation) => {
    setPicking(false);
    try {
      await api.saveHomeAddress({ province_id: loc.province_id, district_id: loc.district_id, village_id: loc.village_id,
        village_missing_reason: loc.village_missing_reason, address_line: line.trim() || null,
        point: loc.point, point_source: loc.point_source });
      setAddress(await api.homeAddress());
      setMessage({ kind: "ok", key: "saved" });
    } catch (e) { setMessage({ kind: "error", key: errorKeyOf(e) }); }
  };

  if (status === "signedOut") {
    return <SafeAreaView style={[styles.screen, styles.content]}><Notice kind="error" testID="signed-out">{m("signInRequired")}</Notice></SafeAreaView>;
  }
  if (picking) {
    return (
      <LocationPickerScreen initialLang={lang} title={m("homeAddress")} resolveMapsLink={(url) => api.mapsLink(url)}
        headerRight={<Pressable testID="address-cancel" accessibilityRole="button" onPress={() => setPicking(false)}>
          <Text style={styles.link}>{m("back")}</Text></Pressable>}
        onConfirm={(l) => void saveAddress(l)} />
    );
  }
  const allAccepted = consents?.every((c) => c.accepted) ?? false;
  const name = (u: { name_lo?: string | null; name_en?: string | null }) => displayName(u, lang).text;
  const set = (k: keyof Draft) => (v: string) => setDraft({ ...draft, [k]: v });

  return (
    <SafeAreaView style={styles.screen} edges={["bottom", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title} accessibilityRole="header">{m("navProfile")}</Text>
        <Card>
          <Text style={styles.h2}>{m("consentTitle")}</Text>
          <Text style={styles.small}>{m("draftNotice")}</Text>
          {consents?.map((c) => (
            <Pressable key={c.document} testID={`consent-${c.document}`} accessibilityRole="checkbox"
              accessibilityState={{ checked: c.accepted, disabled: c.accepted }} disabled={c.accepted}
              onPress={() => void accept(c)} style={{ flexDirection: "row", gap: 10, alignItems: "center", paddingVertical: 6 }}>
              <View style={{ width: 22, height: 22, borderRadius: 4, borderWidth: 2, borderColor: "#0b3d91",
                backgroundColor: c.accepted ? "#0b3d91" : "#fff", alignItems: "center", justifyContent: "center" }}>
                {c.accepted && <Text style={{ color: "#fff", fontWeight: "700" }}>✓</Text>}
              </View>
              <Text style={{ flex: 1, lineHeight: 22 }}>{m(`accept${c.document}` as MessageKey)} ({c.version})</Text>
            </Pressable>
          ))}
        </Card>
        <Card>
          <Field testID="name_lo" label={`${m("nameLo")} *`} value={draft.name_lo} onChangeText={set("name_lo")} editable={allAccepted} />
          <Field testID="name_en" label={m("nameEn")} value={draft.name_en} onChangeText={set("name_en")} editable={allAccepted} />
          <Field testID="phone" label={m("phone")} value={draft.phone} onChangeText={set("phone")} editable={allAccepted}
            keyboardType="phone-pad" />
          <Field testID="occupation" label={m("occupation")} value={draft.occupation} onChangeText={set("occupation")}
            editable={allAccepted} />
          <Button testID="save" title={m("save")} disabled={!allAccepted || draft.name_lo.trim() === ""} onPress={() => void save()} />
        </Card>
        <Card testID="home-address-card">
          <Text style={styles.h2}>{m("homeAddress")}</Text>
          <Text testID="home-address" style={address ? { lineHeight: 22 } : styles.small}>
            {address ? `${address.address_line ? `${address.address_line}, ` : ""}${address.village ? `${name(address.village)}, ` : ""}`
              + `${name(address.district)}, ${name(address.province)}` : m("noAddress")}
          </Text>
          {hasProfile ? (
            <>
              <Field testID="home-address-line" label={m("addressLine")} value={line} onChangeText={setLine} />
              <Button testID="home-address-set" kind="secondary" title={m("setAddress")} onPress={() => setPicking(true)} />
            </>
          ) : <Text style={styles.small} testID="home-address-needs-profile">{m("homeAddressNeedsProfile")}</Text>}
        </Card>
        {message && <Notice kind={message.kind} testID="profile-message">{m(message.key)}</Notice>}
      </ScrollView>
    </SafeAreaView>
  );
}
