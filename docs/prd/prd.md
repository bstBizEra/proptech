# PropTech by BST — Product Requirements Document

**Version:** 1.0.0-baseline · **Status:** BASELINED (BALLOT-0004, conditions apply) · **Date:** 2026-08-19 · **WP:** WP-0004
**Sources:** [charter](../discovery/product-charter.md) · [flow design](../asset-evaluation-flow.md) · [land-title DB design](../land-title-database-design.md) · [TF-001](../technology-freeze.md) · [glossary](../discovery/glossary.md) (binding vocabulary)
**Threshold tags:** `[SET]` engineering-standard, autonomously set · `[RATIFIED 2026-08-19]` operator-ratified via structured decision (C-5 closed) · targets never silently change — amendments create a new PRD version.

## 1. Personas

| Persona | Summary |
| --- | --- |
| Noy — individual owner | Owns titled land + house near Vientiane; smartphone user; Lao-first, minimal English; wants a value estimate and a tidy digital record for a possible loan |
| Somchai — organization representative | Manages several company-owned parcels; needs multi-asset portfolio and representative access |
| Valuation officer (R2+) | Reviews and dispositions evaluations; needs full input transparency |
| Credit officer (R2+, EF-04) | Consumes asset dossiers for collateral decisions |
| Platform admin (BST) | Manages reference data, valuation rules, and operations under audit |

## 2. Capability map and release boundary

**MVP (Release 1)** `[DESIGN-DOC MVP-R1]`: registration/auth · customer profile · create/claim asset · title-deed reference/link (Sections 01–08 capture) · land + location data entry · evidence upload · price-per-m² indicative valuation · portfolio · full audit trail.
**Release 2:** reference-price administration by location, adjustment criteria, comparables, building valuation, ownership verification, PDF report, dispute workflow.
**Release 3:** GIS/parcel maps, AVM, institutional workflows/APIs, confidence scoring, fraud detection, monitoring/revaluation.
**Out of scope (binding, Mandate §4.2):** certified valuation; ownership proof; registry integration/mutation (EF-05 assumed absent); legal advice; credit decisions; ML valuation in R1 (TF-001 §7).

## 3. Functional requirements — Release 1

Priorities: P1 = release-blocking, P2 = release-target, P3 = deferred-tolerant. All FRs are R1 (reversible implementation) unless marked.

### FR-REG — Registration and authentication

| ID | Requirement (unambiguous statement) | Pri | Acceptance criterion (testable) |
| --- | --- | --- | --- |
| FR-REG-01 | A visitor can create an account with username + mobile number (+ optional email) + password, accepting terms/privacy, choosing Lao or English | P1 | E2E: account created; status PENDING_VERIFICATION; consent record persisted with timestamp + document version |
| FR-REG-02 | Contact verification (OTP or equivalent) transitions the account PENDING_VERIFICATION → ACTIVE | P1 | E2E: unverified account cannot create assets; verified account can |
| FR-REG-03 | Account states PENDING_VERIFICATION / ACTIVE / SUSPENDED / LOCKED / CLOSED with defined transitions; every transition audited | P1 | State-machine test: illegal transitions rejected; audit event per transition |
| FR-REG-04 | Repeated failed logins trigger lockout (5 failures / 15 min `[SET]`); lockout and unlock audited | P1 | Negative test: 6th attempt locked out |

### FR-PRO — Profiles

| ID | Requirement | Pri | Acceptance criterion |
| --- | --- | --- | --- |
| FR-PRO-01 | Individual profile: names (Lao required, English optional), DOB, nationality, ID/passport ref, occupation, contacts, structured address (province/district/village) | P1 | Create/read/update round-trips; Lao text preserved byte-exact; address FK-validated against reference data |
| FR-PRO-02 | Organization profile: legal name, enterprise reg no, tax id, representative, registered address | P2 | Same round-trip test for organization |
| FR-PRO-03 | Verification levels BASIC / IDENTITY_VERIFIED / OWNERSHIP_VERIFIED / ENHANCED_DUE_DILIGENCE; level changes only via evidence-linked decision, audited | P1 | Level cannot be self-escalated by profile edit; test proves decision + evidence required |

### FR-AST — Assets and portfolio

| ID | Requirement | Pri | Acceptance criterion |
| --- | --- | --- | --- |
| FR-AST-01 | An ACTIVE user can create an asset; asset–user linkage is only via typed relationship records (OWNER, CO_OWNER, SPOUSE, AUTHORIZED_REPRESENTATIVE, BENEFICIAL_OWNER, BORROWER, VALUATION_REQUESTER, PROPERTY_MANAGER), never a bare user_id on the asset | P1 | Schema test: asset table has no direct owner column; relationship rows carry role + effective dates |
| FR-AST-02 | Asset onboarding paths: manual entry; enter land-title ID; claim existing asset record (barcode/QR and registry search are R2/R3) | P1 | Each path produces an asset with source recorded |
| FR-AST-03 | Ownership claims start PENDING and change state only through evidence-linked verification decisions | P1 | Claim without evidence stays PENDING; state change requires decision record |
| FR-AST-04 | Portfolio view lists the user's assets through active authorized relationships only | P1 | AuthZ test: knowing an asset_id grants nothing (TF-001 §9) |

