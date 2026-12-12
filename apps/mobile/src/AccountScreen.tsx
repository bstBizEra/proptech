import { ApiError, createAccountApi, type Me } from "@proptech/api-client";
import { t, type Lang, type MessageKey } from "@proptech/i18n";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { Text } from "./BrandText";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "./auth/AuthProvider";
import * as WebBrowser from "expo-web-browser";
import { API_BASE_URL, WEB_BASE_URL } from "./config";

const STATUS: Record<string, MessageKey> = {
  ACTIVE: "statusActive",
  PENDING_VERIFICATION: "statusPending",
  SUSPENDED: "statusSuspended",
};

/** `signedInExtras`: navigation shown once signed in (routes live in app/, so the screen stays router-free). */
export function AccountScreen({ signedInExtras }: { signedInExtras?: (lang: Lang) => ReactNode } = {}) {
  const { status, error, signIn, signOut, getAccessToken } = useAuth();
  const api = useMemo(() => createAccountApi(API_BASE_URL, getAccessToken), [getAccessToken]);
  const [me, setMe] = useState<Me | null>(null);
  const [loadError, setLoadError] = useState<ApiError["failure"] | null>(null);
  const lang: Lang = me?.preferred_language ?? "lo";
  const m = (k: MessageKey) => t(lang, k);

  const load = useCallback(async () => {
    try {
      setMe(await api.me());
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.failure : "NETWORK");
    }
  }, [api]);

  useEffect(() => {
    if (status === "signedIn") void load();
    if (status === "signedOut") setMe(null);
  }, [status, load]);

  const choose = async (l: Lang) => {
    try { setMe(await api.updateMe(l)); } catch (e) { setLoadError(e instanceof ApiError ? e.failure : "NETWORK"); }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <Text style={styles.title} accessibilityRole="header">{m("account")}</Text>
      {status === "loading" && <ActivityIndicator accessibilityLabel={m("loading")} />}
      {error === "idp_unavailable" && <Text testID="auth-unavailable" style={styles.warn}>{m("authUnavailable")}</Text>}
      {((error && error !== "idp_unavailable") || loadError === "NETWORK") && <Text testID="auth-error" style={styles.warn}>{m("authError")}</Text>}

      {status === "signedOut" && (
        <View style={styles.card}>
          <Text testID="signed-out">{m("signInRequired")}</Text>
          <Pressable testID="sign-in" accessibilityRole="button" style={styles.primary} onPress={signIn}>
            <Text style={styles.primaryText}>{m("signIn")}</Text>
          </Pressable>
        </View>
      )}

      {status === "signedIn" && me && (
        <View testID="account" style={styles.card}>
          <Text style={styles.label}>{m("accountStatus")}</Text>
          <Text testID="account-status">{m(STATUS[me.status] ?? "statusSuspended")}</Text>
          {me.status === "PENDING_VERIFICATION" && <Text style={styles.warn}>{m("pendingHelp")}</Text>}
          {me.status === "PENDING_VERIFICATION" && (
            // WP-0142: the web's verify-email step; the sign-in session in the browser carries over.
            <Pressable testID="verify-email" accessibilityRole="link" onPress={() => void WebBrowser.openBrowserAsync(
              `${WEB_BASE_URL}/auth/login?action=verify-email&returnTo=${encodeURIComponent("/account")}&lang=${lang}`)}>
              <Text style={{ fontWeight: "600", textDecorationLine: "underline" }}>{m("verifyEmailAction")}</Text>
            </Pressable>
          )}
          <Text style={styles.label}>{m("preferredLanguage")}</Text>
          <View style={styles.row}>
            {(["lo", "en"] as const).map((l) => (
              <Pressable key={l} testID={`lang-${l}`} accessibilityRole="button"
                accessibilityState={{ selected: me.preferred_language === l }}
                style={[styles.chip, me.preferred_language === l && styles.chipOn]} onPress={() => choose(l)}>
                <Text style={me.preferred_language === l ? styles.primaryText : undefined}>{l === "lo" ? "ລາວ" : "English"}</Text>
              </Pressable>
            ))}
          </View>
          {signedInExtras?.(lang)}
          <Pressable testID="sign-out" accessibilityRole="button" style={styles.secondary} onPress={signOut}>
            <Text>{m("signOut")}</Text>
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f4f7f6", padding: 16, gap: 12 },
  title: { fontSize: 22, fontWeight: "600", lineHeight: 34 },
  card: { backgroundColor: "#ffffff", borderRadius: 8, borderWidth: 1, borderColor: "#d8e4e0", padding: 16, gap: 8 },
  label: { fontWeight: "600", lineHeight: 24 },
  row: { flexDirection: "row", gap: 8 },
  chip: { borderWidth: 1, borderColor: "#d8e4e0", borderRadius: 6, paddingVertical: 8, paddingHorizontal: 14 },
  chipOn: { backgroundColor: "#0b6259", borderColor: "#0b6259" },
  primary: { backgroundColor: "#0b6259", borderRadius: 6, paddingVertical: 12, alignItems: "center" },
  primaryText: { color: "#ffffff", fontWeight: "600" },
  secondary: { borderWidth: 1, borderColor: "#0b6259", borderRadius: 6, paddingVertical: 12, alignItems: "center", marginTop: 8 },
  warn: { backgroundColor: "#fff0d2", padding: 8, borderRadius: 6, lineHeight: 22 },
});
