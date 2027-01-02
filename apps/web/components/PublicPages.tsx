"use client";

import type { MessageKey } from "@proptech/i18n";
import { useEffect, useState, type ReactNode } from "react";

import { CONTACT_DEED_KEY, CONTACT_POST_KEY, takeOnce } from "./handoff";
import { MapBackdrop } from "./MapBackdrop";
import { delay, PageHero, PRIMARY, SECTION, SiteFooter, useM, useReveal, Wordmark } from "./Site";
import { useMe } from "./useMe";

/**
 * Public pages of BizProp+ (WP-0055): about, services and contact. Copy states only what PRODUCT.md says is built.
 */

function useRegisterHref() {
  const { lang } = useM();
  const { me } = useMe();
  return me ? "/assets/new" : `/auth/login?returnTo=${encodeURIComponent("/assets/new")}&lang=${lang}`;
}

function Check() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="mt-1 h-4 w-4 shrink-0 text-[var(--pt-green)]">
      <circle cx="8" cy="8" r="7" fill="currentColor" opacity="0.14" />
      <path d="M4.6 8.3l2.2 2.2 4.6-4.9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  useReveal();
  return <main className="flex flex-col">{children}<SiteFooter /></main>;
}

/** Closing band shared by the pages: the one product action and a way to talk. */
function Close({ m }: { m: (k: MessageKey) => string }) {
  const registerHref = useRegisterHref();
  return (
    <section className="relative isolate border-t border-[var(--pt-line)] bg-[var(--pt-surface)]">
      <MapBackdrop variant="dots" />
      <div data-reveal className={`${SECTION} flex flex-col items-start gap-5 py-14 md:flex-row md:items-center md:justify-between md:py-16`}>
        <h2 className="max-w-xl text-2xl font-bold tracking-tight sm:text-3xl">{m("landCloseTitle")}</h2>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <a href={registerHref} className={PRIMARY}>{m("registerAsset")}</a>
          <a href="/contact" className="font-semibold text-[var(--pt-brand)] underline-offset-4 hover:underline">{m("navContact")}</a>
        </div>
      </div>
    </section>
  );
}

