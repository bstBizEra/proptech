/**
 * Typed client for the PropTech API, generated from contracts/openapi/openapi.json.
 * Shared by web (through the Next.js /api proxy) and mobile (direct HTTPS).
 */

import createClient from "openapi-fetch";

import type { components, paths } from "./schema";

export type AdminUnit = components["schemas"]["AdminUnit"];
export type Village = components["schemas"]["Village"];
export type LocateResult = components["schemas"]["LocateResult"];
export type PoiProximity = components["schemas"]["PoiProximity"];
export type Me = components["schemas"]["Me"];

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
  constructor(readonly failure: ApiFailure, readonly status?: number) {
    super(`API ${failure}${status ? ` (${status})` : ""}`);
  }
}

function fail(status: number | undefined): never {
  if (status === 401) throw new ApiError("UNAUTHORIZED", status);
  if (status === 403) throw new ApiError("FORBIDDEN", status);
  if (status === 422) throw new ApiError("OUTSIDE_LAOS", status);
  if (status === 404) throw new ApiError("NOT_FOUND", status);
  throw new ApiError("NETWORK", status);
}

async function run<T>(call: Promise<{ data?: T; response: Response }>): Promise<T> {
  let result: { data?: T; response: Response };
  try {
    result = await call;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError("NETWORK");
  }
  if (!result.response.ok || result.data === undefined) fail(result.response.status);
  return result.data;
}

export function createReferenceApi(baseUrl: string, fetchImpl: typeof fetch = globalThis.fetch) {
  const client = createClient<paths>({ baseUrl, fetch: fetchImpl });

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
export function createAccountApi(
  baseUrl: string,
  getAccessToken: () => Promise<string | null>,
  fetchImpl: typeof fetch = globalThis.fetch,
) {
  const client = createClient<paths>({ baseUrl, fetch: fetchImpl });
  client.use({
    async onRequest({ request }) {
      const token = await getAccessToken();
      if (!token) throw new ApiError("UNAUTHORIZED");
      request.headers.set("Authorization", `Bearer ${token}`);
      return request;
    },
  });
  return {
    me: () => run(client.GET("/api/v1/me")),
    updateMe: (preferred_language: "lo" | "en") =>
      run(client.PATCH("/api/v1/me", { body: { preferred_language } })),
  };
}

export type AccountApi = ReturnType<typeof createAccountApi>;
