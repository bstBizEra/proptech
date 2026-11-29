# Load baseline 2026-11-09-local-stress-300vu

- Revision `9aacd5c`, 2026-11-09T22:18:25Z
- 300 virtual users over 20 accounts; warm-up 30 s, measured 120 s; think time 0.3–0.9 s
- Machine: 4 CPUs, 15.7 GiB; API: uvicorn, 1 process (dev default)
- Requests counted: 1477 (12.3 per second)

## Verdicts

| Requirement | Threshold | Measured | Samples | Verdict |
| --- | --- | --- | --- | --- |
| NFR-PRF-01 API read latency p95 | p95 < 500 ms | p95 29845 ms | 2 | **INSUFFICIENT** |
| NFR-PRF-02 valuation calculation p95 | p95 < 5000 ms | — | 0 | **INSUFFICIENT** |
| NFR-REL-01 API 5xx rate | < 1.0% | 99.865% (1475 of 1477) | 1477 | **FAIL** |

NFR-PRF-03 (≥ 100 concurrent users within NFR-PRF-01): **INSUFFICIENT** at 300 virtual users.

## Per request

| Request | Count | p50 ms | p95 ms | p99 ms | max ms | 4xx | 5xx | no answer |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `GET /assets` | 186 | 30004 | 30007 | 30024 | 30025 | 0 | 0 | 186 |
| `GET /assets/{id}` | 151 | 30004 | 30005 | 30011 | 30031 | 0 | 0 | 150 |
| `GET /assets/{id}/valuation-eligibility` | 88 | 30004 | 30006 | 30013 | 30013 | 0 | 0 | 88 |
| `GET /assets/{id}/valuations` | 94 | 30004 | 30006 | 30024 | 30024 | 0 | 0 | 94 |
| `GET /me` | 168 | 30004 | 30006 | 30009 | 30009 | 0 | 0 | 168 |
| `GET /notifications` | 200 | 30004 | 30006 | 30013 | 30021 | 0 | 0 | 200 |
| `GET /profile` | 109 | 30004 | 30006 | 30012 | 30018 | 0 | 0 | 109 |
| `GET /reference/boundaries?level=provinces` | 72 | 30004 | 30006 | 30011 | 30011 | 0 | 0 | 72 |
| `GET /reference/locate` | 127 | 30004 | 30007 | 30014 | 30016 | 0 | 0 | 127 |
| `GET /reference/provinces` | 112 | 30004 | 30007 | 30010 | 30015 | 0 | 0 | 112 |
| `GET /reference/provinces/{id}/districts` | 112 | 30004 | 30006 | 30008 | 30010 | 0 | 0 | 111 |
| `POST /assets/{id}/valuations` | 58 | 30004 | 30009 | 30037 | 30037 | 0 | 0 | 58 |

4xx answers are the API's rules working (for example a valuation refused by the daily quota); they are listed, not counted as failures.
