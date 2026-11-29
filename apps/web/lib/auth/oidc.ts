import * as client from "openid-client";

import type { AuthConfig } from "./config";

let cached: { key: string; config: Promise<client.Configuration> } | null = null;

/** Issuer discovery, cached per (issuer, client). Plain http is allowed only for a loopback issuer (dev/CI). */
export function oidcConfiguration(cfg: AuthConfig): Promise<client.Configuration> {
  const key = `${cfg.issuer}|${cfg.clientId}`;
  if (cached?.key === key) return cached.config;
  const issuerUrl = new URL(cfg.issuer);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(issuerUrl.hostname);
  if (issuerUrl.protocol !== "https:" && !loopback) {
    throw new Error("OIDC issuer must use https outside local development");
  }
  const config = client.discovery(
    issuerUrl,
    cfg.clientId,
    cfg.clientSecret,
    undefined,
    loopback && issuerUrl.protocol === "http:" ? { execute: [client.allowInsecureRequests] } : undefined,
  );
  config.catch(() => { if (cached?.config === config) cached = null; }); // retry discovery after a failure
  cached = { key, config };
  return config;
}

export { client };
