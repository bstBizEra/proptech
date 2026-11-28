# ROUND-0042: first load baseline, and the deadlock it found (WP-0045, WP-0046)

## Why

The PRD's performance and reliability thresholds had never been measured. The operator chose the load baseline (Option A).

## Harness (WP-0045)

`perf/load_baseline.py` uses the real identity provider and API:
- **Sign-in:** the mobile app's flow (authorization code + PKCE).
- **Accounts:** fresh for each run, each with a verified asset set up through the API.
- **Load:** virtual users browse with pauses; the warm-up is excluded from the results.
- **Verdicts:** PASS, FAIL or INSUFFICIENT for each requirement.
- **Reports:** state the machine and the code revision.

## Results (local: one 4-CPU machine, one API process, database pool 15)

| Run | Read p95 (limit 500 ms) | Valuation p95 (limit 5 s) | Failed requests (limit < 1%) | Verdict |
| --- | --- | --- | --- | --- |
| 100 users, 1–3 s pauses (PRD load) | 43 ms | 105 ms (142 samples) | 0 of 8,635 | **All PASS**, NFR-PRF-03 included |
| 300 users, 0.3–0.9 s pauses (about 6× load) | — | — | **1,475 of 1,477 unanswered** | **API hung** |

## Defect found: the API deadlocks under a burst (WP-0046)

**What happened at 300 users:**
- The API stopped answering while its CPU stayed idle.
- It did not recover after the load ended: `/health` still hung.
- 11 database connections sat "idle in transaction" for more than 100 s.
- The log showed: "QueuePool limit of size 5 overflow 10 reached".

**Cause:**
- The per-request database connection was a synchronous `yield` dependency, so it was taken *and returned* on the 40 shared worker threads.
- Once every thread was waiting for a connection, no finished request could return one.
- In production, one traffic spike would take the service down until a restart.

**Fix:**
- A request waits for a connection in the event loop, on a semaphore sized to the pool, so no thread is held while waiting.
- The connection is taken and returned on a dedicated thread set.
- After 10 s the API answers `503 SERVICE_BUSY` with Retry-After 5. Clients show a "very busy, wait a few seconds" message instead of the storage error.

| Check | Before the fix | After the fix |
| --- | --- | --- |
| 300-user stress | 1,475 of 1,477 unanswered; hung afterwards | 0 of 11,314 failed, 94 per second, read p95 6.4 s (saturated); answered in 6 ms right afterwards |
| 100-user baseline | read p95 43 ms | read p95 44 ms, valuation p95 83 ms: no regression |
| Regression test (2-connection pool, 3 threads, 40 requests) | 2 failed: pool timeout | 3/3 pass |

## Verification

| Check | Result |
| --- | --- |
| API + database suite | 560/560 |
| Harness tests | 8; 7/7 verdict mutants caught |
| Pool tests | 3; fail on the old code |
| Clients | api-client 106, web 24, mobile 80; typecheck ✅ |
| Lao review package | Regenerated (857 rows: `errBusy` added, unreviewed) |

## Learning

- **A pass with a wide margin says nothing about the limit.** The 100-user run passed comfortably. Only the step beyond it showed that the failure mode was a hang with no recovery, rather than slowdown.
- **Synchronous `yield` dependencies that hold pooled resources are unsafe under thread exhaustion.** Waiting for the resource must not hold a worker thread, and returning it must not need one.

## Open

- **Production capacity:** several API processes, the production pool size and the database connection limit belong to Stage 11, on the target environment.
- **Load through the web BFF:** not measured yet.
- **CI:** one run, pending the operator's go-ahead.

## CI result (run 44589944399, `bd75543`)

| Job | Result |
| --- | --- |
| API | ✅ (harness tests, Lao package check) |
| Database | ✅ 296 passed: **but not the new pool tests** |
| Clients | ✅ |
| Web E2E | ✅ |
| Android | ✅ |

**Gap found while checking the result:**
- The CI database job lists its test files by name, and `test_db_pool_db.py` was not on the list.
- So it was skipped in the API job (no database there) and never ran in the database job.
- Green CI therefore said nothing about the deadlock fix. It had been verified only locally.

**Fix:**
- The file is added to the job.
- A new check, `test_ci_db_suite.py`, fails whenever a test file that reads `TEST_DATABASE_URL` is missing from the job. It failed before the change, naming only this file, and passes after it.
- The job's list run locally: 299 passed.

**Closed:** WP-0044 and WP-0045, on this run. **WP-0046 stays open** until CI runs its test.

**Learning:**
- Check that a new test actually *ran* in CI, not only that CI is green.
- Unpushed commits do not survive a rebuild of the cloud container: the two commits holding this fix were lost on 2026-11-28 and recreated.

