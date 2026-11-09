# Load baseline (WP-0045)

`load_baseline.py` measures the API against the PRD's performance and reliability requirements:

| Requirement | Threshold |
| --- | --- |
| NFR-PRF-01 | API reads p95 < 500 ms |
| NFR-PRF-02 | Valuation calculation p95 < 5 s |
| NFR-PRF-03 | ≥ 100 concurrent users, still within NFR-PRF-01 |
| NFR-REL-01 | API 5xx < 1% |

It uses the real identity provider and API, with no shortcut and no rule relaxed:
- **Accounts:** it creates fresh load-test accounts for each run, so the valuation quota (10 per account per day) is respected.
- **Sign-in:** each account signs in the way the mobile app does (authorization code + PKCE).
- **Setup:** each account registers a land asset, and `admin.test` verifies it.
- **Load:** virtual users browse with 1–3 s pauses and sometimes request a valuation.

## Verdicts

Each requirement gets PASS, FAIL or **INSUFFICIENT** (too few samples for a p95: fewer than 20). A 4xx answer is the API's rules working, so it is listed but not counted as a failure. A request with no answer counts as a failure.

## Run it

Stack up: API on :8000, Keycloak on :8080, S3, ClamAV. The database must already hold verified market prices for Sanamxay; the web E2E valuation spec creates them. The run stops at setup if a valuation cannot be issued.

```
set -a; . <dev env>; set +a     # PROPTECH_DEV_USER_PASSWORD, KC_BOOTSTRAP_ADMIN_USERNAME / _PASSWORD
uv run --with httpx==0.28.1 python -I perf/load_baseline.py --vus 100 --duration 180 --out perf/results/<name>
```

Each run writes `report.json` and `report.md`. Both state the machine (CPUs, memory), the API's process model and the code revision. `+uncommitted` means the working tree differed from that revision.

## Reading the numbers

A run on one machine measures that machine. The local baseline puts the load generator, the API (one uvicorn process), PostgreSQL, Keycloak, S3 and ClamAV on the same 4 CPUs. It shows the code's behaviour and where it breaks, not production capacity. Production capacity is measured on the production-like environment at Stage 11.

Results: [`results/README.md`](results/README.md).
