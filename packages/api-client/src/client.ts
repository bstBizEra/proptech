/**
 * Typed client for the PropTech API, generated from contracts/openapi/openapi.json.
 * Shared by web (through the Next.js /api proxy) and mobile (direct HTTPS).
 */

import createClient from "openapi-fetch";

import type { components, paths } from "./schema";

export type AdminUnit = components["schemas"]["AdminUnit"];
export type Village = components["schemas"]["Village"];
export type LocateResult = components["schemas"]["LocateResult"];
export type MapsLinkPoint = components["schemas"]["MapsLinkPoint"];
export type DeedOcrResult = components["schemas"]["DeedOcrResult"];
export type PoiProximity = components["schemas"]["PoiProximity"];
export type Me = components["schemas"]["Me"];
export type ConsentStatus = components["schemas"]["ConsentStatus"];
export type Person = components["schemas"]["Person"];
export type PersonIn = components["schemas"]["PersonIn"];
export type Address = components["schemas"]["Address"];
export type AddressIn = components["schemas"]["AddressIn"];
export type Organization = components["schemas"]["Organization"];
export type OrganizationIn = components["schemas"]["OrganizationIn"];
export type OrganizationPatch = components["schemas"]["OrganizationPatch"];
export type OrganizationSummary = components["schemas"]["OrganizationSummary"];
export type Representative = components["schemas"]["Representative"];
export type Invitation = components["schemas"]["Invitation"];
export type InvitationCreated = components["schemas"]["InvitationCreated"];
export type AssetIn = components["schemas"]["AssetIn"];
export type TitleIn = components["schemas"]["TitleIn"];
export type AssetSummary = components["schemas"]["AssetSummary"];
export type AssetDetail = components["schemas"]["AssetDetail"];
export type Building = components["schemas"]["Building"];
export type BuildingIn = components["schemas"]["BuildingIn"];
export type Pledge = components["schemas"]["Pledge"];                       // WP-0162
export type AssetUpdate = components["schemas"]["AssetUpdate"];
export type SiteFactsIn = components["schemas"]["SiteFacts-Input"];
export type Title = components["schemas"]["Title"];
export type AdminTitle = components["schemas"]["AdminTitle"];
export type AssetClaim = components["schemas"]["AssetClaim"];
export type StaffInbox = components["schemas"]["StaffInbox"];
export type RegisterPage = components["schemas"]["RegisterPage"];
export type RegisterRow = components["schemas"]["RegisterRow"];
export type AssetRecord = components["schemas"]["AssetRecord"];
export type ClaimRequest = components["schemas"]["ClaimRequest"];
export type ClaimRequestIn = components["schemas"]["ClaimRequestIn"];
export type StoredDocument = components["schemas"]["Document"];
export type Evaluation = components["schemas"]["Evaluation"];
export type EvaluationSummary = components["schemas"]["EvaluationSummary"];
export type ReviewQueueItem = components["schemas"]["ReviewQueueItem"];
export type ValuationShare = components["schemas"]["Share"];               // WP-0130
export type ValuationShareCreated = components["schemas"]["ShareCreated"];
export type SharedValuation = components["schemas"]["SharedValuation"];
export type ValuationEligibility = components["schemas"]["Eligibility"];
export type PriceObservation = components["schemas"]["PriceObservation"];
export type ZoneMarket = components["schemas"]["ZoneMarket"];
export type ListingLead = components["schemas"]["ListingLead"];
export type ReviewCase = components["schemas"]["ReviewCase"];
export type ReviewProposal = components["schemas"]["Proposal"];
export type StaffGrant = components["schemas"]["StaffGrant"];
export type Enquiry = components["schemas"]["Enquiry"];
export type EnquiryIn = components["schemas"]["EnquiryIn"];
export type PostCard = components["schemas"]["PostCard"];               // WP-0159
export type PriceMap = components["schemas"]["PriceMap"];               // WP-0160
export type PriceContribution = components["schemas"]["PriceContribution"];
export type PostDetail = components["schemas"]["PostDetail"];
export type MyPost = components["schemas"]["MyPost"];
export type Plot = components["schemas"]["Plot"];                       // WP-0161
export type OwnerPlot = components["schemas"]["OwnerPlot"];
export type Plan = components["schemas"]["Plan"];
export type Subscription = components["schemas"]["Subscription"];
export type MyPlotRequest = components["schemas"]["MyPlotRequest"];
export type Funnel = components["schemas"]["Funnel"];
export type ReferenceUnitState = components["schemas"]["ReferenceUnitState"];
export type ReferenceRevision = components["schemas"]["ReferenceRevision"];
export type VillageSearchHit = components["schemas"]["VillageSearchHit"];
export type ValuationRequest = Omit<components["schemas"]["EvaluationIn"], "currency"> & { currency?: "LAK" | "USD" | "THB" };
export type DocumentType = paths["/api/v1/documents"]["post"]["parameters"]["query"]["document_type"];
export type DocumentSubject = "PARTY" | "MANDATE" | "TITLE" | "ASSET" | "ASSET_RELATIONSHIP" | "PRICE_OBSERVATION" | "EVALUATION";

