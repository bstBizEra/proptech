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

/** Map API error responses to catalog keys (Lao-first UI messages). */
export function errorKey(status: number, data: unknown):
  "errDuplicate" | "errNeedProfile" | "errNeedConsent" | "errNeedVerified" | "errLocked" | "errInvalid" | "networkError" | "signInRequired" {
  const detail = (data as { detail?: unknown; code?: string } | null);
  if (status === 401) return "signInRequired";
  if (status === 428) return "errNeedConsent";
  if (status === 409 && (detail?.code === "DUPLICATE_REGISTRATION"
      || (detail?.detail as { code?: string } | undefined)?.code === "DUPLICATE_REGISTRATION")) return "errDuplicate";
  if (status === 409 && String(detail?.detail ?? "").includes("profile")) return "errNeedProfile";
  if (status === 409 && String(detail?.detail ?? "").includes("locked")) return "errLocked";
  if (status === 403) return "errNeedVerified";
  if (status === 422) return "errInvalid";
  return "networkError";
}
