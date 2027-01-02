import { describe, expect, it } from "vitest";
import { securityHeaders } from "./securityHeaders";

const get = (h: ReturnType<typeof securityHeaders>, k: string) => h.find((x) => x.key === k)?.value;

describe("securityHeaders (WP-0113 PT-04)", () => {
  it("forbids framing, sniffing and plugins in every environment", () => {
    for (const NODE_ENV of ["production", "development"]) {
      const h = securityHeaders({ NODE_ENV });
      expect(get(h, "Content-Security-Policy")).toContain("frame-ancestors 'none'");
      expect(get(h, "Content-Security-Policy")).toContain("object-src 'none'");
      expect(get(h, "X-Frame-Options")).toBe("DENY");
      expect(get(h, "X-Content-Type-Options")).toBe("nosniff");
      expect(get(h, "Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    }
  });

  it("allows eval only in development, and only in the report-only policy", () => {
    expect(get(securityHeaders({ NODE_ENV: "production" }), "Content-Security-Policy-Report-Only")).not.toContain("unsafe-eval");
    expect(get(securityHeaders({ NODE_ENV: "development" }), "Content-Security-Policy-Report-Only")).toContain("unsafe-eval");
    expect(get(securityHeaders({ NODE_ENV: "development" }), "Content-Security-Policy")).not.toContain("unsafe");
  });

  it("lets a licensed base-map style connect, and nothing else", () => {
    const ro = get(securityHeaders({ NODE_ENV: "production", NEXT_PUBLIC_MAP_STYLE_URL: "https://tiles.example.com/style.json" }),
      "Content-Security-Policy-Report-Only")!;
    expect(ro).toContain("connect-src 'self' https://tiles.example.com;");
    expect(get(securityHeaders({ NODE_ENV: "production", NEXT_PUBLIC_MAP_STYLE_URL: "not a url" }),
      "Content-Security-Policy-Report-Only")).toContain("connect-src 'self';");
  });

  it("lets only the TikTok and Facebook players load in a frame (WP-0159)", () => {
    expect(get(securityHeaders({ NODE_ENV: "production" }), "Content-Security-Policy-Report-Only"))
      .toContain("frame-src https://www.tiktok.com https://www.facebook.com;");
  });

  it("sends HSTS only when the app is served over https", () => {
    expect(get(securityHeaders({ APP_BASE_URL: "https://bizprop.example" }), "Strict-Transport-Security")).toContain("max-age=31536000");
    expect(get(securityHeaders({ APP_BASE_URL: "http://localhost:3000" }), "Strict-Transport-Security")).toBeUndefined();
  });
});
