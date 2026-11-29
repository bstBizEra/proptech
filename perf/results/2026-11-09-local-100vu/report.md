# Load baseline 2026-11-09-local-100vu

- Revision `9aacd5c`, 2026-11-09T22:31:21Z
- 100 virtual users over 20 accounts; warm-up 30 s, measured 180 s; think time 1.0–3.0 s
- Machine: 4 CPUs, 15.7 GiB; API: uvicorn, 1 process (dev default)
- Requests counted: 8630 (47.9 per second)

## Verdicts

| Requirement | Threshold | Measured | Samples | Verdict |
| --- | --- | --- | --- | --- |
| NFR-PRF-01 API read latency p95 | p95 < 500 ms | p95 44 ms | 7899 | **PASS** |
| NFR-PRF-02 valuation calculation p95 | p95 < 5000 ms | p95 83 ms | 142 | **PASS** |
| NFR-REL-01 API 5xx rate | < 1.0% | 0.0% (0 of 8630) | 8630 | **PASS** |

NFR-PRF-03 (≥ 100 concurrent users within NFR-PRF-01): **PASS** at 100 virtual users.

## Per request

| Request | Count | p50 ms | p95 ms | p99 ms | max ms | 4xx | 5xx | no answer |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `GET /assets` | 1043 | 22 | 42 | 68 | 211 | 0 | 0 | 0 |
| `GET /assets/{id}` | 940 | 30 | 55 | 97 | 188 | 0 | 0 | 0 |
| `GET /assets/{id}/valuation-eligibility` | 531 | 20 | 40 | 81 | 157 | 0 | 0 | 0 |
| `GET /assets/{id}/valuations` | 515 | 20 | 40 | 83 | 205 | 0 | 0 | 0 |
| `GET /me` | 959 | 11 | 22 | 42 | 116 | 0 | 0 | 0 |
| `GET /notifications` | 1064 | 14 | 30 | 80 | 179 | 0 | 0 | 0 |
| `GET /profile` | 677 | 13 | 30 | 58 | 124 | 0 | 0 | 0 |
| `GET /reference/boundaries?level=provinces` | 456 | 40 | 61 | 125 | 173 | 0 | 0 | 0 |
| `GET /reference/locate` | 871 | 8 | 17 | 83 | 154 | 589 | 0 | 0 |
| `GET /reference/provinces` | 750 | 7 | 16 | 33 | 140 | 0 | 0 | 0 |
| `GET /reference/provinces/{id}/districts` | 682 | 8 | 18 | 78 | 146 | 0 | 0 | 0 |
| `POST /assets/{id}/valuations` | 142 | 43 | 83 | 110 | 167 | 0 | 0 | 0 |

4xx answers are the API's rules working (for example a valuation refused by the daily quota); they are listed, not counted as failures.