export interface GeoJsonFeatureCollection {
  type: "FeatureCollection";
  features: Array<{
    type: "Feature";
    id?: string;
    properties: { id: string; name_en: string | null; name_lo: string | null };
    geometry: { type: string; coordinates: unknown };
  }>;
}

/** Why a request failed, in terms the UI can act on. */
export type ApiFailure = "OUTSIDE_LAOS" | "NOT_FOUND" | "UNAUTHORIZED" | "FORBIDDEN" | "NETWORK";

export class ApiError extends Error {
  /** `body` is the parsed error response, for callers that need the API's reason (see `errorKey`). */
  constructor(readonly failure: ApiFailure, readonly status?: number, readonly body?: unknown) {
    super(`API ${failure}${status ? ` (${status})` : ""}`);
  }
}

function fail(status: number | undefined, body?: unknown): never {
  if (status === 401) throw new ApiError("UNAUTHORIZED", status, body);
  if (status === 403) throw new ApiError("FORBIDDEN", status, body);
  if (status === 422) throw new ApiError("OUTSIDE_LAOS", status, body);
  if (status === 404) throw new ApiError("NOT_FOUND", status, body);
  throw new ApiError("NETWORK", status, body);
}

type Result<T> = { data?: T; error?: unknown; response: Response };

async function settle<T>(call: Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await call;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError("NETWORK");
  }
}

async function run<T>(call: Promise<Result<T>>): Promise<T> {
  const result = await settle(call);
  if (!result.response.ok || result.data === undefined) fail(result.response.status, result.error);
  return result.data;
}

/** For endpoints that answer 204 No Content. */
async function runVoid(call: Promise<Result<unknown>>): Promise<void> {
  const result = await settle(call);
  if (!result.response.ok) fail(result.response.status, result.error);
}

/** Catalog keys (in @proptech/i18n) for API refusals, shared by web and mobile. */
export type ErrorKey =
  | "errDuplicate" | "errNeedProfile" | "errNeedConsent" | "errNeedVerified" | "errLocked" | "errInvalid"
  | "errTooMany" | "errInvalidCode" | "errAlreadyMember" | "errConflictOfInterest" | "errStale"
  | "invitationOnlyVerified" | "networkError" | "signInRequired"
  | "errUnsupportedFile" | "errFileTooLarge" | "errMalware" | "errNotScanned" | "errNotCitable" | "errStorage" | "errTimeout"
  | "errTitleTaken" | "errInvalidLtd" | "errTitleLocked" | "errLocationLocked" | "errOwnershipNeedsDocument" | "errNoSuchTitle" | "errTitleArchived"
  | "errAlreadyLinked" | "errNotEligible" | "errMakerChecker" | "errPriceNeedsDocument" | "errListingNotRedacted"
  | "errProposalPending" | "errReviewNeedsDocument" | "errBuildingValueMismatch" | "errCaseClosed"
  | "errSelfGrant" | "errGrantOpen" | "errAccountNotReady"
  | "errUnitRetired" | "errVillageExists" | "errRetireBeforeStart" | "errLocationVillagesOnly" | "errBusy"
  | "errMapsLink" | "errMapsLinkDown" | "errOcrDown" | "errVersionConflict" | "errAssetArchived" | "errOpenValuation" | "errNoBuildingsOnLand" | "errOwnersOnly" | "errHasBuildings"
  | "errAccountSuspended" | "errCompanyRepNotVerified" | "errRelatedToAsset" | "errValuationSuperseded"
  | "errConsentOutdated" | "errNotArchived" | "errTypeNotAllowed" | "errEmptyFile" | "errCriteriaIncomplete"
  | "errVideoLink" | "errVideoLinkDown" | "errPlotNumberTaken" | "errPlotRequestsOpen" | "errPlotGone"
  | "errSubscriptionNeeded" | "errPlanClosed" | "errTrialUsed" | "errSubmitInProgress" | "errSubmitChanged" | "errNotShareable" | "errShareLimit";

