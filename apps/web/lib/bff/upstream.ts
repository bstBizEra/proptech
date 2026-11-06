import { NextResponse } from "next/server";

/**
 * Deadlines for the BFF's call to the API, up to the response headers (WP-0039). Before this the fetch had no
 * deadline, so a hung API connection hung the page with it (ROUND-0035). Reads get 20 s. Writes get 60 s, because
 * a document upload waits for the virus scan (ClamAV, up to 30 s) and storage (S3, 30 s read timeout) behind the
 * API. Once headers arrive the body streams without a deadline, so a large document download is never cut short.
 */
export const READ_TIMEOUT_MS = 20_000;
export const WRITE_TIMEOUT_MS = 60_000;

export const timeoutFor = (method: string) => (method === "GET" || method === "HEAD" ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS);

export interface UpstreamLog { (line: string): void }

/**
 * fetch() with a deadline on the response headers. Returns the upstream Response, or a JSON error response:
 *   504 "upstream timeout"     - no response headers within the deadline;
 *   502 "upstream unavailable" - the connection failed (refused, reset, DNS).
 * For a write that timed out, the API may still have completed it, and the 504 says so; the BFF never retries.
 * Each failure is logged once, with method, path (no query), elapsed time and correlation id: never the token,
 * headers or body.
 */
export async function fetchUpstream(
  target: URL,
  init: RequestInit & { method: string; correlationId: string },
  timeoutMs = timeoutFor(init.method),
  log: UpstreamLog = (line) => console.warn(line),
): Promise<Response> {
  const controller = new AbortController();
  const started = Date.now();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  const { correlationId, ...rest } = init;
  try {
    return await fetch(target, { ...rest, signal: controller.signal });
  } catch (e) {
    const elapsed = Date.now() - started;
    const where = `${init.method} ${target.pathname} after ${elapsed}ms cid=${correlationId}`;
    if (timedOut) {
      log(`bff upstream timeout ${where}`);
      const write = init.method !== "GET" && init.method !== "HEAD";
      return NextResponse.json(
        { detail: write ? "upstream timeout; the change may still have been saved - reload before trying again" : "upstream timeout" },
        { status: 504, headers: { "Cache-Control": "no-store", "X-Correlation-Id": correlationId } },
      );
    }
    const cause = (e as { cause?: { code?: string } }).cause?.code ?? (e as Error).message;
    log(`bff upstream unavailable ${where}: ${cause}`);
    return NextResponse.json({ detail: "upstream unavailable" },
      { status: 502, headers: { "Cache-Control": "no-store", "X-Correlation-Id": correlationId } });
  } finally {
    clearTimeout(timer);              // headers arrived (or failed): the body is not bound by the deadline
  }
}
