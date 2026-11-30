import { randomUUID } from "node:crypto";

import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { configOr503, sameOrigin } from "@/lib/auth/http";
import { accessToken, clearSession } from "@/lib/auth/session";
import { logged, type BffTiming } from "@/lib/bff/requestLog";
import { fetchUpstream } from "@/lib/bff/upstream";

const MAX_BODY_BYTES = 10 * 1024 * 1024 + 64 * 1024;

class TooLarge extends Error {}

/** Read the body as bytes, refusing more than MAX_BODY_BYTES even without a Content-Length. */
async function readCapped(request: Request): Promise<ArrayBuffer> {
  if (!request.body) return new ArrayBuffer(0);
  const reader = request.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) { await reader.cancel(); throw new TooLarge(); }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let offset = 0;
  for (const p of parts) { out.set(p, offset); offset += p.byteLength; }
  return out.buffer;
}

/**
 * Authenticated proxy: browser → /bff/<path> → API /api/v1/<path> with the session's
 * bearer token. Tokens never reach the browser (ADR-0001 §4).
 */
async function forward(request: Request, ctx: { params: Promise<{ path: string[] }> }) {
  return logged(request.method, new URL(request.url).pathname, (timing) => handle(request, ctx, timing));
}

async function handle(request: Request, { params }: { params: Promise<{ path: string[] }> }, timing: BffTiming) {
  const cfg = configOr503();
  if (cfg instanceof NextResponse) return cfg;
  if (request.method !== "GET" && !sameOrigin(request, cfg)) {
    return NextResponse.json({ detail: "cross-origin request rejected" }, { status: 403 });
  }
  const { path } = await params;
  if (path.some((s) => s === ".." || s === "." || s.includes("/") || s.includes("\\"))) {
    return NextResponse.json({ detail: "bad path" }, { status: 400 });
  }
  // Bodies are forwarded as bytes (document uploads are binary). Cap them here so an oversized
  // upload is refused before it is buffered; the API enforces its own 10 MiB limit as well.
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) {
    return NextResponse.json({ detail: "request body too large" }, { status: 413 });
  }
  const store = await cookies();
  const authStart = Date.now();
  const token = await accessToken(store, cfg);            // may refresh the token against Keycloak
  timing.authMs = Date.now() - authStart;
  if (!token) return NextResponse.json({ detail: "not signed in" }, { status: 401 });

  const target = new URL(`${cfg.apiOrigin}/api/v1/${path.map(encodeURIComponent).join("/")}`);
  target.search = new URL(request.url).search;
  let body: ArrayBuffer | undefined;
  try {
    body = request.method === "GET" ? undefined : await readCapped(request);
  } catch (e) {
    if (e instanceof TooLarge) return NextResponse.json({ detail: "request body too large" }, { status: 413 });
    throw e;
  }
  const correlationId = randomUUID();
  const upstream = await fetchUpstream(target, {          // bounded: a hung API answers 504, not a hung page
    method: request.method,
    correlationId,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": request.headers.get("content-type") ?? "application/json",
      "X-Correlation-Id": correlationId,
      ...(request.headers.get("if-match") ? { "If-Match": request.headers.get("if-match")! } : {}),   // WP-0062 version checks
      // WP-0100: a repeated create with the same key returns the record already saved.
      ...(request.headers.get("idempotency-key") ? { "Idempotency-Key": request.headers.get("idempotency-key")! } : {}),
    },
    body,
    cache: "no-store",
  });
  if (upstream instanceof NextResponse) return upstream;   // 504 / 502 produced here, not by the API
  if (upstream.status === 401) clearSession(store); // token revoked upstream: drop the stale session
  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: { "Content-Type": upstream.headers.get("content-type") ?? "application/json", "Cache-Control": "no-store",
               ...(upstream.headers.get("etag") ? { ETag: upstream.headers.get("etag")! } : {}) },
  });
}

export { forward as GET, forward as PATCH, forward as POST, forward as PUT, forward as DELETE };
