import type { Frame, Page, Request } from "@playwright/test";

/**
 * Browser-side timeline for a check that intermittently times out in CI (WP-0038, WP-0039, ROUND-0035/0036
 * "Loading…" stalls). Records, relative to the start: each matching request sent (→), its response headers
 * (⇠, the server answered), its body finished (←) or failed (✗), page load events, main-frame navigations and
 * console errors. Paths only - never the query, headers or body. On failure the timeline is appended to the error;
 * on success nothing is printed.
 *
 * Page-side evidence (run 42153813362 showed every request answered in 1.1 s and the item still missing for 5 s):
 * - long tasks (main thread blocked ≥ 50 ms), from a PerformanceObserver installed in every document;
 * - the first time an element whose data-testid starts with each `watch` prefix appeared in the DOM;
 * - at failure, per frame: its URL, readyState, how many watched elements it holds now, and which frame is main.
 * Reading it: no ⇠ → the server did not answer; all ⇠ in time but long tasks covering the wait → the page was busy;
 * the element first seen late, or held by a frame other than main, or a main-frame navigation during the wait →
 * the page re-rendered or the locator looked at another document.
 */
export function traceBrowser(
  page: Page,
  opts: { watch?: string[]; mine?: (path: string) => boolean } = {},
) {
  const mine = opts.mine ?? ((p: string) => p.startsWith("/bff/") || p.startsWith("/api/"));
  const watch = opts.watch ?? [];
  const t0 = Date.now();
  const log: string[] = [];
  const rel = (epochMs: number) => `+${((epochMs - t0) / 1000).toFixed(2)}s`;
  const at = () => rel(Date.now());
  const path = (url: string) => new URL(url).pathname;
  // WP-0134: every request's start, so a slow one outside `mine` (a page, a script, a prefetch) shows too.
  const started = new Map<Request, number>();
  const other: string[] = [];
  const otherDone = (r: Request, how: string) => {
    const s = started.get(r);
    started.delete(r);
    if (s !== undefined && !mine(path(r.url())) && Date.now() - s > 1000) other.push(`${rel(s)} → ${rel(Date.now())} ${how} ${r.resourceType()} ${path(r.url())}`);
  };
  page.on("request", (r) => { started.set(r, Date.now()); if (mine(path(r.url()))) log.push(`${at()} → ${r.method()} ${path(r.url())}`); });
  page.on("response", (r) => { if (mine(path(r.url()))) log.push(`${at()} ⇠ ${r.status()} ${path(r.url())}`); });
  page.on("requestfinished", (r) => {
    otherDone(r, "done");
    if (!mine(path(r.url()))) return;
    // Chromium's own timing, ms after → : "sent" late = queued in the browser; "headers" late after a prompt send = the server.
    const t = r.timing();
    log.push(`${at()} ← done ${path(r.url())} (sent +${Math.round(t.requestStart)}ms, headers +${Math.round(t.responseStart)}ms)`);
  });
  page.on("requestfailed", (r) => { otherDone(r, "failed"); if (mine(path(r.url()))) log.push(`${at()} ✗ ${r.failure()?.errorText ?? "failed"} ${path(r.url())}`); });
  page.on("domcontentloaded", () => log.push(`${at()} page domcontentloaded ${path(page.url())}`));
  page.on("load", () => log.push(`${at()} page load ${path(page.url())}`));
  page.on("framenavigated", (f) => { if (f === page.mainFrame()) log.push(`${at()} main frame navigated ${path(f.url())}`); });
  page.on("console", (m) => { if (m.type() === "error") log.push(`${at()} console.error ${m.text().slice(0, 200)}`); });
  page.on("pageerror", (e) => log.push(`${at()} pageerror ${e.message.slice(0, 200)}`));

  // Runs in every new document (each navigation, each frame) before the page's own scripts.
  const installed = page.addInitScript((prefixes: string[]) => {
    const w = window as unknown as { __ptTrace?: { lt: [number, number][]; seen: Record<string, number> } };
    const now = () => performance.timeOrigin + performance.now();
    const trace: { lt: [number, number][]; seen: Record<string, number> } = { lt: [], seen: {} };
    w.__ptTrace = trace;
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) trace.lt.push([performance.timeOrigin + e.startTime, e.duration]);
      }).observe({ type: "longtask", buffered: true });
    } catch { /* long tasks not supported in this browser */ }
    if (prefixes.length) {
      const look = () => {
        for (const p of prefixes) {
          if (trace.seen[p] === undefined && document.querySelector(`[data-testid^="${p}"]`)) trace.seen[p] = now();
        }
      };
      new MutationObserver(look).observe(document, { childList: true, subtree: true });
    }
  }, watch);

  async function frameState(f: Frame) {
    return f.evaluate((prefixes: string[]) => {
      const t = (window as unknown as { __ptTrace?: { lt: [number, number][]; seen: Record<string, number> } }).__ptTrace;
      const count: Record<string, number> = {};
      for (const p of prefixes) count[p] = document.querySelectorAll(`[data-testid^="${p}"]`).length;
      return { readyState: document.readyState, lt: t?.lt ?? null, seen: t?.seen ?? null, count };
    }, watch).catch((e: Error) => ({ error: e.message.slice(0, 120) }));
  }

  return async <T>(check: () => Promise<T>): Promise<T> => {
    await installed;
    try {
      return await check();
    } catch (e) {
      const open = [...started].filter(([r]) => !mine(path(r.url()))).map(([r, s]) => `${rel(s)} → still open ${r.resourceType()} ${path(r.url())}`);
      const lines = [`Browser timeline (${at()} at failure, t0=${t0} epoch ms, as in the BFF log's at=):`, ...(log.length ? log : ["(none)"]), "",
        "Other requests over 1 s or still open:", ...(other.length + open.length ? [...other, ...open] : ["(none)"]), "", "Frames at failure:"];
      for (const [i, f] of page.frames().entries()) {
        const s = await frameState(f);
        const name = `${i}${f === page.mainFrame() ? " (main)" : ""} ${path(f.url() || "about:blank")}`;
        if ("error" in s) { lines.push(`  frame ${name}: evaluate failed: ${s.error}`); continue; }
        lines.push(`  frame ${name}: readyState=${s.readyState} now=${JSON.stringify(s.count)}`);
        for (const [p, ms] of Object.entries(s.seen ?? {})) lines.push(`    first [data-testid^="${p}"] at ${rel(ms)}`);
        const long = (s.lt ?? []).filter(([start]) => start >= t0);
        const blocked = long.reduce((sum, [, d]) => sum + d, 0);
        lines.push(`    long tasks since start: ${long.length}, ${Math.round(blocked)} ms blocked` +
          (long.length ? `: ${long.slice(0, 12).map(([s0, d]) => `${rel(s0)} ${Math.round(d)}ms`).join(", ")}` : ""));
      }
      throw new Error(`${(e as Error).message}\n\n${lines.join("\n")}`);
    }
  };
}
