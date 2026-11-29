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
| Android emulator (WP-0027, iteration 5) | ❌ runner lost: `The runner has received a shutdown signal` at 15:24:34, 10.5 min into `:app:buildCMakeRelWithDebInfo[x86_64]`, with no Gradle or compiler error; the evidence step never ran |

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

## Android leg (WP-0027) — iteration 6 of 6

| Evidence | Reading |
| --- | --- |
| Last Gradle task 15:13:58 (`:app:buildCMakeRelWithDebInfo`), then silence until the shutdown signal | The machine stopped responding during the native compile |
| No "No space", "Killed", OOM or Gradle failure lines; 25 GB disk free | Not disk; not a build error |
| The emulator (4 GB guest + overhead), PostGIS, the API, the Gradle daemon and parallel clang jobs ran together on a 16 GB runner | Memory exhaustion is the most likely cause (inferred: the log has no memory figures) |

Changes for iteration 6, all aimed at peak memory during the compile:
- the emulator boots **after** the build;
- an 8 GB swapfile is added on `/mnt`;
- Gradle runs with `--max-workers=2`;
- `free -h` is printed before and after the build as evidence.

The wait step's 15-minute bound now also covers the boot. **This is the last iteration in the budget.** If it also fails, WP-0027 stops and the platform constraint is reported with its options: a larger runner, a reused prebuilt APK, or running the leg only when native code changes.

### Iteration 6 result (run 42056505266, `448aa9e`) → iteration 7

| Stage | Result |
| --- | --- |
| APK build | ✅ in 16 min with swap and 2 workers; the runner survived. The memory hypothesis is supported |
| Emulator boot | ❌ `FATAL Not enough space to create userdata partition. Available: 4624.47 MB at /home/runner/.android/avd/ci.avd, need 7372.80 MB` |

The build fills the root disk (about 20 of the 25 GB free). Iteration 7 puts the AVD on the runner's separate `/mnt` disk (`ANDROID_AVD_HOME=/mnt/avd`) and prints `df -h / /mnt` before boot.

The WP budget (6) is exhausted, so iterations 7–8 run under the versioned exception **EXC-0001**, recorded in WP-0027 with its owner, scope, expiry and compensating control. Every iteration so far has cleared a distinct, evidenced stage. If iteration 8 fails, the WP stops and the platform constraint is reported. The operator may revoke the exception.

### Smoke on the old layout (run 42055639379, `cf8ab6d`) → iteration 8

On this commit the runner survived and the build passed (26 min, with the emulator booting alongside). The emulator booted in 141 s, the APK installed, and the app started: the API logged `GET /reference/provinces` and `boundaries` (200) from the emulator. The smoke then failed in step 1: `#use-gps` was not on screen within 120 s.

The view dump held only Android's **"System UI isn't responding"** dialog (`android:id/aerr_wait`, "Wait" / "Close app"). The emulator was starved of CPU and the dialog covered the app.

Iteration 8 (still under EXC-0001):
- The driver recognises the dialog and taps **Wait** (never "Close app"), at most 5 times, and prints every such wait as a `NOTE`, so a real hang stays visible.
- The smoke broadcasts `CLOSE_SYSTEM_DIALOGS` before launch.
- The emulator gets 4 cores, since it no longer competes with the build.
- The driver unit tests grow from 4 to 6, using a fake `adb` that replays the CI dialog; all 4 mutants are killed.

### Iteration 7 result (run 42060469359, `672c360`): my own regression found

The emulator failed again with `Available: 4624.29 MB at /mnt/avd/ci.avd, need 7372.80 MB`. That is exactly the same free space as on `/`. On this runner image `/mnt` is the root disk, so moving the AVD changed nothing.

The **8 GB swap file added in iteration 6** sat on that same disk and is what consumed the space. Run 42055639379 (`cf8ab6d`), which had no swap file, booted the emulator normally.

Correction:
- the swap step is removed;
- the AVD is back in its default directory;
- `df -h /` is printed before boot.

This is a correction of a defect I introduced, not a new experiment. Iteration 8 as pushed (`e294796`) carried the regression and cannot count as a valid test. The correction becomes the effective iteration 8 under EXC-0001 amendment 1, with **no further extension**.

**Learning:** check a runner's disk layout before relying on a second disk, and do not trade disk for memory on a disk the job later needs.

### Effective iteration 8 (run 42063588416, `b40da77`): the circuit breaker is reached

| Stage | Result |
| --- | --- |
| Release APK build | ✅ 18 min 32 s |
| Emulator boot | ✅ 72 s (SwiftShader, KVM; qemu warns 4 requested CPUs exceed the 2 KVM recommends) |
| Install | ✅ |
| Smoke 1: launch to the location picker | ✅ **PASS** in 20 s. The API logged `GET /reference/provinces` and `/boundaries` from the emulator |
| Smoke 2: GPS → suggestion | ❌ `no suggestion within 60s`. `use-gps` was tapped, no `locate` request reached the API, no `locate-error` showed and there was no crash. No ANR dialog appeared (no NOTE lines) |

**Reading (inference):** the position never reached the app. Either location is off on the fresh AVD, or the fused provider never received the `adb emu geo fix`, so expo-location waits instead of failing. The available evidence cannot tell these apart:
- logcat holds only the last 400 lines and has no app lines;
- the view dump is cut at 6,000 characters;
- the AVD's location mode is not recorded.

The runner had **7.7 GiB** of RAM (not 16), which explains iteration 5.

**Decision:** WP-0027 stops, as its circuit breaker requires, with status `BLOCKED_BY_EXTERNAL_AUTHORITY`. Resuming needs the operator to choose one of:
1. a new bounded WP for the GPS step: enable location via `adb shell cmd location set-location-enabled true`, an app-filtered logcat, the full dump;
2. make step 2 informational while step 1 gates;
3. leave the leg red and non-required until then.

I will not weaken or skip the test on my own authority.

### Web E2E on `672c360` (run 42060469359): one desktop failure, cause not yet provable

- **Result:** `[desktop] location-picker.spec.ts:38` (map pick) failed; it passed on mobile-web in the same run, and 71/72 passed overall. The suggestion never appeared within 5 s.
- **Page at failure:** "Finding location…", so the click was received and `pick()` started a `locate` request.
- **Server side:** the API logged no `locate` for that test, even afterwards, and there were no proxy or 5xx errors.
- **Hypothesis rejected:** connection-pool saturation by map tiles. The style has no tile server; only two GeoJSON requests go to the same origin.
- **Bounded evidence step:** the map-pick test now records the browser's own view of reference-API traffic (sent, finished with status, or failed with the browser's error text, with timings) and puts it in the failure message. Verified locally by forcing a failure.

No speculative fix and no timeout increase until the record shows where the request stalls. One more failure gives the evidence; a pass leaves the item open with the instrumentation in place.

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
