import { randomUUID } from "node:crypto";

import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { configOr503, sameOrigin } from "@/lib/auth/http";
import { accessToken, clearSession } from "@/lib/auth/session";

/**
 * Authenticated proxy: browser → /bff/<path> → API /api/v1/<path> with the session's
 * bearer token. Tokens never reach the browser (ADR-0001 §4).
 */
async function forward(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const cfg = configOr503();
  if (cfg instanceof NextResponse) return cfg;
  if (request.method !== "GET" && !sameOrigin(request, cfg)) {
    return NextResponse.json({ detail: "cross-origin request rejected" }, { status: 403 });
  }
  const { path } = await params;
  if (path.some((s) => s === ".." || s === "." || s.includes("/") || s.includes("\\"))) {
    return NextResponse.json({ detail: "bad path" }, { status: 400 });
  }
  const store = await cookies();
  const token = await accessToken(store, cfg);
  if (!token) return NextResponse.json({ detail: "not signed in" }, { status: 401 });

  const target = new URL(`${cfg.apiOrigin}/api/v1/${path.map(encodeURIComponent).join("/")}`);
  target.search = new URL(request.url).search;
  const upstream = await fetch(target, {
    method: request.method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": request.headers.get("content-type") ?? "application/json",
      "X-Correlation-Id": randomUUID(),
    },
    body: request.method === "GET" ? undefined : await request.text(),
    cache: "no-store",
  });
  if (upstream.status === 401) clearSession(store); // token revoked upstream: drop the stale session
  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: { "Content-Type": upstream.headers.get("content-type") ?? "application/json", "Cache-Control": "no-store" },
  });
}

export { forward as GET, forward as PATCH, forward as POST, forward as PUT, forward as DELETE };
