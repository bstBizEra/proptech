# Load baseline 2026-11-09-local-stress-300vu-fixed

- Revision `9aacd5c`, 2026-11-09T22:27:26Z
- 300 virtual users over 20 accounts; warm-up 30 s, measured 120 s; think time 0.3–0.9 s
- Machine: 4 CPUs, 15.7 GiB; API: uvicorn, 1 process (dev default)
- Requests counted: 11314 (94.3 per second)

## Verdicts

| Requirement | Threshold | Measured | Samples | Verdict |
| --- | --- | --- | --- | --- |
| NFR-PRF-01 API read latency p95 | p95 < 500 ms | p95 6351 ms | 10445 | **FAIL** |
| NFR-PRF-02 valuation calculation p95 | p95 < 5000 ms | p95 4034 ms | 47 | **PASS** |
| NFR-REL-01 API 5xx rate | < 1.0% | 0.0% (0 of 11314) | 11314 | **PASS** |

NFR-PRF-03 (≥ 100 concurrent users within NFR-PRF-01): **FAIL** at 300 virtual users.

## Per request

| Request | Count | p50 ms | p95 ms | p99 ms | max ms | 4xx | 5xx | no answer |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `GET /assets` | 1430 | 1972 | 6657 | 8735 | 14909 | 0 | 0 | 0 |
| `GET /assets/{id}` | 1184 | 2015 | 6300 | 8624 | 15853 | 0 | 0 | 0 |
| `GET /assets/{id}/valuation-eligibility` | 686 | 1974 | 6253 | 8591 | 11795 | 0 | 0 | 0 |
| `GET /assets/{id}/valuations` | 707 | 1976 | 6522 | 9221 | 14521 | 0 | 0 | 0 |
| `GET /me` | 1215 | 1893 | 6342 | 8394 | 15332 | 0 | 0 | 0 |
| `GET /notifications` | 1498 | 1931 | 6438 | 8554 | 15939 | 0 | 0 | 0 |
| `GET /profile` | 947 | 1934 | 6603 | 8491 | 14071 | 0 | 0 | 0 |
| `GET /reference/boundaries?level=provinces` | 552 | 1904 | 5837 | 7928 | 13170 | 0 | 0 | 0 |
| `GET /reference/locate` | 1175 | 1860 | 6317 | 8412 | 14487 | 821 | 0 | 0 |
| `GET /reference/provinces` | 953 | 1854 | 6114 | 7968 | 12553 | 0 | 0 | 0 |
| `GET /reference/provinces/{id}/districts` | 919 | 1864 | 5891 | 8006 | 13034 | 0 | 0 | 0 |
| `POST /assets/{id}/valuations` | 48 | 2093 | 4034 | 8773 | 8773 | 1 | 0 | 0 |

4xx answers are the API's rules working (for example a valuation refused by the daily quota); they are listed, not counted as failures.
