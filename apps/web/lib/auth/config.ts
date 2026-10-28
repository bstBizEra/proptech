/**
 * BFF identity configuration (ADR-0001 §4). Read per request so tests can vary it;
 * missing values fail closed — auth routes answer 503 rather than run half-configured.
 */

export interface AuthConfig {
  issuer: string;
  clientId: string;
  clientSecret: string;
  appBaseUrl: string;
  apiOrigin: string;
  sessionKey: Uint8Array;
}

export class AuthNotConfigured extends Error {}

export function authConfig(env: NodeJS.ProcessEnv = process.env): AuthConfig {
  const required = ["OIDC_ISSUER", "OIDC_CLIENT_ID", "OIDC_CLIENT_SECRET", "APP_BASE_URL", "SESSION_SECRET"] as const;
  const missing = required.filter((k) => !env[k]);
  if (missing.length) throw new AuthNotConfigured(`missing ${missing.join(", ")}`);
  const sessionKey = Buffer.from(env.SESSION_SECRET!, "base64");
  if (sessionKey.length !== 32) throw new AuthNotConfigured("SESSION_SECRET must be 32 bytes, base64-encoded");
  return {
    issuer: env.OIDC_ISSUER!.replace(/\/$/, ""),
    clientId: env.OIDC_CLIENT_ID!,
    clientSecret: env.OIDC_CLIENT_SECRET!,
    appBaseUrl: env.APP_BASE_URL!.replace(/\/$/, ""),
    apiOrigin: (env.API_ORIGIN ?? "http://localhost:8000").replace(/\/$/, ""),
    sessionKey: new Uint8Array(sessionKey),
  };
}