/** Map an API refusal (status + parsed body) to the message the user should see. */
export function errorKey(status: number | undefined, data: unknown): ErrorKey {
  const body = (data as { detail?: unknown; code?: string } | null | undefined);
  const code = body?.code ?? (body?.detail as { code?: string } | undefined)?.code;
  const text = typeof body?.detail === "string" ? body.detail : "";
  if (status === 401) return "signInRequired";
  if (status === 413) return "errFileTooLarge";
  if (status === 415) return "errUnsupportedFile";
  if (status === 503 && code === "SERVICE_BUSY") return "errBusy";   // WP-0046: too many requests at once, not storage
  if (code === "MAPS_LINK_UNAVAILABLE") return "errMapsLinkDown";     // WP-0051
  if (code === "VIDEO_LINK_UNAVAILABLE") return "errVideoLinkDown";   // WP-0159
  if (code === "VIDEO_LINK_UNREADABLE") return "errVideoLink";
  if (code === "PLOT_NUMBER_TAKEN") return "errPlotNumberTaken";      // WP-0161
  if (code === "PLOT_REQUESTS_OPEN") return "errPlotRequestsOpen";
  if (code === "PLOT_NOT_AVAILABLE" || code === "PLOT_NOT_FOUND") return "errPlotGone";
  if (code === "SUBSCRIPTION_NEEDED") return "errSubscriptionNeeded";  // WP-0163
  if (code === "PLAN_CLOSED") return "errPlanClosed";
  if (code === "TRIAL_USED") return "errTrialUsed";
  if (code === "OCR_UNAVAILABLE") return "errOcrDown";
  if (code === "MAPS_LINK_UNREADABLE") return "errMapsLink";
  if (status === 503) return "errStorage";
  if (status === 504) return "errTimeout";      // WP-0039: the BFF gave up waiting; a write may still have been saved
  if (code === "MALWARE_DETECTED") return "errMalware";
  if (code === "NOT_SCANNED") return "errNotScanned";
  if (code === "DOCUMENT_NOT_CITABLE") return "errNotCitable";
  if (code === "TITLE_ALREADY_REGISTERED") return "errTitleTaken";
  if (code === "INVALID_LTD") return "errInvalidLtd";
  if (code === "TITLE_LOCKED") return "errTitleLocked";
  if (code === "LOCATION_LOCKED") return "errLocationLocked";
  if (code === "NOT_SHAREABLE") return "errNotShareable";   // WP-0130
  if (code === "SHARE_LIMIT") return "errShareLimit";
  if (code === "OWNERSHIP_NEEDS_DOCUMENTS") return "errOwnershipNeedsDocument";
  if (code === "NO_SUCH_TITLE") return "errNoSuchTitle";
  if (code === "TITLE_ARCHIVED") return "errTitleArchived";
  if (code === "ALREADY_LINKED") return "errAlreadyLinked";
  if (code === "NOT_ELIGIBLE") return "errNotEligible";
  if (code === "MAKER_CHECKER") return "errMakerChecker";
  if (code === "PRICE_NEEDS_DOCUMENT") return "errPriceNeedsDocument";
  if (code === "LISTING_NOT_REDACTED") return "errListingNotRedacted";
  if (code === "PROPOSAL_PENDING") return "errProposalPending";
  if (code === "REVIEW_NEEDS_DOCUMENT") return "errReviewNeedsDocument";
  if (code === "BUILDING_VALUE_MISMATCH") return "errBuildingValueMismatch";
  if (code === "CASE_CLOSED") return "errCaseClosed";
  if (code === "SELF_GRANT") return "errSelfGrant";
  if (code === "GRANT_OPEN") return "errGrantOpen";
  if (code === "ACCOUNT_NOT_READY") return "errAccountNotReady";
  if (code === "UNIT_RETIRED") return "errUnitRetired";
  if (code === "VILLAGE_EXISTS") return "errVillageExists";
  if (code === "RETIRE_BEFORE_START") return "errRetireBeforeStart";
  if (code === "LOCATION_VILLAGES_ONLY") return "errLocationVillagesOnly";
  if (code === "ALREADY_DECIDED" || code === "NOT_ACTIVE") return "errStale";
  // WP-0062: someone saved after this client read the record (412), or an old client sent no version (428).
  if (code === "ASSET_VERSION_CONFLICT" || code === "ASSET_VERSION_REQUIRED" || code === "DECISION_STALE") return "errVersionConflict";
  // WP-0070 (gap G5): each refusal gets its own message instead of a neighbour's or "network error".
  if (code === "ASSET_NOT_ARCHIVED") return "errNotArchived";
  if (code === "ACCOUNT_SUSPENDED") return "errAccountSuspended";
  if (code === "RELATED_TO_ASSET") return "errRelatedToAsset";
  if (code === "VALUATION_SUPERSEDED") return "errValuationSuperseded";
  if (code === "CONSENT_VERSION_OUTDATED") return "errConsentOutdated";
  if (code === "TYPE_NOT_ALLOWED") return "errTypeNotAllowed";
  if (code === "EMPTY") return "errEmptyFile";
  if (code === "CRITERIA_INCOMPLETE") return "errCriteriaIncomplete";
  if (code === "ASSET_ARCHIVED") return "errAssetArchived";
  if (code === "ASSET_HAS_OPEN_VALUATION") return "errOpenValuation";
  if (code === "ASSET_TYPE_HAS_NO_BUILDINGS") return "errNoBuildingsOnLand";
  if (code === "OWNERS_ONLY") return "errOwnersOnly";
  if (code === "ASSET_HAS_BUILDINGS") return "errHasBuildings";
  // WP-0100: the same submission is still being saved, or its key was reused for different content.
  if (code === "IDEMPOTENCY_KEY_IN_USE") return "errSubmitInProgress";
  if (code === "IDEMPOTENCY_KEY_REUSED") return "errSubmitChanged";
  if (status === 428) return "errNeedConsent";
  if (status === 429) return "errTooMany";
  if (status === 404 && code === "INVALID_INVITATION") return "errInvalidCode";
  if (status === 409 && code === "DUPLICATE_REGISTRATION") return "errDuplicate";
  if (status === 409 && text.includes("profile")) return "errNeedProfile";
  if (status === 409 && text.includes("locked")) return "errLocked";
  if (status === 409 && text.includes("already represent")) return "errAlreadyMember";
  if (status === 409 && text.startsWith("cannot ")) return "errStale";
  if (status === 403 && text.includes("cannot decide")) return "errConflictOfInterest";
  if (status === 403 && text.includes("verified representative")) return "invitationOnlyVerified";
  if (status === 403) return "errNeedVerified";
  if (status === 422) return "errInvalid";
  return "networkError";
}

