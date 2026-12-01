/**
 * Server-side session (ADR-0001 §4). Two sealed, httpOnly cookies keep each under the
 * 4 KB browser limit: `pt_rt` (refresh token + subject, long-lived) and `pt_at`
 * (access token, short-lived). The browser never sees a token in clear text.
 */

import type { cookies } from "next/headers";

import type { AuthConfig } from "./config";
import { client, oidcConfiguration } from "./oidc";
import { seal, unseal } from "./seal";

type CookieStore = Awaited<ReturnType<typeof cookies>>;

export const TX_COOKIE = "pt_tx";
const AT_COOKIE = "pt_at";
const RT_COOKIE = "pt_rt";
const SESSION_TTL = 60 * 60 * 10; // matches the IdP SSO max lifespan (10 h)
const SKEW_SECONDS = 30;

interface AccessCookie { at: string; exp: number }
interface RefreshCookie { rt: string; sub: string }

function cookieOptions(cfg: AuthConfig, maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: cfg.appBaseUrl.startsWith("https://"),
    path: "/",
    maxAge,
  };
}

export async function storeTokens(store: CookieStore, cfg: AuthConfig,
                                  tokens: { access_token: string; refresh_token?: string; expires_in?: number },
                                  sub: string): Promise<void> {
  const expiresIn = tokens.expires_in ?? 300;
  store.set(AT_COOKIE, await seal({ at: tokens.access_token, exp: Math.floor(Date.now() / 1000) + expiresIn }, cfg.sessionKey, expiresIn),
            cookieOptions(cfg, expiresIn));
  if (tokens.refresh_token) {
    store.set(RT_COOKIE, await seal({ rt: tokens.refresh_token, sub }, cfg.sessionKey, SESSION_TTL),
              cookieOptions(cfg, SESSION_TTL));
  }
}

export function clearSession(store: CookieStore): void {
  for (const name of [AT_COOKIE, RT_COOKIE, TX_COOKIE]) store.delete(name);
}

// Keycloak rotates refresh tokens and refuses a reused one (realm refreshTokenMaxReuse 0), so
// parallel requests that each found the access cookie stale must share one refresh; the result is
// kept briefly for requests still carrying the old cookie (WP-0113 PT-02, 60 s access tokens).
// shortcut: per server process; behind several BFF instances use sticky sessions or a shared store.
const refreshing = new Map<string, Promise<Awaited<ReturnType<typeof client.refreshTokenGrant>>>>();
const rotatedFrom = new Map<string, string>(); // new refresh token -> the one it replaced, while shared
const SHARED_REFRESH_MS = 10_000;

function refreshOnce(cfg: AuthConfig, rt: string) {
  let pending = refreshing.get(rt);
  if (!pending) {
    pending = oidcConfiguration(cfg).then((c) => client.refreshTokenGrant(c, rt));
    refreshing.set(rt, pending);
    pending.then((tokens) => {
      if (tokens.refresh_token) rotatedFrom.set(tokens.refresh_token, rt);
      setTimeout(() => {
        refreshing.delete(rt);
        if (tokens.refresh_token) rotatedFrom.delete(tokens.refresh_token);
      }, SHARED_REFRESH_MS).unref?.();
    }, () => refreshing.delete(rt)); // a failure is not shared: the next request asks the IdP again
  }
  return pending;
}

/** Sign-out: no request may pick up a refresh shared before it, under the old or the new token. */
function forgetRefresh(rt: string): void {
  const previous = rotatedFrom.get(rt);
  if (previous) refreshing.delete(previous);
  refreshing.delete(rt);
  rotatedFrom.delete(rt);
}

/** A usable access token, refreshing (with rotation) when needed; null means signed out. */
export async function accessToken(store: CookieStore, cfg: AuthConfig): Promise<string | null> {
  const access = await unseal<AccessCookie>(store.get(AT_COOKIE)?.value, cfg.sessionKey);
  if (access && access.exp - SKEW_SECONDS > Date.now() / 1000) return access.at;
  const refresh = await unseal<RefreshCookie>(store.get(RT_COOKIE)?.value, cfg.sessionKey);
  if (!refresh) return null;
  try {
    const tokens = await refreshOnce(cfg, refresh.rt);
    await storeTokens(store, cfg, tokens, refresh.sub);
    return tokens.access_token;
  } catch {
    clearSession(store); // revoked, expired or reused refresh token: sign out cleanly
    return null;
  }
}

export async function refreshTokenForLogout(store: CookieStore, cfg: AuthConfig): Promise<string | null> {
  const rt = (await unseal<RefreshCookie>(store.get(RT_COOKIE)?.value, cfg.sessionKey))?.rt ?? null;
  if (rt) forgetRefresh(rt);
  return rt;
}
