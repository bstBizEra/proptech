// Browser security headers for every web response (WP-0113, pentest finding PT-04).
//
// Enforced now: no framing (clickjacking), no MIME sniffing, no plugins, no <base> hijack, a strict
// referrer, and HSTS when the app is served over https. The full script/style/connect policy ships as
// Report-Only first: the App Router emits inline scripts, so enforcing script-src needs per-request
// nonces (a follow-up), and MapLibre or a licensed base-map style must be confirmed against it.
// shortcut: script-src is report-only until nonces land; upgrade when WP-0113 round 2+ adds them.

export type Header = { key: string; value: string };

function origin(url: string | undefined): string | null {
  if (!url) return null;
  try { return new URL(url).origin; } catch { return null; }
}

export function securityHeaders(env: Record<string, string | undefined> = process.env): Header[] {
  const dev = env.NODE_ENV !== "production";
  const mapStyle = origin(env.NEXT_PUBLIC_MAP_STYLE_URL);
  const connect = ["'self'", mapStyle].filter(Boolean).join(" ");
  const enforced = ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'"].join("; ");
  const reportOnly = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,   // dev: React refresh uses eval
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src ${connect}${dev ? " ws:" : ""}`,                        // dev: hot reload socket
    "frame-src https://www.tiktok.com https://www.facebook.com",          // players in property posts (WP-0159)
    "worker-src 'self' blob:",                                            // MapLibre worker
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
  ].join("; ");
  const headers: Header[] = [
    { key: "Content-Security-Policy", value: enforced },
    { key: "Content-Security-Policy-Report-Only", value: reportOnly },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  ];
  if (env.APP_BASE_URL?.startsWith("https://")) {
    headers.push({ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" });
  }
  return headers;
}
