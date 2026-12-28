"use client";

import { t, type MessageKey } from "@proptech/i18n";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { useLang } from "../useLang";
import { isPlatformAdmin, isValuationOfficer, useMe } from "../useMe";
import { sideBody, sideFrame, sideLink, sideList } from "../WorkspaceShell";

// Claim and verification review desks are hidden (WP-0125: customers need no admin review).
const ADMIN: [string, MessageKey][] = [["/admin/register", "staffNavRegister"], ["/admin/platform", "adminGroupPlatform"]];
const VALUER: [string, MessageKey][] = [["/valuer", "staffNavCases"], ["/valuer/market", "queueMarket"]];

/** The staff workspace (WP-0118, slice S2): a sidebar of the desks the signed-in role may use, beside the page.
 *  It only navigates; every page still checks access itself. Below 1024 px the links are a row of tabs above the page (WP-0148: same frame as the customer areas). */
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
    <div className={shell ? sideFrame : undefined}>
      {shell && <nav aria-label={t(lang, "staffNav")} className="min-w-0 lg:sticky lg:top-4 lg:self-start" data-testid="staff-nav">
        <p className="hidden px-3 pb-2 text-xs font-semibold uppercase tracking-wide text-[var(--pt-muted)] lg:block">{t(lang, "staffNav")}</p>
        <ul className={sideList}>
          {links.map(([href, key]) => {
            const on = current(href);
            return (
              <li key={href} className="shrink-0">
                <Link href={href} aria-current={on ? "page" : undefined} className={sideLink(on)}>{t(lang, key)}</Link>
              </li>
            );
          })}
        </ul>
      </nav>}
      <div className={shell ? sideBody : undefined}>{children}</div>
    </div>
  );
}
