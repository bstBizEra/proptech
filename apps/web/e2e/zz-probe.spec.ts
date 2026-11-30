// TEMPORARY CI probe for WP-0104 — remove before merge. Logs timings only; never fails on them.
// Question: on the CI runner, what makes the home page slow to show the signed-in header after Keycloak sign-in?
// Arms: A shipped theme; G theme drawing once after the font, never after submit; Z no sign-in background;
//       N shipped theme with reduced motion off (the home hero animates instead of drawing its final frame).
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const PASSWORD = process.env.PROPTECH_DEV_USER_PASSWORD;
const N = Number(process.env.PROBE_N ?? 12);
const SRC = readFileSync(resolve(__dirname, "../../../infrastructure/keycloak/themes/proptech/login/resources/js/login-terrain.js"), "utf8")
  .replace(/\r\n/g, "\n");
const FONT_LINE = 'if (document.fonts) document.fonts.load("600 15px " + FONT).then(function () { bgPlayer.replace(); miniPlayer.redraw(); });';
const START = `    layoutAll();
    bgPlayer.play();
    if (!isSide()) light(function () { return false; });   // steps wait for the small map to play
    var io = window.IntersectionObserver ? new IntersectionObserver(function (es) {
      if (es.some(function (e) { return e.isIntersecting; })) { miniPlayer.play(); io.disconnect(); }
    }, { threshold: 0.4 }) : null;
    if (io) io.observe(mini); else miniPlayer.play();
`;
const G = SRC.replace(FONT_LINE, "").replace(START, `    var io = null;
    function start() {
${START.replace("    var io = window", "    io = window")}    }
    var leaving = false;
    document.addEventListener("submit", function () { leaving = true; }, true);
    window.addEventListener("pagehide", function () { leaving = true; });
    var fontReady = document.fonts ? document.fonts.load("600 15px " + FONT).catch(function () {}) : Promise.resolve();
    fontReady.then(function () { if (!leaving) start(); });
`);
const ARMS: [string, string | null, "reduce" | "no-preference"][] = [
  ["A_shipped", null, "reduce"], ["G_once_guarded", G, "reduce"], ["Z_no_terrain", "", "reduce"], ["N_nopref", null, "no-preference"],
];

test.skip(!PASSWORD || !SRC.includes(FONT_LINE) || !SRC.includes(START), "probe needs the IdP and the unchanged theme");
for (const [arm, body, motion] of ARMS) {
  test.describe(arm, () => {
    test.use({ reducedMotion: motion });
    for (let i = 0; i < N; i++) {
      test(`${arm} ${i}`, async ({ page }) => {
        test.skip(test.info().project.name !== "desktop", "desktop only");
        if (body !== null) await page.route("**/login-terrain.js", (r) => r.fulfill({ contentType: "text/javascript", body }));
        await page.goto("/auth/login?returnTo=https://evil.example/steal");
        await page.locator("#username").fill("noy.test");
        await page.locator("#password").fill(PASSWORD!);
        const t0 = Date.now();
        await page.locator("#kc-login").click();
        const tClick = Date.now() - t0;
        await page.waitForURL("http://localhost:3000/");
        const tHome = Date.now();
        await expect(page.getByTestId("account-link")).toBeVisible({ timeout: 30_000 });
        const me = await page.evaluate(() => {
          const e = performance.getEntriesByType("resource").find((x) => x.name.endsWith("/bff/me")) as PerformanceResourceTiming | undefined;
          return e ? `${Math.round(e.startTime)}-${Math.round(e.responseEnd)}` : "none";
        });
        console.log(`PROBE ${arm} ${i} click=${tClick} home=${Date.now() - tHome} me=${me}`);
      });
    }
  });
}
