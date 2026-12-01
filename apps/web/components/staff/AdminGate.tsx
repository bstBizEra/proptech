"use client";

import { t } from "@proptech/i18n";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

import { Notice } from "../Field";
import { useLang } from "../useLang";
import { isPlatformAdmin, isValuationOfficer, useMe } from "../useMe";

/** Platform administration only (WP-0030): every /admin route renders its content only for a platform admin.
 *  A valuer is sent to their own desk; anyone else sees why the page is closed. Moved from /admin (WP-0118). */
export function AdminGate({ children }: { children: ReactNode }) {
  const [lang] = useLang();
  const { me } = useMe();
  const router = useRouter();
  const isAdmin = isPlatformAdmin(me);
  const isValuer = isValuationOfficer(me);
  useEffect(() => { if (me && !isAdmin && isValuer) router.replace("/valuer"); }, [me, isAdmin, isValuer, router]);
  const closed = (body: ReactNode) => (
    <main className="mx-auto max-w-5xl px-4 py-6">
      <h1 className="sr-only">{t(lang, "adminTitle")}</h1>
      {body}
    </main>
  );
  if (me === undefined) return closed(<p>{t(lang, "loading")}</p>);
  if (!me) return closed(<Notice kind="error">{t(lang, "signInRequired")}</Notice>);
  if (!isAdmin) return closed(<Notice kind="error" testId="admin-only">{t(lang, "adminOnly")}</Notice>);
  return <>{children}</>;
}
