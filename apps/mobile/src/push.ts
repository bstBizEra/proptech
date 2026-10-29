/**
 * Phone notifications (WP-0026): opt-in only, asked when the person turns it on, never at start-up.
 * The server pushes a generic "you have an update" (never the content); tapping it opens the inbox.
 * The Expo token is kept in the Keychain/Keystore so the phone can be unregistered on sign-out.
 * A build without an EAS project id has no push at all (NOT_CONFIGURED), so nothing is requested.
 */
import type { CustomerApi } from "@proptech/api-client";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import { EAS_PROJECT_ID } from "./config";

const KEY = "proptech.push-token";
export type PushState = "ON" | "OFF" | "DENIED" | "NOT_CONFIGURED" | "ERROR";

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

const native = () => Platform.OS === "ios" || Platform.OS === "android";

export async function pushState(projectId = EAS_PROJECT_ID): Promise<PushState> {
  if (!projectId || !native()) return "NOT_CONFIGURED";
  return (await SecureStore.getItemAsync(KEY)) ? "ON" : "OFF";
}

export async function enablePush(api: Pick<CustomerApi, "registerPushDevice">, projectId = EAS_PROJECT_ID): Promise<PushState> {
  if (!projectId || !native()) return "NOT_CONFIGURED";
  const permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) return "DENIED";
  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", { name: "PropTech", importance: Notifications.AndroidImportance.DEFAULT });
    }
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await api.registerPushDevice(Platform.OS as "ios" | "android", token);
    await SecureStore.setItemAsync(KEY, token);
    return "ON";
  } catch {
    return "ERROR";
  }
}

/** Turning it off must reach the server, or the phone would keep receiving: stay ON if it fails. */
export async function disablePush(api: Pick<CustomerApi, "unregisterPushDevice">): Promise<PushState> {
  const token = await SecureStore.getItemAsync(KEY);
  if (!token) return "OFF";
  try { await api.unregisterPushDevice(token); } catch { return "ERROR"; }
  await SecureStore.deleteItemAsync(KEY);
  return "OFF";
}

/** On sign-out: best effort with the server, always forget locally (the next account re-registers). */
export async function forgetPushOnSignOut(api: Pick<CustomerApi, "unregisterPushDevice">): Promise<void> {
  const token = await SecureStore.getItemAsync(KEY);
  if (!token) return;
  await api.unregisterPushDevice(token).catch(() => undefined);
  await SecureStore.deleteItemAsync(KEY);
}
