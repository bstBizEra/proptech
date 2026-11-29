# PropTech Backlog — Decomposition of PRD v1.0.0

**Stage 3 artifact** · WP-0005 · 2026-08-19 · Source: [PRD](../prd/prd.md) · Trace vocabulary: story IDs `S-<epic>-<n>`, every story cites its FR/NFR and test obligation.

## Epics

| Epic | Scope | Requirements | State |
| --- | --- | --- | --- |
| E1 Identity & Access | Registration, verification, account states, lockout, sessions | FR-REG-01..04, NFR-SEC-02 | Mechanism-neutral until C-2 ruling (Stage 4) |
| E2 Profiles & Verification | Individual/org profiles, verification levels | FR-PRO-01..03 | Ready after E1 |
| E3 Reference & Geo Data *(enabler)* | Provinces/districts/villages (effective-dated), land types, admin gating | FR-AUD-02, EC-03 | **Ready now** — no dependencies |
| E4 Asset & Portfolio | Asset creation, typed relationships, claims, portfolio | FR-AST-01..04 | Service-level ready after E3; user-bound parts need E1 |
| E5 Land-Title Capture | LTD identity, Sections 01–08, invariants, duplicates, field verification | FR-TTL-01..07 | Service-level ready after E3 |
| E6 Documents & Evidence | Object storage, signed URLs, scan status | FR-DOC-01..03 | After E4 (subjects must exist) |
| E7 Valuation | Persistence around the VERIFIED engine: requests, snapshots, results, reference prices | FR-VAL-01..06 | Engine VERIFIED; persistence after E4/E5 |
| E8 Audit Spine | Append-only audit events wired through every mutation | FR-AUD-01 | Cross-cutting; starts with first table |
| E9 Platform Enablers | Observability, deploy, backup/restore, CI extension | NFR-AVL/REL/REC/PRF | Stages 7/11 |

**Spikes:** SPK-1 Lao-script PDF/shaping proof (de-risks R2 reports; charter risk) · SPK-2 OTP/SMS delivery options for FR-REG-02 (**new external fact EF-08**: an SMS provider for Lao numbers — operator choice + credentials required; until resolved, verification runs in dev-mode code channel) · SPK-3 adversarial breaker exercise (condition C-3).

## Stories (P1 set; one line each, acceptance = cited FR's criterion + named test)

