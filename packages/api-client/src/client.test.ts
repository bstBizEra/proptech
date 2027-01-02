import { describe, expect, it } from "vitest";

import { ApiError, createAccountApi, createCustomerApi, createPropertyApi, createReferenceApi, errorKey, errorKeyOf, invalidFields, newIdempotencyKey, retryingFetch, submitKeys } from "./client";
import { money } from "./money";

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

describe("retrying reads (WP-0037)", () => {
  const ok = () => new Response("[]", { status: 200, headers: { "Content-Type": "application/json" } });
  const status = (n: number) => () => new Response("{}", { status: n, headers: { "Content-Type": "application/json" } });
  const offline = () => { throw new TypeError("socket hang up"); };
  /** A fake fetch answering from a script, recording calls and pauses. */
  function scripted(...steps: Array<() => Response>) {
    const calls: string[] = []; const pauses: number[] = [];
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push((init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase());
      return steps[Math.min(calls.length - 1, steps.length - 1)]!();
    }) as typeof fetch;
    return { calls, pauses, fetch: retryingFetch(fetchImpl, [250, 750], async (ms) => { pauses.push(ms); }) };
  }

  it("retries a GET that failed in transit, then succeeds", async () => {
    const f = scripted(offline, ok);
    expect((await f.fetch("http://api.test/x")).status).toBe(200);
    expect(f.calls).toEqual(["GET", "GET"]);
    expect(f.pauses).toEqual([250]);
  });

  it.each([500, 502, 503, 504])("retries a GET answered %i by a proxy", async (code) => {
    const f = scripted(status(code), status(code), ok);
    expect((await f.fetch("http://api.test/x")).status).toBe(200);
    expect(f.pauses).toEqual([250, 750]);
  });

  it("gives up after three attempts and returns the last answer, or throws the last error", async () => {
    const busy = scripted(status(503));
    expect((await busy.fetch("http://api.test/x")).status).toBe(503);
    expect(busy.calls).toHaveLength(3);
    const down = scripted(offline);
    await expect(down.fetch("http://api.test/x")).rejects.toThrow("socket hang up");
    expect(down.calls).toHaveLength(3);
  });

  /** A fetch that never answers until its signal aborts (a silently dropped connection), then answers `then`. */
  function hanging(hangs: number) {
    const calls: number[] = [];
    const fetchImpl = ((_input: RequestInfo | URL, init?: RequestInit) => {
      calls.push(calls.length);
      if (calls.length > hangs) return Promise.resolve(ok());
      return new Promise<Response>((_, reject) =>
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
    }) as typeof fetch;
    return { calls, fetch: retryingFetch(fetchImpl, [250, 750], async () => undefined, 20) };
  }

  it("aborts a GET whose answer never comes and tries again (WP-0066)", async () => {
    const f = hanging(1);
    expect((await f.fetch("http://api.test/reference/locate")).status).toBe(200);
    expect(f.calls).toHaveLength(2);
  });

  it("fails after three attempts that all hang, instead of waiting for ever", async () => {
    const f = hanging(99);
    await expect(f.fetch("http://api.test/reference/locate")).rejects.toThrow("aborted");
    expect(f.calls).toHaveLength(3);
  });

  it("does not retry when the caller aborts", async () => {
    const f = hanging(99);
    const stop = new AbortController();
    const pending = f.fetch("http://api.test/x", { signal: stop.signal });
    stop.abort();
    await expect(pending).rejects.toThrow("aborted");
    expect(f.calls).toHaveLength(1);
  });

  it.each([400, 401, 403, 404, 409, 422, 429])("does not retry a %i refusal", async (code) => {
    const f = scripted(status(code), ok);
    expect((await f.fetch("http://api.test/x")).status).toBe(code);
    expect(f.calls).toHaveLength(1);
  });

  it("never repeats a request that is not a GET", async () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      const f = scripted(status(503), ok);
      expect((await f.fetch("http://api.test/x", { method })).status).toBe(503);
      expect(f.calls).toEqual([method]);
      const g = scripted(offline, ok);
      await expect(g.fetch(new Request("http://api.test/x", { method, body: method === "DELETE" ? null : "{}" }))).rejects.toThrow();
      expect(g.calls).toEqual([method]);
    }
  });

  it("the reference client recovers from a dropped connection on its own (the CI failure, run 42050768098)", async () => {
    let n = 0;
    const fetchImpl = (async () => {
      n += 1;
      if (n === 1) return new Response("Internal Server Error", { status: 500 });      // Next proxy: socket hang up
      return new Response(JSON.stringify([{ id: "p1", name_lo: "ຈຳປາສັກ" }]), { status: 200, headers: { "Content-Type": "application/json" } });
    }) as unknown as typeof fetch;
    expect(await createReferenceApi("http://api.test", fetchImpl).provinces()).toEqual([{ id: "p1", name_lo: "ຈຳປາສັກ" }]);
    expect(n).toBe(2);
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

describe("customer client", () => {
  const capture = (status: number, body: unknown) => {
    const seen: { method: string; url: string; body: string }[] = [];
    const fetchImpl = (async (req: Request) => {
      seen.push({ method: req.method, url: req.url, body: await req.text() });
      return status === 204 ? new Response(null, { status })
        : new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
    }) as unknown as typeof fetch;
    return { seen, api: createCustomerApi("http://api.test", async () => "t", fetchImpl) };
  };

  it("sends the invitation body and path", async () => {
    const { seen, api } = capture(201, { id: "i1", code: "AAAA-BBBB-CCCC", role: "DELEGATE", expires_at: "x" });
    await api.createInvitation("org-1", "DELEGATE", 72);
    expect(seen[0]).toMatchObject({ method: "POST", url: "http://api.test/api/v1/organizations/org-1/invitations" });
    expect(JSON.parse(seen[0]!.body)).toEqual({ role: "DELEGATE", expires_in_hours: 72 });
  });

  it("addresses valuations and defaults the currency to kip", async () => {
    const { seen, api } = capture(200, []);
    await api.valuationEligibility("a-1");
    await api.valuations("a-1");
    await api.requestValuation("a-1", { party_id: "p-1", criteria: { ROAD_ACCESS: "PAVED" } });
    await api.requestValuation("a-1", { party_id: "p-1", criteria: {}, currency: "USD" });
    await api.valuation("e-1");
    expect(seen.map((s) => `${s.method} ${s.url}`)).toEqual([
      "GET http://api.test/api/v1/assets/a-1/valuation-eligibility",
      "GET http://api.test/api/v1/assets/a-1/valuations",
      "POST http://api.test/api/v1/assets/a-1/valuations",
      "POST http://api.test/api/v1/assets/a-1/valuations",
      "GET http://api.test/api/v1/valuations/e-1",
    ]);
    expect(JSON.parse(seen[2]!.body)).toEqual({ currency: "LAK", party_id: "p-1", criteria: { ROAD_ACCESS: "PAVED" } });
    expect(JSON.parse(seen[3]!.body).currency).toBe("USD");
  });

  it("uploads raw bytes with subject, type and name in the query", async () => {
    const seen: { url: string; type: string | null; body: Uint8Array }[] = [];
    const fetchImpl = (async (req: Request) => {
      seen.push({ url: req.url, type: req.headers.get("Content-Type"), body: new Uint8Array(await req.arrayBuffer()) });
      return new Response(JSON.stringify({ id: "d1" }), { status: 201, headers: { "Content-Type": "application/json" } });
    }) as unknown as typeof fetch;
    const api = createCustomerApi("http://api.test", async () => "t", fetchImpl);
    await api.uploadDocument("TITLE", "t-1", "LAND_TITLE_DEED", "ໃບຕາດິນ 1.jpg", new Uint8Array([0xff, 0xd8, 0xff, 0x00]));
    expect(seen[0]!.url).toBe("http://api.test/api/v1/documents?subject_type=TITLE&subject_id=t-1&document_type=LAND_TITLE_DEED"
      + `&filename=${encodeURIComponent("ໃບຕາດິນ 1.jpg")}`);
    expect(seen[0]!.type).toBe("application/octet-stream");
    expect([...seen[0]!.body]).toEqual([0xff, 0xd8, 0xff, 0x00]);       // bytes as-is, not JSON
  });

  it("registers and unregisters a phone for push with JSON bodies", async () => {
    const { seen, api } = capture(204, null);
    await api.registerPushDevice("android", "ExponentPushToken[abcdefghij0123]");
    await api.unregisterPushDevice("ExponentPushToken[abcdefghij0123]");
    expect(seen.map((s) => `${s.method} ${s.url}`)).toEqual([
      "POST http://api.test/api/v1/push-devices", "POST http://api.test/api/v1/push-devices/unregister"]);
    expect(JSON.parse(seen[0]!.body)).toEqual({ platform: "android", token: "ExponentPushToken[abcdefghij0123]" });
    expect(JSON.parse(seen[1]!.body)).toEqual({ token: "ExponentPushToken[abcdefghij0123]" });
  });

  it("maps upload refusals", () => {
    expect(errorKey(413, { detail: "too big" })).toBe("errFileTooLarge");
    expect(errorKey(504, { detail: "upstream timeout" })).toBe("errTimeout");          // WP-0039: not "try again"
    expect(errorKey(502, { detail: "upstream unavailable" })).toBe("networkError");
    expect(errorKey(415, { detail: { code: "UNSUPPORTED_TYPE" } })).toBe("errUnsupportedFile");
  });

  it("formats money in whole kip and cents otherwise", () => {
    expect(money("1089000000.0000", "LAK")).toBe("1,089,000,000 LAK");
    expect(money(12.5, "USD")).toBe("12.50 USD");
    expect(money(null, "LAK")).toBe("—");
    expect(money("", "LAK")).toBe("—");
  });

  it("accepts 204 responses", async () => {
    const { seen, api } = capture(204, null);
    await expect(api.revokeInvitation("org-1", "inv-9")).resolves.toBeUndefined();
    expect(seen[0]!.url).toBe("http://api.test/api/v1/organizations/org-1/invitations/inv-9/revoke");
  });

  it("addresses assets, link requests and documents by path and query", async () => {
    const { seen, api } = capture(200, []);
    await api.asset("a-1");
    await api.documents("TITLE", "t-1");
    await api.requestLink({ ltd_number: "123456 16 001 0021", holder_party_id: "p-1", my_role: "CO_OWNER" });
    expect(seen.map((s) => `${s.method} ${s.url}`)).toEqual([
      "GET http://api.test/api/v1/assets/a-1",
      "GET http://api.test/api/v1/documents?subject_type=TITLE&subject_id=t-1",
      "POST http://api.test/api/v1/asset-claims",
    ]);
  });

  it("withdraws a request with a 204", async () => {
    const { seen, api } = capture(204, null);
    await expect(api.withdrawRequest("r-1")).resolves.toBeUndefined();
    expect(seen[0]!.url).toBe("http://api.test/api/v1/asset-claims/r-1/withdraw");
  });

  it("returns null for a missing profile instead of failing", async () => {
    const { api } = capture(404, { detail: "no profile yet" });
    await expect(api.profile()).resolves.toBeNull();
  });

  it("keeps the API's reason so the UI can explain a refusal", async () => {
    const { api } = capture(404, { code: "INVALID_INVITATION", detail: "x" });
    const err = await api.acceptInvitation("ZZZZ-ZZZZ-ZZZZ").catch((e: unknown) => e);
    expect(errorKeyOf(err)).toBe("errInvalidCode");
  });
});

describe("errorKey", () => {
  it.each([
    [401, null, "signInRequired"],
    [428, { detail: { code: "CONSENT_REQUIRED" } }, "errNeedConsent"],
    [429, { detail: "too many" }, "errTooMany"],
    [402, { detail: { code: "SUBSCRIPTION_NEEDED", service: "POSTS" } }, "errSubscriptionNeeded"],
    [404, { detail: { code: "PLAN_CLOSED" } }, "errPlanClosed"],
    [409, { detail: { code: "TRIAL_USED" } }, "errTrialUsed"],
    [409, { detail: { code: "DUPLICATE_REGISTRATION" } }, "errDuplicate"],
    [409, { detail: "create your personal profile first" }, "errNeedProfile"],
    [409, { detail: "you already represent this organization" }, "errAlreadyMember"],
    [409, { detail: "cannot verify a verified mandate" }, "errStale"],
    [403, { detail: "you cannot decide your own mandate" }, "errConflictOfInterest"],
    [403, { detail: "only a verified representative can manage invitations" }, "invitationOnlyVerified"],
    [403, { detail: "verify your email" }, "errNeedVerified"],
    [422, { detail: [] }, "errInvalid"],
    [413, { detail: "files are limited to 10 MB" }, "errFileTooLarge"],
    [415, { detail: { code: "ACTIVE_CONTENT" } }, "errUnsupportedFile"],
    [422, { detail: { code: "MALWARE_DETECTED" } }, "errMalware"],
    [409, { detail: { code: "NOT_SCANNED" } }, "errNotScanned"],
    [422, { detail: { code: "DOCUMENT_NOT_CITABLE" } }, "errNotCitable"],
    [503, { detail: "document storage is unavailable" }, "errStorage"],
    [503, { detail: { code: "SERVICE_BUSY", detail: "the service is busy; try again shortly" } }, "errBusy"],
    [409, { detail: { code: "TITLE_ALREADY_REGISTERED" } }, "errTitleTaken"],
    [422, { detail: { code: "INVALID_LTD" } }, "errInvalidLtd"],
    [409, { detail: { code: "TITLE_LOCKED" } }, "errTitleLocked"],
    [409, { detail: { code: "LOCATION_LOCKED" } }, "errLocationLocked"],
    [409, { detail: { code: "NOT_SHAREABLE" } }, "errNotShareable"],
    [409, { detail: { code: "SHARE_LIMIT" } }, "errShareLimit"],
    [422, { detail: { code: "OWNERSHIP_NEEDS_DOCUMENTS" } }, "errOwnershipNeedsDocument"],
    [404, { detail: { code: "NO_SUCH_TITLE" } }, "errNoSuchTitle"],
    [409, { detail: { code: "TITLE_ARCHIVED" } }, "errTitleArchived"],
    // WP-0070 (gap G5): refusals that used to borrow a neighbour's message or fall to "network error"
    [403, { detail: { code: "ACCOUNT_SUSPENDED", status: "LOCKED" } }, "errAccountSuspended"],
    [409, { detail: { code: "DECISION_STALE" } }, "errVersionConflict"],
    [403, { detail: { code: "RELATED_TO_ASSET" } }, "errRelatedToAsset"],
    [409, { detail: { code: "VALUATION_SUPERSEDED" } }, "errValuationSuperseded"],
    [409, { detail: { code: "CONSENT_VERSION_OUTDATED" } }, "errConsentOutdated"],
    [409, { detail: { code: "ALREADY_DECIDED" } }, "errStale"],
    [409, { detail: { code: "ASSET_NOT_ARCHIVED" } }, "errNotArchived"],
    [422, { detail: { code: "TYPE_NOT_ALLOWED" } }, "errTypeNotAllowed"],
    [422, { detail: { code: "EMPTY" } }, "errEmptyFile"],
    [422, { detail: { code: "CRITERIA_INCOMPLETE" } }, "errCriteriaIncomplete"],
    [422, { detail: { code: "FIELDS_REQUIRED" } }, "errInvalid"],
    [409, { detail: { code: "ALREADY_LINKED" } }, "errAlreadyLinked"],
    [409, { detail: { code: "NOT_ELIGIBLE", missing: ["NO_DEED"] } }, "errNotEligible"],
    [403, { detail: { code: "MAKER_CHECKER" } }, "errMakerChecker"],
    [422, { detail: { code: "PRICE_NEEDS_DOCUMENT" } }, "errPriceNeedsDocument"],
    [422, { detail: { code: "LISTING_NOT_REDACTED" } }, "errListingNotRedacted"],
    [409, { detail: { code: "PROPOSAL_PENDING" } }, "errProposalPending"],
    [422, { detail: { code: "REVIEW_NEEDS_DOCUMENT" } }, "errReviewNeedsDocument"],
    [422, { detail: { code: "BUILDING_VALUE_MISMATCH" } }, "errBuildingValueMismatch"],
    [409, { detail: { code: "CASE_CLOSED" } }, "errCaseClosed"],
    [403, { detail: { code: "SELF_GRANT" } }, "errSelfGrant"],
    [409, { detail: { code: "GRANT_OPEN" } }, "errGrantOpen"],
    [422, { detail: { code: "ACCOUNT_NOT_READY" } }, "errAccountNotReady"],
    [409, { detail: { code: "UNIT_RETIRED" } }, "errUnitRetired"],
    [409, { detail: { code: "VILLAGE_EXISTS" } }, "errVillageExists"],
    [422, { detail: { code: "RETIRE_BEFORE_START" } }, "errRetireBeforeStart"],
    [422, { detail: { code: "LOCATION_VILLAGES_ONLY" } }, "errLocationVillagesOnly"],
    [409, { detail: { code: "ALREADY_DECIDED" } }, "errStale"],
    [412, { detail: { code: "ASSET_VERSION_CONFLICT", current_version: 3 } }, "errVersionConflict"],
    [428, { detail: { code: "ASSET_VERSION_REQUIRED" } }, "errVersionConflict"],
    [409, { detail: { code: "ASSET_ARCHIVED" } }, "errAssetArchived"],
    [409, { detail: { code: "ASSET_HAS_OPEN_VALUATION" } }, "errOpenValuation"],
    [422, { detail: { code: "ASSET_TYPE_HAS_NO_BUILDINGS" } }, "errNoBuildingsOnLand"],
    [403, { detail: { code: "OWNERS_ONLY" } }, "errOwnersOnly"],
    [409, { detail: { code: "ASSET_HAS_BUILDINGS" } }, "errHasBuildings"],
    [409, { detail: { code: "NOT_ACTIVE" } }, "errStale"],
    [500, null, "networkError"],
  ])("maps %i %j to %s", (status, body, key) => {
    expect(errorKey(status, body)).toBe(key);
  });

  it("treats non-API errors as network errors", () => {
    expect(errorKeyOf(new TypeError("offline"))).toBe("networkError");
  });
});

describe("archive and restore (WP-0075)", () => {
  it("sends the reason with If-Match on the record version, and asks for archived assets by status", async () => {
    const seen: { method: string; url: string; ifMatch: string | null; body: string }[] = [];
    const fetchImpl = (async (req: Request) => {
      seen.push({ method: req.method, url: req.url, ifMatch: req.headers.get("If-Match"), body: await req.text() });
      return new Response(JSON.stringify(req.method === "GET" ? [] : { id: "a1" }), { status: 200, headers: { "Content-Type": "application/json" } });
    }) as unknown as typeof fetch;
    const api = createPropertyApi("http://api.test", async () => "tok", fetchImpl);
    await api.archiveAsset("a1", "Sold", 4);
    await api.restoreAsset("a1", "Bought back", 5);
    await api.assets("ARCHIVED");
    await api.assets();
    expect(seen.map(({ method, url, ifMatch, body }) => [method, url, ifMatch, body])).toEqual([
      ["POST", "http://api.test/api/v1/assets/a1/archive", '"4"', '{"reason":"Sold"}'],
      ["POST", "http://api.test/api/v1/assets/a1/restore", '"5"', '{"reason":"Bought back"}'],
      ["GET", "http://api.test/api/v1/assets?status=ARCHIVED", null, ""],
      ["GET", "http://api.test/api/v1/assets", null, ""],
    ]);
  });
});

describe("Idempotency-Key on create submissions (WP-0100)", () => {
  it("keeps one key while the payload is unchanged, and starts a new one after a change or a success", () => {
    const keys = submitKeys();
    const first = keys.keyFor({ a: 1 });
    expect(keys.keyFor({ a: 1 })).toBe(first);        // retry after an error or timeout: same key, the API replays
    const changed = keys.keyFor({ a: 2 });
    expect(changed).not.toBe(first);                   // edited form: a new submission
    keys.succeeded();
    expect(keys.keyFor({ a: 2 })).not.toBe(changed);   // after a success the same content is a new record
  });

  it("makes keys the API accepts (1-100 visible ASCII characters), unique per call", () => {
    const made = new Set(Array.from({ length: 50 }, newIdempotencyKey));
    expect(made.size).toBe(50);
    for (const k of made) expect(k).toMatch(/^[!-~]{1,100}$/);
  });

  it("sends the key on the four creates, and nothing when none is given", async () => {
    const seen: string[] = [];
    const fetchImpl = (async (req: Request) => {
      seen.push(`${req.method} ${new URL(req.url).pathname} ${req.headers.get("Idempotency-Key")}`);
      return new Response(JSON.stringify({ id: "x1" }), { status: 201, headers: { "Content-Type": "application/json" } });
    }) as unknown as typeof fetch;
    const api = createPropertyApi("http://api.test", async () => "tok", fetchImpl);
    await api.createAsset({} as never, "k1");
    await api.addBuilding("a1", { building_type: "HOUSE" } as never, "k2");
    await api.requestValuation("a1", { party_id: "p1", criteria: {} }, "k3");
    await api.uploadDocument("PARTY", "p1", "PERSONAL_ID", "id.pdf", new Uint8Array([1]), "k4");
    await api.createAsset({} as never);
    expect(seen).toEqual([
      "POST /api/v1/assets k1", "POST /api/v1/assets/a1/buildings k2", "POST /api/v1/assets/a1/valuations k3",
      "POST /api/v1/documents k4", "POST /api/v1/assets null",
    ]);
  });

  it("gives the two key refusals their own messages", () => {
    expect(errorKey(409, { detail: { code: "IDEMPOTENCY_KEY_IN_USE" } })).toBe("errSubmitInProgress");
    expect(errorKey(422, { detail: { code: "IDEMPOTENCY_KEY_REUSED" } })).toBe("errSubmitChanged");
  });
});

describe("invalidFields (WP-0143)", () => {
  it("names the fields a 422 refused, once each", () => {
    const body = { detail: [
      { loc: ["body", "title", "issue_date"], msg: "Value error, a deed date cannot be in the future" },
      { loc: ["body", "title", "people", 0, "name_lo"], msg: "too short" },
      { loc: ["body", "title", "issue_date"], msg: "again" },
    ] };
    expect(invalidFields(body)).toEqual(["issue_date", "name_lo"]);
  });
  it("is empty for answers that are not field errors", () => {
    expect(invalidFields({ detail: { code: "INVALID_LTD" } })).toEqual([]);
    expect(invalidFields(null)).toEqual([]);
  });
});
