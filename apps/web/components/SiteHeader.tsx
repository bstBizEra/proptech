"use client";

import { t, type Lang } from "@proptech/i18n";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { NotificationsBell } from "./NotificationsBell";
import { PUBLIC_PAGES } from "./Site";
import { useLang } from "./useLang";
import { isPlatformAdmin, isValuationOfficer, useMe } from "./useMe";

/** Each language names itself, in its own script, so a reader of either can find the switch (WP-0112). */
const LANGS = [["lo", "ລາວ", undefined], ["en", "EN", "English"]] as const;

// Rows are 44 px tall in the phone menu (touch), 36 px in the desktop bar.
const ROW = "flex min-h-11 items-center rounded-md px-3 font-medium xl:min-h-9";
const QUIET = "rounded-md border border-[var(--pt-line)]";
// Signed in, the header is the ERP top bar (WP-0148, after Odoo and ERPNext): Deep Green, white type.
const QUIET_DARK = "rounded-md border border-white/30 text-white hover:bg-white/10";
const ICON_BTN = "relative inline-flex size-11 items-center justify-center rounded-md text-white hover:bg-white/10 xl:size-9";

/**
 * The site header (WP-0148, from WP-0112). Signed in it is an ERP top bar in three parts, as Odoo and ERPNext
 * arrange theirs: the mark, the work areas (home, properties, selling, prices, companies, the staff desks), then the person's own tools
 * on the right (notifications, their menu with profile, account and sign-out, the language). The areas render
 * once: a row from 1280 px, a disclosure under the bar below it. Each area's own pages are in its side menu.
 * Signed out it stays the light public header.
 */
export function SiteHeader() {
  const [lang, setLang] = useLang();
  const { me } = useMe();
  const pathname = usePathname() || "/";
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const bar = !!me;

  // Screen readers pick the voice from <html lang>; follow the chosen language, not the server default.
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); menuButton.current?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  // The current area is marked for sighted and screen-reader users alike: wash, rule, weight and aria-current.
  const tab = (href: string, also: string[] = []) => {
    const current = [href, ...also].some((h) => pathname === h || pathname.startsWith(`${h}/`));
    return {
      href,
      "aria-current": current ? ("page" as const) : undefined,
      className: `${ROW} ${bar
        ? current ? "bg-white/15 font-semibold text-white shadow-[inset_0_-2px_0_var(--pt-accent)]" : "text-white/85 hover:bg-white/10 hover:text-white"
        : current ? "bg-[var(--pt-brand-tint)] font-semibold text-[var(--pt-brand)]"
        : "text-[var(--pt-muted)] hover:bg-[var(--pt-brand-tint)] hover:text-[var(--pt-ink)]"}`,
    };
  };
  const staff = !!me && (isPlatformAdmin(me) || isValuationOfficer(me) || !!me.second_step_needed);

  return (
    <header className={`relative z-30 border-b text-sm ${bar ? "border-transparent bg-[var(--pt-deep)] text-[var(--pt-deep-ink)]" : "border-[var(--pt-line)] bg-[var(--pt-surface)]"}`}>
      <a href="#content"
        className={`sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:bg-[var(--pt-surface)] focus:px-3 focus:py-2 focus:font-semibold focus:text-[var(--pt-brand)] ${QUIET}`}>
        {t(lang, "skipToContent")}
      </a>
      <nav aria-label={t(lang, "navMain")}
        className={`mx-auto flex flex-wrap items-center gap-x-2 px-4 py-2 ${bar ? "w-full" : "max-w-6xl xl:gap-x-4"}`}>
        <a href={bar ? "/home" : "/"} className="flex items-center gap-2 rounded-md py-1 pr-1 text-lg">
          {/* On the dark bar (and in dark mode) the mark sits on a white tile: its slate bar and white cut-lines need a light ground. */}
          <img src="/brand/bizprop-mark.svg" alt={bar ? "BizProp+" : ""} width={44} height={30}
            className={`h-[30px] w-auto ${bar ? "box-content rounded bg-white p-0.5" : "dark:box-content dark:rounded-md dark:bg-white dark:px-1.5 dark:py-1"}`} />
          <span className={`font-bold tracking-tight ${bar ? "hidden sm:inline" : ""}`} aria-hidden={bar || undefined}>
            <span className={bar ? "text-white" : "text-[var(--pt-brand)]"}>Biz</span><span className={bar ? "text-white" : "text-[var(--pt-green-ink)]"}>Prop</span><span className="text-[var(--pt-accent)]">+</span>
          </span>
        </a>

        {/* The work areas: a row on the bar from 1280 px, a disclosure under it below. */}
        <div id={menuId}
          className={`${open ? "flex" : "hidden"} order-last w-full flex-col gap-1 border-t pb-3 pt-2 xl:order-none xl:ml-4 xl:flex xl:w-auto xl:flex-row xl:items-center xl:border-0 xl:p-0 ${bar ? "border-white/15" : "border-[var(--pt-line)] xl:ml-auto"}`}>
          {me ? (
            <>
              <a {...tab("/home")} data-testid="home-link">{t(lang, "navHome")}</a>
              <a {...tab("/assets", ["/valuations"])} data-testid="assets-link">{t(lang, "navMyProperties")}</a>
              <a {...tab("/my-posts", ["/my-plots", "/posts"])} data-testid="sell-link">{t(lang, "navSell")}</a>
              <a {...tab("/prices")}>{t(lang, "navPrices")}</a>
              <a {...tab("/organizations", ["/invitations"])}>{t(lang, "navOrganizations")}</a>
              {staff && <span aria-hidden="true" className="my-1 h-px bg-white/15 xl:mx-1 xl:my-0 xl:h-5 xl:w-px" />}
              {isValuationOfficer(me) && <a {...tab("/valuer")} data-testid="valuer-link">{t(lang, "navValuer")}</a>}
              {me.second_step_needed && <a {...tab("/admin")} data-testid="second-step-link">{t(lang, "staffNav")}</a>}
              {isPlatformAdmin(me) && <a {...tab("/admin")} data-testid="admin-link">{t(lang, "navAdmin")}</a>}
            </>
          ) : me === null ? (
            // Signed out: the public pages, then the way in (WP-0055).
            <>
              {PUBLIC_PAGES.map(([href, key]) => <a key={href} {...tab(href)}>{t(lang, key)}</a>)}
              {/* Signing in from the front page opens Home; from any other page it returns there. */}
              <a href={`/auth/login?returnTo=${encodeURIComponent(pathname === "/" ? "/home" : pathname)}&lang=${lang}`}
                className={`${ROW} mt-1 justify-center border border-[var(--pt-brand)] font-semibold text-[var(--pt-brand)] xl:ml-2 xl:mt-0`}>
                {t(lang, "signIn")}
              </a>
            </>
          ) : null}
        </div>

        {/* The person's own tools, always on the bar. */}
        <div className="ml-auto flex items-center gap-1 xl:gap-2">
          {bar && <NotificationsBell lang={lang} icon className={ICON_BTN} current={pathname.startsWith("/notifications") ? "page" : undefined} />}
          {bar && <UserMenu lang={lang} pathname={pathname} />}
          <LanguageSwitch lang={lang} setLang={setLang} bar={bar} />
          <button ref={menuButton} type="button" aria-expanded={open} aria-controls={menuId} onClick={() => setOpen((o) => !o)}
            aria-label={bar ? t(lang, "navMenu") : undefined}
            className={`inline-flex min-h-11 items-center gap-2 px-3 font-medium xl:hidden ${bar ? QUIET_DARK : QUIET}`}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d={open ? "M6 6l12 12M18 6 6 18" : "M4 7h16M4 12h16M4 17h16"} />
            </svg>
            <span className={bar ? "hidden sm:inline" : undefined}>{t(lang, "navMenu")}</span>
          </button>
        </div>
      </nav>
    </header>
  );
}

