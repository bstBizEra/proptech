"use client";

import { t, type MessageKey } from "@proptech/i18n";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { countStep } from "./funnel";
import { HeroTerrain } from "./HeroTerrain";
import { MapBackdrop } from "./MapBackdrop";
import { delay, SiteFooter, useReveal, Wordmark } from "./Site";
import { useLang } from "./useLang";
import { useMe } from "./useMe";

/**
 * BizProp+ public home (WP-0052). Persuade surface: the first screen proves the hardest promise, a value
 * that shows its reasoning, with an example valuation sheet built from the same labels as the real one.
 * Everything else describes what is built; nothing is claimed that the product does not do.
 */

// Example figures (not a real property): 950,000 LAK/m² × 1,250 m² = 1,187,500,000; +6% road, −4% flood
// = 1,211,250,000; likely range ±5%, rounded to the million.
const SHEET: { label: MessageKey; value: string; why: MessageKey; tone?: "plus" | "minus" }[] = [
  { label: "referencePrice", value: "950,000 LAK", why: "landWhyRef" },
  { label: "eligibleArea", value: "1,250 m²", why: "landWhyArea" },
  { label: "landBaseline", value: "1,187,500,000 LAK", why: "landWhyRef" },
  { label: "landAdjRoad", value: "+6%  +71,250,000", why: "landWhyAdj", tone: "plus" },
  { label: "landAdjFlood", value: "−4%  −47,500,000", why: "landWhyAdj", tone: "minus" },
];

function Check() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-[var(--pt-green)]">
      <circle cx="8" cy="8" r="7" fill="currentColor" opacity="0.14" />
      <path d="M4.6 8.3l2.2 2.2 4.6-4.9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ValuationSheet({ m }: { m: (k: MessageKey) => string }) {
  const [why, setWhy] = useState<MessageKey | null>(null);
  const row = (key: string, i: number, label: ReactNode, value: ReactNode, explain: MessageKey, cls = "", stack = false) => (
    <div key={key} tabIndex={0} aria-describedby="sheet-why"
      onMouseEnter={() => setWhy(explain)} onMouseLeave={() => setWhy(null)} onFocus={() => setWhy(explain)} onBlur={() => setWhy(null)}
      className={`land-settle flex ${stack ? "flex-col sm:flex-row sm:items-baseline sm:justify-between" : "items-baseline justify-between"} gap-x-4 rounded-md px-2 py-1.5 outline-offset-0 hover:bg-[var(--pt-brand-tint)] ${why === explain ? "bg-[var(--pt-brand-tint)]" : ""} ${cls}`}
      style={{ animationDelay: `${120 + i * 55}ms` }}>
      <span className="text-sm text-[var(--pt-muted)]">{label}</span>
      <span className="text-sm font-medium tabular-nums">{value}</span>
    </div>
  );
  return (
    <figure className="flex flex-col gap-3" aria-labelledby="sheet-title">
      <div className="rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p id="sheet-title" className="text-sm font-semibold">{m("landSheetTitle")}</p>
          <p className="text-xs text-[var(--pt-muted)]">{m("landSheetAsset")}</p>
        </div>

        <div className="land-settle mt-5" style={{ animationDelay: "40ms" }}>
          <p className="text-sm text-[var(--pt-muted)]">{m("indicativeValue")}</p>
          <p data-numeric className="text-3xl font-bold tracking-tight sm:text-4xl">
            1,211,250,000 <span className="text-lg font-semibold text-[var(--pt-muted)]">LAK</span>
          </p>
        </div>
        <div className="mt-1">
          {row("range", 0, m("valueRange"), "1,151,000,000 – 1,272,000,000", "landWhyRange", "-mx-2", true)}
        </div>

        <div className="mt-4 border-t border-[var(--pt-line)] pt-3 -mx-2">
          {SHEET.slice(0, 3).map((r, i) => row(r.label, i + 1, m(r.label), r.value, r.why))}
          {/* The invented figures carry their label right beside them. */}
          <p className="mt-2 flex items-center justify-between px-2 pb-1 text-xs font-semibold text-[var(--pt-muted)]">
            {m("adjustmentsTitle")}
            <span className="rounded-full border border-[var(--pt-control)] px-2 py-0.5 font-medium">{m("landExample")}</span>
          </p>
          {SHEET.slice(3).map((r, i) => row(r.label, i + 4, m(r.label), r.value, r.why))}
        </div>

        <div className="mt-3 flex flex-col gap-1 border-t border-[var(--pt-line)] pt-3 -mx-2">
          {row("confidence", 6, m("confidenceLabel"), m("conf_MEDIUM"), "landWhyRange")}
          {row("repro", 7, <span className="flex items-center gap-2"><Check />{m("reproducibleOk")}</span>, "", "landWhyRepro")}
          {row("review", 8, <span className="flex items-center gap-2"><Check />{m("landSheetReviewed")}</span>, "", "landWhyReview")}
        </div>
      </div>
      <figcaption className="flex flex-col gap-1 px-1">
        <p id="sheet-why" aria-live="polite" className="min-h-[3.2em] text-sm text-[var(--pt-ink)]">{why ? m(why) : <span className="text-[var(--pt-muted)]">{m("landWhyHint")}</span>}</p>
        <p className="text-xs text-[var(--pt-muted)]">{m("landSheetNote")}</p>
      </figcaption>
    </figure>
  );
}