| ID | Story | Trace | Test obligation |
| --- | --- | --- | --- |
| S-E3-01 | Geo tables + migration (provinces/districts/villages, effective-dated, name_lo/name_en) | EC-03, FR-PRO-01 | migration test; hierarchy FK test — **DONE (WP-0010)**: migration 0002 + optional sub-district tier |
| S-E3-02 | Seed Lao provinces/districts with provenance-tagged reference data (verification_status per row) | EC-03 | seed idempotency + provenance-fields test — **DONE (WP-0010)**: 18/148 NGD; district Lao names from OCHA COD-AB 148/148 (WP-0041); villages/POIs via tested importers (data load pending EF-12/network) |
| S-E3-04 | Location-selection API: cascading lists, boundary GeoJSON, map-pick locate, POI proximity | FR-PRO-01, FR-VAL-08 | **DONE (WP-0010)** — 18 DB tests |
| S-VS5-01 | Location picker on web + mobile (shared state machine, MapLibre, GPS, suggest→confirm) | FR-PRO-01, NFR-I18-01, NFR-ACC-01 | **DONE as PoC (WP-0011)**: Playwright 8/8, Expo screen tests 4/4, Android+iOS bundles; device run open (TCP-C1) |
| S-E3-03 | Reference-data admin endpoints, role-gated + audited | FR-AUD-02 | non-admin 403 test; version-history test — **DONE (WP-0033)**: migration 0014 trigger + revision history, admin API with maker-checker, /admin section; 8 DB tests, E2E 4; rejected / retired villages admin view (WP-0035); village search across districts (WP-0036) |
| S-E1-01 | Account entity + state machine (5 states, audited transitions) | FR-REG-01/03 | illegal-transition tests |
| S-E1-02 | Registration endpoint + consent record + Lao/English preference | FR-REG-01 | E2E create; consent persisted |
| S-E1-03 | Contact verification flow (dev-mode channel until EF-08) | FR-REG-02 | unverified-cannot-act test |
| S-E1-04 | Login, sessions/tokens per C-2 ruling, lockout 5/15min | FR-REG-04 | 6th-attempt-locked test — **DONE (WP-0012)**: OIDC web BFF + mobile PKCE; lockout verified at IdP |
| S-E1-05 | Lao login theme for the IdP (messages + fonts) | NFR-I18-01, C-8 | Lao rendering on login/registration pages — **DONE (WP-0032)** sign-in journeys in Lao by default, English on request; registration pages follow with S-E1-06 |
| S-E1-06 | Registration fields per FR-REG-01 (username + mobile number, optional email) in the IdP user profile; SMS OTP when EF-08 resolves | FR-REG-01/02, C-8 | registration E2E; unverified-cannot-create-asset test |
| S-E2-01 | Individual profile CRUD, Lao-text byte-exact, geo-FK address | FR-PRO-01 | round-trip + Lao preservation test — **DONE (WP-0013)**; concurrent first save made safe (WP-0029) |
| S-E2-02 | Verification levels + evidence-linked level decisions | FR-PRO-03 | self-escalation-rejected test — **DONE (WP-0013)**, API; admin console next |
| S-E4-01 | Asset entity + typed party relationships (8 roles, effective-dated); no owner column on asset | FR-AST-01 | schema + relationship tests — **DONE (WP-0017)** |
| S-E4-02 | Asset creation paths (manual, LTD-id, claim) with source recorded | FR-AST-02 | per-path creation tests — **DONE (WP-0017 manual + LTD-id; WP-0019 claim-existing request path)** |
| S-E4-03 | Ownership claims PENDING + evidence-linked verification decisions | FR-AST-03 | claim-without-evidence-stays-PENDING test — **DONE (WP-0017 API, WP-0018 admin web queue)** |
| S-E4-04 | Portfolio query via active relationships only | FR-AST-04, NFR-SEC-02 | asset-id-enumeration 403 test — **DONE (WP-0017)** |
| S-E5-01 | Parcel + title + party tables per DB design; LTD canonical/display; surrogate PKs | FR-TTL-01..03 | uniqueness, PK, INV-LTD-03 tests — **DONE (WP-0017)** |
| S-E5-02 | Sections 01–08 field capture with §32 mapping | FR-TTL-02 | field-inventory test — **DONE (WP-0017)** |
| S-E5-03 | Title-party roles + SPOUSE≠CO_OWNER + share arithmetic (≤100, NULL) | FR-TTL-04/05 | INV-LTD-05/10 property tests — **DONE (WP-0017)** API + DB trigger |
| S-E5-04 | Duplicate fingerprint + match classes, no merge API | FR-TTL-06 | golden duplicate fixtures — **DONE (WP-0017)** 12 golden fixtures |
| S-E5-05 | Field-level verification state machine | FR-TTL-07 | per-domain state tests — **DONE (WP-0017 API, WP-0018 admin web review)** |
| S-E6-01 | Object upload: digest, limits, metadata, private bucket (S3-compatible; SeaweedFS in dev/CI) | FR-DOC-01 | digest round-trip; public-access-fails test — **DONE (WP-0016)** |
| S-E6-02 | Signed-URL issuance bound to relationships, short expiry | FR-DOC-02 | expiry + foreign-user tests — **DONE (WP-0016)** 60 s URLs, mandate evidence private to its holder |
| S-E6-03 | Malware scan status gate (ClamAV), rescan worker; admin decisions cite stored documents | FR-DOC-03, FR-PRO-03 | infected-never-stored + unscanned-not-served tests — **DONE (WP-0016)** |
| S-E6-04 | Mobile document upload (camera / files) | FR-DOC-01 | jest screen tests — **DONE (WP-0024)** deed, site and request evidence; server-side image location-metadata removal for all clients |
| S-E8-02 | In-app notifications of decisions (claims, link requests, new party on my asset, mandates, reviews) on web + mobile | FR-NTF-01 (proposed) | DB + screen tests, E2E inbox — **DONE (WP-0025)**; staff role granted / removed added (WP-0034); push/SMS blocked on credentials / C-8 |
| S-E8-03 | Push delivery foundation: device registry, once-only dispatcher with retries, Expo adapter, mobile opt-in — switched off until EAS credentials | FR-NTF-01 (proposed) | DB + adapter + screen tests, two-session lock test — **DONE (WP-0026)**; activation BLOCKED (external credential) |
| S-E8-04 | Valuation officer role separate from platform administration: market prices and valuation review vs. identity, claims, deeds, mandates; documents readable per role | NFR-SEC-02, PRD §2 | role-gate tests + mutants, E2E per role — **DONE (WP-0028)**; valuer licensing BLOCKED (external) |
| S-E8-05 | Separate valuer console: /valuer queue, market and case desk; /admin platform-admin only; header link per role; redirects from old URLs | NFR-SEC-02, PRD §2 | E2E per role + redirects — **DONE (WP-0030)**, CI pending runners |
| S-E8-06 | Staff role management: PropTech is the record for valuation_officer; propose / second-admin approve / revoke; IdP claim ignored; admins never create admins | NFR-SEC-02, FR-AUD-01, ADR-0001 am. 1 | DB rules + API + mutants + E2E — **DONE (WP-0031)**, CI pending runners |
| S-E7-01 | Reference-price versioned records with provenance | FR-VAL-05 | version-binding test — **DONE (WP-0021)** as stored market datasets bound by digest |
| S-E7-02 | Evaluation request + immutable snapshot + result persistence binding the engine's digests | FR-VAL-02/03 | supersession-chain test; recompute-equals-stored test — **DONE (WP-0021)** |
| S-E7-03 | Result presentation contract: inputs, adjustments, versions, bilingual §4.2 disclaimer | FR-VAL-04 | disclaimer-presence test — **DONE (WP-0021, web)** |
| S-E8-01 | Audit-event table + write-path helper; wired into every E1–E7 mutation | FR-AUD-01 | append-only test; coverage checklist test — **table + helper DONE (WP-0012)**; wiring continues per slice |

