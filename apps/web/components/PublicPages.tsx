"use client";

import type { MessageKey } from "@proptech/i18n";
import { useState, type ReactNode } from "react";

import { MapBackdrop } from "./MapBackdrop";
import { delay, PageHero, PRIMARY, SECTION, SiteFooter, useM, useReveal, Wordmark } from "./Site";
import { useMe } from "./useMe";

/**
 * Public pages of BizProp+ (WP-0055): about, services, projects and a contact preview. Copy states only
 * what PRODUCT.md says is built; the projects are labelled examples and the contact form says it sends
 * nothing, because no public contact channel has been decided yet.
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

function Shell({ children }: { children: ReactNode }) {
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
  org: <><path d="M4 21V7l8-4 8 4v14" /><path d="M9 21v-5h6v5M9 10h.01M15 10h.01" /></>,
};

export function ServicesPage() {
  const { m } = useM();
  const items = [["register", "svcRegisterTitle", "svcRegister"], ["ocr", "svcOcrTitle", "svcOcr"], ["map", "svcMapTitle", "svcMap"],
    ["docs", "svcDocsTitle", "svcDocs"], ["value", "svcValueTitle", "svcValue"], ["org", "svcOrgTitle", "svcOrg"]] as const;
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
            </li>
          ))}
        </ul>
      </section>
      <section className="border-t border-[var(--pt-line)] py-16 md:py-20" aria-labelledby="svc-coming">
        <div className={`${SECTION} flex flex-col gap-8`}>
          <h2 id="svc-coming" data-reveal className="text-3xl font-bold tracking-tight">{m("landComingTitle")}</h2>
          <ul className="grid gap-x-8 gap-y-8 sm:grid-cols-3">
            {([["Marketplace", "landComingMarket", null], ["Development", "landComingDev", "/projects"], ["Intelligence", "landComingIntel", null]] as const).map(([name, body, href], i) => (
              <li key={name} data-reveal style={delay(i)} className="flex flex-col gap-2">
                <p className="flex flex-wrap items-center gap-2 text-lg">
                  <Wordmark suffix={name} />
                  <span className="rounded-full bg-[var(--pt-bg)] px-2 py-0.5 text-xs font-medium text-[var(--pt-muted)]">{m("landComingBadge")}</span>
                </p>
                <p className="text-[var(--pt-muted)]">{m(body)}</p>
                {href && <a href={href} className="font-semibold text-[var(--pt-brand)] underline-offset-4 hover:underline">{m("navProjects")}</a>}
              </li>
            ))}
          </ul>
        </div>
      </section>
      <Close m={m} />
    </Shell>
  );
}

type PlotState = "free" | "reserved" | "sold";
/** An example site plan: plots in rows either side of a road; states from fixed maths, so it never flickers. */
function SitePlan({ rows, cols, seed, sold, reserved, label }: { rows: number; cols: number; seed: number; sold: number; reserved: number; label: string }) {
  const W = 320, H = 180, road = 18, gap = 3;
  const pw = (W - 24 - gap * (cols - 1)) / cols, ph = (H - 24 - road - gap * (rows - 2)) / rows;
  const state = (i: number): PlotState => { const v = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453 % 1; const f = Math.abs(v); return f < sold ? "sold" : f < sold + reserved ? "reserved" : "free"; };
  const fill: Record<PlotState, string> = { free: "var(--pt-surface)", reserved: "var(--pt-accent)", sold: "var(--pt-brand)" };
  const plots = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c, y = 12 + r * (ph + gap) + (r >= rows / 2 ? road : 0);
    plots.push(<rect key={i} x={12 + c * (pw + gap)} y={y} width={pw} height={ph} rx="2" fill={fill[state(i)]} fillOpacity={state(i) === "free" ? 1 : 0.85}
      stroke="var(--pt-control)" strokeWidth="0.8" />);
  }
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${W} ${H}`} className="h-auto w-full rounded-md bg-[var(--pt-bg)]">
      <rect x="0" y={12 + (rows / 2) * (ph + gap) - gap / 2} width={W} height={road - gap} fill="var(--pt-line)" />
      {plots}
    </svg>
  );
}

export function ProjectsPage() {
  const { m } = useM();
  const projects = [
    // Plot states follow the stage: nothing sold while planning, most sold once completed.
    { name: "projAName", status: "projStatus_building", rows: 4, cols: 12, seed: 3, sold: 0.35, reserved: 0.2 },
    { name: "projBName", status: "projStatus_planning", rows: 4, cols: 9, seed: 7, sold: 0, reserved: 0.15 },
    { name: "projCName", status: "projStatus_done", rows: 2, cols: 12, seed: 11, sold: 0.8, reserved: 0.1 },
  ] as const;
  return (
    <Shell>
      <PageHero title={m("projectsTitle")} lead={m("projectsLead")} note={m("projectsPreview")} />
      <section className={`${SECTION} flex flex-col gap-8 py-16 md:py-20`} aria-label={m("projectsTitle")}>
        <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {projects.map((p, i) => (
            <li key={p.name} data-reveal style={delay(i)} className="pt-lift flex flex-col gap-4 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-5">
              <SitePlan rows={p.rows} cols={p.cols} seed={p.seed} sold={p.sold} reserved={p.reserved} label={`${m(p.name)} · ${m("projExample")}`} />
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-[var(--pt-control)] px-2 py-0.5 text-xs font-medium text-[var(--pt-muted)]">{m("projExample")}</span>
                <span className="rounded-full bg-[var(--pt-brand-tint)] px-2 py-0.5 text-xs font-medium text-[var(--pt-brand)]">{m(p.status)}</span>
              </div>
              <h2 className="text-xl font-semibold">{m(p.name)}</h2>
              <p className="text-sm text-[var(--pt-muted)]"><span className="tabular-nums">{p.rows * p.cols}</span> {m("projPlots")} · {m("projEachPlot")}</p>
            </li>
          ))}
        </ul>
        <ul data-reveal className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-[var(--pt-muted)]" aria-label={m("projectsTitle")}>
          {([["free", "projFree"], ["reserved", "projReserved"], ["sold", "projSold"]] as const).map(([st, key]) => (
            <li key={st} className="flex items-center gap-2">
              <span aria-hidden="true" className="h-3 w-4 rounded-sm border border-[var(--pt-control)]"
                style={{ background: st === "free" ? "var(--pt-surface)" : st === "reserved" ? "var(--pt-accent)" : "var(--pt-brand)" }} />
              {m(key)}
            </li>
          ))}
        </ul>
      </section>
      <section className="border-t border-[var(--pt-line)] bg-[var(--pt-surface)] py-14">
        <div data-reveal className={`${SECTION} flex flex-col items-start gap-4 md:flex-row md:items-center md:justify-between`}>
          <p className="max-w-xl text-xl font-semibold">{m("projInterest")}</p>
          <a href="/contact" className={PRIMARY}>{m("navContact")}</a>
        </div>
      </section>
    </Shell>
  );
}

export function ContactPage() {
  const { m } = useM();
  const registerHref = useRegisterHref();
  const [sent, setSent] = useState(false);
  const input = "w-full rounded-md border border-[var(--pt-control)] bg-[var(--pt-surface)] px-3 py-2";
  const field = (id: string, label: MessageKey, el: ReactNode) => (
    <div className="flex flex-col gap-1"><label htmlFor={id} className="text-sm font-medium">{m(label)}</label>{el}</div>
  );
  return (
    <Shell>
      <PageHero title={m("contactTitle")} lead={m("contactLead")} note={m("contactPreview")} backdrop="dots" />
      <section className={`${SECTION} grid gap-10 py-14 md:grid-cols-12 md:py-20`}>
        <form data-testid="contact-form" className="flex flex-col gap-4 md:col-span-7" onSubmit={(e) => { e.preventDefault(); setSent(true); }}>
          <div className="grid gap-4 sm:grid-cols-2">
            {field("c-name", "contactName", <input id="c-name" name="name" required autoComplete="name" className={input} />)}
            {field("c-reach", "contactReach", <input id="c-reach" name="reach" required autoComplete="email" className={input} />)}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {field("c-org", "contactOrg", <input id="c-org" name="org" autoComplete="organization" className={input} />)}
            {field("c-topic", "contactTopic", (
              <select id="c-topic" name="topic" className={input} defaultValue="owner">
                {(["owner", "company", "valuer", "bank", "developer", "other"] as const).map((v) => <option key={v} value={v}>{m(`contactTopic_${v}`)}</option>)}
              </select>
            ))}
          </div>
          {field("c-msg", "contactMessage", <textarea id="c-msg" name="message" required rows={6} className={input} />)}
          <div className="flex flex-wrap items-center gap-4">
            <button type="submit" className={PRIMARY}>{m("contactSend")}</button>
            {sent && <p role="status" data-testid="contact-not-sent" className="land-settle rounded-md bg-[var(--pt-warn-bg)] px-3 py-2 text-sm">{m("contactNotSent")}</p>}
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
