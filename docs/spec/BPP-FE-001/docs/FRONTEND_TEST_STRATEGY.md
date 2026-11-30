# FE-15 — Frontend test strategy

> BPP-FE-001 | v1.0.0-rc.4 | Candidate only | Phase 1 | Sources: BPP-UX-001, BPP-CONTRACT-001 rc.3, BPP-BASE-001, BPP-G0-001 and BPP-ENG/OPS-001. No runtime or stakeholder approval.

## TDD and gates
Discover repository commands at G0. Write failing test for behavior, confirm intended failure, implement minimal code, refactor and rerun focused/full suites. Candidate tools Vitest/Jest, Testing Library, Playwright, axe; select after compatibility review. Use real adapter against disposable test API for integration; mock only external boundaries. Synthetic tenants A/B and revoked user; no real titles or customer information. Each task evidence captures exact SHA, command, expected/actual, artifact and independent reviewer. No tests executed in this documentation release.

| Test | Scenario | Expected | Gate |
| --- | --- | --- | --- |
| FE-T01 | OIDC callback replay/CSRF | Denied; no token leak | G1 |
| FE-T02 | Workspace switch delayed response | No old tenant state | G1 |
| FE-T03 | Direct foreign resource | Generic unavailable | G1 |
| FE-T04 | Capability denied action | No API request; direct request denied | G1 |
| FE-T05 | Property wizard save/reload | Scoped draft and validation | G2 |
| FE-T06 | GIS invalid topology | Server rejects; draft retained | G2 |
| FE-T07 | Document quarantine | No preview or original download | G3 |
| FE-T08 | Tax self approval | Rejected; balance unchanged | G4 |
| FE-T09 | Share masking and revoked token | No forbidden fields; online denial | G5 |
| FE-T10 | PDF download after revoke | Broker denies | G5 |
| FE-T11 | Governance withdrawal | No future unauthorized use | G6 |
| FE-T12 | Lao keyboard and zoom | Accessible and no clipped text | G7 |
| FE-T13 | API contract all 78 | Exact path, schema, headers, errors | G0/G1–G6 |
| FE-T14 | Back/forward logout | No private cached payload | G1 |
| FE-T15 | Retry after timeout | No duplicate command | G2–G6 |

Map FE-A01–16 to these scenarios and original UX/SDD/OPS tests; preserve source IDs. Browser tests capture console/network with sensitive data scrubbed. Independent QA verifies exact artifact; P0 failures block release.