**A-1 stories (PRD v1.1, operator MVP directive 2026-10-28):**

| ID | Story | Trace | Test obligation |
| --- | --- | --- | --- |
| S-E2-03 | Organization profile + authorized representatives with evidence-linked mandates | FR-PRO-02 | round-trip; no-mandate-cannot-act test — **DONE (WP-0013)** creator mandate + admin decisions; invitations in WP-0014 |
| S-E2-04 | Admin review console (web) for mandates and verification levels | FR-PRO-03 | E2E: admin verifies, owner sees VERIFIED — **DONE (WP-0014)** queues, evidence + reason, decision history |
| S-E2-05 | Invite a representative (privacy-safe: invitation code, no person search) | FR-PRO-02 | E2E: invitee accepts; non-invitee cannot — **DONE (WP-0014)** one-time codes, throttled, inviter provenance |
| S-E2-06 | Mobile profile + company screens | FR-PRO-01/02 | jest screen tests — **DONE (WP-0015)** incl. invitations and accept; registered address web-only |
| S-E4-05 | Mobile asset screens: portfolio, detail with deed + review status, 3-step registration (map picker + Sections 01–08), link requests | FR-AST-01..04, FR-TTL-01/02 | jest screen tests + live smoke — **DONE (WP-0020)**; document upload (camera/files) next |
| S-E7-04 | Market-evidence aggregation domain module (MKT-R1-1.0) | FR-MKT-03..05 | **DONE (WP-0008)** — hand-derived vector, poisoning, insufficiency tests |
| S-E7-05 | Criteria catalog, POI level and building depreciation (RS-MVP-1.0) | FR-VAL-07..09 | **DONE (WP-0008)** — catalog, guard-band, POI, depreciation tests |
| S-E7-06 | Price-observation persistence + submission API (URL + screenshot evidence, redaction status), market-dataset versioning | FR-MKT-01/02/05 | evidence-required test; dataset-digest recompute test — **DONE (WP-0021)** analyst entry, maker-checker, redaction gate |
| S-E7-07 | Valuation result carries range + confidence; INSUFFICIENT routes to review | FR-VAL-10 | end-to-end range test (engine DONE) + API contract test — **DONE (WP-0021)** |
| S-E7-08 | Professional review of REVIEW_REQUIRED valuations: propose issue/decline, maker-checker approval, reviewer worksheets, building value until EF-11 | FR-VAL-07/09/10 | maker-checker + supersession + reproducibility tests — **DONE (WP-0022)** |
| S-E7-09 | Mobile valuation screens: asset panel (missing conditions, six questions, request, history) and result screen with bilingual notice | FR-VAL-04, FR-VAL-10 | jest screen tests + live smoke — **DONE (WP-0023)** |

