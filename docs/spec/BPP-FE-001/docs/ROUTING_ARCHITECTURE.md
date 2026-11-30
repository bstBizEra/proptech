# FE-03 — Routing and layout architecture

> BPP-FE-001 | v1.0.0-rc.4 | Candidate only | Phase 1 | Sources: BPP-UX-001, BPP-CONTRACT-001 rc.3, BPP-BASE-001, BPP-G0-001 and BPP-ENG/OPS-001. No runtime or stakeholder approval.

## Route registry
Preserve UX01–UX17; use opaque workspace identifiers and path parameters validated on server. Auxiliary routes do not introduce screen IDs. UX18 stays unavailable. Layouts perform authorization before fetching data; route handlers recheck on each request. No redirect into a different workspace on denial. Callback only accepts validated same-origin return paths, never raw external URLs.

| Screen | Route | Access | Operations |
| --- | --- | --- | --- |
| UX01 | /onboarding | identity | SDD_01, SDD_02, GAP_02 |
| UX02 | /w/{w}/ | tenant | GAP_14, GAP_01, GAP_43 |
| UX03 | /w/{w}/properties | tenant | SDD_04 |
| UX04 | /w/{w}/properties/new | tenant | SDD_05, SDD_07, SDD_10, GAP_10, SDD_15 |
| UX05 | /w/{w}/properties/{id} | tenant | SDD_06, SDD_07, SDD_08, GAP_10, GAP_11, GAP_12, SDD_09, GAP_18, GAP_19, GAP_20, GAP_21 |
| UX06 | /w/{w}/properties/{id}/documents | tenant | SDD_15, SDD_16, SDD_17, SDD_18, GAP_15, GAP_16, GAP_17 |
| UX07 | /w/{w}/properties/{id}/geometry | tenant | SDD_10, SDD_11, SDD_12, SDD_13, SDD_14, GAP_21, GAP_22, GAP_23 |
| UX08 | /w/{w}/properties/{id}/tax | tenant | SDD_19, SDD_20, SDD_21, SDD_22, GAP_26, GAP_27, GAP_28 |
| UX09 | /w/{w}/properties/{id}/sharing | tenant | SDD_23, SDD_24, SDD_25, SDD_27, SDD_28, GAP_29, GAP_30, GAP_31 |
| UX10 | /p/{token} | public_broker_disabled | SDD_26 |
| UX11 | /w/{w}/settings/members | tenant | SDD_03, GAP_03, GAP_04, GAP_05, GAP_06, GAP_07, GAP_08, GAP_09, GAP_43 |
| UX12 | /w/{w}/settings/governance | tenant | SDD_30, SDD_31, SDD_32, SDD_33, SDD_34, GAP_36, GAP_37, GAP_38, GAP_39 |
| UX13 | / | public_static | static |
| UX14 | /w/{w}/directory | tenant | SDD_11, SDD_12 |
| UX15 | /w/{w}/properties/{id}/survey | tenant | SDD_06, SDD_07, SDD_10, GAP_21, SDD_13, SDD_14, GAP_22, SDD_15, SDD_16, GAP_15, GAP_17 |
| UX16 | /w/{w}/exports/{id} | tenant | SDD_28, GAP_32, GAP_33 |
| UX17 | /w/{w}/properties/{id}/prices | tenant | SDD_29, GAP_34, GAP_35 |

Auxiliary /sign-in, /auth/callback, /services, /w/{w}/map, /w/{w}/settings/audit are proposals. /p/{token} never mounts private shell; generic unavailable on expired/revoked token. Use no-store, noindex and no-referrer; redact token paths at proxy and telemetry. Loading and error boundaries must not expose names before authorization. Route group names do not become URL segments.

## Acceptance FE-A03
Direct deep links, back/forward, refresh, invalid workspace, stale membership and denied tabs do not disclose data; URL encoding rejects malformed IDs. Test static /new before dynamic property route; preserve authorized return target only.
