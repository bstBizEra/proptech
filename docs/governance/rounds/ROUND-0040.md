# ROUND-0040: evidence for the web stall, one step later (WP-0043)

## CI on `6ee06fa` (WP-0042, run 42177518968)

| Job | Result |
| --- | --- |
| API, DB, Clients | ✅ |
| **Android** | ✅ in 17 m 24 s, the fastest Android run so far. WP-0042 freed the build's JVMs before the emulator booted. |
| Web E2E | ❌ 73 passed, 1 failed (`admin-assets.spec.ts:62`), 3 skipped behind it |

WP-0042 changed only Android files, so the web failure is not its own.

## The failure

This is the same check as before, but one step later. The claims queue rendered, the item showed its owner and its duplicate badge, and the Review click worked. Then, for the full 5 s:
- the deed review stayed on "Loading…";
- the case file also stayed on "Loading…";
- no WP-0040 error appeared, so the requests were still pending, not failed.

The API reported 0 unfinished requests and 0 slower than 2 s, but its lines for that window fell outside the printed tail.

This is the fifth CI occurrence of this family: runs 42060469359, 42068281583, 42103714853, 42153813362 and 42177518968.

## Evidence step (operator decision 2026-11-06: "Trace the click step + one run")

**BFF request log** (`PROPTECH_REQUEST_LOG=1`, CI only): one start line and one end line per request, in the API log's format. Each end line adds `auth=<ms>`, the time spent in the session/token step, which is where the token is refreshed against Keycloak. Paths only.

**On a Web E2E failure, CI now also prints:**
- BFF requests that never finished, and BFF requests slower than 2 s;
- the admin claim-review lines from both the BFF log and the API log.

**Test:** the deed-review expectation after the Review click now runs inside the browser trace. The trace also watches `deed-review-`, `case-` and `load-error`.

**How to read the result if the stall recurs:**

| What the evidence shows | Where the stall is |
| --- | --- |
| A BFF start with no end, and no API line | Inside the BFF. A large `auth` value points at the token refresh. |
| A BFF end, but the browser has no response | Between the server and the browser |
| Everything answered in time, but the element appears late | In the page's rendering |

## Verification

| Check | Result |
| --- | --- |
| Web unit tests | 24 (+3 request log) |
| Request-log script tests | 3 (+1: reads BFF lines) |
| Typecheck | ✅ |
| Web E2E locally, log on | **77/77**; 1,752 BFF lines; 0 unfinished; 0 slow |

The one approved CI run is pending.
