"use client";

/** Same-origin calls to the BFF (cookies carry the session; tokens never reach the browser). */
export async function bff<T = unknown>(path: string, init?: { method?: string; body?: unknown }) {
  const r = await fetch(`/bff/${path}`, {
    method: init?.method ?? "GET",
    headers: init?.body === undefined ? undefined : { "Content-Type": "application/json" },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  const text = await r.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: r.status, ok: r.ok, data: data as T };
}

export type ErrorKey =
  | "errDuplicate" | "errNeedProfile" | "errNeedConsent" | "errNeedVerified" | "errLocked" | "errInvalid"
  | "errTooMany" | "errInvalidCode" | "errAlreadyMember" | "errConflictOfInterest" | "errStale"
  | "invitationOnlyVerified" | "networkError" | "signInRequired";

/** Map API error responses to catalog keys (Lao-first UI messages). */
export function errorKey(status: number, data: unknown): ErrorKey {
  const body = (data as { detail?: unknown; code?: string } | null);
  const code = body?.code ?? (body?.detail as { code?: string } | undefined)?.code;
  const text = String(body?.detail ?? "");
  if (status === 401) return "signInRequired";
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
