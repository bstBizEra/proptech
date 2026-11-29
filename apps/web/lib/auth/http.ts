import { NextResponse } from "next/server";

import { AuthNotConfigured, authConfig, type AuthConfig } from "./config";

/** Load config or produce the fail-closed 503 response. */
export function configOr503(): AuthConfig | NextResponse {
  try {
    return authConfig();
  } catch (e) {
    if (e instanceof AuthNotConfigured) {
      return NextResponse.json({ detail: "sign-in is not configured" }, { status: 503 });
    }
    throw e;
  }
}

/** CSRF guard for state-changing requests: the browser-sent Origin must be our own. */
export function sameOrigin(request: Request, cfg: AuthConfig): boolean {
  return request.headers.get("origin") === new URL(cfg.appBaseUrl).origin;
}
