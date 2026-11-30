"use client";

/** Same-origin calls to the BFF (cookies carry the session; tokens never reach the browser). */
export async function bff<T = unknown>(path: string, init?: { method?: string; body?: unknown; headers?: Record<string, string> }) {
  const r = await fetch(`/bff/${path}`, {
    method: init?.method ?? "GET",
    headers: { ...(init?.body === undefined ? {} : { "Content-Type": "application/json" }), ...init?.headers },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  const text = await r.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: r.status, ok: r.ok, data: data as T };
}

/** Raw-body upload (documents): the file's bytes go as-is; metadata travels in the query string. */
export async function bffUpload<T = unknown>(path: string, file: Blob, headers?: Record<string, string>) {
  const r = await fetch(`/bff/${path}`, {
    method: "POST", body: file, cache: "no-store",
    headers: { "Content-Type": file.type || "application/octet-stream", ...headers },
  });
  const text = await r.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: r.status, ok: r.ok, data: data as T };
}

/** API refusal → catalog key; shared with mobile so both clients say the same thing. */
export { errorKey, type ErrorKey } from "@proptech/api-client";