/**
 * The person's own menu, as an ERP top bar keeps it at the far right: profile, account, then leaving, set apart.
 * A disclosure (not an ARIA menu): Escape or a click elsewhere closes it, and focus returns to the button.
 */
function UserMenu({ lang, pathname }: { lang: Lang; pathname: string }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDown); };
  }, [open]);

  const mine = ["/profile", "/account"].some((h) => pathname.startsWith(h));
  const item = (href: string) => `flex min-h-11 items-center rounded px-3 font-medium hover:bg-[var(--pt-brand-tint)] ${pathname === href
    ? "font-semibold text-[var(--pt-brand)]" : "text-[var(--pt-ink)]"}`;

  return (
    <div ref={box} className="relative">
      {/* Signed in, this button is how a person reaches their account (the test id predates the menu). */}
      <button ref={button} type="button" data-testid="account-link" aria-expanded={open} aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className={`${ICON_BTN} gap-1.5 px-2 xl:w-auto ${mine ? "bg-white/15" : ""}`}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
        </svg>
        <span className="hidden font-medium xl:inline">{t(lang, "navGroupMe")}</span>
        <span className="sr-only xl:hidden">{t(lang, "navGroupMe")}</span>
        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
          className={`hidden transition-transform xl:block ${open ? "rotate-180" : ""}`}><path d="m6 9 6 6 6-6" /></svg>
      </button>
      <div id={id} hidden={!open}
        className="absolute right-0 top-full z-40 mt-2 w-60 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-1 text-[var(--pt-ink)] shadow-[0_12px_32px_-12px_rgb(16_53_47/0.45)]">
        <a href="/profile" className={item("/profile")} aria-current={pathname === "/profile" ? "page" : undefined}>{t(lang, "navProfile")}</a>
        <a href="/account" className={item("/account")} aria-current={pathname === "/account" ? "page" : undefined}>{t(lang, "account")}</a>
        {/* Leaving is kept apart from going somewhere: its own rule, and a button rather than a link. */}
        <form method="post" action="/auth/logout" className="mt-1 border-t border-[var(--pt-line)] pt-1">
          <button type="submit" className="flex min-h-11 w-full items-center rounded px-3 text-left font-medium text-[var(--pt-ink)] hover:bg-[var(--pt-brand-tint)]">
            {t(lang, "signOut")}
          </button>
        </form>
      </div>
    </div>
  );
}

/** Two pressed-state buttons: the current language is the filled one, so the state is never a guess. */
function LanguageSwitch({ lang, setLang, bar }: { lang: Lang; setLang: (l: Lang) => void; bar?: boolean }) {
  return (
    <div role="group" aria-label={t(lang, "languageLabel")} className={`flex rounded-md border p-0.5 ${bar ? "border-white/30" : "border-[var(--pt-line)]"}`}>
      {LANGS.map(([l, label, name]) => (
        <button key={l} type="button" lang={l} aria-label={name} aria-pressed={lang === l} onClick={() => setLang(l)}
          className={`min-h-10 min-w-10 rounded px-2.5 font-semibold xl:min-h-8 ${lang === l
            ? bar ? "bg-white text-[var(--pt-deep)]" : "bg-[var(--pt-brand)] text-[var(--pt-brand-ink)]"
            : bar ? "text-white/85 hover:text-white" : "text-[var(--pt-muted)] hover:text-[var(--pt-ink)]"}`}>
          {label}
        </button>
      ))}
    </div>
  );
}
