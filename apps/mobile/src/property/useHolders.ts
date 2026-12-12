import type { CustomerApi } from "@proptech/api-client";
import { useEffect, useState } from "react";

/**
 * Who I can act for on assets: myself, plus every company I represent, claimed or verified
 * (WP-0125/WP-0126: no admin review needed, same as the web). `null` while loading; `[]` when I have
 * no personal profile yet.
 */
export function useHolders(api: CustomerApi, signedIn: boolean, myselfLabel: string) {
  const [holders, setHolders] = useState<{ id: string; label: string }[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!signedIn) return;
    setFailed(false);
    void (async () => {
      // profile() is null only on 404 (no profile yet); any other failure is a failed load, not "no profile" (WP-0142).
      let me;
      try { me = await api.profile(); } catch { setFailed(true); return; }
      const orgs = await api.organizations().catch(() => []);
      if (!me) { setHolders([]); return; }
      setHolders([{ id: me.party_id, label: `${myselfLabel} — ${me.name_lo}` },
        ...orgs.map((o) => ({ id: o.id, label: o.legal_name_lo }))]);
    })();
  }, [api, signedIn, myselfLabel, attempt]);
  return { holders, failed, retry: () => setAttempt((n) => n + 1) };
}
