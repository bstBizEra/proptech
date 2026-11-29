# Round 35 — "Use my location" Always Ends; Android GPS Step (2026-11-05)

**Verdict: PARTIALLY_ADVANCED** · WP-0038 · operator decision: "New GPS task, 2 tries" · CI pending (iteration 1 of 2)

## Constraint

WP-0027 reached its circuit breaker on run 42063588416. The release app launched on the emulator, but after "Use my location" no position reached it within 60 s. There was no request, no error and no crash.

## Root cause: in the app, on both clients

| Client | Defect | Effect |
| --- | --- | --- |
| Mobile | `getCurrentPositionAsync({ accuracy: Balanced })` with no time limit, and no handling of a rejection | Balanced asks for network location. Where only GPS exists (an emulator, or a phone with weak mobile data in rural Laos) it may never answer. Location off produced an unhandled rejection. The person saw nothing |
| Web | The geolocation error path dispatched `LOCATE_FAILED` for the point `{0, 0}`; the shared reducer ignores failures for a point that is not current | A refused or failed request showed nothing |

## Fix (WP-0038)

| Piece | Change |
| --- | --- |
| Shared state | `POSITION_REQUESTED` / `POSITION_FAILED` (`LOCATION_DENIED` \| `NO_POSITION`) and `awaitingPosition`. A map tap made meanwhile wins |
| Mobile `devicePosition()` | Permission first. Then a recent cached fix (≤ 2 min, ≤ 200 m). Otherwise a fresh **High**-accuracy fix with a **20 s** limit. It always returns a point or a reason |
| Web | `enableHighAccuracy`, 20 s timeout, 2 min `maximumAge`. A permission error gives `LOCATION_DENIED`; anything else gives `NO_POSITION` |
| Messages | "ບໍ່ສາມາດຫາທີ່ຕັ້ງຂອງທ່ານໄດ້…" / "Could not get your location…"; "PropTech ບໍ່ໄດ້ຮັບອະນຸຍາດ…" / "PropTech may not use your location…" |
| Android smoke | Location switched on (`cmd location set-location-enabled true`) and the fix seeded before the tap. The app's own error text goes into the failure. Evidence: app-only logcat (`--pid`), `dumpsys location`, view dump up to 20 kB |

## Verification

| Check | Result |
| --- | --- |
| Shared picker | 105 (+5) |
| `devicePosition` | 6: High (never Balanced), cached fix used, denied, location off, time limit (150 ms in test), cache failure falls through |
| Mobile screens | 77 (+8 total, including location off and denied shown in Lao) |
| Web E2E | **74/74**. New: a refused permission is explained (desktop + mobile-web) |
| Mutants | **8/8** killed across the reducer, `devicePosition` and the screen wiring |
| Android CI | Pending: iteration 1 of 2 |

## Android GPS: iteration 1 of 2 (run 42070011074, `fffd74a`)

| Evidence | Reading |
| --- | --- |
| `dumpsys location`: location on; gps/fused/network/passive providers enabled; gps last location `17.975698,102.633098` | Enabling location and seeding the fix worked |
| `gps provider +registration … HIGH_ACCURACY … WorkSource{la.bst.proptech.dev}` at 17:22:56; `delivered location[1]` at 17:23:02 | The app's high-accuracy request got the fix in about 6 s (16 s after the tap, inside the 20 s limit) |
| API: `GET /reference/locate?lat=17.975698&lon=102.633098 200` | **The app fix works end to end on a real Android runtime** |
| Smoke: `no suggestion within 60s`; view dump at failure is only "Process system isn't responding"; app frames 6–32 s | The test could not see the result: a not-responding dialog covered the app, and step 2's polling loop (raw `screen()`) never waits such dialogs out. Only `waitFor()` did (3 NOTEs, all before the tap) |

Iteration 2 (the last):
- `dismissSystemDialog()` is shared by `waitFor()` and the step-2 polling loop;
- the dismissal cap goes from 5 to 12, each still reported as a NOTE;
- the polling window goes from 60 s to 90 s;
- the emulator goes back to **2 cores**, because qemu warned that 4 exceeds the 2 KVM recommends on this runner;
- the driver tests go from 6 to 7.

## Android GPS: iteration 2 (run 42074747027, `700dfb1`). **The GPS goal is met**

