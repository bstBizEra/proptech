import { errorKeyOf } from "@proptech/api-client";
import type { MessageKey } from "@proptech/i18n";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView } from "react-native";
import { Text } from "../BrandText";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button, Card, Field, Notice, styles } from "../ui";
import { useCustomer } from "../useCustomer";

/** Redeem a representative invitation code (FR-PRO-02). Typed in; never read from a link. */
export function AcceptInvitationScreen() {
  const { api, status, m } = useCustomer();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);

  const submit = async () => {
    setBusy(true); setError(null);
    try {
      const org = await api.acceptInvitation(code);
      router.replace(`/organizations/${org.id}`);
    } catch (e) { setError(errorKeyOf(e)); }
    finally { setBusy(false); }
  };

  if (status === "signedOut") {
    return <SafeAreaView style={[styles.screen, styles.content]}><Notice kind="error" testID="signed-out">{m("signInRequired")}</Notice></SafeAreaView>;
  }
  return (
    <SafeAreaView style={styles.screen} edges={["bottom", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title} accessibilityRole="header">{m("acceptTitle")}</Text>
        <Text style={styles.small}>{m("acceptHint")}</Text>
        <Card>
          <Field testID="invitation-code" label={m("invitationCode")} value={code} onChangeText={setCode}
            autoCapitalize="characters" autoCorrect={false} autoComplete="off" placeholder="XXXX-XXXX-XXXX" maxLength={40}
            style={[styles.input, { fontFamily: "monospace", fontSize: 20, letterSpacing: 2 }]} />
          <Button testID="accept-invitation" title={m("acceptInvitation")} onPress={() => void submit()}
            disabled={busy || code.replace(/[^0-9a-z]/gi, "").length < 12} />
          {error && <Notice kind="error" testID="accept-error">{m(error)}</Notice>}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}
