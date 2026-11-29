import { createServer, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it } from "vitest";

import { fetchUpstream, READ_TIMEOUT_MS, timeoutFor, WRITE_TIMEOUT_MS } from "./upstream";

// WP-0039: a real socket, not a mocked fetch - the failure being guarded is a connection that never answers.
let server: Server | undefined;
const held: ServerResponse[] = [];
afterEach(async () => {
  held.splice(0).forEach((r) => r.destroy());
  await new Promise<void>((r) => (server ? server.close(() => r()) : r()));
  server = undefined;
});

async function api(handler: (path: string, res: ServerResponse) => void): Promise<URL> {
  server = createServer((req, res) => handler(req.url ?? "", res));
  await new Promise<void>((r) => server!.listen(0, "127.0.0.1", () => r()));
  return new URL(`http://127.0.0.1:${(server!.address() as AddressInfo).port}`);
}

const lines: string[] = [];
const log = (l: string) => { lines.push(l); };
const init = (method = "GET") => ({ method, correlationId: "cid-1", headers: { Authorization: "Bearer secret-token" } });

describe("BFF upstream deadline", () => {
  it("answers 504 when the API never sends headers, within the deadline, and logs path and correlation id only", async () => {
    lines.length = 0;
    const base = await api((_, res) => { held.push(res); });               // accepts, never answers
    const t0 = Date.now();
    const r = await fetchUpstream(new URL("/api/v1/admin/asset-claims?status=CLAIMED", base), init(), 300, log);
    expect(Date.now() - t0).toBeLessThan(2_000);
    expect(r.status).toBe(504);
    expect(await r.json()).toEqual({ detail: "upstream timeout" });
    expect(r.headers.get("X-Correlation-Id")).toBe("cid-1");
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^bff upstream timeout GET \/api\/v1\/admin\/asset-claims after \d+ms cid=cid-1$/);
    expect(lines[0]).not.toContain("status=CLAIMED");                     // no query
    expect(lines[0]).not.toContain("secret-token");                       // no token
  });

  it("tells the person a timed-out write may still have been saved", async () => {
    const base = await api((_, res) => { held.push(res); });
    const r = await fetchUpstream(new URL("/api/v1/profile", base), init("PUT"), 200, () => undefined);
    expect(r.status).toBe(504);
    expect((await r.json()).detail).toMatch(/may still have been saved/);
  });

  it("answers 502 when the API refuses the connection", async () => {
    lines.length = 0;
    const base = await api(() => undefined);
    await new Promise<void>((r) => server!.close(() => r()));             // nothing listens on the port now
    server = undefined;
    const r = await fetchUpstream(new URL("/api/v1/me", base), init(), 5_000, log);
    expect(r.status).toBe(502);
    expect(await r.json()).toEqual({ detail: "upstream unavailable" });
    expect(lines[0]).toMatch(/^bff upstream unavailable GET \/api\/v1\/me after \d+ms cid=cid-1: ECONNREFUSED$/);
  });

  it("passes the API's own answer through, errors included", async () => {
    const base = await api((path, res) => {
      res.writeHead(path.startsWith("/api/v1/missing") ? 404 : 200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ path }));
    });
    const ok = await fetchUpstream(new URL("/api/v1/me", base), init(), 1_000, () => undefined);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ path: "/api/v1/me" });
    const missing = await fetchUpstream(new URL("/api/v1/missing", base), init(), 1_000, () => undefined);
    expect(missing.status).toBe(404);
  });

  it("bounds only the wait for headers: a body that streams for longer than the deadline arrives whole", async () => {
    const base = await api((_, res) => {
      res.writeHead(200, { "Content-Type": "application/octet-stream" });
      res.write("first,");
      setTimeout(() => res.end("second"), 600);                            // well past the 200 ms deadline
    });
    const r = await fetchUpstream(new URL("/api/v1/documents/1/content", base), init(), 200, () => undefined);
    expect(r.status).toBe(200);
    expect(await r.text()).toBe("first,second");
  });

  it("gives reads 20 s and writes 60 s (an upload waits for the virus scan and storage)", () => {
    expect(READ_TIMEOUT_MS).toBe(20_000);
    expect(WRITE_TIMEOUT_MS).toBe(60_000);
    expect(timeoutFor("GET")).toBe(READ_TIMEOUT_MS);
    for (const m of ["POST", "PUT", "PATCH", "DELETE"]) expect(timeoutFor(m)).toBe(WRITE_TIMEOUT_MS);
  });
});
