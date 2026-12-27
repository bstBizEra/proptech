"use client";

import { t, type Lang } from "@proptech/i18n";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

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

/**
 * The site header (WP-0112, from WP-0055/WP-0065). One list of links, rendered once: a row of tabs from 1280 px
 * (a staff member's seven tabs need that width), a disclosure menu under the bar below it. Rendering once keeps
 * every test id and landmark unique.
 */
export function SiteHeader() {
  const [lang, setLang] = useLang();
  const { me } = useMe();
  const pathname = usePathname() || "/";
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const menuButton = useRef<HTMLButtonElement>(null);
  const menuId = useId();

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

  // The current section is marked for sighted and screen-reader users alike: wash, colour, weight and aria-current.
  const tab = (href: string) => {
    const current = pathname === href || pathname.startsWith(`${href}/`);
    return {
      href,
      "aria-current": current ? ("page" as const) : undefined,
      className: `${ROW} ${me
        ? current ? "bg-white/15 font-semibold text-white shadow-[inset_0_-2px_0_var(--pt-accent)]" : "text-white/85 hover:bg-white/10 hover:text-white"
        : current ? "bg-[var(--pt-brand-tint)] font-semibold text-[var(--pt-brand)]"
        : "text-[var(--pt-muted)] hover:bg-[var(--pt-brand-tint)] hover:text-[var(--pt-ink)]"}`,
    };
  };
  const bell = tab("/notifications");
  const bar = !!me;
  const quiet = bar ? QUIET_DARK : QUIET;
  const rule = bar ? "border-white/15" : "border-[var(--pt-line)]";

  return (
    <header className={`relative border-b text-sm ${bar ? "border-transparent bg-[var(--pt-deep)] text-[var(--pt-deep-ink)]" : "border-[var(--pt-line)] bg-[var(--pt-surface)]"}`}>
      <a href="#content"
        className={`sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:bg-[var(--pt-surface)] focus:px-3 focus:py-2 focus:font-semibold focus:text-[var(--pt-brand)] ${QUIET}`}>
        {t(lang, "skipToContent")}
      </a>
      <nav aria-label={t(lang, "navMain")}
        className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 px-4 py-2 xl:gap-x-4">
        <a href="/" className="flex items-center gap-2 rounded-md py-1 pr-1 text-lg">
          {/* In dark mode the mark sits on a white tile, as the kit's app icon does: its slate bar and white cut-lines need a light ground. */}
          <img src="/brand/bizprop-mark.svg" alt="" width={44} height={30}
            className={`h-[30px] w-auto ${bar ? "box-content rounded bg-white p-0.5" : "dark:box-content dark:rounded-md dark:bg-white dark:px-1.5 dark:py-1"}`} />
          <span className="font-bold tracking-tight">
            <span className={bar ? "text-white" : "text-[var(--pt-brand)]"}>Biz</span><span className={bar ? "text-white" : "text-[var(--pt-green-ink)]"}>Prop</span><span className="text-[var(--pt-accent)]">+</span>
          </span>
        </a>

        <button ref={menuButton} type="button" aria-expanded={open} aria-controls={menuId} onClick={() => setOpen((o) => !o)}
          className={`ml-auto inline-flex min-h-11 items-center gap-2 px-3 font-medium xl:hidden ${quiet}`}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d={open ? "M6 6l12 12M18 6 6 18" : "M4 7h16M4 12h16M4 17h16"} />
          </svg>
          {t(lang, "navMenu")}
          {unread > 0 && (
            <span aria-label={`${unread} ${t(lang, "unreadNotifications")}`}
              className="rounded-full bg-[var(--pt-brand)] px-2 py-0.5 text-xs font-semibold tabular-nums text-[var(--pt-brand-ink)]">
              {unread}
            </span>
          )}
        </button>

        <div id={menuId}
          className={`${open ? "flex" : "hidden"} order-last w-full flex-col gap-1 border-t ${rule} pb-3 pt-2 xl:order-none xl:ml-auto xl:flex xl:w-auto xl:flex-row xl:items-center xl:border-0 xl:p-0`}>
          {me ? (
            <>
              {/* The three areas (WP-0065): me, my companies, my property; then the staff desks. */}
              <Group bar label={t(lang, "navGroupMe")}>
                <a {...tab("/profile")}>{t(lang, "navProfile")}</a>
                <a {...tab("/account")} data-testid="account-link">{t(lang, "account")}</a>
              </Group>
              <Group bar label={t(lang, "navGroupCompany")}>
                <a {...tab("/organizations")}>{t(lang, "navOrganizations")}</a>
              </Group>
              <Group bar label={t(lang, "navGroupProperty")}>
                <a {...tab("/assets")} data-testid="assets-link">{t(lang, "navAssets")}</a>
              </Group>
              {(isPlatformAdmin(me) || isValuationOfficer(me)) && (
                <Group bar label={t(lang, "navGroupStaff")}>
                  {isValuationOfficer(me) && <a {...tab("/valuer")} data-testid="valuer-link">{t(lang, "navValuer")}</a>}
                  {isPlatformAdmin(me) && <a {...tab("/admin")} data-testid="admin-link">{t(lang, "navAdmin")}</a>}
                </Group>
              )}
              <div className="flex flex-col border-t border-white/15 pt-2 xl:border-l xl:border-t-0 xl:pl-1 xl:pt-0">
                <NotificationsBell lang={lang} className={bell.className} current={bell["aria-current"]} onUnread={setUnread} />
              </div>
              {/* Leaving is kept apart from going somewhere: its own rule, and a button rather than a tab. */}
              <form method="post" action="/auth/logout"
                className="mt-1 border-t border-white/15 pt-3 xl:ml-2 xl:mt-0 xl:border-l xl:border-t-0 xl:pl-3 xl:pt-0">
                <button type="submit" className={`${ROW} w-full justify-center xl:w-auto ${QUIET_DARK}`}>{t(lang, "signOut")}</button>
              </form>
            </>
          ) : me === null ? (
            // Signed out: the public pages, then the way in (WP-0055).
            <>
              {PUBLIC_PAGES.map(([href, key]) => <a key={href} {...tab(href)}>{t(lang, key)}</a>)}
              <a href={`/auth/login?returnTo=${encodeURIComponent(pathname)}&lang=${lang}`}
                className={`${ROW} mt-1 justify-center border border-[var(--pt-brand)] font-semibold text-[var(--pt-brand)] xl:ml-2 xl:mt-0`}>
                {t(lang, "signIn")}
              </a>
            </>
          ) : null}
        </div>

        <LanguageSwitch lang={lang} setLang={setLang} bar={bar} />
      </nav>
    </header>
  );
}

/** A labelled section of the menu: the label shows in the phone menu and is read out on desktop. */
function Group({ label, children, bar }: { label: string; children: ReactNode; bar?: boolean }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id}
      className={`flex flex-col gap-1 ${bar ? "border-white/15" : "border-[var(--pt-line)]"} pb-1 [&:not(:first-child)]:border-t [&:not(:first-child)]:pt-2 xl:flex-row xl:pb-0 xl:[&:not(:first-child)]:border-l xl:[&:not(:first-child)]:border-t-0 xl:[&:not(:first-child)]:pl-1 xl:[&:not(:first-child)]:pt-0`}>
      <span id={id} className={`px-3 text-xs xl:sr-only ${bar ? "text-white/70" : "text-[var(--pt-muted)]"}`}>{label}</span>
      {children}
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
