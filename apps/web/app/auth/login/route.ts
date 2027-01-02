import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

import { configOr503 } from "@/lib/auth/http";
import { client, oidcConfiguration } from "@/lib/auth/oidc";
import { safeReturnTo } from "@/lib/auth/returnTo";
import { seal } from "@/lib/auth/seal";
import { TX_COOKIE } from "@/lib/auth/session";

// Starts Authorization Code + PKCE (S256) with state and nonce (ADR-0001 §4).
export async function GET(request: NextRequest) {
  const cfg = configOr503();
  if (cfg instanceof NextResponse) return cfg;
  const verifier = client.randomPKCECodeVerifier();
  const state = client.randomState();
  const nonce = client.randomNonce();
  const returnTo = safeReturnTo(request.nextUrl.searchParams.get("returnTo"));
  const lang = request.nextUrl.searchParams.get("lang") === "en" ? "en" : "lo";
  // Keycloak application-initiated action: re-sends the verification link to a signed-in user (WP-0127).
  // WP-0157: "second-step" sets up an authenticator app; "again" asks for the password and code afresh.
  const action = request.nextUrl.searchParams.get("action");

  const url = client.buildAuthorizationUrl(await oidcConfiguration(cfg), {
    redirect_uri: `${cfg.appBaseUrl}/auth/callback`,
    scope: "openid",
    code_challenge: await client.calculatePKCECodeChallenge(verifier),
    code_challenge_method: "S256",
    state,
    nonce,
    ui_locales: `${lang} en`,
    ...(action === "verify-email" ? { kc_action: "VERIFY_EMAIL" } : {}),
    ...(action === "second-step" ? { kc_action: "CONFIGURE_TOTP" } : {}),
    ...(action === "again" ? { prompt: "login" } : {}),
  });
  // WP-0146: a language the link asked for is applied to the app after sign-in, not only to the sign-in page.
  const asked = request.nextUrl.searchParams.get("lang");
  const txLang = asked === "en" || asked === "lo" ? asked : undefined;
  (await cookies()).set(TX_COOKIE, await seal({ verifier, state, nonce, returnTo, lang: txLang }, cfg.sessionKey, 600), {
    httpOnly: true, sameSite: "lax", secure: cfg.appBaseUrl.startsWith("https://"), path: "/auth", maxAge: 600,
  });
  return NextResponse.redirect(url);
}
