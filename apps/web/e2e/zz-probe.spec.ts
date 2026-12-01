// TEMPORARY CI probe for WP-0104, round 3 — remove before merge. Logs only; never fails on timings.
// Round 2 (run 46573240464): long tasks after /bff/me total only ~200-300 ms even in 5.5 s runs, and in one slow run
// the account link was already in the DOM at 648 ms while Playwright needed 5.5 s to see it. So the page stops
// producing frames, not running script. Suspect: the home hero's canvas raster (blur(28px) filter, software GL on CI).
// Arms: R as CI runs (reduced motion); C same, 2D canvases CPU-backed (willReadFrequently); X same, hero collapsed.
// Local runs: the frame gap starts right after a hero redraw, with no script running and no slow request.
// Each run records the longest gap between animation frames, and every /bff/me request.
import { expect, test } from "@playwright/test";

const PASSWORD = process.env.PROPTECH_DEV_USER_PASSWORD;
const N = Number(process.env.PROBE_N ?? 20);
const ARMS: [string, string | null][] = [["R_reduce", null], ["C_cpu_canvas", "cpu"], ["X_no_hero", "hero"]];

const RECORDER = `if (location.origin === "http://localhost:3000") {
  window.__link = null; window.__gaps = [];
  let last = performance.now();
  const beat = (t) => { if (t - last > 100) window.__gaps.push([Math.round(last), Math.round(t - last)]); last = t; requestAnimationFrame(beat); };
  requestAnimationFrame(beat);
  window.__cw = [];
  const wd = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, "width");
  Object.defineProperty(HTMLCanvasElement.prototype, "width", { get: wd.get, set(v) { if (this.isConnected) window.__cw.push(Math.round(performance.now()) + ":" + v + "x" + Math.round(this.parentElement.getBoundingClientRect().height)); wd.set.call(this, v); }, configurable: true });
  document.fonts.addEventListener("loadingdone", () => window.__cw.push(Math.round(performance.now()) + ":fonts"));
  window.__loaf = [];
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.duration > 300) window.__loaf.push([Math.round(e.startTime), Math.round(e.duration), Math.round(e.renderStart - e.startTime), Math.round(e.styleAndLayoutStart - e.startTime), Math.round(e.blockingDuration), e.scripts.map((s) => s.invoker + "=" + Math.round(s.duration)).join(";")]); }).observe({ type: "long-animation-frame", buffered: true }); } catch {}
  new MutationObserver((_, o) => { if (document.querySelector('[data-testid="account-link"]')) { window.__link = Math.round(performance.now()); o.disconnect(); } })
    .observe(document, { childList: true, subtree: true });
}`;
const NO_BLUR = `if (location.origin === "http://localhost:3000") {
  const d = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, "filter");
  Object.defineProperty(CanvasRenderingContext2D.prototype, "filter", { get: d.get, set(v) { d.set.call(this, String(v).includes("blur") ? "none" : v); }, configurable: true });
}`;
const CPU = `if (location.origin === "http://localhost:3000") {
  const g = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, o) { return t === "2d" ? g.call(this, t, { ...(o || {}), willReadFrequently: true }) : g.call(this, t, o); };
}`;
const NO_HERO =`if (location.origin === "http://localhost:3000") document.addEventListener("DOMContentLoaded", () => {
  const s = document.createElement("style"); s.textContent = "*:has(> canvas.-z-10){width:0!important;height:0!important;overflow:hidden!important}"; document.head.append(s);
});`;

test.skip(!PASSWORD, "probe needs the IdP");
for (const [arm, patch] of ARMS) {
  test.describe(arm, () => {
    for (let i = 0; i < N; i++) {
      test(`${arm} ${i}`, async ({ page }) => {
        test.skip(test.info().project.name !== "desktop", "desktop only");
        await page.addInitScript(RECORDER);
        if (patch === "blur") await page.addInitScript(NO_BLUR);
        if (patch === "hero") await page.addInitScript(NO_HERO);
        if (patch === "cpu") await page.addInitScript(CPU);
        await page.goto("/auth/login?returnTo=https://evil.example/steal");
        await page.locator("#username").fill("noy.test");
        await page.locator("#password").fill(PASSWORD!);
        await page.locator("#kc-login").click();
        await page.waitForURL("http://localhost:3000/");
        const tHome = Date.now();
        await expect(page.getByTestId("account-link")).toBeVisible({ timeout: 30_000 });
        const home = Date.now() - tHome;
        const r = await page.evaluate(() => {
          const w = window as unknown as { __link: number | null; __gaps: [number, number][]; __loaf: unknown[]; __cw: string[] };
          const me = (performance.getEntriesByType("resource") as PerformanceResourceTiming[]).filter((x) => x.name.endsWith("/bff/me"))
            .map((e) => `${Math.round(e.startTime)}/${Math.round(e.requestStart)}/${Math.round(e.responseEnd)}`);
          const gaps = [...w.__gaps].sort((a, b) => b[1] - a[1]).slice(0, 3);
          const slow = (performance.getEntriesByType("resource") as PerformanceResourceTiming[]).filter((e) => e.responseEnd > 1000)
            .map((e) => `${e.name.split("/").pop()!.slice(0, 40)}@${Math.round(e.startTime)}/${Math.round(e.requestStart)}/${Math.round(e.responseEnd)}`);
          w.__cw.push("RES " + slow.join(" "));
          return { link: w.__link, me, gaps, loaf: w.__loaf, cw: w.__cw };
        });
        console.log(`PROBE ${arm} ${i} home=${home} link=${r.link} me=${r.me.join(",")} gaps=${JSON.stringify(r.gaps)} loaf=${JSON.stringify(r.loaf)} canvas=${r.cw.join(",")}`);
      });
    }
  });
}
