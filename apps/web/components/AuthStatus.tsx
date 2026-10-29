"use client";

import { t } from "@proptech/i18n";
import { usePathname } from "next/navigation";

import { NotificationsBell } from "./NotificationsBell";
import { useLang } from "./useLang";
import { isPlatformAdmin, isValuationOfficer, useMe } from "./useMe";

export function AuthStatus() {
  const [lang, setLang] = useLang();
  const { me } = useMe();
  const pathname = usePathname();

  return (
    <div className="flex items-center gap-2 text-sm">
      <button type="button" aria-label="Switch language" onClick={() => setLang(lang === "lo" ? "en" : "lo")}
        className="rounded-md border border-[var(--pt-line)] px-3 py-1.5">
        {t(lang, "language")}
      </button>
      {me === undefined ? null : me ? (
        <>
          {isPlatformAdmin(me) && (
            <a href="/admin" data-testid="admin-link" className="rounded-md px-3 py-1.5 underline">{t(lang, "navAdmin")}</a>
          )}
          {isValuationOfficer(me) && (
            <a href="/valuer" data-testid="valuer-link" className="rounded-md px-3 py-1.5 underline">{t(lang, "navValuer")}</a>
          )}
          <NotificationsBell lang={lang} />
          <a href="/assets" data-testid="assets-link" className="rounded-md px-3 py-1.5 underline">{t(lang, "navAssets")}</a>
          <a href="/organizations" className="rounded-md px-3 py-1.5 underline">{t(lang, "navOrganizations")}</a>
          <a href="/profile" className="rounded-md px-3 py-1.5 underline">{t(lang, "navProfile")}</a>
          <a href="/account" data-testid="account-link" className="rounded-md px-3 py-1.5 underline">{t(lang, "account")}</a>
          <form method="post" action="/auth/logout">
            <button type="submit" className="rounded-md border border-[var(--pt-line)] px-3 py-1.5">{t(lang, "signOut")}</button>
          </form>
        </>
      ) : (
        <a href={`/auth/login?returnTo=${encodeURIComponent(pathname || "/")}&lang=${lang}`}
          className="rounded-md bg-[var(--pt-brand)] px-3 py-1.5 font-medium text-[var(--pt-brand-ink)]">
          {t(lang, "signIn")}
        </a>
      )}
    </div>
  );
}
