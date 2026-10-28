/**
 * API base URL, inlined by Expo from EXPO_PUBLIC_API_URL at bundle time.
 * Dev default reaches the host machine from the Android emulator (10.0.2.2).
 * Release builds must set an HTTPS URL (TCP-0001: TLS only).
 */
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://10.0.2.2:8000";

/** Optional licensed vector-tile style; default draws only PropTech boundary layers. */
export const MAP_STYLE_URL = process.env.EXPO_PUBLIC_MAP_STYLE_URL;
