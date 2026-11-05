import type { Page } from "@playwright/test";

/**
 * Browser-side timeline for a check that intermittently times out in CI (WP-0038, ROUND-0035 "Loading…" stalls).
 * Records, relative to the start: each matching request sent (→), its response headers (⇠, the server answered),
 * its body finished (←) or failed (✗), page load events, and console errors. Paths only - never the query, headers
 * or body. On failure the timeline is appended to the error; on success nothing is printed.
 * Reading it: no ⇠ for a sent request → the server (Next.js BFF/proxy, or the API behind it) did not answer;
 * every ⇠/← in time but the element still missing → the stall is in the page's own fetch/render code.
 */
export function traceBrowser(page: Page, mine: (path: string) => boolean = (p) => p.startsWith("/bff/") || p.startsWith("/api/")) {
  const t0 = Date.now();
  const log: string[] = [];
  const at = () => `+${((Date.now() - t0) / 1000).toFixed(2)}s`;
  const path = (url: string) => new URL(url).pathname;
  page.on("request", (r) => { if (mine(path(r.url()))) log.push(`${at()} → ${r.method()} ${path(r.url())}`); });
  page.on("response", (r) => { if (mine(path(r.url()))) log.push(`${at()} ⇠ ${r.status()} ${path(r.url())}`); });
  page.on("requestfinished", (r) => { if (mine(path(r.url()))) log.push(`${at()} ← done ${path(r.url())}`); });
  page.on("requestfailed", (r) => { if (mine(path(r.url()))) log.push(`${at()} ✗ ${r.failure()?.errorText ?? "failed"} ${path(r.url())}`); });
  page.on("domcontentloaded", () => log.push(`${at()} page domcontentloaded ${path(page.url())}`));
  page.on("load", () => log.push(`${at()} page load ${path(page.url())}`));
  page.on("console", (m) => { if (m.type() === "error") log.push(`${at()} console.error ${m.text().slice(0, 200)}`); });
  page.on("pageerror", (e) => log.push(`${at()} pageerror ${e.message.slice(0, 200)}`));
  return async <T>(check: () => Promise<T>): Promise<T> => {
    try {
      return await check();
    } catch (e) {
      throw new Error(`${(e as Error).message}\n\nBrowser timeline (${at()} at failure):\n${log.join("\n") || "(none)"}`);
    }
  };
}