S-E7-06 joins VS-2. S-E2-03 joins VS-3. S-E7-04/05 ran ahead as pure domain code (no persistence or user surface), like the original engine.

P2 stories (malware-scan gate, request lifecycle states, R2 items) tracked in epics, decomposed when their slice activates.

## Dependency DAG (acyclic)

```mermaid
graph LR
    E3[E3 Reference/Geo] --> E5[E5 Title capture]
    E3 --> E4[E4 Asset]
    E3 --> E2[E2 Profiles]
    E1[E1 Identity] --> E2
    E2 --> E4u[E4 user-bound parts]
    E4 --> E4u
    E4 --> E6[E6 Documents]
    E4 --> E7[E7 Valuation persistence]
    E5 --> E7
    E8[E8 Audit spine] -.cross-cutting.-> E1 & E3 & E4 & E5 & E6 & E7
    C2{{C-2 identity ruling, Stage 4}} --> E1
```

**Critical path to MVP E2E:** C-2 → E1 → E2 → E4(user-bound) → E7 → UI journey.
**Parallel-start now (no C-2 dependency):** E3, E5, E4 service-level, E8.

## Vertical slices (release order)

| Slice | Contents | Rationale |
| --- | --- | --- |
| VS-0 | S-E3-01..03 + S-E8-01 | Foundation every table needs; audit spine from day one |
| VS-1 | S-E5-01..05 + S-E4-01..03 (service level) | The domain core; all INV-LTD invariants proven before any UI |
| VS-2 | S-E7-01..03 | Wires the already-VERIFIED engine to durable, immutable records |
| VS-3 | S-E1-01..04 + S-E2-01..02 + S-E4-04 (after C-2) | User-bound access; relationship-gated portfolio |
| VS-4 | S-E6-01..02 | Evidence upload on existing subjects |
| VS-5 | Web UI journey (register→asset→title→evaluate→portfolio) | E2E MVP; consumes all prior slices |

## Definition of Ready / Done

**Ready:** story has FR trace + test obligation; its WP is schema-valid and executable; dependencies MET; affected files declared; C-x conditions it touches are resolved.
**Done:** acceptance criterion passes as a named test on the pushed revision; CI green; RTM row updated; audit/evidence obligations recorded; no scope-breaker triggered; round report references the evidence.

## NFR allocation

| NFR | Allocated to |
| --- | --- |
| NFR-SEC-02, NFR-PRV-01 | Every epic (enforced per-endpoint; verified in E4/E6 tests + Stage 6 plan) |
| NFR-REP-01 | E7 (already VERIFIED at engine; persistence test re-proves) |
| NFR-DQ-01/02 | E5 |
| NFR-I18-01 | E2/E5/E7 surfaces + VS-5; SPK-1 de-risks reports |
| NFR-PRF-01/02, NFR-REL-01 | E9 measurement at Stage 9: local baseline PASS at 100 users (WP-0045, perf/results); pool deadlock under a 300-user burst fixed (WP-0046); production-environment run at Stage 11. Engine sub-second. NFR-REL-01 groundwork: transient-read retry (WP-0037) and bounded BFF → API calls (WP-0039); failed loads shown with Try again (WP-0040) |
| NFR-AVL-01, NFR-REC-01/02, NFR-PRF-03 | E9 (Stages 7/11) |
| NFR-ACC-01 | VS-5 |
| NFR-SEC-01 | Stage 6 design + Stage 10 assurance |