| Step | Result |
| --- | --- |
| 1 Launch | ✅ 14.8 s |
| **2 GPS → API suggestion** | ✅ **20.4 s**. `locate?lat=17.975698&lon=102.633098` 200; suggestion "Vientiane Capital"; no system dialog this time |
| 3 Accept → confirmed | ❌ `not on screen within 30s: #confirmed`. The app applied the suggestion (province, district and no-villages state set; Confirm enabled), but the smoke **never tapped Confirm**. The app is two steps ("Use this location", then "Confirm location"), as the web E2E tests it. The smoke was written for an assumed one-tap flow |

Operator decision (2026-11-05): "Fix the test, 1 more run". Iteration 3:
- step 3 taps `accept`, then `confirm`;
- it scrolls (at most 3 swipes) until `confirmed`, which renders below the button, is in view;
- it asserts the confirmed record carries `"point_source":"GPS"`.

Steps 4 and 5 were checked against the app's testIDs: `open-account` (header), `sign-in` and `signed-out` (AccountScreen), and `signed-out` on the notifications route. If any step fails, stop and report; no further runs without the operator.

## Android: iteration 3 (run 42093087033, `6934496`)

| Step | Result |
| --- | --- |
| 1 Launch | ✅ 15.5 s |
| 2 GPS → suggestion | ✅ 20.1 s (second consecutive pass) |
| 3 Accept → Confirm → record | ❌ `confirmed without the GPS point: ✓ ຢືນຢັນທີ່ຕັ້ງແລ້ວ` |

What happened in step 3:
- `#confirmed` appeared with only its heading on screen (y 2344–2400). The JSON record sat below the edge, and uiautomator does not report off-screen nodes.
- The loop scrolled only when `#confirmed` was absent, so it checked the half-visible box without scrolling.
- This is a test defect; no app change was involved.

All other jobs on this run passed: API, DB, Clients, **Web E2E** (no stall).

Operator decision (2026-11-05): "Fix test + 1 more run". Iteration 4:
- scroll until the record itself (`point_source`) is visible inside `#confirmed`, at most 4 swipes, waiting out system dialogs;
- then check `"point_source":"GPS"`.

If any step fails, stop and report.

## Android: iteration 4 (run 42097502116, `59cd7d4`)

| Step | Result |
| --- | --- |
| 1 Launch | ✅ 22.7 s |
| 2 GPS → suggestion | ❌ the app showed `NO_POSITION` ("cannot find your location") |
| 3–5 | not run |

What happened in step 2:
- The app asked expo-location at 20:09:37.8 and reported `NO_POSITION` within about 20 s. That is its designed timeout, then a visible fail-closed message.
- The emulator was starved: System UI ANR (waited out), frames averaging 4.5 s, and the app was in the background for about 3 s.
- The injected `geo fix` never reached the app in time. No locate request reached the API.
- The test threw on the first `locate-error`, so its 90 s budget and later fix re-injections could not help.
- The location-service evidence matched none of the CI filter's words, so the provider state is **unknown**.
- Classification: environment and test defect. The app behaved as designed. GPS passed on iterations 2 and 3.

All other jobs on this run passed: API, DB, Clients and **Web E2E**.

Operator decision (2026-11-05): "A retry is how a real user recovers from a failed fix: they tap the button again." Iteration 5:
- On `locate-error`, re-inject the fix and tap `#use-gps` again, as a person would. Then wait for the old message to clear (`POSITION_REQUESTED` clears it). Do this at most 3 times, inside the same 90 s deadline. The step still fails if no Vientiane suggestion appears.
- Every retry is printed as a `NOTE` line, so a pass that needed retries is visible.
- Evidence records `cmd location is-location-enabled` and the full `dumpsys location`. CI prints its size and first 120 lines instead of a word filter.
- No check is loosened: the suggestion must still name Vientiane Capital, and steps 3–5 are unchanged.

If any step fails, stop and report.

## Android: iteration 5 (run 42103714853, `8e95b30`)

| Step | Result |
| --- | --- |
| 1 Launch | ✅ 32.6 s |
| 2 GPS → suggestion | ✅ 27.4 s, first try, no retry needed (third pass in four runs) |
| 3 Accept → Confirm → record | ❌ `confirmation record not visible after 4 swipes:  ✓ ຢືນຢັນທີ່ຕັ້ງແລ້ວ ` |
| 4–5 | not run |

The app did everything right:
- Locate reached the API: `GET /reference/locate?lat=17.975698&lon=102.633098` returned 200.
- The view dump shows `#confirmed` fully on screen, holding `"point_source":"GPS"`.
- The location evidence now works: `is-location-enabled: true`, a GPS last location at the Vientiane fix, and no mock providers.