/**
 * WP-0143: the fields a 422 validation answer names (FastAPI `detail: [{loc: [...]}]`), as their last
 * name in `loc` ("issue_date" for ["body","title","issue_date"]), so the form can point at them.
 */
export function invalidFields(data: unknown): string[] {
  const detail = (data as { detail?: unknown } | null | undefined)?.detail;
  if (!Array.isArray(detail)) return [];
  const names = detail.map((d) => {
    const loc = (d as { loc?: unknown[] }).loc ?? [];
    return [...loc].reverse().find((p): p is string => typeof p === "string");
  });
  return [...new Set(names.filter((n): n is string => !!n && n !== "body"))];
}

/** `errorKey` for a thrown error (ApiError or anything else). */
export function errorKeyOf(e: unknown): ErrorKey {
  return e instanceof ApiError ? errorKey(e.status, e.body) : "networkError";
}

/** A fresh Idempotency-Key. Not a secret (the API scopes it to one account), so only uniqueness matters. */
export function newIdempotencyKey(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);   // shortcut: Hermes without crypto
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * One Idempotency-Key per submission (WP-0100). keyFor(payload) returns the same key while the payload is unchanged,
 * so trying again after a timeout or an error replays the record already saved instead of making a second one; a
 * changed payload gets a new key. Call succeeded() after a success so the next submission is new.
 */
export function submitKeys() {
  let last: { payload: string; key: string } | null = null;
  return {
    keyFor(payload: unknown): string {
      const text = JSON.stringify(payload);
      if (last?.payload !== text) last = { payload: text, key: newIdempotencyKey() };
      return last.key;
    },
    succeeded(): void { last = null; },
  };
}

export type SubmitKeys = ReturnType<typeof submitKeys>;

function idempotency(key: string | undefined) {
  return key ? { "Idempotency-Key": key } : {};
}

/** Statuses a proxy or a restarting API answers when the request may well succeed a moment later. */
const TRANSIENT = new Set([500, 502, 503, 504]);

