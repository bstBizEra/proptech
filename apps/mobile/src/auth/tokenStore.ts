import * as SecureStore from "expo-secure-store";

// Refresh token only — the access token lives in memory (ADR-0001 §5).
// THIS_DEVICE_ONLY: never restored to another device from a backup.
const KEY = "pt.refresh_token";
const OPTIONS = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

export const tokenStore = {
  load: () => SecureStore.getItemAsync(KEY, OPTIONS),
  save: (token: string) => SecureStore.setItemAsync(KEY, token, OPTIONS),
  clear: () => SecureStore.deleteItemAsync(KEY, OPTIONS),
};
