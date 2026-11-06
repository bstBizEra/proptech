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

## Learning

- **An unbounded server-to-server call turns any downstream hang into a user-facing hang that leaves no trace.** Bound the wait for the response headers, not the whole body, and log the correlation id on failure.
