"use client";

import { t, type Lang } from "@proptech/i18n";
import { usePathname } from "next/navigation";

/** The "Me" pages (My profile, My account) share one tab row, matching their group in the site menu. */
export function MeTabs({ lang }: { lang: Lang }) {
  const pathname = usePathname() || "/";
  const tabs = [["/profile", t(lang, "navProfile")], ["/account", t(lang, "account")]] as const;
  return (
    <nav aria-label={t(lang, "navGroupMe")} className="flex gap-1 border-b border-[var(--pt-line)]">
      {tabs.map(([href, label]) => {
        const current = pathname === href;
        return (
          <a key={href} href={href} aria-current={current ? "page" : undefined}
            className={`-mb-px flex min-h-11 items-center border-b-2 px-3 font-medium ${current
              ? "border-[var(--pt-brand)] font-semibold text-[var(--pt-brand)]"
              : "border-transparent text-[var(--pt-muted)] hover:text-[var(--pt-ink)]"}`}>
            {label}
          </a>
        );
      })}
    </nav>
  );
}