export function AboutPage() {
  const { m } = useM();
  return (
    <Shell>
      <PageHero title={m("aboutTitle")} lead={m("aboutLead")} />

      <section className={`${SECTION} grid gap-6 py-16 md:grid-cols-12 md:py-20`} aria-labelledby="why-title">
        <h2 id="why-title" data-reveal className="text-3xl font-bold tracking-tight md:col-span-4">{m("aboutWhyTitle")}</h2>
        <p data-reveal style={delay(1)} className="text-lg leading-relaxed md:col-span-8">{m("aboutWhyBody")}</p>
      </section>

      <section className="border-y border-[var(--pt-line)] bg-[var(--pt-surface)] py-16 md:py-20" aria-labelledby="do-title">
        <div className={`${SECTION} grid gap-10 md:grid-cols-12`}>
          <h2 id="do-title" data-reveal className="text-3xl font-bold tracking-tight md:col-span-4">{m("aboutDoTitle")}</h2>
          <ol className="grid gap-x-10 gap-y-8 sm:grid-cols-2 md:col-span-8">
            {(["aboutDo1", "aboutDo2", "aboutDo3", "aboutDo4"] as const).map((k, i) => (
              <li key={k} data-reveal style={delay(i)} className="flex flex-col gap-2 border-t-2 border-[var(--pt-brand)] pt-4">
                <span className="text-sm font-bold tabular-nums text-[var(--pt-green-ink)]">0{i + 1}</span>
                <p className="text-lg">{m(k)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="relative isolate bg-[var(--pt-brand)] py-16 text-[var(--pt-brand-ink)] md:py-20" aria-labelledby="not-title">
        <MapBackdrop variant="contours-light" />
        <div data-reveal className={`${SECTION} grid gap-6 md:grid-cols-12`}>
          <h2 id="not-title" className="text-3xl font-bold tracking-tight md:col-span-4">{m("aboutNotTitle")}</h2>
          <p className="text-lg leading-relaxed md:col-span-8">{m("aboutNotBody")}</p>
        </div>
      </section>

      <section className={`${SECTION} flex flex-col gap-10 py-16 md:py-20`} aria-labelledby="values-title">
        <h2 id="values-title" data-reveal className="text-3xl font-bold tracking-tight">{m("aboutValuesTitle")}</h2>
        <div className="grid gap-6 md:grid-cols-3">
          {([["aboutValue1Title", "aboutValue1"], ["aboutValue2Title", "aboutValue2"], ["aboutValue3Title", "aboutValue3"]] as const).map(([title, body], i) => (
            <div key={title} data-reveal style={delay(i)} className="flex flex-col gap-2 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-6">
              <h3 className="text-lg font-semibold">{m(title)}</h3>
              <p className="text-[var(--pt-muted)]">{m(body)}</p>
            </div>
          ))}
        </div>
        <p data-reveal className="text-sm text-[var(--pt-muted)]"><Wordmark /> · {m("landFormerly")}</p>
      </section>

      <Close m={m} />
    </Shell>
  );
}

/** Line icons for the services, drawn on one 24-unit grid at one stroke weight. */
const ICON: Record<string, ReactNode> = {
  register: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h6M9 16h3" /></>,
  ocr: <><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" /><path d="M8 10h8M8 14h5" /></>,
  map: <><path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10z" /><circle cx="12" cy="11" r="2.2" /></>,
  docs: <><path d="M12 3l7 3v5c0 4.4-3 8.2-7 10-4-1.8-7-5.6-7-10V6z" /><path d="M9 12l2 2 4-4" /></>,
  value: <><path d="M4 20h16" /><path d="M7 16v-4M12 16V8M17 16v-7" /></>,
  post: <><path d="M4 10v4h3l7 4V6l-7 4z" /><path d="M17.5 9.5a3.5 3.5 0 0 1 0 5" /></>,
  plots: <><rect x="4" y="4" width="16" height="16" rx="1.5" /><path d="M4 10h16M4 14h16M9.3 4v6M14.7 4v6M9.3 14v6M14.7 14v6" /></>,
  org: <><path d="M4 21V7l8-4 8 4v14" /><path d="M9 21v-5h6v5M9 10h.01M15 10h.01" /></>,
};

export function ServicesPage() {
  const { m } = useM();
  const items = [["register", "svcRegisterTitle", "svcRegister"], ["ocr", "svcOcrTitle", "svcOcr"], ["map", "svcMapTitle", "svcMap"],
    ["docs", "svcDocsTitle", "svcDocs"], ["value", "svcValueTitle", "svcValue"], ["org", "svcOrgTitle", "svcOrg"],
    ["post", "svcPostsTitle", "svcPosts"], ["plots", "svcPlotsTitle", "svcPlots"]] as const;
  return (
    <Shell>
      <PageHero title={m("servicesTitle")} lead={m("servicesLead")} backdrop="grid" />
      <section className={`${SECTION} py-16 md:py-20`} aria-label={m("servicesTitle")}>
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(([icon, title, body], i) => (
            <li key={title} data-reveal style={delay(i)} className="pt-lift flex flex-col gap-3 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-6">
              <span className="grid h-11 w-11 place-items-center rounded-md bg-[var(--pt-brand-tint)] text-[var(--pt-brand)]">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{ICON[icon]}</svg>
              </span>
              <h2 className="text-lg font-semibold">{m(title)}</h2>
              <p className="text-[var(--pt-muted)]">{m(body)}</p>
              {icon === "post" && <a href="/posts" className="font-semibold text-[var(--pt-brand)] underline-offset-4 hover:underline">{m("postAll")}</a>}
            </li>
          ))}
        </ul>
      </section>
      <section className="border-t border-[var(--pt-line)] py-16 md:py-20" aria-labelledby="svc-coming">
        <div className={`${SECTION} flex flex-col gap-8`}>
          <h2 id="svc-coming" data-reveal className="text-3xl font-bold tracking-tight">{m("landComingTitle")}</h2>
          <ul className="grid gap-x-8 gap-y-8 sm:grid-cols-2">
            {([["Marketplace", "landComingMarket"], ["Intelligence", "landComingIntel"]] as const).map(([name, body], i) => (
              <li key={name} data-reveal style={delay(i)} className="flex flex-col gap-2">
                <p className="flex flex-wrap items-center gap-2 text-lg">
                  <Wordmark suffix={name} />
                  <span className="rounded-full bg-[var(--pt-bg)] px-2 py-0.5 text-xs font-medium text-[var(--pt-muted)]">{m("landComingBadge")}</span>
                </p>
                <p className="text-[var(--pt-muted)]">{m(body)}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <Close m={m} />
    </Shell>
  );
}

export function ContactPage() {
  const { lang, m } = useM();
  const registerHref = useRegisterHref();
  const [state, setState] = useState<"idle" | "sending" | "sent" | "busy" | "failed">("idle");
  // WP-0126: arriving from "this deed is already registered", the message starts with that deed number.
  // WP-0159: arriving from "Report this post", it starts with that post.
  const [handed, setHanded] = useState<[MessageKey, string] | null>(null);
  useEffect(() => {
    const deed = takeOnce(CONTACT_DEED_KEY), post = takeOnce(CONTACT_POST_KEY);
    setHanded(deed ? ["contactDeedPrefill", deed.slice(0, 60)] : post ? ["contactPostPrefill", post.slice(0, 200)] : null);
  }, []);
  const input = "w-full rounded-md border border-[var(--pt-control)] bg-[var(--pt-surface)] px-3 py-2";
  const field = (id: string, label: MessageKey, el: ReactNode, hint?: MessageKey) => (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">{m(label)}</label>{el}
      {hint && <p className="text-xs text-[var(--pt-muted)]">{m(hint)}</p>}
    </div>
  );

  // WP-0056: the enquiry goes to PropTech's own API (same origin); nothing is sent to a third party.
  const send = async (form: HTMLFormElement) => {
    const f = new FormData(form);
    const value = (k: string) => String(f.get(k) ?? "").trim();
    setState("sending");
    try {
      const r = await fetch("/api/v1/contact", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: value("name"), reach: value("reach"), organisation: value("org") || null, topic: value("topic"),
          message: value("message"), lang, consent: f.get("consent") === "on", website: value("website") }),
      });
      if (r.ok) { form.reset(); setState("sent"); } else setState(r.status === 429 ? "busy" : "failed");
    } catch { setState("failed"); }
  };
  const result = { sent: ["contactSent", "bg-[var(--pt-ok-bg)]"], busy: ["contactTooMany", "bg-[var(--pt-warn-bg)]"],
    failed: ["contactFailed", "bg-[var(--pt-warn-bg)]"] } as const;

  return (
    <Shell>
      <PageHero title={m("contactTitle")} lead={m("contactLead")} backdrop="dots" />
      <section className={`${SECTION} grid gap-10 py-14 md:grid-cols-12 md:py-20`}>
        <form data-testid="contact-form" className="flex flex-col gap-4 md:col-span-7" onSubmit={(e) => { e.preventDefault(); void send(e.currentTarget); }}>
          <div className="grid gap-4 sm:grid-cols-2">
            {field("c-name", "contactName", <input id="c-name" name="name" required maxLength={120} autoComplete="name" className={input} />)}
            {field("c-reach", "contactReach", <input id="c-reach" name="reach" required minLength={3} maxLength={160} autoComplete="email" className={input} />)}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {field("c-org", "contactOrg", <input id="c-org" name="org" maxLength={160} autoComplete="organization" className={input} />)}
            {field("c-topic", "contactTopic", (
              <select id="c-topic" name="topic" className={input} defaultValue="owner">
                {(["owner", "company", "valuer", "bank", "developer", "other"] as const).map((v) => <option key={v} value={v}>{m(`contactTopic_${v}`)}</option>)}
              </select>
            ))}
          </div>
          {field("c-msg", "contactMessage", <textarea id="c-msg" key={handed?.[1]} name="message" required minLength={10} maxLength={3000} rows={6} className={input}
            defaultValue={handed ? `${m(handed[0])} ${handed[1]}` : undefined} />, "contactMessageHint")}
          {/* Spam trap: hidden from people and screen readers; bots that fill it are answered but nothing is kept. */}
          <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
            <label htmlFor="c-website">Website</label>
            <input id="c-website" name="website" tabIndex={-1} autoComplete="off" />
          </div>
          <section aria-labelledby="c-privacy" className="flex flex-col gap-2 rounded-md border border-[var(--pt-line)] bg-[var(--pt-surface)] p-4 text-sm">
            <h2 id="c-privacy" className="font-semibold">{m("contactPrivacyTitle")}</h2>
            <p className="text-[var(--pt-muted)]">{m("contactPrivacy")}</p>
            <label className="flex items-start gap-2">
              <input type="checkbox" name="consent" required className="mt-1 h-4 w-4 shrink-0 accent-[var(--pt-brand)]" />
              <span>{m("contactConsent")}</span>
            </label>
          </section>
          <div className="flex flex-wrap items-center gap-4">
            <button type="submit" className={PRIMARY} disabled={state === "sending"}>{m(state === "sending" ? "contactSending" : "contactSend")}</button>
            <p role="status" data-testid="contact-result" className="text-sm">
              {state in result && (() => { const [key, bg] = result[state as keyof typeof result]; return <span className={`land-settle block rounded-md px-3 py-2 ${bg}`}>{m(key)}</span>; })()}
            </p>
          </div>
        </form>
        <aside data-reveal className="flex flex-col gap-4 self-start rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-6 md:col-span-5">
          <h2 className="text-lg font-semibold">{m("contactAsideTitle")}</h2>
          <p className="flex gap-2"><Check />{m("contactAside")}</p>
          <a href={registerHref} className={`${PRIMARY} self-start`}>{m("registerAsset")}</a>
          <a href="/services" className="font-semibold text-[var(--pt-brand)] underline-offset-4 hover:underline">{m("navServices")}</a>
        </aside>
      </section>
    </Shell>
  );
}
