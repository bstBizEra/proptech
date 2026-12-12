"use client";

import { useEffect, useState } from "react";

import { bff, errorKey, type ErrorKey } from "@/components/bff";
import type { OrganizationSummary } from "@/components/orgTypes";

/**
 * Who I can act for on assets: myself, plus every company I represent, claimed or verified
 * (WP-0125: no admin review needed). `null` while loading;
 * `[]` when I have no personal profile yet.
 */
export function useHolders(myselfLabel: string) {
  const [holders, setHolders] = useState<{ id: string; label: string }[] | null>(null);
  const [failed, setFailed] = useState<ErrorKey | null>(null);
  useEffect(() => {
    void (async () => {
      const [me, orgs] = await Promise.all([bff<{ party_id: string; name_lo: string }>("profile"),
        bff<OrganizationSummary[]>("organizations")]);
      // Only "no profile yet" means no holders; any other failure is not an empty list (WP-0140).
      if (!me.ok) { if (me.status === 404) setHolders([]); else setFailed(errorKey(me.status, me.data)); return; }
      setHolders([{ id: me.data.party_id, label: `${myselfLabel} — ${me.data.name_lo}` },
        ...(orgs.ok ? orgs.data : []).map((o) => ({ id: o.id, label: o.legal_name_lo }))]);
    })();
  }, [myselfLabel]);
  return { holders, failed };
}