const STEPS = ["landStep1Title", "landStep2Title", "landStep3Title", "landStep4Title"] as const;

/**
 * The four steps as one journey (WP-0055): a bar that stays in view while the steps scroll past, links to
 * each step, marks the one being read and fills its line with reading progress. Scroll work is batched to
 * one frame and writes a transform, never layout.
 */
function Journey({ m }: { m: (k: MessageKey) => string }) {
  const [current, setCurrent] = useState(-1);
  const fill = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const els = STEPS.map((_, i) => document.getElementById(`step-${i + 1}`)).filter((e): e is HTMLElement => !!e);
    if (els.length < 2) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const mid = innerHeight * 0.45, tops = els.map((e) => e.getBoundingClientRect().top);
      setCurrent(tops.reduce((idx, top, i) => (top < mid ? i : idx), -1));
      const progress = Math.min(1, Math.max(0, (mid - tops[0]!) / (tops[tops.length - 1]! - tops[0]!)));
      if (fill.current) fill.current.style.transform = `scaleX(${progress})`;
    };
    const queue = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    addEventListener("scroll", queue, { passive: true });
    addEventListener("resize", queue);
    return () => { removeEventListener("scroll", queue); removeEventListener("resize", queue); cancelAnimationFrame(raf); };
  }, []);
  return (
    <nav aria-label={m("howJourney")} className="sticky top-0 z-10 -mx-4 border-b border-[var(--pt-line)] bg-[var(--pt-surface)] px-4 py-3">
      <ol className="relative grid grid-cols-4 gap-2">
        <span aria-hidden="true" className="absolute inset-x-[12.5%] top-[15px] h-0.5 rounded-full bg-[var(--pt-line)]" />
        <span aria-hidden="true" ref={fill} className="absolute inset-x-[12.5%] top-[15px] h-0.5 origin-left rounded-full bg-[var(--pt-green)] transition-transform duration-150 ease-linear"
          style={{ transform: "scaleX(0)" }} />
        {STEPS.map((key, i) => (
          <li key={key} className="relative flex justify-center">
            <a href={`#step-${i + 1}`} aria-current={i === current ? "step" : undefined} className="flex flex-col items-center gap-1.5 rounded-md px-1 text-center">
              <span className={`grid h-8 w-8 place-items-center rounded-full border-2 text-sm font-bold tabular-nums transition-[background-color,border-color,color] duration-200 ${
                i <= current ? "border-[var(--pt-brand)] bg-[var(--pt-brand)] text-[var(--pt-brand-ink)]" : "border-[var(--pt-control)] bg-[var(--pt-surface)] text-[var(--pt-muted)]"}`}>
                {i + 1}
              </span>
              <span className={`hidden max-w-[14rem] text-xs font-medium leading-normal sm:block ${i === current ? "text-[var(--pt-ink)]" : "text-[var(--pt-muted)]"}`}>{m(key)}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** A real app screen, focal-cropped at 2x; never shown wider than its CSS size, so its text stays sharp. */
function Shot({ src, alt, w, h }: { src: string; alt: string; w: number; h: number }) {
  return (
    <img src={src} alt={alt} width={w} height={h} loading="lazy" decoding="async" style={{ maxWidth: w }}
      className="mx-auto h-auto w-full rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)]" />
  );
}

export function Landing() {
  const [lang] = useLang();
  const m = (k: MessageKey) => t(lang, k);
  const { me } = useMe();
  // WP-0127: everyone starts at the guide, which sends each person to their first unfinished step.
  const registerHref = "/start";
  const primary = "inline-flex items-center justify-center rounded-md bg-[var(--pt-brand)] px-5 py-3 font-semibold text-[var(--pt-brand-ink)]";
  const section = "mx-auto w-full max-w-6xl px-4";
  useReveal();
  useEffect(() => countStep("LANDING_VIEW"), []);
  // A signed-out click starts registration (SI-1's denominator); a signed-in one only adds a property.
  const started = () => { if (!me) countStep("REGISTER_START"); };

  return (
    <main className="flex flex-col">
      {/* Hero: the claim and its proof side by side */}
      <div className="relative isolate overflow-hidden">
      <HeroTerrain />
      <section className={`${section} grid items-center gap-10 py-12 md:grid-cols-12 md:gap-8 md:py-20`} aria-labelledby="land-title">
        <div data-hero-text className="flex flex-col gap-6 md:col-span-6 md:pr-6">
          <h1 id="land-title" className="text-4xl font-bold leading-normal tracking-tight sm:text-5xl">
            {m("landHeroTitle")}
          </h1>
          <p className="max-w-[34rem] text-lg text-[var(--pt-muted)]">{m("landHeroLead")}</p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <a href={registerHref} data-testid="land-register" className={primary} onClick={started}>{m("registerAsset")}</a>
            <a href="#how" className="font-semibold text-[var(--pt-brand)] underline-offset-4 hover:underline">{m("landCtaHow")}</a>
          </div>
        </div>
        <div data-hero-card className="md:col-span-6">
          <ValuationSheet m={m} />
        </div>
      </section>
      </div>

      {/* How it works: the four steps of a record, two shown in the real app */}
      <section id="how" className="relative isolate scroll-mt-6 border-t border-[var(--pt-line)] bg-[var(--pt-surface)] py-16 md:py-24" aria-labelledby="how-title">
        <MapBackdrop variant="grid" />
        <div className={`${section} flex flex-col gap-14`}>
          <h2 id="how-title" className="max-w-2xl text-3xl font-bold tracking-tight">{m("landHowTitle")}</h2>
          <Journey m={m} />

          <div id="step-1" data-reveal className="grid scroll-mt-28 items-center gap-8 md:grid-cols-12">
            <div className="flex flex-col gap-3 md:col-span-5">
              <h3 className="text-2xl font-semibold"><span className="tabular-nums text-[var(--pt-green-ink)]">1.</span> {m("landStep1Title")}</h3>
              <p className="text-[var(--pt-muted)]">{m("landStep1Body")}</p>
            </div>
            <div className="md:col-span-7"><Shot src="/landing/screen-deed.png" alt={m("landShotDeedAlt")} w={483} h={485} /></div>
          </div>

          <div id="step-2" data-reveal className="grid scroll-mt-28 items-center gap-8 md:grid-cols-12">
            <div className="md:order-2 flex flex-col gap-3 md:col-span-5">
              <h3 className="text-2xl font-semibold"><span className="tabular-nums text-[var(--pt-green-ink)]">2.</span> {m("landStep2Title")}</h3>
              <p className="text-[var(--pt-muted)]">{m("landStep2Body")}</p>
            </div>
            <div className="md:order-1 md:col-span-7"><Shot src="/landing/screen-location.png" alt={m("landShotLocationAlt")} w={330} h={285} /></div>
          </div>

          <div className="grid gap-10 border-t border-[var(--pt-line)] pt-10 md:grid-cols-2">
            {([["3.", "landStep3Title", "landStep3Body"], ["4.", "landStep4Title", "landStep4Body"]] as const).map(([n, title, body], i) => (
              <div key={n} id={`step-${i + 3}`} data-reveal style={delay(i)} className="flex scroll-mt-28 flex-col gap-3">
                <h3 className="text-2xl font-semibold"><span className="tabular-nums text-[var(--pt-green-ink)]">{n}</span> {m(title)}</h3>
                <p className="text-[var(--pt-muted)]">{m(body)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Checked at every step: the controls that make the record trustworthy */}
      <section className="relative isolate bg-[var(--pt-deep)] py-16 text-[var(--pt-deep-ink)] md:py-20" aria-labelledby="trust-title">
        <MapBackdrop variant="contours-light" />
        <div className={`${section} grid gap-10 md:grid-cols-12`}>
          <h2 id="trust-title" className="text-3xl font-bold tracking-tight md:col-span-4">{m("landTrustTitle")}</h2>
          <ul className="grid gap-x-10 gap-y-6 sm:grid-cols-2 md:col-span-8">
            {(["landTrust1", "landTrust2", "landTrust3", "landTrust4"] as const).map((k, i) => (
              <li key={k} data-reveal style={delay(i)} className="flex gap-3 border-t border-current/25 pt-4 text-lg">
                <span aria-hidden="true" className="mt-2 h-2.5 w-2.5 shrink-0 rounded-[2px] bg-[var(--pt-accent)]" />
                <span>{m(k)}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Who it serves */}
      <div className="relative isolate">
      <MapBackdrop variant="pins" />
      <section className={`${section} flex flex-col gap-10 py-16 md:py-24`} aria-labelledby="who-title">
        <h2 id="who-title" className="max-w-2xl text-3xl font-bold tracking-tight">{m("landWhoTitle")}</h2>
        <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {([["landWhoOwners", "landWhoOwnersBody", false], ["landWhoCompanies", "landWhoCompaniesBody", false],
            ["landWhoValuers", "landWhoValuersBody", false], ["landWhoBanks", "landWhoBanksBody", true]] as const).map(([title, body, soon], i) => (
            <div key={title} data-reveal style={delay(i)} className="flex flex-col gap-2 border-t-2 border-[var(--pt-brand)] pt-4">
              <h3 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
                {m(title)}
                {soon && <span className="rounded-full border border-[var(--pt-control)] px-2 py-0.5 text-xs font-medium text-[var(--pt-muted)]">{m("landInPreparation")}</span>}
              </h3>
              <p className="text-[var(--pt-muted)]">{m(body)}</p>
            </div>
          ))}
        </div>

        <div data-reveal className="grid gap-6 rounded-lg border border-[var(--pt-line)] bg-[var(--pt-surface)] p-6 md:grid-cols-12 md:p-8">
          <h3 className="text-2xl font-bold tracking-tight md:col-span-5">{m("landInvestTitle")}</h3>
          <div className="flex flex-col gap-3 md:col-span-7">
            <p>{m("landInvestBody")}</p>
            <p className="text-sm text-[var(--pt-muted)]">{m("landInvestNote")}</p>
          </div>
        </div>
      </section>
      </div>

      {/* Coming next: the brand's sub-lines, clearly not built yet */}
      <section className="relative isolate border-t border-[var(--pt-line)] bg-[var(--pt-surface)] py-16 md:py-20" aria-labelledby="coming-title">
        <MapBackdrop variant="dots" />
        <MapBackdrop variant="scale" className="hidden md:block" />
        <div className={`${section} flex flex-col gap-8`}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
            <h2 id="coming-title" className="text-3xl font-bold tracking-tight">{m("landComingTitle")}</h2>
            <a href="/projects" className="font-semibold text-[var(--pt-brand)] underline-offset-4 hover:underline">{m("navProjects")}</a>
          </div>
          <ul className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {([["Marketplace", "landComingMarket"], ["Development", "landComingDev"], ["Intelligence", "landComingIntel"],
              [m("landComingJobsTitle"), "landComingJobs"], [m("landComingDirectoryTitle"), "landComingDirectory"],
              [m("landComingVideoTitle"), "landComingVideo"]] as const).map(([name, body], i) => (
              <li key={body} data-reveal style={delay(i)} className="flex flex-col gap-2">
                <p className="flex flex-wrap items-center gap-2 text-lg">
                  {i < 3 ? <Wordmark suffix={name} /> : <span className="font-semibold">{name}</span>}
                  <span className="rounded-full bg-[var(--pt-bg)] px-2 py-0.5 text-xs font-medium text-[var(--pt-muted)]">{m("landComingBadge")}</span>
                </p>
                <p className="text-[var(--pt-muted)]">{m(body)}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Close: the tagline, the city and the one action */}
      <div className="relative isolate">
      <MapBackdrop variant="contours" />
      <section className={`${section} grid items-center gap-8 py-16 md:grid-cols-12 md:py-24`} aria-labelledby="close-title">
        <div data-reveal className="flex flex-col gap-5 md:col-span-6">
          <h2 id="close-title" className="text-3xl font-bold leading-normal tracking-tight sm:text-4xl">{m("landCloseTitle")}</h2>
          <p className="text-lg text-[var(--pt-muted)]">{m("landCloseBody")}</p>
          <a href={registerHref} className={`${primary} self-start`} onClick={started}>{m("registerAsset")}</a>
        </div>
        <div className="md:col-span-6">
          {/* 400x119 brand-board crop: shown at most at its native width (a full band needs a high-resolution original). */}
          <img src="/landing/brand-cityscape.png" alt={m("landCityAlt")} width={400} height={119} loading="lazy" decoding="async"
            style={{ maxWidth: 400 }} className="mx-auto h-auto w-full rounded-lg md:mr-0" />
        </div>
      </section>
      </div>

      <SiteFooter />
    </main>
  );
}
