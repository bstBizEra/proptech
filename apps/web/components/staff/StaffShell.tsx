"use client";

import { t, type MessageKey } from "@proptech/i18n";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { useLang } from "../useLang";
import { isPlatformAdmin, isValuationOfficer, useMe } from "../useMe";

const ADMIN: [string, MessageKey][] = [
  ["/admin", "staffNavDashboard"], ["/admin/verification", "staffNavVerification"],
  ["/admin/assets", "staffNavAssets"], ["/admin/register", "staffNavRegister"], ["/admin/platform", "adminGroupPlatform"],
];
const VALUER: [string, MessageKey][] = [["/valuer", "staffNavCases"], ["/valuer/market", "queueMarket"]];

/** The staff workspace (WP-0118, slice S2): a sidebar of the desks the signed-in role may use, beside the page.
 *  It only navigates; every page still checks access itself. Below 768 px the links wrap above the page. */
export function StaffShell({ children }: { children: ReactNode }) {
  const [lang] = useLang();
  const { me } = useMe();
  const pathname = usePathname() || "/";
  const links = [...(isPlatformAdmin(me) ? ADMIN : []), ...(isValuationOfficer(me) ? VALUER : [])];
  const shell = links.length > 0;
  // A desk root is current only on itself; deeper links also own their sub-pages (a valuation case sits under cases).
  const current = (href: string) => pathname === href || (href !== "/admin" && href !== "/valuer" && pathname.startsWith(`${href}/`))
    || (href === "/valuer" && pathname.startsWith("/valuer/cases/"));
  // The page keeps one place in the tree whether or not the sidebar shows (WP-0123): wrapping it only once /bff/me
  // answered remounted it, so it fetched twice and lost its state.
  return (
    <div className={shell ? "mx-auto flex max-w-6xl flex-col gap-2 px-4 pt-4 md:grid md:grid-cols-[13rem_minmax(0,1fr)] md:gap-6" : undefined}>
      {shell && <nav aria-label={t(lang, "staffNav")} className="md:sticky md:top-4 md:self-start" data-testid="staff-nav">
        <ul className="flex flex-wrap gap-1 border-b border-[var(--pt-line)] pb-2 md:flex-col md:border-b-0 md:border-e md:pe-3">
          {links.map(([href, key]) => {
            const on = current(href);
            return (
              <li key={href}>
                <Link href={href} aria-current={on ? "page" : undefined}
                  className={`flex min-h-11 items-center rounded-md px-3 text-sm font-medium ${on
                    ? "bg-[var(--pt-brand-tint)] font-semibold text-[var(--pt-brand)]"
                    : "text-[var(--pt-muted)] hover:bg-[var(--pt-brand-tint)] hover:text-[var(--pt-ink)]"}`}>
                  {t(lang, key)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>}
      <div className={shell ? "min-w-0 [&>main]:max-w-none [&>main]:px-0 [&>main]:pt-2" : undefined}>{children}</div>
    </div>
  );
}
