import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { configOr503, sameOrigin } from "@/lib/auth/http";
import { client, oidcConfiguration } from "@/lib/auth/oidc";
import { clearSession, refreshTokenForLogout } from "@/lib/auth/session";

// POST only (no logout-by-link CSRF); revokes the refresh token, then RP-initiated logout at the IdP.
export async function POST(request: Request) {
  const cfg = configOr503();
  if (cfg instanceof NextResponse) return cfg;
  if (!sameOrigin(request, cfg)) return NextResponse.json({ detail: "cross-origin request rejected" }, { status: 403 });
  const store = await cookies();
  const config = await oidcConfiguration(cfg);
  const rt = await refreshTokenForLogout(store, cfg);
  if (rt) await client.tokenRevocation(config, rt, { token_type_hint: "refresh_token" }).catch(() => undefined);
  clearSession(store);
  const end = client.buildEndSessionUrl(config, {
    client_id: cfg.clientId,
    post_logout_redirect_uri: `${cfg.appBaseUrl}/`,
  });
  return NextResponse.redirect(end, 303);
}
