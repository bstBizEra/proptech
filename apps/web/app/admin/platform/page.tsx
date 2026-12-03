"use client";

import { AdminContact } from "@/components/AdminContact";
import { AdminFunnel } from "@/components/AdminFunnel";
import { AdminReferenceData } from "@/components/AdminReferenceData";
import { AdminStaffRoles } from "@/components/AdminStaffRoles";
import { AdminPage } from "@/components/staff/AdminPage";

/** Platform (WP-0118, moved from /admin): the funnel and KPIs (WP-0132), staff roles, contact messages and reference data. */
export default function PlatformPage() {
  return (
    <AdminPage title="adminGroupPlatform">
      {({ lang, onMessage }) => (<>
        <AdminFunnel lang={lang} />
        <AdminStaffRoles lang={lang} onMessage={onMessage} />
        <AdminContact lang={lang} onMessage={onMessage} />
        <AdminReferenceData lang={lang} onMessage={onMessage} />
      </>)}
    </AdminPage>
  );
}
