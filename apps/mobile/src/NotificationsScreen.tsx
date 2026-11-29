import { ADMIN_INBOX, errorKeyOf, notificationHref, notificationKey, type AppNotification, type NotificationInbox } from "@proptech/api-client";
import type { MessageKey } from "@proptech/i18n";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Text } from "./BrandText";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button, colors, Notice, styles, when } from "./ui";
import { useCustomer } from "./useCustomer";

/**
 * Decisions a person was waiting on (WP-0025), same rules as the web inbox: each line is a catalog
 * message, opening one marks it read and goes where the details are; a refusal opens the list the
 * person can still see (never the asset a refused request was about).
 */
export function NotificationsScreen() {
  const { api, status, lang, m } = useCustomer();
  const router = useRouter();
  const [box, setBox] = useState<NotificationInbox | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const load = useCallback(() => {
    if (status === "signedIn") api.notifications().then(setBox).catch((e: unknown) => { setBox({ unread: 0, items: [] }); setError(errorKeyOf(e)); });
  }, [api, status]);
  useFocusEffect(load);

  const open = async (n: AppNotification) => {
    setError(null);
    try { if (!n.read) await api.markNotificationRead(n.id); } catch (e) { setError(errorKeyOf(e)); return; }
    const href = notificationHref(n);
    if (href === ADMIN_INBOX) { load(); return; }     // the admin area is on the website only: mark read and stay here
    router.push(href);
  };
  const readAll = async () => {
    try { await api.markAllNotificationsRead(); load(); } catch (e) { setError(errorKeyOf(e)); }
  };

  if (status === "signedOut") {
    return <SafeAreaView style={[styles.screen, styles.content]}><Notice kind="error" testID="signed-out">{m("signInRequired")}</Notice></SafeAreaView>;
  }
  return (
    <SafeAreaView style={styles.screen} edges={["bottom", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title} accessibilityRole="header">{m("notificationsTitle")}</Text>
        <Text style={styles.small}>{m("notificationsHint")}</Text>
        {error && <Notice kind="error" testID="notifications-error">{m(error)}</Notice>}
        {!!box?.unread && <Button testID="mark-all-read" kind="secondary" title={m("markAllRead")} onPress={() => void readAll()} />}
        {box?.items.length === 0 && <Text testID="no-notifications" style={styles.small}>{m("noNotifications")}</Text>}
        <View style={{ gap: 8 }}>
          {box?.items.map((n) => (
            <Pressable key={n.id} testID={`notification-${n.id}`} accessibilityRole="link" accessibilityState={{ selected: !n.read }}
              onPress={() => void open(n)}
              style={[styles.card, !n.read && { borderColor: colors.brand, backgroundColor: colors.warn }]}>
              <Text style={[{ lineHeight: 22 }, !n.read && { fontWeight: "600" }]}>{m(notificationKey(n))}</Text>
              <Text style={styles.small}>{when(n.created_at, lang)}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** Entry on the account screen with the unread count; refreshed whenever the screen regains focus. */
export function NotificationsLink() {
  const { api, status, m } = useCustomer();
  const router = useRouter();
  const [unread, setUnread] = useState(0);
  useFocusEffect(useCallback(() => {
    if (status === "signedIn") api.notifications().then((b) => setUnread(b.unread)).catch(() => setUnread(0));
  }, [api, status]));
  return (
    <Pressable testID="nav-notifications" accessibilityRole="link" onPress={() => router.push("/notifications")}>
      <Text style={styles.link}>
        {m("navNotifications")}
        {unread > 0 ? <Text testID="unread-count" accessibilityLabel={`${unread} ${m("unreadNotifications")}`}
          style={{ fontWeight: "700" }}> ({unread})</Text> : null}
      </Text>
    </Pressable>
  );
}
