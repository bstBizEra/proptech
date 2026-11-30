# BE-17 — Backend performance

> BPP-BE-001 | v1.0.0-rc.5 | Candidate, not approved or runtime verified.

Candidate inherited budgets: property reads p95 <=500ms, writes <=1s, GIS search <=1.5s, PDF <=30s, unexpected errors <1%; synthetic 10,000 records and 1/5/20/50 concurrent users. Not measured or approved. Define workload mix, query filters, warm/cold, tenant skew and hardware; capture p50/p95/p99, throughput, pool saturation, lock waits, queue lag and memory. Use bounded cursor pagination, explicit projections, composite tenant indexes, GiST spatial indexes and query plan review. No caching across tenants; capability and policy changes invalidate scoped projections. Avoid N+1 via authorized batch ports. Set statement, transaction and worker timeouts only after workload review. Never disable security to improve results. Compare baseline and candidate on same fixtures; report regressions and approve capacity before pilot.
