import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

import { configOr503 } from "@/lib/auth/http";
import { client, oidcConfiguration } from "@/lib/auth/oidc";
import { unseal } from "@/lib/auth/seal";
import { storeTokens, TX_COOKIE } from "@/lib/auth/session";

interface Tx { verifier: string; state: string; nonce: string; returnTo: string; lang?: "en" | "lo" }

export async function GET(request: NextRequest) {
  const cfg = configOr503();
  if (cfg instanceof NextResponse) return cfg;
  const store = await cookies();
  const tx = await unseal<Tx>(store.get(TX_COOKIE)?.value, cfg.sessionKey);
  store.delete({ name: TX_COOKIE, path: "/auth" });
  const fail = (reason: string) => NextResponse.redirect(`${cfg.appBaseUrl}/?auth_error=${reason}`, 303);
  if (!tx) return fail("expired");
  if (request.nextUrl.searchParams.get("error")) return fail("denied");

  // Validate against the public callback URL, not the internal one Next sees behind a proxy.
  const currentUrl = new URL(`${cfg.appBaseUrl}/auth/callback${request.nextUrl.search}`);
  try {
    const tokens = await client.authorizationCodeGrant(await oidcConfiguration(cfg), currentUrl, {
      pkceCodeVerifier: tx.verifier,
      expectedState: tx.state,
      expectedNonce: tx.nonce,
      idTokenExpected: true,
    });
    const sub = tokens.claims()?.sub;
    if (!sub) return fail("failed");
    await storeTokens(store, cfg, tokens, sub);
  } catch {
    return fail("failed"); // state/nonce mismatch, code reuse, invalid ID token…
  }
  const res = NextResponse.redirect(`${cfg.appBaseUrl}${tx.returnTo}`, 303);
  // WP-0146: hand the language the sign-in link asked for to the app once (useLang reads and clears it).
  if (tx.lang) res.cookies.set("ui_lang", tx.lang, { sameSite: "lax", path: "/", maxAge: 60 });
  return res;
}
