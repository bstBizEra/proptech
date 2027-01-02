"use client";

import { t, type MessageKey } from "@proptech/i18n";
import { useEffect, type CSSProperties, type ReactNode } from "react";

import { MapBackdrop } from "./MapBackdrop";
import { useLang } from "./useLang";

/** Shared pieces of the public site (WP-0055): wordmark, page header, footer, scroll reveal. */

export const SECTION = "mx-auto w-full max-w-6xl px-4";
export const PRIMARY = "inline-flex items-center justify-center rounded-md bg-[var(--pt-brand)] px-5 py-3 font-semibold text-[var(--pt-brand-ink)]";

export function useM() {
  const [lang] = useLang();
  return { lang, m: (k: MessageKey) => t(lang, k) };
}

export function Wordmark({ suffix }: { suffix?: string }) {
  return (
    <span className="font-bold tracking-tight">
      <span className="text-[var(--pt-brand)]">Biz</span><span className="text-[var(--pt-green-ink)]">Prop</span>
      <span className="text-[var(--pt-accent)]">+</span>{suffix && <span className="ml-2 font-semibold text-[var(--pt-ink)]">{suffix}</span>}
    </span>
  );
}

/** Public pages, in the order the header and footer list them. */
export const PUBLIC_PAGES = [["/posts", "navPosts"], ["/projects", "navProjects"], ["/services", "navServices"], ["/about", "navAbout"], ["/contact", "navContact"]] as const;

/**
 * Elements marked data-reveal that start below the fold fade up once as they scroll into view. Content
 * already on screen is left alone, and nothing is hidden without JavaScript or under reduced motion.
 */
export function useReveal() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const els = [...document.querySelectorAll<HTMLElement>("[data-reveal]")].filter((e) => e.getBoundingClientRect().top > innerHeight * 0.9);
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) if (en.isIntersecting) { (en.target as HTMLElement).dataset.reveal = "show"; io.unobserve(en.target); }
    }, { rootMargin: "0px 0px -8% 0px" });
    for (const e of els) { e.dataset.reveal = "hide"; io.observe(e); }
    return () => io.disconnect();
  }, []);
}

/** Stagger for a group: non-uniform, short gaps (Emil: 30-80 ms), capped so long lists never wait. */
export const delay = (i: number) => ({ "--reveal-delay": `${Math.min(i, 5) * 55 + (i ? 15 : 0)}ms` }) as CSSProperties;

export function PageHero({ title, lead, note, backdrop = "contours", children }: {
  title: string; lead: string; note?: string; backdrop?: "contours" | "grid" | "dots"; children?: ReactNode;
}) {
  return (
    <div className="relative isolate border-b border-[var(--pt-line)]">
      <MapBackdrop variant={backdrop} />
      <header className={`${SECTION} flex flex-col gap-4 py-14 md:py-20`}>
        <h1 className="land-settle max-w-3xl text-4xl font-bold leading-normal tracking-tight sm:text-5xl">{title}</h1>
        <p className="land-settle max-w-2xl text-lg text-[var(--pt-muted)]" style={{ animationDelay: "60ms" }}>{lead}</p>
        {note && (
          <p role="note" className="land-settle max-w-2xl rounded-md border border-[var(--pt-accent)]/50 bg-[var(--pt-warn-bg)] px-3 py-2 text-sm" style={{ animationDelay: "110ms" }}>
            {note}
          </p>
        )}
        {children}
      </header>
    </div>
  );
}

export function SiteFooter() {
  const { m } = useM();
  return (
    <footer className="border-t border-[var(--pt-line)] py-10">
      <div className={`${SECTION} grid gap-8 text-sm text-[var(--pt-muted)] md:grid-cols-12`}>
        <div className="flex flex-col gap-1 md:col-span-3">
          <p className="text-base"><Wordmark /></p>
          <p>{m("landFormerly")}</p>
        </div>
        <nav aria-label="BizProp+" className="md:col-span-3">
          <ul className="flex flex-col gap-2">
            {PUBLIC_PAGES.map(([href, key]) => (
              <li key={href}><a href={href} className="font-medium text-[var(--pt-ink)] underline-offset-4 hover:underline">{m(key)}</a></li>
            ))}
            <li><a href="/locate" className="font-medium text-[var(--pt-brand)] underline underline-offset-4">{m("landFindLocation")}</a></li>
          </ul>
        </nav>
        <div className="flex flex-col gap-1 md:col-span-6">
          <p>{m("registryDisclaimer")}</p>
          <p>{m("landInvestNote")}</p>
        </div>
      </div>
    </footer>
  );
}
