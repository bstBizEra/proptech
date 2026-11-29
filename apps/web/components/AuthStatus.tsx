"use client";

import { t } from "@proptech/i18n";
import { usePathname } from "next/navigation";

import { NotificationsBell } from "./NotificationsBell";
import { PUBLIC_PAGES } from "./Site";
import { useLang } from "./useLang";
import { isPlatformAdmin, isValuationOfficer, useMe } from "./useMe";

export function AuthStatus() {
  const [lang, setLang] = useLang();
  const { me } = useMe();
  const pathname = usePathname() || "/";

  // Header tab: the current section is marked for sighted and screen-reader users alike.
  const tab = (href: string) => {
    const current = pathname === href || pathname.startsWith(`${href}/`);
    return {
      href,
      "aria-current": current ? ("page" as const) : undefined,
      className: `rounded-md px-3 py-1.5 font-medium hover:bg-[var(--pt-brand-tint)] ${
        current ? "bg-[var(--pt-brand-tint)] text-[var(--pt-brand)]" : "text-[var(--pt-muted)] hover:text-[var(--pt-ink)]"}`,
    };
  };

  const bell = tab("/notifications");
  // A thin rule between the area groups; the first group needs none.
  const group = "flex gap-1 [&:not(:first-child)]:border-l [&:not(:first-child)]:border-[var(--pt-line)] [&:not(:first-child)]:pl-1";

  // `contents` lets the two groups join the header row: on phones the tabs drop to their own
  // scrollable row under the logo instead of wrapping the header into three lines.
  return (
    <div className="contents text-sm">
      {me ? (
        <div className="order-last -mx-4 flex w-[calc(100%+2rem)] gap-1 overflow-x-auto whitespace-nowrap px-4 py-1 md:order-none md:mx-0 md:ml-auto md:w-auto md:overflow-visible md:p-0">
          {/* The three areas (WP-0065): me, my companies, my property; then the staff desks. */}
          <div role="group" aria-label={t(lang, "navGroupMe")} className={group}>
            <a {...tab("/profile")}>{t(lang, "navProfile")}</a>
            <a {...tab("/account")} data-testid="account-link">{t(lang, "account")}</a>
          </div>
          <div role="group" aria-label={t(lang, "navGroupCompany")} className={group}>
            <a {...tab("/organizations")}>{t(lang, "navOrganizations")}</a>
          </div>
          <div role="group" aria-label={t(lang, "navGroupProperty")} className={group}>
            <a {...tab("/assets")} data-testid="assets-link">{t(lang, "navAssets")}</a>
          </div>
          {(isPlatformAdmin(me) || isValuationOfficer(me)) && (
            <div role="group" aria-label={t(lang, "navGroupStaff")} className={group}>
              {isValuationOfficer(me) && <a {...tab("/valuer")} data-testid="valuer-link">{t(lang, "navValuer")}</a>}
              {isPlatformAdmin(me) && <a {...tab("/admin")} data-testid="admin-link">{t(lang, "navAdmin")}</a>}
            </div>
          )}
          <NotificationsBell lang={lang} className={bell.className} current={bell["aria-current"]} />
        </div>
      ) : me === null ? (
        // Signed out: the public pages, in the same scrollable row on phones (WP-0055).
        <div className="order-last -mx-4 flex w-[calc(100%+2rem)] gap-1 overflow-x-auto whitespace-nowrap px-4 py-1 md:order-none md:mx-0 md:ml-auto md:w-auto md:overflow-visible md:p-0">
          {PUBLIC_PAGES.map(([href, key]) => <a key={href} {...tab(href)}>{t(lang, key)}</a>)}
        </div>
      ) : null}
      <div className="flex items-center gap-1">
        <button type="button" aria-label="Switch language" onClick={() => setLang(lang === "lo" ? "en" : "lo")}
          className="rounded-md border border-[var(--pt-line)] px-3 py-1.5">
          {t(lang, "language")}
        </button>
        {me === undefined ? null : me ? (
          <form method="post" action="/auth/logout">
            <button type="submit" className="rounded-md border border-[var(--pt-line)] px-3 py-1.5">{t(lang, "signOut")}</button>
          </form>
        ) : (
          <a href={`/auth/login?returnTo=${encodeURIComponent(pathname)}&lang=${lang}`}
            className="rounded-md border border-[var(--pt-brand)] px-3 py-1.5 font-semibold text-[var(--pt-brand)]">
            {t(lang, "signIn")}
          </a>
        )}
      </div>
    </div>
  );
}