/**
 * Retry read-only requests that fail in transit (WP-0037). A pooled connection the API is just closing, or a
 * dropped mobile connection, surfaces as a rejected fetch or a proxy 5xx; one bad moment must not leave a picker
 * empty. Only GET is retried (safe to repeat), at most `attempts` times with growing pauses; any other answer,
 * including 4xx refusals, is returned at once.
 *
 * Each GET attempt also gets `timeoutMs` to answer (WP-0066). A request whose answer never comes (a pooled
 * connection the network dropped silently: the API never saw the request) would otherwise wait for ever and leave
 * the screen on "Locating…"; it is aborted and retried like one that failed. A caller's own abort is not retried.
 */
export function retryingFetch(fetchImpl: typeof fetch, delaysMs: readonly number[] = [250, 750],
                              sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
                              timeoutMs = 10_000): typeof fetch {
  return async (input, init) => {
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    if (method !== "GET") return fetchImpl(input, init);
    const caller = init?.signal ?? (input instanceof Request ? input.signal : undefined);
    const again = async () => {
      const timer = new AbortController();
      const onAbort = () => timer.abort();
      caller?.addEventListener("abort", onAbort);
      const handle = setTimeout(onAbort, timeoutMs);
      try {
        return await fetchImpl(input instanceof Request ? input.clone() : input, { ...init, signal: timer.signal });
      } finally {
        clearTimeout(handle);
        caller?.removeEventListener("abort", onAbort);
      }
    };
    for (let attempt = 0; ; attempt++) {
      const last = attempt >= delaysMs.length;
      try {
        const response = await again();
        if (last || !TRANSIENT.has(response.status)) return response;
      } catch (e) {
        if (last || caller?.aborted) throw e;
      }
      await sleep(delaysMs[attempt] ?? 0);
    }
  };
}

export function createReferenceApi(baseUrl: string, fetchImpl: typeof fetch = globalThis.fetch) {
  // Bind: some runtimes refuse a detached `fetch` called without its global as `this`.
  const client = createClient<paths>({ baseUrl, fetch: retryingFetch((input, init) => fetchImpl(input, init)) });

  return {
    provinces: () => run(client.GET("/api/v1/reference/provinces")),
    districts: (provinceId: string) =>
      run(client.GET("/api/v1/reference/provinces/{province_id}/districts", {
        params: { path: { province_id: provinceId } },
      })),
    villages: (districtId: string, q?: string) =>
      run(client.GET("/api/v1/reference/districts/{district_id}/villages", {
        params: { path: { district_id: districtId }, query: q ? { q } : {} },
      })),
    locate: (lat: number, lon: number) =>
      run(client.GET("/api/v1/reference/locate", { params: { query: { lat, lon } } })),
    poiProximity: (lat: number, lon: number) =>
      run(client.GET("/api/v1/reference/poi-proximity", { params: { query: { lat, lon } } })),
    boundaries: async (level: "provinces" | "districts", provinceId?: string) =>
      (await run(client.GET("/api/v1/reference/boundaries", {
        params: { query: { level, ...(provinceId ? { province_id: provinceId } : {}) } },
      }))) as unknown as GeoJsonFeatureCollection,
  };
}

export type ReferenceApi = ReturnType<typeof createReferenceApi>;

/**
 * Authenticated API for native clients (ADR-0001 §5): every request carries the
 * bearer token from `getAccessToken`. No token → UNAUTHORIZED without a network call.
 * (The web app uses the same-origin BFF instead and never handles tokens.)
 */
function authedClient(baseUrl: string, getAccessToken: () => Promise<string | null>, fetchImpl: typeof fetch) {
  const client = createClient<paths>({ baseUrl, fetch: fetchImpl });
  client.use({
    async onRequest({ request }) {
      const token = await getAccessToken();
      if (!token) throw new ApiError("UNAUTHORIZED");
      request.headers.set("Authorization", `Bearer ${token}`);
      return request;
    },
  });
  return client;
}

export function createAccountApi(
  baseUrl: string,
  getAccessToken: () => Promise<string | null>,
  fetchImpl: typeof fetch = globalThis.fetch,
) {
  const client = authedClient(baseUrl, getAccessToken, fetchImpl);
  return {
    me: () => run(client.GET("/api/v1/me")),
    updateMe: (preferred_language: "lo" | "en") =>
      run(client.PATCH("/api/v1/me", { body: { preferred_language } })),
  };
}

export type AccountApi = ReturnType<typeof createAccountApi>;

