import { describe, expect, it } from "vitest";

import { ApiError, createReferenceApi } from "./client";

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
