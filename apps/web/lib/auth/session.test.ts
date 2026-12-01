import { beforeEach, describe, expect, it, vi } from "vitest";

import { authConfig } from "./config";
import { seal } from "./seal";

const refreshTokenGrant = vi.fn();
vi.mock("./oidc", () => ({ client: { refreshTokenGrant: (...a: unknown[]) => refreshTokenGrant(...a) },
                           oidcConfiguration: async () => ({}) }));
const { accessToken, refreshTokenForLogout } = await import("./session");

const cfg = authConfig({
  OIDC_ISSUER: "http://localhost:8080/realms/proptech", OIDC_CLIENT_ID: "proptech-web", OIDC_CLIENT_SECRET: "s",
  APP_BASE_URL: "http://localhost:3000", SESSION_SECRET: Buffer.alloc(32, 1).toString("base64"),
} as unknown as NodeJS.ProcessEnv);

/** A browser's cookie jar, holding an access cookie that is `ageSeconds` into a 60 s token. */
async function browser(rt: string, ageSeconds: number) {
  const jar = new Map<string, string>();
  const left = 60 - ageSeconds;                               // seal() writes its TTL as the cookie's exp
  jar.set("pt_at", await seal({ at: "old-access" }, cfg.sessionKey, left));
  jar.set("pt_rt", await seal({ rt, sub: "u1" }, cfg.sessionKey, 3600));
  return {
    jar,
    store: {
      get: (n: string) => (jar.has(n) ? { name: n, value: jar.get(n)! } : undefined),
      set: (n: string, v: string) => void jar.set(n, v),
      delete: (n: string) => void jar.delete(n),
    } as never,
  };
}

describe("access token (WP-0113 PT-02)", () => {
  beforeEach(() => { refreshTokenGrant.mockReset(); });

  it("refuses a copied access cookie once it is past the refresh point and sign-out revoked the refresh token", async () => {
    refreshTokenGrant.mockRejectedValue(new Error("invalid_grant: Token is not active"));
    const replay = await browser("revoked-rt", 31);          // 60 s token, 30 s skew: the BFF must refresh
    expect(await accessToken(replay.store, cfg)).toBeNull();
    expect(replay.jar.size).toBe(0);                          // and the replayed cookies are cleared
  });

  it("still serves a fresh access cookie without calling the IdP", async () => {
    const fresh = await browser("rt-1", 5);
    expect(await accessToken(fresh.store, cfg)).toBe("old-access");
    expect(refreshTokenGrant).not.toHaveBeenCalled();
  });

  it("refreshes once when parallel requests carry the same refresh token, so rotation cannot sign the user out", async () => {
    let calls = 0;
    refreshTokenGrant.mockImplementation(async () => {
      if (++calls > 1) throw new Error("invalid_grant: Stale token");   // Keycloak refuses a reused refresh token
      await new Promise((r) => setTimeout(r, 10));
      return { access_token: "new-access", refresh_token: "rt-2", expires_in: 60 };
    });
    const [a, b] = [await browser("rt-shared", 40), await browser("rt-shared", 40)];
    expect(await Promise.all([accessToken(a.store, cfg), accessToken(b.store, cfg)])).toEqual(["new-access", "new-access"]);
    expect(calls).toBe(1);
    expect(b.jar.has("pt_rt")).toBe(true);
  });

  it("does not hand a refresh shared before sign-out to a copied old cookie afterwards", async () => {
    // Security review of round 2, finding 6: the shared result must not outlive the sign-out.
    refreshTokenGrant.mockResolvedValueOnce({ access_token: "new-access", refresh_token: "rt-new", expires_in: 60 })
                     .mockRejectedValue(new Error("invalid_grant: Token is not active"));
    const victim = await browser("rt-old", 40);
    const thief = await browser("rt-old", 40);             // copied before the refresh
    expect(await accessToken(victim.store, cfg)).toBe("new-access");
    expect(await refreshTokenForLogout(victim.store, cfg)).toBe("rt-new");   // the victim signs out
    expect(await accessToken(thief.store, cfg)).toBeNull();
    expect(refreshTokenGrant).toHaveBeenCalledTimes(2);    // the thief had to ask the IdP, which refused
  });

  it("does not share a failed refresh", async () => {
    refreshTokenGrant.mockRejectedValueOnce(new Error("temporarily unavailable"))
                     .mockResolvedValue({ access_token: "retry-access", refresh_token: "rt-9", expires_in: 60 });
    expect(await accessToken((await browser("rt-flaky", 40)).store, cfg)).toBeNull();
    expect(await accessToken((await browser("rt-flaky", 40)).store, cfg)).toBe("retry-access");
  });
});