**Root cause: a defect in the test driver.**
- uiautomator writes an attribute in single quotes when its value contains `"`. A JSON record is written as `text='{...}'`.
- `parse()` read only double-quoted values, so the record's text came back empty.
- `point_source` therefore could never be found, however far the test scrolled.

**Correction to iteration 3.** Iteration 3 failed with the same symptom: the heading was present and the record was empty. I put that down to the record being off-screen. That diagnosis was most likely wrong. The scrolling added in iteration 4 is harmless, but it was not the fix.

Fix, prepared locally and **not pushed** (a push starts CI, which needs the operator's go-ahead):
- `parse()` accepts either quote style.
- A unit test uses this run's real nodes and checks that `point_source` is read inside `#confirmed`.
- Driver tests pass 8/8. With the old parser, that test fails (7/8).

Web E2E on this run: `admin-assets.spec.ts:61` failed. The claim item appeared after the 5 s wait; the API had already answered and no request was unfinished. This is the open render stall above, now ruled out on the API side. It is unrelated to this commit, and it is commented on PR #1.

Operator decision (2026-11-05): "Push it, one more run, include the /admin trace". Iteration 6:
- includes the parser fix above;
- adds `apps/web/e2e/trace.ts`, a browser timeline used on the admin claims-queue check (`admin-assets.spec.ts:61`). For each `/bff` and `/api` request it records sent (→), response headers (⇠), body done (←) or failed (✗), plus page load events and console errors. It logs paths only. It prints only when the check fails.
- Reading the timeline:
  - no ⇠ for a request that was sent → the server side did not answer (Next.js or the API);
  - every response in time but the item still missing → the stall is in the page's own fetch or render code.
- Checked locally: the spec passes 5/5. A deliberately wrong expectation prints the timeline (screens, all requests and their responses within about 1.5 s).

If any step fails, stop and report.

## Android: iteration 6 (run 42109882640, `a155cd7`)

| Step | Result |
| --- | --- |
| 1 Launch | ✅ 23.2 s |
| 2 GPS → suggestion | ✅ 18.9 s, first try |
| 3 Accept → Confirm → record | ✅ 12.9 s: **first pass**. The parser fix worked. |
| 4 Account screen, signed out, offers sign-in | ❌ `not on screen within 30s: #sign-in` |
| 5 Deep link | not run |

All other jobs passed, **Web E2E** included. The `/admin` stall did not recur, so the new trace printed nothing.

**Root cause: an app defect.**
- `AuthProvider` used expo-auth-session's `useAutoDiscovery`. When the identity provider's discovery fetch fails, it stays `null` and is never retried.
- Status stays `loading` until discovery arrives. So with Keycloak unreachable, the account screen showed a spinner forever, with no message and no way forward.
- The CI Android job runs no Keycloak, so the app's default issuer, `localhost`, is the device itself.
- This is the same class of defect WP-0038 fixed for GPS: a device call with no deadline and no visible failure.
- The view dump was empty (`null root node`) because the emulator was starved by then. That explains the missing evidence, not the spinner.

Operator decision (2026-11-06): "Option A, fix the app and run once more". Iteration 7 changes three things.

**Discovery**
- `AuthProvider` fetches discovery itself (`fetchDiscoveryAsync`), with a 10 s deadline.
- On failure or timeout, the person is shown as signed out with "The sign-in service cannot be reached…" (`auth-unavailable`, Lao and English).
- **Sign in** then retries discovery instead of doing nothing. Once it succeeds, the browser sign-in works as before.

**A stored refresh token is kept through an outage**
- The keychain is not cleared, so a passing outage signs no one out.
- When discovery succeeds, the session is restored.

**Tests (`apps/mobile/__tests__/auth.test.tsx`)**
- Three new tests: failure → signed out with the message → retry; a discovery that never answers ends at the deadline; an outage keeps the token, then the session is restored.
- Every one of 5 mutants is caught: failure stays loading; no deadline; Sign in does not retry; the outage clears the token; no message.
- Workspace `pnpm -r typecheck` passes. `pnpm -r test` passes: mobile 80, api-client 105, web 14, i18n 3.

The Lao wording of the new message is a draft. It should get native-speaker review, like the other new copy.

If any step fails, stop and report.

## Android: iteration 7 (run 42147234451, `a2fd035`): **all green**

| Step | Result |
| --- | --- |
| 1 Launch | ✅ 22.4 s |
| 2 GPS → suggestion | ✅ 17.5 s, first try |
| 3 Accept → Confirm → record `"point_source":"GPS"` | ✅ 14.1 s |
| 4 Account screen, signed out, offers sign-in | ✅ 6.3 s. The discovery fix: the identity provider is unreachable in this job, so the screen now ends signed out with a Sign in button. |
| 5 Deep link `proptech://notifications` → inbox route behind sign-in | ✅ 3.2 s |

`5/5 steps passed`, with no system-dialog notes and no GPS retries. Timings: build 17 m 13 s, emulator ready 02:18:27, install 02:19:01, smoke 64 s.

Every job on this head passed: API, DB, Clients, Web E2E and Android emulator. Web E2E passed on this run and the one before; the `/admin` timeline stays in place for the next occurrence.

**Closed on this evidence**
- WP-0038 and WP-0027 (the Android leg of TCP-C1).
- WP-0028 to WP-0037, whose completion condition is "all CI green on the pushed revision".
- WP-0028's valuer licensing criteria remain an open external fact.

**Still open**
- The intermittent web render stall: cause unknown, now instrumented on both sides.
- The BFF upstream timeout.
- Native-speaker review of new Lao copy.
- Lao district names in the CI seed.

## Admission control judged history by today's status (fixed)

CI run 42068281583 (API tests) failed: the C-1 admission check refused six earlier `[WP-0027]` commits because WP-0027 is now `BLOCKED_BY_EXTERNAL_AUTHORITY`. The script read today's WP file, not the one each commit was made under.

That contradicts Invariant 5 (exact-revision binding): work done while WP-0027 was `IN_PROGRESS` was legitimately admitted.

Fix: `check_wp_admission.py` reads the WP file and the schema from **each commit's own tree** (`git show <sha>:<path>`). A new commit on a blocked WP is still refused, because its own tree carries the blocked status. The control is more precise and no weaker.

`test_wp_admission.py` (5, using a scratch git repository) pins three behaviours:
- history stays admitted after the WP is blocked;
- new work on a blocked WP is refused;
- a commit whose WP file does not yet exist in its own tree is refused.

It also covers a missing reference and a schema violation. 2/2 mutants killed (reading HEAD instead of the commit; dropping the status check). The whole PR range (62 commits) passes.

## Intermittent "Loading…" stalls in web E2E: investigation and evidence step

Two runs had a browser request through the Next.js server that never got an answer within 5 s, with no error anywhere and no API access line:
- run 42060469359: map pick `locate`, via the rewrite proxy;
- run 42068281583: admin claim review `admin/titles`, `decisions` and `documents`, via the BFF route.

Different specs, so this is one systemic cause, not two flaky tests.

| Hypothesis | Test | Result |
| --- | --- | --- |
| Map tiles saturate the browser's 6 connections per host | Map style has no tile server | Rejected |
| DB connection-pool exhaustion (default 5 + 10, 30 s wait) | `pg_stat_activity` sampled every 0.5 s over the full E2E suite (296 samples) | Rejected locally: at most **7** connections, 2 idle-in-transaction |
| An `async` endpoint blocking the event loop | Only `upload_document` is async; its work runs in the threadpool | Rejected |
| The request never reached the API (stall in the Next.js layer), or reached it and never finished | uvicorn logs only finished requests | **Unknown**: no evidence either way |

Evidence step:
- `PROPTECH_REQUEST_LOG=1` (CI only) logs one line when each request starts and one when it ends, with status and duration. It logs the path only, never the query, headers or body.
- On failure, CI prints `unfinished_requests.py`: every request that started and never finished, and every request over 2 s.
- Locally, with it on: API 541 pass, web E2E 74/74; 969 requests logged, 0 unfinished, 0 over 2 s.

Next occurrence:
- no start line → the stall is in Next.js (proxy or BFF), next to instrument;
- a start without an end → it is in the API.

**Known gap, recorded:** the BFF's upstream fetch has no timeout, so a hung upstream hangs the page. A bounded upstream timeout answering 504 should follow, once the cause is known.

## Learning

- **A device call needs a deadline and a visible failure.** "Balanced" accuracy and no timeout is a silent hang wherever network location is weak.
- **Failure actions keyed to state that does not exist yet are dropped.** The web GPS error path keyed its failure to a point the picker never had.
