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

/** API refusal → catalog key; shared with mobile so both clients say the same thing. */
export { errorKey, type ErrorKey } from "@proptech/api-client";