### FR-TTL — Land-title capture (Sections 01–08)

| ID | Requirement | Pri | Acceptance criterion |
| --- | --- | --- | --- |
| FR-TTL-01 | Title record captures the LTD identifier (canonical 15-char storage, spaced display) as UNIQUE business id, never the PK | P1 | Duplicate LTD id rejected; PK is surrogate |
| FR-TTL-02 | Sections 01–08 capture per the DB design mapping: location/administrative, issue/authority, titleholder, spouse/co-owner, acquisition/rights, parcel registry, survey/boundaries, certification/evidence | P1 | Field inventory test against the §32 mapping; Lao source text never overwritten by transliteration |
| FR-TTL-03 | Parcel ≠ Title ≠ Asset: separate records; superseding a title never deletes parcel or asset | P1 | INV-LTD-03 test |
| FR-TTL-04 | SPOUSE ≠ CO_OWNER: spousal record confers no ownership share | P1 | INV-LTD-05 test |
| FR-TTL-05 | Ownership shares: total ≤ 100%; unknown = NULL, never invented equal split | P1 | INV-LTD-10 property test |
| FR-TTL-06 | Duplicate-deed fingerprint (barcode+cadastral+issue+plot+area+holder) flags EXACT/PROBABLE/POSSIBLE matches; never auto-merges | P1 | Golden duplicate fixtures; merge API absent |
| FR-TTL-07 | Field-level verification states (UNVERIFIED → EXTRACTED → REVIEW_REQUIRED → VERIFIED / REJECTED / SUPERSEDED); customer-entered data never silently becomes VERIFIED | P1 | State test per field domain |

### FR-DOC — Documents and evidence

| ID | Requirement | Pri | Acceptance criterion |
| --- | --- | --- | --- |
| FR-DOC-01 | Upload deed images, photos, ownership documents to object storage: private bucket, sha256 digest, size/type limits, per-record metadata (TF-001 §10 field list) | P1 | Upload round-trip verifies digest; public-URL access test fails |
| FR-DOC-02 | Access to stored objects only via short-lived signed URLs issued by the API to authorized relationships | P1 | Expired/foreign-user URL tests fail closed |
| FR-DOC-03 | Malware-scan status tracked per object; unscanned/infected objects are never served to other users | P2 | Status gate test |

### FR-VAL — Indicative valuation

| ID | Requirement | Pri | Acceptance criterion |
| --- | --- | --- | --- |
| FR-VAL-01 | Deterministic R1 calculation: baseline = eligible area × reference price; adjusted = baseline × ∏(1+rᵢ); indicative = adjusted + building value; exact-decimal, HALF_UP 4dp | P1 | **VERIFIED** — golden vectors GV-001..004, 30-test suite |
| FR-VAL-02 | Every evaluation freezes an immutable asset snapshot; result binds model/ruleset/dataset versions + input/result digests (TF-001 §7.2 artifact list) | P1 | Engine binds versions+digests (**VERIFIED** at engine level); snapshot persistence test at implementation |
| FR-VAL-03 | Issued valuations are immutable; a new request supersedes, never overwrites | P1 | Update path absent; supersession chain test |
| FR-VAL-04 | Every result displays: inputs, adjustments applied, method version, limitations, and the §4.2 indicative-only disclaimer in Lao and English | P1 | UI/content test: disclaimer present on every result surface incl. any export |
| FR-VAL-05 | Reference prices are versioned records with provenance (source, effective dates); calculations bind the exact version used | P1 | Price-change test: old evaluations unaffected, re-evaluation uses new version |
| FR-VAL-06 | Evaluation request lifecycle per design: DRAFT→SUBMITTED→DATA_VALIDATION→(NEEDS_INFORMATION↔)→ELIGIBLE→CALCULATING→EVALUATED→ACCEPTED/DISPUTED…; transitions validated + audited | P2 | State-machine tests incl. illegal transitions |

### FR-AUD — Audit and administration

| ID | Requirement | Pri | Acceptance criterion |
| --- | --- | --- | --- |
| FR-AUD-01 | Append-only audit events (actor, role, action, resource, before/after, reason, correlation, timestamp) for all security- and business-relevant mutations | P1 | SI-7: 100% coverage of the enumerated action list; no update/delete on audit rows |
| FR-AUD-02 | Reference-data administration (provinces/districts/villages, land types, criteria) is role-gated, versioned (valid_from/to), audited | P1 | Non-admin mutation fails; history preserved |

## 4. Non-functional requirements — Release 1