/** User Profile area (WP-0065): consents and the personal profile, for native clients (bearer token). */
export function createProfileApi(
  baseUrl: string,
  getAccessToken: () => Promise<string | null>,
  fetchImpl: typeof fetch = globalThis.fetch,
) {
  const client = authedClient(baseUrl, getAccessToken, fetchImpl);
  return {
    consents: () => run(client.GET("/api/v1/consents")),
    acceptConsent: (document: "TERMS" | "PRIVACY", version: string) =>
      runVoid(client.POST("/api/v1/consents", { body: { document, version } })),
    /** `null` when the person has no profile yet (the API answers 404). */
    profile: async (): Promise<Person | null> => {
      try { return await run(client.GET("/api/v1/profile")); } catch (e) {
        if (e instanceof ApiError && e.status === 404) return null;
        throw e;
      }
    },
    saveProfile: (body: PersonIn) => run(client.PUT("/api/v1/profile", { body })),
    /** Home address (WP-0072); `null` when none is set (the API answers 404). */
    homeAddress: async (): Promise<Address | null> => {
      try { return await run(client.GET("/api/v1/profile/address")); } catch (e) {
        if (e instanceof ApiError && e.status === 404) return null;
        throw e;
      }
    },
    saveHomeAddress: (body: AddressIn) => runVoid(client.PUT("/api/v1/profile/address", { body })),
  };
}

/** Company Profile area (WP-0065): organizations, representatives and invitations. */
export function createCompanyApi(
  baseUrl: string,
  getAccessToken: () => Promise<string | null>,
  fetchImpl: typeof fetch = globalThis.fetch,
) {
  const client = authedClient(baseUrl, getAccessToken, fetchImpl);
  const org = (id: string) => ({ params: { path: { org_id: id } } });
  return {
    organizations: () => run(client.GET("/api/v1/organizations")),
    createOrganization: (body: OrganizationIn) => run(client.POST("/api/v1/organizations", { body })),
    organization: (id: string) => run(client.GET("/api/v1/organizations/{org_id}", org(id))),
    // WP-0142: the web's edit and registered-address calls, for mobile.
    updateOrganization: (id: string, body: OrganizationPatch) =>
      run(client.PATCH("/api/v1/organizations/{org_id}", { ...org(id), body })),
    saveOrganizationAddress: (id: string, body: AddressIn) =>
      runVoid(client.PUT("/api/v1/organizations/{org_id}/registered-address", { ...org(id), body })),
    representatives: (id: string) => run(client.GET("/api/v1/organizations/{org_id}/representatives", org(id))),
    invitations: (id: string) => run(client.GET("/api/v1/organizations/{org_id}/invitations", org(id))),
    createInvitation: (id: string, role: "DIRECTOR" | "AUTHORIZED_SIGNATORY" | "DELEGATE", expires_in_hours: number) =>
      run(client.POST("/api/v1/organizations/{org_id}/invitations", { ...org(id), body: { role, expires_in_hours } })),
    revokeInvitation: (id: string, invitationId: string) =>
      runVoid(client.POST("/api/v1/organizations/{org_id}/invitations/{invitation_id}/revoke",
        { params: { path: { org_id: id, invitation_id: invitationId } } })),
    acceptInvitation: (code: string) => run(client.POST("/api/v1/invitations/accept", { body: { code } })),
  };
}

