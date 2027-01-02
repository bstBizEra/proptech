"use client";

import { useCallback, useEffect, useState } from "react";

export interface Me {
  account_id: string;
  status: string;
  preferred_language: "lo" | "en";
  roles: string[];
  contact_verified: boolean;
  second_step_needed?: boolean;
}

/** Staff roles (WP-0028): platform administration and valuation are separate desks. */
export const isPlatformAdmin = (me: Me | null | undefined) => me?.roles.includes("platform_admin") ?? false;
export const isValuationOfficer = (me: Me | null | undefined) => me?.roles.includes("valuation_officer") ?? false;

/** Current account via the BFF; `null` = signed out, `undefined` = loading. */
export function useMe() {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const reload = useCallback(async () => {
    const r = await fetch("/bff/me", { cache: "no-store" });
    setMe(r.ok ? ((await r.json()) as Me) : null);
  }, []);
  useEffect(() => { reload().catch(() => setMe(null)); }, [reload]);
  return { me, setMe, reload };
}
