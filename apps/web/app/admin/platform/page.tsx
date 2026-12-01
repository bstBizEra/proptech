"use client";

import { AdminContact } from "@/components/AdminContact";
import { AdminReferenceData } from "@/components/AdminReferenceData";
import { AdminStaffRoles } from "@/components/AdminStaffRoles";
import { AdminPage } from "@/components/staff/AdminPage";

/** Platform (WP-0118, moved from /admin): staff roles, contact messages and reference data. */
export default function PlatformPage() {
  return (
    <AdminPage title="adminGroupPlatform">
      {({ lang, onMessage }) => (<>
        <AdminStaffRoles lang={lang} onMessage={onMessage} />
        <AdminContact lang={lang} onMessage={onMessage} />
        <AdminReferenceData lang={lang} onMessage={onMessage} />
      </>)}
    </AdminPage>
  );
}
