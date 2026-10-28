# Stage State — PropTech Advancement Ladder

**Governed by:** `/AGENTS.md` §10–§11 · Append-only round log at the bottom.

## Honest current determination (2026-08-19, Round 1)

**Current stage: 4 — Architecture and Technology Freeze closure (entered Round 5 close; Stage 3 = BACKLOG_IMPLEMENTATION_READY).**

The repository holds *out-of-order verified assets* produced before this mandate
took effect. Per §11 rule 2 they are retained as verified research/implementation
running ahead — they do not grant stage labels:

| Stage | Status | Evidence / gap |
| --- | --- | --- |
| 0 Bootstrap | **BOOTSTRAP_VERIFIED** (Round 2, BALLOT-0002) | 8/8 schemas + C-1 mechanical admission in CI + EXC-0001; conditions C-2, C-3 carried |
| 1 Discovery | **PRODUCT_DEFINITION_VALIDATED** (Round 3, BALLOT-0003) | Charter + landscape + glossary, provenance-tagged; EF-01..07 register; condition C-4: real-user falsification before Stage 9 |
| 2 PRD | **PRD_BASELINED** (Round 4, BALLOT-0004) | prd.md v1.0.0: 27 FRs w/ acceptance criteria, 15 numeric NFRs (6 PROPOSED→C-5), 11 abuse cases, KPI targets; initial RTM binds verified assets |
| 3 Backlog | **BACKLOG_IMPLEMENTATION_READY** (Round 5, BALLOT-0005) | 9 epics, 24 P1 stories w/ traces+tests, acyclic DAG, 6 slices, DoR/DoD, 15/15 NFRs allocated; EF-08 registered |
| 4 Architecture/Tech Freeze | IN_PROGRESS (WP-0006 READY) | TF-001 ratified (ahead); remaining: ADRs, C-2 identity ballot, C-5 operator ratification, fitness functions |
| 5 Solution design | PARTIAL (ahead) | `docs/land-title-database-design.md` (complete, reviewed by operator delivery); not yet traced to requirements |
| 6 Secure design | NOT_STARTED | No threat model, no privacy assessment |
| 7 Implementation planning | PARTIAL (ahead) | CI (SHA-pinned, fail-closed on gates it has), podman env live, Alembic baseline executed |
| 8 Development | FRAGMENT (ahead) | Valuation engine + golden vectors GV-001..004, 11 tests green — verified but not requirement-traced |
| 9–14 | NOT_STARTED | — |

**Contradiction register:** none open. (R-01 resolved: TF-001 assumed a bOPEN OIDC
dependency; mandate §16 forbids importing bOPEN semantics but §2 requires
authentication. Ruling recorded in Round 1 report: TF-001's *technology* choices
stand; identity-provider integration is re-decided at Stage 4 completion with
bOPEN as one candidate — an external-platform decision, not an inherited fact.)

## Round log (append-only)

