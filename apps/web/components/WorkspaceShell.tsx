"use client";

import { t, type Lang, type MessageKey } from "@proptech/i18n";
import { usePathname } from "next/navigation";
import { type ReactNode } from "react";

import { useLang } from "./useLang";
import { useMe } from "./useMe";

/** Each signed-in area and its pages, as an ERP app menu lists them (WP-0148). The top bar picks the area. */
const AREAS: { group: MessageKey; root: string[]; pages: [string, MessageKey][] }[] = [
  { group: "navGroupMe", root: ["/profile", "/account", "/subscriptions", "/notifications"],
    pages: [["/profile", "navProfile"], ["/account", "account"], ["/subscriptions", "navSubscriptions"], ["/notifications", "notificationsTitle"]] },
  { group: "navGroupCompany", root: ["/organizations", "/invitations"],
    pages: [["/organizations", "navOrganizations"], ["/invitations/accept", "navJoinCompany"]] },
  { group: "navMyProperties", root: ["/assets"],
    pages: [["/assets", "assetsTitle"], ["/assets/new", "registerAsset"], ["/assets/requests", "navLinkRequests"]] },
  { group: "navSell", root: ["/my-posts", "/my-plots", "/posts"],
    pages: [["/my-posts", "navMyPosts"], ["/my-plots", "navMyPlots"], ["/posts", "navPosts"]] },
];

const under = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

/** Shared side-menu row style, so the customer areas and the staff desks look the same. */
export const sideLink = (on: boolean) =>
  `flex min-h-11 items-center whitespace-nowrap border-b-2 px-3 text-sm font-medium lg:min-h-9 lg:rounded-md lg:border-0 ${on
    ? "border-[var(--pt-brand)] font-semibold text-[var(--pt-brand)] lg:bg-[var(--pt-brand-tint)]"
    : "border-transparent text-[var(--pt-muted)] hover:text-[var(--pt-ink)] lg:hover:bg-[var(--pt-brand-tint)]"}`;
export const sideFrame = "grid w-full gap-x-6 gap-y-2 px-4 pt-4 lg:grid-cols-[200px_minmax(0,1fr)] lg:pt-6";
export const sideList = "-mx-4 flex gap-1 overflow-x-auto border-b border-[var(--pt-line)] px-4 lg:mx-0 lg:flex-col lg:overflow-visible lg:border-0 lg:px-0";
export const sideBody = "min-w-0 [&>main]:max-w-none [&>main]:px-0 [&>main]:pt-2";

/**
 * ERP-style area frame, after Odoo and ERPNext (WP-0148): the menu of the current area beside the page.
 * Each signed-in area's layout uses it, so the page keeps one place in the tree. Below 1024 px the menu is a row
 * of tabs above the page. Signed-out visitors get the bare page with its sign-in notice.
 */
export function WorkspaceLayout({ children }: { children: ReactNode }) {
  const [lang] = useLang();
  const { me } = useMe();
  const pathname = usePathname() || "/";
  const area = AREAS.find((a) => a.root.some((r) => under(pathname, r)));
  // The deepest matching page is current, so /assets/new does not also light up /assets.
  const currentHref = area?.pages.map(([h]) => h).filter((h) => under(pathname, h)).sort((a, b) => b.length - a.length)[0];
  const menu = !!me && !!area;

  return (
    <div className={menu ? sideFrame : undefined}>
      {menu && (
        <nav aria-label={t(lang, area.group)} className="min-w-0 lg:sticky lg:top-4 lg:self-start">
          <p className="hidden px-3 pb-2 text-xs font-semibold uppercase tracking-wide text-[var(--pt-muted)] lg:block">{t(lang, area.group)}</p>
          <ul className={sideList}>
            {area.pages.map(([href, label]) => (
              <li key={href} className="shrink-0">
                <a href={href} aria-current={href === currentHref ? "page" : undefined} className={sideLink(href === currentHref)}>
                  {t(lang, label)}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <div className={menu ? sideBody : undefined}>{children}</div>
    </div>
  );
}

export interface Crumb { label: string; href?: string }

/**
 * An ERP page (WP-0148): the control panel (breadcrumbs, the record title, its status and actions) above the body.
 * Inside an area layout the frame supplies the width; on its own it centres itself.
 */
export function WorkspaceShell({ lang, crumbs, title, subtitle, status, actions, titleTestId, children }: {
  lang: Lang; crumbs: Crumb[]; title: ReactNode; subtitle?: ReactNode; status?: ReactNode; actions?: ReactNode;
  titleTestId?: string; children: ReactNode;
}) {
  return (
    <main className="mx-auto flex w-full min-w-0 max-w-6xl flex-col gap-4 px-4 py-4 lg:pb-8">
      <header className="flex flex-col gap-2 border-b border-[var(--pt-line)] pb-3">
        {crumbs.length > 0 && (
          <nav aria-label={t(lang, "breadcrumb")}>
            <ol className="flex flex-wrap items-center gap-1 text-sm text-[var(--pt-muted)]">
              {crumbs.map((c, i) => (
                <li key={`${i}-${c.label}`} className="flex items-center gap-1">
                  {i > 0 && <span aria-hidden="true">/</span>}
                  {c.href ? <a href={c.href} className="hover:text-[var(--pt-brand)] hover:underline">{c.label}</a> : <span>{c.label}</span>}
                </li>
              ))}
            </ol>
          </nav>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold" data-testid={titleTestId}>{title}</h1>
            {status}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
        {subtitle && <div className="text-sm text-[var(--pt-muted)]">{subtitle}</div>}
      </header>
      {children}
    </main>
  );
}

/** A status pill for the control panel, as ERP forms show a record's state. */
export function StatusChip({ children, tone = "muted", testId }: { children: ReactNode; tone?: "ok" | "muted"; testId?: string }) {
  return (
    <span data-testid={testId}
      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone === "ok"
        ? "bg-[var(--pt-ok-bg)] text-[var(--pt-ink)]" : "bg-[var(--pt-brand-tint)] text-[var(--pt-muted)]"}`}>
      {children}
    </span>
  );
}

/** Control-panel button styles: the main action filled, the others outlined. */
export const primaryAction = "inline-flex min-h-11 items-center rounded-md bg-[var(--pt-brand)] px-4 text-sm font-semibold text-[var(--pt-brand-ink)] disabled:opacity-40 lg:min-h-9";
export const secondaryAction = "inline-flex min-h-11 items-center rounded-md border border-[var(--pt-line)] bg-[var(--pt-surface)] px-3 text-sm font-medium lg:min-h-9";
