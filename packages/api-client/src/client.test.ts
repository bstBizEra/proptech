import { describe, expect, it } from "vitest";

import { ApiError, createAccountApi, createReferenceApi } from "./client";

const respond = (status: number, body: unknown) =>
  (async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })) as typeof fetch;

describe("reference client", () => {
  it("builds the locate URL and returns typed data", async () => {
    let url = "";
    const fetchImpl = (async (req: Request) => {
      url = req.url;
      return new Response(JSON.stringify({ village_match: "NONE" }), { status: 200, headers: { "Content-Type": "application/json" } });
    }) as unknown as typeof fetch;
    const api = createReferenceApi("http://api.test", fetchImpl);
    await api.locate(17.9757, 102.6331);
    expect(url).toBe("http://api.test/api/v1/reference/locate?lat=17.9757&lon=102.6331");
  });

  it.each([
    [401, "UNAUTHORIZED"],
    [403, "FORBIDDEN"],
    [422, "OUTSIDE_LAOS"],
    [404, "NOT_FOUND"],
    [500, "NETWORK"],
  ])("maps HTTP %i to %s", async (status, failure) => {
    const api = createReferenceApi("http://api.test", respond(status, { detail: "x" }));
    await expect(api.locate(1, 1)).rejects.toMatchObject({ failure });
  });

  it("maps a transport error to NETWORK", async () => {
    const api = createReferenceApi("http://api.test", (async () => { throw new TypeError("offline"); }) as typeof fetch);
    const err = await api.provinces().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).failure).toBe("NETWORK");
  });
});

describe("account client", () => {
  it("attaches the bearer token from the provider", async () => {
    let auth: string | null = null;
    const fetchImpl = (async (req: Request) => {
      auth = req.headers.get("Authorization");
      return new Response(JSON.stringify({ account_id: "a", status: "ACTIVE" }), { status: 200, headers: { "Content-Type": "application/json" } });
    }) as unknown as typeof fetch;
    await createAccountApi("http://api.test", async () => "tok-123", fetchImpl).me();
    expect(auth).toBe("Bearer tok-123");
  });

  it("does not call the network without a token", async () => {
    let called = false;
    const fetchImpl = (async () => { called = true; return new Response("{}"); }) as unknown as typeof fetch;
    const err = await createAccountApi("http://api.test", async () => null, fetchImpl).me().catch((e: unknown) => e);
    expect((err as ApiError).failure).toBe("UNAUTHORIZED");
    expect(called).toBe(false);
  });

  it("sends PATCH bodies as JSON", async () => {
    let body = "";
    const fetchImpl = (async (req: Request) => {
      body = await req.text();
      return new Response(JSON.stringify({ preferred_language: "en" }), { status: 200, headers: { "Content-Type": "application/json" } });
    }) as unknown as typeof fetch;
    await createAccountApi("http://api.test", async () => "t", fetchImpl).updateMe("en");
    expect(JSON.parse(body)).toEqual({ preferred_language: "en" });
  });
});
