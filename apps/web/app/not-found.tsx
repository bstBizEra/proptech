"use client";

import { t } from "@proptech/i18n";
import Link from "next/link";

import { useLang } from "@/components/useLang";

/** Unknown routes get the site's own page instead of the framework's bare 404 (WP-0116). */
export default function NotFound() {
  const [lang] = useLang();
  return (
    <main className="mx-auto flex max-w-3xl flex-col items-start gap-4 px-4 py-16">
      <h1 className="text-2xl font-semibold" data-testid="not-found">{t(lang, "notFoundTitle")}</h1>
      <p className="text-[var(--pt-muted)]">{t(lang, "notFoundBody")}</p>
      <Link href="/" className="rounded-md bg-[var(--pt-brand)] px-4 py-2.5 font-semibold text-[var(--pt-brand-ink)]">
        {t(lang, "notFoundHome")}
      </Link>
    </main>
  );
}
