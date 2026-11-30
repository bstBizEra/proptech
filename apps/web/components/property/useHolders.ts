"use client";

import { useEffect, useState } from "react";

import { bff } from "@/components/bff";
import type { OrganizationSummary } from "@/components/orgTypes";

/**
 * Who I can act for on assets: myself, plus companies where my mandate is VERIFIED
 * (claimants are not offered the company — the API refuses them too). `null` while loading;
 * `[]` when I have no personal profile yet.
 */
export function useHolders(myselfLabel: string) {
  const [holders, setHolders] = useState<{ id: string; label: string }[] | null>(null);
  useEffect(() => {
    void (async () => {
      const [me, orgs] = await Promise.all([bff<{ party_id: string; name_lo: string }>("profile"),
        bff<OrganizationSummary[]>("organizations")]);
      if (!me.ok) { setHolders([]); return; }
      const verified = (orgs.ok ? orgs.data : []).filter((o) => o.my_mandate.status === "VERIFIED");
      setHolders([{ id: me.data.party_id, label: `${myselfLabel} — ${me.data.name_lo}` },
        ...verified.map((o) => ({ id: o.id, label: o.legal_name_lo }))]);
    })();
  }, [myselfLabel]);
  return holders;
}
