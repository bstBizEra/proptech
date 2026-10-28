import type { NextConfig } from "next";

// The browser only talks to this origin; /api/v1 is proxied to the FastAPI service
// (no CORS surface, no direct database or object-store access — TF-001 §8/§17).
const apiOrigin = process.env.API_ORIGIN ?? "http://localhost:8000";

const config: NextConfig = {
  transpilePackages: ["@proptech/api-client", "@proptech/i18n"],
  poweredByHeader: false,
  async rewrites() {
    return [{ source: "/api/v1/:path*", destination: `${apiOrigin}/api/v1/:path*` }];
  },
};

export default config;
