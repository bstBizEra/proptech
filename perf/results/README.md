# Load runs

All runs were on one 4-CPU, 15.7 GiB machine. The load generator, API (uvicorn, 1 process, database pool 5 + 10), PostgreSQL, Keycloak, S3 and ClamAV all ran on it.

| Run | API code | Users, pauses | Result |
| --- | --- | --- | --- |
| `2026-11-09-local-100vu-before-fix` | `9aacd5c` | 100, 1–3 s | All four PASS: read p95 43 ms, valuation p95 105 ms (142 samples), 0 of 8,635 failed |
| `2026-11-09-local-stress-300vu-before-fix` | `9aacd5c` | 300, 0.3–0.9 s | **The API stopped answering**: 1,475 of 1,477 requests got no answer within 30 s while the CPU idled, and `/health` still hung after the load stopped. Database pool deadlock, fixed by WP-0046. |
| `2026-11-09-local-stress-300vu-fixed` | `9aacd5c` + WP-0046 (uncommitted at run time) | 300, 0.3–0.9 s | Every request answered (0 of 11,314 failed, 94 per second), read p95 6.4 s: one process saturated, as expected at about 6× the PRD load. Recovered at once afterwards. |
| `2026-11-09-local-100vu` | `9aacd5c` + WP-0046 (uncommitted at run time) | 100, 1–3 s | All four PASS: read p95 44 ms, valuation p95 83 ms (142 samples), 0 of 8,630 failed. No change from before the fix. |
| `2027-01-02-local-100vu-national-data` | `8a5c299` + WP-0164 (uncommitted at run time) | 100, 1–3 s | All four PASS with 20,000 posts, 20,000 assets and 15,000 checked prices added to the database: read p95 67 ms, valuation p95 96 ms (148 samples), 0 of 3,682 failed. Posts and the price map are in the mix for the first time. Warm-up 15 s, measured 75 s. |

The two 2026 runs marked uncommitted ran on the WP-0046 fix before it was committed. The harness has recorded `+uncommitted` in such cases since then.
