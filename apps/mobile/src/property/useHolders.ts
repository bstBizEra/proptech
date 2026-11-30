import type { CustomerApi } from "@proptech/api-client";
import { useEffect, useState } from "react";

/**
 * Who I can act for on assets: myself, plus companies where my mandate is VERIFIED (the API
 * refuses claimants too). `null` while loading; `[]` when I have no personal profile yet.
 */
export function useHolders(api: CustomerApi, signedIn: boolean, myselfLabel: string) {
  const [holders, setHolders] = useState<{ id: string; label: string }[] | null>(null);
  useEffect(() => {
    if (!signedIn) return;
    void (async () => {
      const [me, orgs] = await Promise.all([api.profile().catch(() => null), api.organizations().catch(() => [])]);
      if (!me) { setHolders([]); return; }
      setHolders([{ id: me.party_id, label: `${myselfLabel} — ${me.name_lo}` },
        ...orgs.filter((o) => o.my_mandate.status === "VERIFIED").map((o) => ({ id: o.id, label: o.legal_name_lo }))]);
    })();
  }, [api, signedIn, myselfLabel]);
  return holders;
}
