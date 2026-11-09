# Load baseline 2026-11-09-local-100vu

- Revision `9aacd5c`, 2026-11-09T22:15:05Z
- 100 virtual users over 20 accounts; warm-up 30 s, measured 180 s; think time 1.0–3.0 s
- Machine: 4 CPUs, 15.7 GiB; API: uvicorn, 1 process (dev default)
- Requests counted: 8635 (48.0 per second)

## Verdicts

| Requirement | Threshold | Measured | Samples | Verdict |
| --- | --- | --- | --- | --- |
| NFR-PRF-01 API read latency p95 | p95 < 500 ms | p95 43 ms | 7904 | **PASS** |
| NFR-PRF-02 valuation calculation p95 | p95 < 5000 ms | p95 105 ms | 142 | **PASS** |
| NFR-REL-01 API 5xx rate | < 1.0% | 0.0% (0 of 8635) | 8635 | **PASS** |

NFR-PRF-03 (≥ 100 concurrent users within NFR-PRF-01): **PASS** at 100 virtual users.

## Per request

| Request | Count | p50 ms | p95 ms | p99 ms | max ms | 4xx | 5xx | no answer |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `GET /assets` | 1044 | 21 | 42 | 77 | 129 | 0 | 0 | 0 |
| `GET /assets/{id}` | 940 | 28 | 49 | 90 | 210 | 0 | 0 | 0 |
| `GET /assets/{id}/valuation-eligibility` | 533 | 20 | 48 | 83 | 186 | 0 | 0 | 0 |
| `GET /assets/{id}/valuations` | 514 | 20 | 38 | 70 | 261 | 0 | 0 | 0 |
| `GET /me` | 960 | 11 | 24 | 56 | 173 | 0 | 0 | 0 |
| `GET /notifications` | 1064 | 14 | 29 | 70 | 166 | 0 | 0 | 0 |
| `GET /profile` | 679 | 13 | 29 | 71 | 147 | 0 | 0 | 0 |
| `GET /reference/boundaries?level=provinces` | 456 | 39 | 62 | 129 | 173 | 0 | 0 | 0 |
| `GET /reference/locate` | 871 | 8 | 17 | 23 | 447 | 589 | 0 | 0 |
| `GET /reference/provinces` | 750 | 7 | 16 | 30 | 109 | 0 | 0 | 0 |
| `GET /reference/provinces/{id}/districts` | 682 | 8 | 17 | 23 | 60 | 0 | 0 | 0 |
| `POST /assets/{id}/valuations` | 142 | 42 | 105 | 144 | 284 | 0 | 0 | 0 |

4xx answers are the API's rules working (for example a valuation refused by the daily quota); they are listed, not counted as failures.
