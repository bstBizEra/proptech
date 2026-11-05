# Round 34 — First CI Run Since 29 Oct: One E2E Failure, Root-Caused (2026-11-05)

**Verdict: PARTIALLY_ADVANCED** · WP-0037 · CI is running again (GitHub Actions resumed 2026-11-05 15:01 UTC) · fix pushed, awaiting CI

## What CI showed

Run 42050768098 on `dd79693` (WP-0035) was the first to start since 29 Oct. It exercised WP-0027 to WP-0035 for the first time.

| Job | Result |
| --- | --- |
| API tests | ✅ |
| Database tests (migrations round-trip 0001–0015, all DB suites) | ✅ |
| Clients (contract drift, typecheck, unit, web build, mobile bundles) | ✅ |
| Web E2E | ❌ **70/71**: `[mobile-web] location-picker.spec.ts:27` timed out after 60 s; the province select never received options. The same test passed on desktop |
| Android emulator (WP-0027) | running at the time of writing |

## Root cause

| Evidence | Reading |
| --- | --- |
| Next.js log: `Failed to proxy http://localhost:8000/api/v1/reference/provinces Error: socket hang up (ECONNRESET)` | The proxy's connection to the API was reset |
| API log: no matching request, no error, no 5xx | The request never reached the application |
| `LocationPicker`: `api.provinces().then(setProvinces).catch(() => undefined)` | The failure was swallowed: an empty list, no message, no retry |
| uvicorn's default `timeout_keep_alive` is 5 s; Node's HTTP agent reuses idle pooled sockets for about 5 s | Equal timeouts are the classic keep-alive race: the client writes to a socket the server is closing |

The timing is inferred from request order in the logs (they have no per-line timestamps), so I fixed both the transport race and the client's fragility.

## Fix (WP-0037)

| Layer | Change |
| --- | --- |
| Transport | Both CI API starts use `--timeout-keep-alive 75`. A static test requires ≥ 30 s on every start of `proptech_api.main:app` |
| Client (web and mobile) | `retryingFetch` in `@proptech/api-client`, used by `createReferenceApi`: GET only, at most 3 attempts (250 ms, 750 ms pauses), on a rejected fetch or 500/502/503/504. 4xx answers and every non-GET are returned at once |

## Verification

| Check | Result |
| --- | --- |
| api-client unit | **100** (+15): retry then succeed; each transient status; give up after 3 (returns the last answer or throws the last error); 4xx not retried; POST/PUT/PATCH/DELETE never repeated; the CI failure shape (proxy 500 → retry → provinces) |
| Mutants | **7/7** killed: GET guard, transient-status set (including dropping 500), retry on any status, throw on first error, attempt count, client not wired to the retry |
| Static | `test_api_start_settings.py` 2/2 |
| Web E2E (local, CI start flags) | **72/72** |
| Mobile | 69 |
| CI | Pending on the pushed revision |

## Open items

| Class | Item | Release condition |
| --- | --- | --- |
| UX | After retries are exhausted the pickers still fail silently | Follow-up: a load-error state with a retry button (web and mobile) |
| Ops | No production API entrypoint exists yet | When added, it must carry the keep-alive setting; the static test lists the start points |
| Evidence | WP-0027 to WP-0036 were verified locally only | Close each once its CI jobs are green on a revision that contains it |

## Reusable learning

- **Server keep-alive must outlast the client's idle reuse.** Equal 5 s defaults on both sides cause rare `ECONNRESET`s that look like flakes.
- **`.catch(() => undefined)` on a page's first data load is a bug, not a fallback.** It turns a one-off network blip into a dead screen.
- **A CI outage hides integration failures.** Nine work packages landed without CI; the first run found one.