/** Property & Asset area (WP-0065): assets, deeds, link requests, documents and valuations. */
export function createPropertyApi(
  baseUrl: string,
  getAccessToken: () => Promise<string | null>,
  fetchImpl: typeof fetch = globalThis.fetch,
) {
  const client = authedClient(baseUrl, getAccessToken, fetchImpl);
  return {
    // Assets and land title deeds (FR-AST, FR-TTL)
    /** WP-0062: archived assets only when asked for. */
    assets: (status?: "ARCHIVED") => run(client.GET("/api/v1/assets", status ? { params: { query: { status } } } : {})),
    asset: (id: string) => run(client.GET("/api/v1/assets/{asset_id}", { params: { path: { asset_id: id } } })),
    // WP-0100: `key` comes from submitKeys(); a repeat with the same key returns the asset already saved.
    createAsset: (body: AssetIn, key?: string) =>
      run(client.POST("/api/v1/assets", { params: { header: idempotency(key) }, body })),
    // WP-0068: names the asset record_version this client read; a stale one fails with errVersionConflict.
    saveTitle: (id: string, body: TitleIn, recordVersion: number) =>
      run(client.PUT("/api/v1/assets/{asset_id}/title", {
        params: { path: { asset_id: id }, header: { "If-Match": `"${recordVersion}"` } }, body })),
    // WP-0062 archive / restore (owners); the reason is kept in the audit record.
    archiveAsset: (id: string, reason: string, recordVersion: number) =>
      run(client.POST("/api/v1/assets/{asset_id}/archive", {
        params: { path: { asset_id: id }, header: { "If-Match": `"${recordVersion}"` } }, body: { reason } })),
    restoreAsset: (id: string, reason: string, recordVersion: number) =>
      run(client.POST("/api/v1/assets/{asset_id}/restore", {
        params: { path: { asset_id: id }, header: { "If-Match": `"${recordVersion}"` } }, body: { reason } })),
    // WP-0084: details, site facts and buildings, each naming the version it was read at (If-Match).
    updateAsset: (id: string, body: AssetUpdate, recordVersion: number) =>
      run(client.PATCH("/api/v1/assets/{asset_id}", {
        params: { path: { asset_id: id }, header: { "If-Match": `"${recordVersion}"` } }, body })),
    // WP-0128 place correction, used by mobile since WP-0142.
    saveAssetLocation: (id: string, body: AddressIn, recordVersion: number) =>
      run(client.PUT("/api/v1/assets/{asset_id}/location", {
        params: { path: { asset_id: id }, header: { "If-Match": `"${recordVersion}"` } }, body })),
    saveSiteFacts: (id: string, body: SiteFactsIn, recordVersion: number) =>
      run(client.PUT("/api/v1/assets/{asset_id}/site-facts", {
        params: { path: { asset_id: id }, header: { "If-Match": `"${recordVersion}"` } }, body })),
    buildings: (id: string) => run(client.GET("/api/v1/assets/{asset_id}/buildings", { params: { path: { asset_id: id } } })),
    addBuilding: (id: string, body: BuildingIn, key?: string) =>
      run(client.POST("/api/v1/assets/{asset_id}/buildings", {
        params: { path: { asset_id: id }, header: idempotency(key) }, body })),
    saveBuilding: (id: string, buildingId: string, body: BuildingIn, recordVersion: number) =>
      run(client.PUT("/api/v1/assets/{asset_id}/buildings/{building_id}", {
        params: { path: { asset_id: id, building_id: buildingId }, header: { "If-Match": `"${recordVersion}"` } }, body })),
    removeBuilding: (id: string, buildingId: string, reason: string, recordVersion: number) =>
      run(client.POST("/api/v1/assets/{asset_id}/buildings/{building_id}/remove", {
        params: { path: { asset_id: id, building_id: buildingId }, header: { "If-Match": `"${recordVersion}"` } }, body: { reason } })),
    // Requests to be linked to an already-registered deed (FR-AST-02 claim path)
    assetRequests: () => run(client.GET("/api/v1/asset-claims")),
    requestLink: (body: ClaimRequestIn) => run(client.POST("/api/v1/asset-claims", { body })),
    withdrawRequest: (id: string) =>
      runVoid(client.POST("/api/v1/asset-claims/{request_id}/withdraw", { params: { path: { request_id: id } } })),
    // Evidence: list what I may see on a subject; open one through a short-lived signed URL
    documents: (subject_type: DocumentSubject, subject_id: string) =>
      run(client.GET("/api/v1/documents", { params: { query: { subject_type, subject_id } } })),
    documentUrl: (id: string) =>
      run(client.POST("/api/v1/documents/{document_id}/url", { params: { path: { document_id: id } } })),
    /** Raw bytes, no multipart; the API decides the media type from the bytes and strips image location metadata. */
    uploadDocument: (subject_type: DocumentSubject, subject_id: string, document_type: DocumentType, filename: string,
      bytes: Uint8Array, key?: string) =>
      run(client.POST("/api/v1/documents", {
        params: { query: { subject_type, subject_id, document_type, filename }, header: idempotency(key) },
        body: bytes as unknown as string, bodySerializer: (b: unknown) => b as BodyInit,
        headers: { "Content-Type": "application/octet-stream" },
      })),
    // Deed capture helpers (WP-0051): suggestions only, nothing is stored
    /** Coordinates from a Google Maps link; short links are followed by the API, never the device. */
    mapsLink: (url: string) => run(client.GET("/api/v1/reference/maps-link", { params: { query: { url } } })),
    /** Lao OCR of a deed image or PDF (self-hosted Tesseract) → field suggestions the person confirms. */
    readDeed: (bytes: Uint8Array) =>
      run(client.POST("/api/v1/ocr/deed", {
        body: bytes as unknown as string, bodySerializer: (b: unknown) => b as BodyInit,
        headers: { "Content-Type": "application/octet-stream" },
      })),
    // Indicative valuation on a verified asset (VS-2, FR-VAL); results are never overwritten
    valuationEligibility: (assetId: string) =>
      run(client.GET("/api/v1/assets/{asset_id}/valuation-eligibility", { params: { path: { asset_id: assetId } } })),
    valuations: (assetId: string) =>
      run(client.GET("/api/v1/assets/{asset_id}/valuations", { params: { path: { asset_id: assetId } } })),
    requestValuation: (assetId: string, body: ValuationRequest, key?: string) =>
      run(client.POST("/api/v1/assets/{asset_id}/valuations",
        { params: { path: { asset_id: assetId }, header: idempotency(key) }, body: { currency: "LAK", ...body } })),
    valuation: (id: string) =>
      run(client.GET("/api/v1/valuations/{evaluation_id}", { params: { path: { evaluation_id: id } } })),
    // WP-0130 share links, used by mobile since WP-0142 (the web goes through its BFF).
    valuationShares: (id: string) =>
      run(client.GET("/api/v1/valuations/{evaluation_id}/shares", { params: { path: { evaluation_id: id } } })),
    createValuationShare: (id: string, days: number, label: string | null) =>
      run(client.POST("/api/v1/valuations/{evaluation_id}/shares", { params: { path: { evaluation_id: id } }, body: { days, label } })),
    revokeValuationShare: (id: string, shareId: string) =>
      runVoid(client.POST("/api/v1/valuations/{evaluation_id}/shares/{share_id}/revoke",
        { params: { path: { evaluation_id: id, share_id: shareId } } })),
  };
}

