"use client";

import { t, type Lang, type MessageKey } from "@proptech/i18n";
import { usePathname } from "next/navigation";
import { type ReactNode } from "react";

/** The account area's apps, as an ERP sidebar groups them: each group, then its pages. */
const APPS: { group: MessageKey; pages: [string, MessageKey][] }[] = [
  { group: "navGroupMe", pages: [["/profile", "navProfile"], ["/account", "account"]] },
  { group: "navGroupCompany", pages: [["/organizations", "navOrganizations"]] },
];

export interface Crumb { label: string; href?: string }

/**
 * ERP-style page frame for the account area (WP-0148), after Odoo and ERPNext: a sidebar of the area's pages,
 * then a control panel (breadcrumbs, the record title, its status and actions) above the page body.
 * Below 1024 px the sidebar becomes a row of tabs, so the body keeps the full width.
 */
export function WorkspaceShell({ lang, crumbs, title, status, actions, titleTestId, children }: {
  lang: Lang; crumbs: Crumb[]; title: string; status?: ReactNode; actions?: ReactNode; titleTestId?: string;
  children: ReactNode;
}) {
  const pathname = usePathname() || "/";
  const m = (k: MessageKey) => t(lang, k);
  const current = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <main className="mx-auto grid max-w-7xl gap-x-6 gap-y-4 px-4 py-4 lg:grid-cols-[200px_minmax(0,1fr)] lg:py-6">
      <nav aria-label={m("navGroupMe")} className="min-w-0">
        <div className="-mx-4 flex gap-1 overflow-x-auto border-b border-[var(--pt-line)] px-4 lg:mx-0 lg:flex-col lg:gap-4 lg:overflow-visible lg:border-0 lg:px-0">
          {APPS.map(({ group, pages }) => (
            <div key={group} role="group" aria-label={m(group)} className="flex shrink-0 gap-1 lg:flex-col">
              <span className="hidden px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-[var(--pt-muted)] lg:block">{m(group)}</span>
              {pages.map(([href, label]) => (
                <a key={href} href={href} aria-current={current(href) ? "page" : undefined}
                  className={`flex min-h-11 shrink-0 items-center whitespace-nowrap px-3 font-medium lg:min-h-9 lg:rounded-md ${current(href)
                    ? "border-b-2 border-[var(--pt-brand)] text-[var(--pt-brand)] lg:border-0 lg:bg-[var(--pt-brand-tint)]"
                    : "border-b-2 border-transparent text-[var(--pt-muted)] hover:text-[var(--pt-ink)] lg:border-0 lg:hover:bg-[var(--pt-brand-tint)]"}`}>
                  {m(label)}
                </a>
              ))}
            </div>
          ))}
        </div>
      </nav>

      <div className="flex min-w-0 flex-col gap-4">
        {/* Control panel: where you are, what this record is, what you can do with it. */}
        <header className="flex flex-col gap-2 border-b border-[var(--pt-line)] pb-3">
          {crumbs.length > 0 && (
            <nav aria-label={m("breadcrumb")}>
              <ol className="flex flex-wrap items-center gap-1 text-sm text-[var(--pt-muted)]">
                {crumbs.map((c, i) => (
                  <li key={`${c.label}-${i}`} className="flex items-center gap-1">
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
        </header>
        {children}
      </div>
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
