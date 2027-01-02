import { resolve } from "node:path";
import type { NextConfig } from "next";
import { securityHeaders } from "./lib/securityHeaders";

// The browser only talks to this origin; /api/v1 is proxied to the FastAPI service
// (no CORS surface, no direct database or object-store access — TF-001 §8/§17).
const apiOrigin = process.env.API_ORIGIN ?? "http://localhost:8000";

const config: NextConfig = {
  transpilePackages: ["@proptech/api-client", "@proptech/i18n"],
  poweredByHeader: false,
  // WP-0158: the production image carries only the files the server needs; nothing else builds this way.
  ...(process.env.NEXT_STANDALONE === "1" ? { output: "standalone" as const, outputFileTracingRoot: resolve(process.cwd(), "../..") } : {}),
  // `next upgrade --agent=security` keeps this app on patched releases (WP-0050).
  experimental: { agentUpgrade: "security" },
  // The valuation desk moved from /admin to /valuer (WP-0030); old links and bookmarks still land.
  async redirects() {
    return [
      { source: "/admin/market", destination: "/valuer/market", permanent: false },
      { source: "/admin/valuations/:id", destination: "/valuer/cases/:id", permanent: false },
    ];
  },
  // Framing, sniffing and referrer policy on every response (WP-0113, PT-04).
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders() }];
  },
  async rewrites() {
    return [{ source: "/api/v1/:path*", destination: `${apiOrigin}/api/v1/:path*` }];
  },
};

export default config;