| Round | Date | Verdict | Stage | Head | Summary |
| --- | --- | --- | --- | --- | --- |
| 1 | 2026-08-19 | ADVANCED | 0 | `dc4e1bc` | Mandate adopted as /AGENTS.md; prior contract superseded to docs/governance/; WP/evidence/ballot schemas authored + validated; authority matrix + stage machine established; README added; governance validation wired into CI. Stage 0 gate NOT claimed: condition C-1 (mechanical WP admission control) open |
| 2 | 2026-08-19 | STAGE_GATE_PASSED | 0→1 | `8ec3a63` | BOOTSTRAP_VERIFIED: 8/8 schemas, C-1 admission gate live in CI (run 32215867787 green on its own introducing commit), EXC-0001 recorded; BALLOT-0002 approved w/ conditions C-2, C-3. Stage 1 discovery entered |
| 3 | 2026-08-19 | STAGE_GATE_PASSED | 1→2 | `32b9a67` | PRODUCT_DEFINITION_VALIDATED (documentary): charter/landscape/glossary provenance-tagged, EF register, 6/6 gates; BALLOT-0003 w/ C-4 (real-user falsification before Stage 9). Stage 2 PRD entered |
| 4 | 2026-08-19 | STAGE_GATE_PASSED | 2→3 | `79291e6` | PRD_BASELINED: 27 FRs, 15 numeric NFRs, RTM binds verified assets; BALLOT-0004 w/ C-5 (PROPOSED thresholds → operator by Stage 4). Stage 3 decomposition entered |
| 5 | 2026-08-19 | STAGE_GATE_PASSED | 3→4 | `ecc032d` | BACKLOG_IMPLEMENTATION_READY: 24 P1 stories traced+tested, acyclic DAG, 6 slices, NFRs allocated; EF-08 (Lao SMS provider) registered; WP-0006 READY. Stage 4 closure entered |
| 5b | 2026-08-19 | ADVANCED | 4 | (this commit) | C-5 CLOSED: operator ratified all PROPOSED thresholds unchanged via structured decision; PRD tags PROPOSED→RATIFIED (13 values). Stage 4 remaining: ADRs, C-2 ballot, fitness functions |
| 6 | 2026-10-28 | ADVANCED | 4 (+8 ahead) | (this commit) | Operator MVP directive → PRD v1.1.0 A-1: org profile P1; FR-MKT multi-source pricing (appraisal/transaction/portal/social/user, no scraping, EF-09); FR-VAL-07..10 criteria, POI, building, range+confidence. WP-0008 domain code VERIFIED at engine level (58 tests). C-6 opened (PROPOSED parameters → operator). Stage 4 closure (WP-0006) next |
| 7 | 2026-10-28 | ADVANCED | 4 (+5/8 ahead) | (this commit) | Lao boundaries + OSM: migration 0002 (reference schema, optional sub-district tier, POI/road w/ licence), NGD seed 18 provinces/148 districts, location-selection API (cascade, boundary, locate, POI proximity), importers; CI PostGIS job; 76 tests. TCP-0001: Expo/React Native for Android+iOS alongside Next.js (BALLOT-0008, conditions TCP-C1..C4). ERD (4 diagrams). C-2 schema-naming leg closed; identity leg open |
| 8 | 2026-10-28 | ADVANCED | 4 (+8 ahead) | (this commit) | Location-picker PoC: pnpm monorepo, OpenAPI contract + drift gate, shared typed client/state machine/i18n; Next.js + MapLibre web picker (Playwright 8/8 on real API+PostGIS); Expo SDK 57 + MapLibre RN app (screen tests 4/4, Android/iOS bundles). 5 integration defects found and fixed. TCP-C1 device leg open |
| 9 | 2026-10-28 | ADVANCED | 4 (+8 ahead) | (this commit) | OIDC sign-in on web (BFF, PKCE, sealed cookies) + mobile (PKCE, keychain) + API resource server; migration 0003 identity projection + append-only audit; Keycloak 26.8.1 reference IdP (lockout 5/15 verified). ADR-0001; **C-2 CLOSED**; C-7 (operator selects production IdP) and C-8 (Lao login theme + FR-REG-01 fields) opened. 176 tests |
| 10 | 2026-10-28 | ADVANCED | 4 (+8 ahead) | (this commit) | VS-3 started with company profiles: migration 0004 (party/person/organization/address/mandate/consent/decision), Enterprise Law No. 74/NA forms + unique registration number + 12-digit TIN (RN-0003), resource-based authz (404 for non-members), evidence-linked admin decisions with separation of duties, web /profile + /organizations with embedded location picker. 139 API / 18 E2E; 3 defects found and fixed (race, profile edit, consent UX). EF-13, EF-14 opened |
| 11 | 2026-10-28 | ADVANCED | 4 (+8 ahead) | (this commit) | Admin review console (role-gated queues for claimed mandates and basic-level companies, mandatory evidence + reason, decision history) and privacy-safe representative invitations (migration 0005; one-time hashed codes, single use, expiry, revocable, inviter must stay VERIFIED, byte-identical failure answer, 5/15 min throttle; invitee only CLAIMED with inviter provenance). 8/8 mutants killed; 156 API / 24 E2E. S-E2-04, S-E2-05 DONE |
| 12 | 2026-10-28 | ADVANCED | 4 (+8 ahead) | (this commit) | VS-3 on mobile (S-E2-06): profile with consents, company list/registration, company detail with representatives and invitations (share sheet, cancel), accept-a-code — via a shared typed customer client; error mapping now shared by web and mobile. 4/4 screen mutants killed; mobile 21, api-client 36, web E2E 24/24, live smoke vs real API, Android/iOS bundles. Registered address and admin stay web-only |
| 13 | 2026-10-28 | ADVANCED | 4 (+8 ahead) | (this commit) | VS-4 evidence upload: migration 0006 (TF-001 §10 fields, infected⇔no bytes), raw-body upload with byte-sniffed type, 10 MiB streaming cap, ClamAV scan + rescan worker, 60 s signed URLs bound to relationships (mandate evidence private to holder), admin case file + decisions citing stored documents (append-only). Drift: MinIO image withdrawn from Docker Hub → SeaweedFS 4.48 verified and adopted for dev/CI. 11/11 mutants killed; 208 API (real S3 + ClamAV), 28/28 E2E. C-9 (production storage + encryption) and EF-15 (retention) opened |
| 14 | 2026-10-28 | ADVANCED | 4 (+8 ahead) | (this commit) | Asset registration with the Lao land title deed: migration 0007 (parcel ≠ title ≠ asset; LTD unique non-PK; no title/parcel deletes; spouse no share + shares ≤100 in DB; 9 field-verification domains; duplicate flags; asset without owner column, typed CLAIMED relationships), domain (LTD canonical/display, 12 golden duplicate fixtures), API + admin decision API (ownership needs cited documents, SoD), web /assets + Sections 01–08 form + detail with review status and deed images. 13/13 mutants killed; 270 API, 32/32 E2E. EF-16 opened |
| 15 | 2026-10-28 | ADVANCED | 4 (+8 ahead) | (this commit) | Admin review UI for asset claims: queue with duplicate/warning signals, deed review beside duplicates and the 9 section states, per-section decisions on cited deed images, claim verify (ownership needs a cited document) / reject; ReviewPanel extracted and shared. 37/37 E2E; S-E4-03 and S-E5-05 complete |
| 16 | 2026-10-28 | ADVANCED | 4 (+8 ahead) | (this commit) | Claim-an-existing-asset path: migration 0008 (REQUESTED + origin, DB-enforced), request/list/withdraw API revealing nothing about the asset or owner, no access while pending, owner doesn't see pending requests, every attempt rate-limited, private requester evidence, reviewer queue; SoD defect (admin deciding own request) found and fixed. 9/9 mutants killed; 284 API, 42/42 E2E; S-E4-02 complete |
| 17 | 2026-10-28 | ADVANCED | 4 (+8 ahead) | (this commit) | Mobile asset screens: portfolio, detail (deed, parties, nine review states, locked once reviewed, documents via 60 s signed URLs), three-step registration (embedded map picker + Sections 01–08, duplicate → link request), link requests (send/withdraw/open). Deed draft→payload rules moved to the shared client (web + mobile). 8/8 mutants killed; mobile 32, api-client 61, live smoke 10/10 vs real API + Keycloak, web E2E 42/42, Android/iOS bundles. Mobile document upload next |
| 18 | 2026-10-28 | ADVANCED | 4 (+8 ahead) | (this commit) | VS-2 indicative valuation: migration 0009 (price evidence with DB-enforced maker≠checker, decide-once, listing redaction gate; immutable market datasets and evaluations; review outcome cannot carry a figure), eligibility on verified relationship + deed identity/location/area, village→district zones, one contributor one vote, superseding never overwriting, recompute-equals-stored, bilingual notice; web asset panel, result page, /admin/market. 15/15 mutants killed; 306 API, 48/48 E2E (figures identical across runs). C-6 still gates Stage 9 acceptance |
