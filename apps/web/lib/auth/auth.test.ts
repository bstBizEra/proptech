import { describe, expect, it } from "vitest";

import { AuthNotConfigured, authConfig } from "./config";
import { safeReturnTo } from "./returnTo";
import { seal, unseal } from "./seal";

const key = new Uint8Array(32).fill(7);
const otherKey = new Uint8Array(32).fill(9);

describe("sealed cookies", () => {
  it("round-trips a payload", async () => {
    const v = await seal({ at: "token", exp: 1 }, key, 60);
    expect(await unseal<{ at: string }>(v, key)).toMatchObject({ at: "token" });
  });

  it("is opaque: the token text does not appear in the cookie value", async () => {
    const v = await seal({ at: "very-secret-access-token" }, key, 60);
    expect(v).not.toContain("very-secret");
    expect(Buffer.from(v.split(".").join(""), "base64url").toString("latin1")).not.toContain("very-secret");
  });

  it("rejects tampering, wrong key, expiry and garbage", async () => {
    const v = await seal({ at: "token" }, key, 60);
    const parts = v.split(".");
    parts[3] = (parts[3]![0] === "A" ? "B" : "A") + parts[3]!.slice(1);
    expect(await unseal(parts.join("."), key)).toBeNull();
    expect(await unseal(v, otherKey)).toBeNull();
    expect(await unseal(await seal({ at: "t" }, key, -10), key)).toBeNull();
    expect(await unseal("not-a-jwe", key)).toBeNull();
    expect(await unseal(undefined, key)).toBeNull();
  });
});

describe("returnTo (open-redirect guard)", () => {
  it.each([
    ["/account", "/account"],
    ["/account?tab=1#x", "/account?tab=1#x"],
    ["https://evil.example/", "/"],
    ["//evil.example/path", "/"],
    ["/\\evil.example", "/"],
    ["javascript:alert(1)", "/"],
    ["/ok\r\nSet-Cookie: x=1", "/"],
    ["", "/"],
    [null, "/"],
  ])("%s → %s", (input, expected) => {
    expect(safeReturnTo(input as string | null)).toBe(expected);
  });
});

describe("config fails closed", () => {
  const base = {
    OIDC_ISSUER: "http://localhost:8080/realms/proptech/", OIDC_CLIENT_ID: "proptech-web",
    OIDC_CLIENT_SECRET: "s", APP_BASE_URL: "http://localhost:3000/",
    SESSION_SECRET: Buffer.alloc(32, 1).toString("base64"),
  } as unknown as NodeJS.ProcessEnv;

  it("normalises trailing slashes", () => {
    const cfg = authConfig(base);
    expect(cfg.issuer).toBe("http://localhost:8080/realms/proptech");
    expect(cfg.appBaseUrl).toBe("http://localhost:3000");
  });

  it("rejects missing values and short secrets", () => {
    expect(() => authConfig({ ...base, OIDC_CLIENT_SECRET: "" })).toThrow(AuthNotConfigured);
    expect(() => authConfig({ ...base, SESSION_SECRET: Buffer.alloc(16).toString("base64") })).toThrow(/32 bytes/);
  });
});
