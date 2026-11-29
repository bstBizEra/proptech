/**
 * Mobile sign-in (ADR-0001 §5): Authorization Code + PKCE (S256) in the system
 * browser, public client (no secret), refresh token in Keychain/Keystore, access
 * token in memory, refresh-token rotation, revocation + RP-initiated logout.
 */

import * as AuthSession from "expo-auth-session";
import * as WebBrowser from "expo-web-browser";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { OIDC_CLIENT_ID, OIDC_ISSUER } from "../config";
import { tokenStore } from "./tokenStore";

WebBrowser.maybeCompleteAuthSession();

export type AuthStatus = "loading" | "signedOut" | "signedIn";

interface AuthContextValue {
  status: AuthStatus;
  error: string | null;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  getAccessToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const REDIRECT_URI = AuthSession.makeRedirectUri({ scheme: "proptech", path: "auth/callback" });
const LOGOUT_REDIRECT_URI = AuthSession.makeRedirectUri({ scheme: "proptech", path: "auth/logout" });
const SKEW_SECONDS = 30;
/** How long to wait for the identity provider's discovery document before saying it is unreachable. */
export const DISCOVERY_TIMEOUT_MS = 10_000;

interface Access { token: string; expiresAt: number }

/** `beforeSignOut` runs while the session is still valid (e.g. unregister this phone from push). */
export function AuthProvider({ children, beforeSignOut }: {
  children: ReactNode; beforeSignOut?: (getAccessToken: () => Promise<string | null>) => Promise<void>;
}) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [error, setError] = useState<string | null>(null);
  // Discovery with a deadline (WP-0038): expo-auth-session's useAutoDiscovery swallows a failed fetch and stays null,
  // which left the account screen spinning forever when the identity provider was unreachable (CI run 42109882640).
  // On failure the person is shown as signed out with a clear message; Sign in retries. A stored refresh token is
  // kept, so a passing outage does not sign anyone out: once discovery succeeds the session is restored.
  const [discovery, setDiscovery] = useState<AuthSession.DiscoveryDocument | null>(null);
  const [discoveryAttempt, setDiscoveryAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("discovery timed out")), DISCOVERY_TIMEOUT_MS);
    });
    Promise.race([AuthSession.fetchDiscoveryAsync(OIDC_ISSUER), deadline])
      .then((doc) => {
        if (!live) return;
        setDiscovery(doc);
        setError((e) => (e === "idp_unavailable" ? null : e));
      })
      .catch(() => {
        if (!live) return;
        setError("idp_unavailable");
        setStatus((s) => (s === "loading" ? "signedOut" : s));
      })
      .finally(() => clearTimeout(timer));
    return () => { live = false; clearTimeout(timer); };
  }, [discoveryAttempt]);
  const access = useRef<Access | null>(null);
  const refreshing = useRef<Promise<string | null> | null>(null);
  // Authorization codes are single-use: handle each browser response exactly once,
  // even if the effect re-runs (re-render, new request object).
  const handledResponse = useRef<unknown>(null);

  const [request, response, promptAsync] = AuthSession.useAuthRequest(
    {
      clientId: OIDC_CLIENT_ID,
      redirectUri: REDIRECT_URI,
      responseType: AuthSession.ResponseType.Code,
      scopes: ["openid", "offline_access"],
      usePKCE: true, // S256 code challenge
      extraParams: { ui_locales: "lo en" },
    },
    discovery,
  );

  const accept = useCallback(async (tokens: AuthSession.TokenResponse) => {
    access.current = { token: tokens.accessToken, expiresAt: tokens.issuedAt + (tokens.expiresIn ?? 300) };
    if (tokens.refreshToken) await tokenStore.save(tokens.refreshToken); // rotation: always keep the newest
    setStatus("signedIn");
  }, []);

  const signOutLocal = useCallback(async () => {
    access.current = null;
    await tokenStore.clear();
    setStatus("signedOut");
  }, []);

  /** Refresh with the stored token; concurrent callers share one request (rotation-safe). */
  const refresh = useCallback(async (): Promise<string | null> => {
    if (!discovery) return null;
    refreshing.current ??= (async () => {
      const refreshToken = await tokenStore.load();
      if (!refreshToken) { await signOutLocal(); return null; }
      try {
        const tokens = await AuthSession.refreshAsync({ clientId: OIDC_CLIENT_ID, refreshToken }, discovery);
        await accept(tokens);
        return tokens.accessToken;
      } catch {
        await signOutLocal(); // revoked, expired or reused token
        return null;
      }
    })().finally(() => { refreshing.current = null; });
    return refreshing.current;
  }, [accept, discovery, signOutLocal]);

  // Restore a session on launch from the stored refresh token.
  useEffect(() => {
    if (!discovery) return;
    void (async () => {
      try {
        if (await tokenStore.load()) await refresh();
        else await signOutLocal();
      } catch {
        await signOutLocal();
      }
    })();
  }, [discovery, refresh, signOutLocal]);

  // Complete the code exchange when the browser returns (state is checked by expo-auth-session).
  useEffect(() => {
    if (!response || !discovery || !request || handledResponse.current === response) return;
    handledResponse.current = response;
    if (response.type === "success") {
      AuthSession.exchangeCodeAsync({
        clientId: OIDC_CLIENT_ID,
        code: response.params.code!,
        redirectUri: REDIRECT_URI,
        extraParams: { code_verifier: request.codeVerifier! },
      }, discovery)
        .then(accept)
        .catch(() => { setError("exchange_failed"); void signOutLocal(); });
    } else if (response.type === "error") {
      setError(response.error?.code ?? "auth_error");
    }
  }, [response, discovery, request, accept, signOutLocal]);

  const getAccessToken = useCallback(async () => {
    const current = access.current;
    if (current && current.expiresAt - SKEW_SECONDS > Date.now() / 1000) return current.token;
    return refresh();
  }, [refresh]);

  const signIn = useCallback(async () => {
    if (!discovery) {                       // the identity provider was unreachable: try again rather than do nothing
      setDiscoveryAttempt((n) => n + 1);
      return;
    }
    setError(null);
    await promptAsync();
  }, [discovery, promptAsync]);

  const signOut = useCallback(async () => {
    await beforeSignOut?.(getAccessToken).catch(() => undefined);
    const refreshToken = await tokenStore.load();
    if (refreshToken && discovery?.revocationEndpoint) {
      await AuthSession.revokeAsync({ clientId: OIDC_CLIENT_ID, token: refreshToken,
        tokenTypeHint: AuthSession.TokenTypeHint.RefreshToken }, discovery).catch(() => undefined);
    }
    await signOutLocal();
    if (discovery?.endSessionEndpoint) {
      const url = `${discovery.endSessionEndpoint}?client_id=${encodeURIComponent(OIDC_CLIENT_ID)}` +
        `&post_logout_redirect_uri=${encodeURIComponent(LOGOUT_REDIRECT_URI)}`;
      await WebBrowser.openAuthSessionAsync(url, LOGOUT_REDIRECT_URI).catch(() => undefined);
    }
  }, [beforeSignOut, discovery, getAccessToken, signOutLocal]);

  const value = useMemo(() => ({ status, error, signIn, signOut, getAccessToken }),
    [status, error, signIn, signOut, getAccessToken]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
