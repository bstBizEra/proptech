import type { CustomerApi } from "@proptech/api-client";
import { useEffect, useState } from "react";

/**
 * Who I can act for on assets: myself, plus every company I represent, claimed or verified
 * (WP-0125/WP-0126: no admin review needed, same as the web). `null` while loading; `[]` when I have
 * no personal profile yet.
 */
export function useHolders(api: CustomerApi, signedIn: boolean, myselfLabel: string) {
  const [holders, setHolders] = useState<{ id: string; label: string }[] | null>(null);
  useEffect(() => {
    if (!signedIn) return;
    void (async () => {
      const [me, orgs] = await Promise.all([api.profile().catch(() => null), api.organizations().catch(() => [])]);
      if (!me) { setHolders([]); return; }
      setHolders([{ id: me.party_id, label: `${myselfLabel} — ${me.name_lo}` },
        ...orgs.map((o) => ({ id: o.id, label: o.legal_name_lo }))]);
    })();
  }, [api, signedIn, myselfLabel]);
  return holders;
}
