// TEMPORARY CI probe for WP-0104 — remove before merge. Logs timings only; never fails on them.
// Run 1 (2e8ea12) ruled out the Keycloak background: with and without it the home header shows in ~320 ms, and the
// slow outliers (2-3 s) happen without it too, after /bff/me has already answered. Question now: what holds the main
// thread between the /bff/me response and the account link? Arms: R as CI runs (reduced motion, the home hero draws its
// final frame on mount); P motion allowed (the hero animates); X reduced motion with the hero's host collapsed so
// HeroTerrain measures nothing and never draws.
import { expect, test } from "@playwright/test";

const PASSWORD = process.env.PROPTECH_DEV_USER_PASSWORD;
const N = Number(process.env.PROBE_N ?? 20);
const ARMS: [string, "reduce" | "no-preference", boolean][] = [["R_reduce", "reduce", false], ["P_motion", "no-preference", false], ["X_no_hero", "reduce", true]];

// Records, per document on the web origin: long tasks, and when the account link first appears (performance.now()).
const RECORDER = `if (location.origin === "http://localhost:3000") {
  window.__lt = []; window.__link = null;
  try { sessionStorage.setItem("__docs", String(Number(sessionStorage.getItem("__docs") || 0) + 1)); } catch {}
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: "longtask", buffered: true }); } catch {}
  new MutationObserver((_, o) => { if (document.querySelector('[data-testid="account-link"]')) { window.__link = Math.round(performance.now()); o.disconnect(); } })
    .observe(document, { childList: true, subtree: true });
}`;
const NO_HERO = `if (location.origin === "http://localhost:3000") document.addEventListener("DOMContentLoaded", () => {
  const s = document.createElement("style"); s.textContent = "*:has(> canvas.-z-10){width:0!important;height:0!important;overflow:hidden!important}"; document.head.append(s);
});`;

test.skip(!PASSWORD, "probe needs the IdP");
for (const [arm, motion, noHero] of ARMS) {
  test.describe(arm, () => {
    test.use({ reducedMotion: motion });
    for (let i = 0; i < N; i++) {
      test(`${arm} ${i}`, async ({ page }) => {
        test.skip(test.info().project.name !== "desktop", "desktop only");
        await page.addInitScript(RECORDER);
        if (noHero) await page.addInitScript(NO_HERO);
        await page.goto("/auth/login?returnTo=https://evil.example/steal");
        await page.locator("#username").fill("noy.test");
        await page.locator("#password").fill(PASSWORD!);
        await page.locator("#kc-login").click();
        await page.waitForURL("http://localhost:3000/");
        const tHome = Date.now();
        const urlAt = page.url();
        await expect(page.getByTestId("account-link")).toBeVisible({ timeout: 30_000 });
        const home = Date.now() - tHome;
        const r = await page.evaluate(() => {
          const w = window as unknown as { __lt: [number, number][]; __link: number | null };
          const e = performance.getEntriesByType("resource").find((x) => x.name.endsWith("/bff/me")) as PerformanceResourceTiming | undefined;
          const meEnd = e ? Math.round(e.responseEnd) : -1;
          const link = w.__link ?? -1;
          const gap = w.__lt.filter(([s, d]) => s + d > meEnd && s < link);
          return { docs: sessionStorage.getItem("__docs"), origin: Math.round(performance.timeOrigin), nav: (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type, meEnd, link, lt: w.__lt.reduce((a, [, d]) => a + d, 0), gapLt: gap.reduce((a, [, d]) => a + d, 0), top: [...w.__lt].sort((a, b) => b[1] - a[1]).slice(0, 3) };
        });
        console.log(`PROBE ${arm} ${i} home=${home} docs=${r.docs} nav=${r.nav} originVsHome=${r.origin - tHome} url=${urlAt} meEnd=${r.meEnd} link=${r.link} ltSum=${r.lt} ltAfterMe=${r.gapLt} top=${JSON.stringify(r.top)}`);
      });
    }
  });
}
