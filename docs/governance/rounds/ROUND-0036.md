# ROUND-0036: BFF upstream timeout (WP-0039)

Operator directive (2026-11-06): "start the BFF upstream timeout".

## Constraint

The web BFF (`app/bff/[...path]/route.ts`) called the API with a plain `fetch()` and **no deadline**. This was recorded as a known gap in ROUND-0035.

| What happened | Effect |
| --- | --- |
| The API connection hung | The page's request never ended: "Loading…" forever, and no log line anywhere |
| The API refused the connection | `fetch` threw, and Next answered a bare 500 |

The unauthenticated `/api/v1` rewrite proxy is not affected. Next bounds it with `proxyTimeout`, which defaults to 30 s (`router-utils/proxy-request.js`). The BFF route was the only unbounded path.

## Design

- **Deadline on the response headers.**
  - 20 s for reads.
  - 60 s for writes, because a document upload waits behind the API for ClamAV (up to 30 s) and S3 (30 s read timeout).
  - After the headers arrive, the body streams without a deadline, so a large document download is never cut short.
- **Explicit answers instead of a hang.**
  - **504** `upstream timeout` when no headers arrive in time. For a write it adds "the change may still have been saved — reload before trying again".
  - **502** `upstream unavailable` when the connection fails.
  - Both carry `Cache-Control: no-store` and the request's `X-Correlation-Id`.
- **One server log line per failure.** Example: `bff upstream timeout GET /api/v1/me after 20002ms cid=…`. It holds the path only: no query, token, headers or body.
- **No retry in the BFF.** A timed-out write may have completed.
- **What the person sees.** `errorKey(504)` → `errTimeout` (Lao and English): "If you were saving, your change may already be saved: reload the page before trying again." 502 stays `networkError`.

## Verification

| Check | Result |
| --- | --- |
| `lib/bff/upstream.test.ts` (real local HTTP server) | 6 pass: never answers → 504 within the deadline, logging path and cid without query or token; write 504 message; refused → 502 `ECONNREFUSED`; API answers passed through (200, 404); body streaming 600 ms past a 200 ms deadline arrives whole; deadline values |
| Mutants | **7/7 killed**: no abort; deadline also cuts the body; timeout reported as 502; write message lost; query logged; writes get the read deadline; no correlation id on the error |
| `lib/bff/route-guard.test.ts` | The route has no bare `fetch(`, uses `fetchUpstream`, and returns its 504/502 as is |
| `errorKey` | 504 → `errTimeout`, 502 → `networkError` |
| Workspace | `pnpm -r typecheck` ✅. `pnpm -r test`: web 21, api-client 105, mobile 80, i18n 3 |
| Web E2E (real Keycloak, BFF, API, PostGIS, S3, ClamAV) | **74/74** |
| **Live check**: signed-in browser; the API worker frozen with `SIGSTOP`; then `fetch("/bff/me")` | `{"status":504,"ms":20012,"body":"{\"detail\":\"upstream timeout\"}","cid":"777d79e8-…"}`. Server log: `bff upstream timeout GET /api/v1/me after 20002ms cid=777d79e8-…`. After `SIGCONT`: 200 |

The page's own notification poll also timed out during the freeze and was logged the same way. Before this change it would have hung with no trace.

## Found, not fixed here (out of scope)

Some pages ignore a failed BFF call:
- `DeedReview` stays on "Loading…";
- `AdminAssetClaims` shows an empty queue.

With the deadline, the call now ends, but these pages still do not say so. This is a separate follow-up across many components.

## CI on `e4522fe` (run 42153813362)

| Job | Result |
| --- | --- |
| API, DB, Clients | ✅ |
| Web E2E | ❌ 70 passed, 1 failed (`admin-assets.spec.ts:62`), 3 skipped behind it |
| Android | see PR |

**The new BFF deadline did not cause this.** No `bff upstream` line was logged, and no 502 or 504 was returned.

The browser timeline added in WP-0038 settles the server-side question:
- all 17 `/bff` requests answered 200 within 1.11 s;
- the API shows 0 unfinished requests and 0 slower than 2 s;
- the page snapshot taken after the 5 s timeout shows the item.

**The stall is in the page, not the server.** This is the fourth CI occurrence of the intermittent stall: runs 42060469359, 42068281583, 42103714853 and 42153813362.

### Local reproduction, CPU throttled (not reproduced)

| CPU throttle | Item appeared after | Long tasks |
| --- | --- | --- |
| 1× | 178 ms | none |
| 6× | 598 ms | 2 (max 250 ms) |
| 12× | 1679 ms | 6 (max 657 ms) |

The spec passed every time. A starved CPU alone does not explain a 5 s miss. One lead, not verified: the failure snapshot's refs are `f1e…`, as if the content sat in another frame.

### Evidence step (operator decision 2026-11-06: "Option A, add the evidence and run once")

`e2e/trace.ts` now also records the following. The frame state is printed only on failure.
- **Long tasks:** a PerformanceObserver in every document records when the main thread was blocked for ≥ 50 ms.
- **First appearance:** for each watched `data-testid` prefix, the time it first entered the DOM (MutationObserver).
- **Main-frame navigations.**
- **Per frame:** URL, readyState, how many watched elements it holds now, and which frame is main.

Verified locally: the spec passes 5/5. A deliberately wrong expectation prints:
- `frame 0 (main) /admin: readyState=complete now={"claim-PT-":2,…}`
- `first [data-testid^="claim-PT-"] at +0.93s`
- `long tasks since start: 0`

If the stall recurs, this places it:
- busy main thread → **long tasks** cover the wait;
- late render → **first seen** is late;
- wrong document → the item is held by a **non-main frame**, or the **main frame navigated** during the wait.

## CI on `b940d28` (run 42157951954): **all green**

API, DB, Clients, Web E2E and Android emulator all passed. **WP-0039 closed.**

The claims-queue stall did not recur, so the new page-side evidence printed nothing. That is inconclusive, not a fix:
- the stall has failed 4 of 21 executed runs;
- the evidence stays in place for the next occurrence.

## Learning

- **An unbounded server-to-server call turns any downstream hang into a user-facing hang that leaves no trace.** Bound the wait for the response headers, not the whole body, and log the correlation id on failure.
