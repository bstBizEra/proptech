import { errorKeyOf, type ConsentStatus } from "@proptech/api-client";
import type { MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Text } from "../BrandText";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button, Card, Field, Notice, styles } from "../ui";
import { useCustomer } from "../useCustomer";

// Fields this screen edits; the API rejects anything else (no self-escalation).
interface Draft { name_lo: string; name_en: string; phone: string; occupation: string }
const EMPTY: Draft = { name_lo: "", name_en: "", phone: "", occupation: "" };

export function ProfileScreen() {
  const { api, status, m } = useCustomer();
  const [consents, setConsents] = useState<ConsentStatus[] | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [message, setMessage] = useState<{ kind: "error" | "ok"; key: MessageKey } | null>(null);

  const load = useCallback(async () => {
    try {
      setConsents(await api.consents());
      const p = await api.profile();
      if (p) setDraft({ name_lo: p.name_lo, name_en: p.name_en ?? "", phone: p.phone ?? "", occupation: p.occupation ?? "" });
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
    } catch (e) { setMessage({ kind: "error", key: errorKeyOf(e) }); }
  };

  if (status === "signedOut") {
    return <SafeAreaView style={[styles.screen, styles.content]}><Notice kind="error" testID="signed-out">{m("signInRequired")}</Notice></SafeAreaView>;
  }
  const allAccepted = consents?.every((c) => c.accepted) ?? false;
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
          {message && <Notice kind={message.kind} testID="profile-message">{m(message.key)}</Notice>}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}
