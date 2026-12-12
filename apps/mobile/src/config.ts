/**
 * Endpoints, inlined by Expo from EXPO_PUBLIC_* at bundle time.
 *
 * Defaults use `localhost` so the token issuer matches the web app exactly (the API
 * validates `iss` strictly). On the Android emulator run once per boot:
 *   adb reverse tcp:8000 tcp:8000 && adb reverse tcp:8080 tcp:8080
 * iOS simulators reach the host's localhost directly. Release builds must use HTTPS.
 */
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8000";

/** The web app, where a lender opens a share link (WP-0142); the token goes in the fragment. */
export const WEB_BASE_URL = process.env.EXPO_PUBLIC_WEB_URL ?? "http://localhost:3000";

/** OIDC issuer and public client (ADR-0001 §5). */
export const OIDC_ISSUER = process.env.EXPO_PUBLIC_OIDC_ISSUER ?? "http://localhost:8080/realms/proptech";
export const OIDC_CLIENT_ID = process.env.EXPO_PUBLIC_OIDC_CLIENT_ID ?? "proptech-mobile";

/** Optional licensed vector-tile style; default draws only PropTech boundary layers. */
export const MAP_STYLE_URL = process.env.EXPO_PUBLIC_MAP_STYLE_URL;

/** EAS project id for Expo push tokens (WP-0026). Unset = this build has no push: the toggle says so. */
export const EAS_PROJECT_ID = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