| ID | Requirement | Threshold | Tag |
| --- | --- | --- | --- |
| NFR-AVL-01 | Service availability (pilot, monthly) | ≥ 99.5% | `[RATIFIED 2026-08-19]` |
| NFR-PRF-01 | API read latency | p95 < 500 ms | `[SET]` |
| NFR-PRF-02 | Valuation calculation server-side | p95 < 5 s | `[SET]` |
| NFR-PRF-03 | Concurrent active users (pilot capacity) | ≥ 100 without degradation beyond NFR-PRF-01 | `[RATIFIED 2026-08-19]` |
| NFR-REL-01 | API error rate (5xx) | < 1% of requests | `[SET]` |
| NFR-REC-01 | Recovery time objective | ≤ 4 h | `[RATIFIED 2026-08-19]` |
| NFR-REC-02 | Recovery point objective (backup cadence) | ≤ 24 h | `[RATIFIED 2026-08-19]` |
| NFR-SEC-01 | Security posture | OWASP ASVS Level 2 orientation; TF-001 §9/§15 controls mandatory; zero critical/high unresolved at release | `[SET]` |
| NFR-SEC-02 | AuthZ correctness | 100% of resource endpoints enforce relationship-based access; cross-user negative tests pass | `[SET]` |
| NFR-PRV-01 | Privacy | Data minimization per field justification table (Stage 6); consent recorded before processing; retention classes assigned | `[SET]` |
| NFR-I18-01 | Bilingual UI Lao/English; Lao script renders correctly (shaping-verified) on all screens and outputs | 100% of user-facing surfaces | `[SET]` |
| NFR-ACC-01 | Web accessibility | WCAG 2.1 AA on critical journeys | `[RATIFIED 2026-08-19]` |
| NFR-DQ-01 | Title-record field validity (SI-5) | ≥ 90% of VERIFIED-state fields pass validation rules | `[RATIFIED 2026-08-19]` |
| NFR-DQ-02 | Duplicate-flag precision (SI-6) | ≥ 80% on curated fixture set | `[RATIFIED 2026-08-19]` |
| NFR-REP-01 | Valuation reproducibility (SI-4) | 100% byte-identical recomputation | `[SET — mandate-fixed]` |

## 5. Abuse and edge cases (bind to adversarial tests)

| ID | Scenario | Countering requirements |
| --- | --- | --- |
| AB-01 | False ownership claim on someone else's asset | FR-AST-03, FR-PRO-03, FR-AUD-01 |
| AB-02 | Same deed registered twice (fraud or error) | FR-TTL-06 |
| AB-03 | Valuation gaming via manipulated inputs/repeated tweaking | FR-VAL-02/03/05 (immutable versions expose the trail), audit |
| AB-04 | Asset-id enumeration to view others' property | FR-AST-04, NFR-SEC-02 |
| AB-05 | Bot mass-registration | FR-REG-02/04 + rate limiting (TF-001 §15) |
| AB-06 | Document exfiltration via URL sharing | FR-DOC-02 short expiry |
| AB-07 | Misrepresenting output as official appraisal | FR-VAL-04 disclaimer; §4.2 binding copy |
| AB-08 | Admin insider silently editing reference prices | FR-AUD-02, FR-VAL-05 versioning |
| EC-01 | Deed without stated ownership percentages | FR-TTL-05 (NULL, no invention) |
| EC-02 | Parcel with deed/survey/GIS area disagreement | Three values stored + variance surfaced (DB design §6) |
| EC-03 | Administrative unit renamed/merged since issue | Effective-dated geo reference data |

## 6. Release hypothesis and KPI framework

**Hypothesis (R1):** verified Lao property owners will complete self-service asset registration and accept indicative valuations when the flow is bilingual, transparent, and free — measured against the targets below; falsified/confirmed via C-4 experiments (EF-01).

| KPI | Target | Tag |
| --- | --- | --- |
| SI-1 registration completion | ≥ 60% | `[RATIFIED 2026-08-19]` |
| SI-2 asset registration depth | ≥ 50% of assets with title link + ≥1 document | `[RATIFIED 2026-08-19]` |
| SI-3 self-evaluation completion | ≥ 70% | `[RATIFIED 2026-08-19]` |
| SI-4 reproducibility | 100% | fixed |
| SI-5 title-data validity | ≥ 90% | `[RATIFIED 2026-08-19]` (mirrors NFR-DQ-01) |
| SI-6 duplicate precision | ≥ 80% | `[RATIFIED 2026-08-19]` (mirrors NFR-DQ-02) |
| SI-7 audit completeness | 100% | fixed |

## 7. Dependencies, constraints, open facts

TF-001 frozen stack (modular monolith; identity decision C-2 open at Stage 4).
EF-01..07 register (charter) carries into this PRD unchanged; EF-02/EF-05
remain EXTERNAL_AUTHORITY_REQUIRED and gate launch decisions, not build.
