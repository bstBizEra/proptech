# Load baseline 20270102-130739

- Revision `8a5c299+uncommitted`, 2027-01-02T13:09:20Z
- 100 virtual users over 20 accounts; warm-up 15 s, measured 75 s; think time 1.0–3.0 s
- Machine: 4 CPUs, 15.7 GiB; API: uvicorn, 1 process (dev default)
- Requests counted: 3682 (49.1 per second)

## Verdicts

| Requirement | Threshold | Measured | Samples | Verdict |
| --- | --- | --- | --- | --- |
| NFR-PRF-01 API read latency p95 | p95 < 500 ms | p95 67 ms | 3298 | **PASS** |
| NFR-PRF-02 valuation calculation p95 | p95 < 5000 ms | p95 96 ms | 148 | **PASS** |
| NFR-REL-01 API 5xx rate | < 1.0% | 0.0% (0 of 3682) | 3682 | **PASS** |

NFR-PRF-03 (≥ 100 concurrent users within NFR-PRF-01): **PASS** at 100 virtual users.

## Per request

| Request | Count | p50 ms | p95 ms | p99 ms | max ms | 4xx | 5xx | no answer |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `GET /assets` | 235 | 24 | 49 | 93 | 164 | 0 | 0 | 0 |
| `GET /assets/{id}` | 228 | 31 | 71 | 90 | 211 | 0 | 0 | 0 |
| `GET /assets/{id}/valuation-eligibility` | 188 | 30 | 63 | 177 | 233 | 0 | 0 | 0 |
| `GET /assets/{id}/valuations` | 181 | 21 | 48 | 90 | 147 | 0 | 0 | 0 |
| `GET /market/price-map` | 207 | 67 | 109 | 150 | 249 | 0 | 0 | 0 |
| `GET /me` | 402 | 11 | 30 | 71 | 185 | 0 | 0 | 0 |
| `GET /notifications` | 456 | 15 | 41 | 98 | 148 | 0 | 0 | 0 |
| `GET /posts` | 219 | 24 | 41 | 75 | 148 | 0 | 0 | 0 |
| `GET /profile` | 292 | 13 | 35 | 62 | 194 | 0 | 0 | 0 |
| `GET /reference/boundaries?level=provinces` | 183 | 45 | 59 | 104 | 105 | 0 | 0 | 0 |
| `GET /reference/locate` | 349 | 9 | 23 | 53 | 86 | 236 | 0 | 0 |
| `GET /reference/provinces` | 327 | 8 | 19 | 45 | 75 | 0 | 0 | 0 |
| `GET /reference/provinces/{id}/districts` | 267 | 8 | 21 | 33 | 42 | 0 | 0 | 0 |
| `POST /assets/{id}/valuations` | 148 | 52 | 96 | 148 | 195 | 0 | 0 | 0 |

4xx answers are the API's rules working (for example a valuation refused by the daily quota); they are listed, not counted as failures.
