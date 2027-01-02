"use client";

import { useCallback, useEffect, useState } from "react";

import { errorKey, type ErrorKey } from "./bff";

/** A public read straight from the API (same origin), no session. */
export function usePublic<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState<{ status: number; key: ErrorKey } | null>(null);
  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/v1/${path}`, { cache: "no-store" });
      const body: unknown = await r.json().catch(() => null);
      setFailed(r.ok ? null : { status: r.status, key: errorKey(r.status, body) });
      if (r.ok) setData(body as T);
    } catch { setFailed({ status: 0, key: "networkError" }); }
  }, [path]);
  useEffect(() => { void load(); }, [load]);
  return { data, failed, load };
}
