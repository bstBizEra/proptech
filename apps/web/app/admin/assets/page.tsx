"use client";

import { AdminAssetClaims } from "@/components/property/AdminAssetClaims";
import { AdminPage } from "@/components/staff/AdminPage";

/** Asset claims (WP-0118, moved from /admin): ownership and relationship claims, and requests to join a registered asset. */
export default function AssetsPage() {
  return (
    <AdminPage title="staffNavAssets">
      {({ lang, onMessage }) => (<>
        <AdminAssetClaims lang={lang} onMessage={onMessage} />
        <AdminAssetClaims lang={lang} onMessage={onMessage} status="REQUESTED" />
      </>)}
    </AdminPage>
  );
}