/** Notifications and push devices of the signed-in account; used by every area. */
export function createNotificationsApi(
  baseUrl: string,
  getAccessToken: () => Promise<string | null>,
  fetchImpl: typeof fetch = globalThis.fetch,
) {
  const client = authedClient(baseUrl, getAccessToken, fetchImpl);
  return {
    // In-app notifications of decisions (WP-0025)
    notifications: () => run(client.GET("/api/v1/notifications")),
    markNotificationRead: (id: string) =>
      runVoid(client.POST("/api/v1/notifications/{notification_id}/read", { params: { path: { notification_id: id } } })),
    markAllNotificationsRead: () => runVoid(client.POST("/api/v1/notifications/read-all")),
    // Phones that asked for push (WP-0026)
    registerPushDevice: (platform: "ios" | "android", token: string) =>
      runVoid(client.POST("/api/v1/push-devices", { body: { platform, token } })),
    unregisterPushDevice: (token: string) => runVoid(client.POST("/api/v1/push-devices/unregister", { body: { token } })),
  };
}

export type ProfileApi = ReturnType<typeof createProfileApi>;
export type CompanyApi = ReturnType<typeof createCompanyApi>;
export type PropertyApi = ReturnType<typeof createPropertyApi>;
export type NotificationsApi = ReturnType<typeof createNotificationsApi>;

/** All areas in one object, as before WP-0065. shortcut: kept so existing screens keep working;
 *  remove once each screen uses its own area client. */
export function createCustomerApi(
  baseUrl: string,
  getAccessToken: () => Promise<string | null>,
  fetchImpl: typeof fetch = globalThis.fetch,
) {
  const args = [baseUrl, getAccessToken, fetchImpl] as const;
  return {
    ...createProfileApi(...args), ...createCompanyApi(...args),
    ...createPropertyApi(...args), ...createNotificationsApi(...args),
  };
}

export type CustomerApi = ReturnType<typeof createCustomerApi>;

/** Enterprise Law (Amended) No. 74/NA forms, plus a bucket for other registered organizations (RN-0003). */
export const ENTERPRISE_FORMS = [
  "INDIVIDUAL_ENTERPRISE", "ORDINARY_PARTNERSHIP", "LIMITED_PARTNERSHIP", "LIMITED_COMPANY",
  "SOLE_LIMITED_COMPANY", "PUBLIC_COMPANY", "STATE_ENTERPRISE", "MIXED_ENTERPRISE", "COOPERATIVE",
  "OTHER_REGISTERED_ORGANIZATION",
] as const;
export const MANDATE_ROLES = ["OWNER", "DIRECTOR", "AUTHORIZED_SIGNATORY", "DELEGATE"] as const;
export const INVITE_ROLES = ["DIRECTOR", "AUTHORIZED_SIGNATORY", "DELEGATE"] as const;
export const INVITE_EXPIRY_HOURS = [24, 72, 168, 336] as const;
export const VERIFICATION_LEVELS = ["BASIC", "IDENTITY_VERIFIED", "OWNERSHIP_VERIFIED", "ENHANCED_DUE_DILIGENCE"] as const;
