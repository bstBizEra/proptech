# Gap analysis: BPP-DEV-001 v0.1.0-draft against the current build

**Compared:** `BizProp_Plus_Development_Spec_v0.1.0.docx` (BPP-DEV-001, 29 November 2026, "proposed baseline for stakeholder review; not an approved implementation contract") against the repository at `main` `8025690` (WP-0007 to WP-0058 merged).

**Purpose:** show what the spec asks for that the build already does, partly does or does not do, where the spec conflicts with decisions the project has already frozen, and an order in which to upgrade.

**Status of this document:** advisory. It proposes; it authorizes nothing. Every upgrade step below is a candidate until the operator approves it and a Work Package is opened.

Provenance: source — the spec above, read in full, and the repository (migrations `0001`–`0018`, `apps/api`, `apps/web`, `apps/mobile`, `docs/technology-freeze.md`, `docs/adr/ADR-0001-identity-oidc.md`, `docs/prd/prd.md`). Timestamp — 2026-11-29. Agent — Claude (Motor Agent).

---

## 1. Summary

The spec was written without looking at this repository ("No repository or existing implementation was inspected for this document"). The build already covers the core of the spec's Phase 1 record and a first version of Phase 2 valuation, but as a **single-tenant** product. The spec's largest additions are multi-tenant workspaces, controlled sharing (links, QR, redacted PDF), land tax, buildings, and the governance pipeline for shared intelligence.

| Status | Count | Requirements |
| --- | --- | --- |
| Mostly built | 1 | DOC-01 |
| Partly built | 16 | AUTH-01–05, PROP-01, PROP-03, PROP-04, GIS-01, GIS-02, GIS-03, GIS-04, VAL-01, VAL-02, VAL-03, VAL-04, market comparison, cost approach, MKT-01, MKT-02 |
| Not built | 14 | PROP-02, SHR-01, SHR-02, SHR-03, TAX-01, TAX-02, income approach, INT-01, INT-02, INT-03, COL-01, DEV-01, INV-01, LIST-01 |

The three structural conflicts are decided (section 2): the pilot stays single-tenant, Keycloak stays as the identity provider, and the API stays Python + FastAPI. One confirmation remains: that valuation stays in the first release (C6).

What the build has that the spec does not mention: Lao title deed Sections 01–08 with per-section verification (nine review domains), self-hosted Lao OCR, deed duplicate classes, per-firm market-price voting, valuation digests that prove a result can be recomputed, in-app and push notifications, a public site and contact channel, and Lao-first wording with a review package.

---

## 2. Conflicts that need a decision

### Decisions recorded

| Date | Conflict | Decision | Decided by |
| --- | --- | --- | --- |
| 2026-11-29 | C1 Tenancy ownership | **Single-tenant for the pilot.** No workspaces, memberships or `tenant_id` are built now. Tenancy is revisited before a second organisation shares the platform | Operator (in session) |
| 2026-11-29 | C2 Identity provider | **Keep Keycloak** (ADR-0001 stands). The spec's Logto proposal is not adopted | Operator (in session) |
| 2026-11-29 | C3 API language | **Keep Python + FastAPI** (TF-001 §3 stands). The spec's TypeScript domain API is not adopted | Operator (in session) |

Consequences of C1:

- TF-001 §6.2 ("every tenant-scoped operational table must contain `tenant_id`") is not met by the build and will stay unmet during the pilot. That deviation from the freeze is recorded in ADR-0002.
- The spec items that exist only for multi-tenancy are deferred, not dropped: workspaces and workspace switch (AUTH-01–05 in part), entitlements, cross-tenant matching rules (PROP-04 in part), cross-tenant isolation tests (gate G1 in part), the tenant boundary of the contribution gateway (INT-01 in part).
- To keep a later move cheap: new tables keep UUID keys and no cross-table shortcuts that assume one owner; object keys keep their `t01/` prefix; no public sequential identifiers.


Under the project's source-of-truth order (AGENTS.md §3), an approved charter, PRD, ADR or technology freeze outranks a proposal. BPP-DEV-001 is a proposal. Where it differs, nothing changes until the operator decides and the decision is recorded (ADR or freeze amendment).

| # | Topic | BPP-DEV-001 proposes | The project has frozen | What the build does today | Decision needed |
| --- | --- | --- | --- | --- | --- |
| C1 (decided) | Tenancy ownership | Its own workspaces, memberships, positions, roles, scope grants and entitlements (§03, §13) | TF-001 §1: "bOPEN owns: tenant, identity federation, membership, roles, entitlements". TF-001 §6.2: every tenant-scoped table carries `tenant_id` | Neither. No table has `tenant_id` (migrations `0001`–`0018`); one tenant is assumed (object keys start `t01/`) | Build tenancy inside BizProp+ (the spec), take it from bOPEN (the freeze), or stay single-tenant for the pilot. This is the largest change in the spec: it touches every table and every permission check |
| C2 (decided) | Identity provider | OIDC with Logto; "evaluate shared BizEra tenant capability before reuse" (§14) | ADR-0001: OIDC with Keycloak as the reference provider; any OIDC issuer by configuration | Keycloak 26, with a Lao/English sign-in theme and realm import | Keep Keycloak (no work) or move to Logto (re-do theme, realm, staff bootstrap, e2e). The API already accepts any OIDC issuer |
| C3 (decided) | API language | TypeScript domain API; Python/FastAPI only for OCR and analytics (§14) | TF-001 §3: API is Python + FastAPI | All 80 routes are FastAPI, with 362 API test functions | Keep FastAPI (recommended: a rewrite buys nothing the spec asks for) or amend the freeze |
| C4 | Mobile | "React Native field app later" | TCP-0001: Expo / React Native client | An Expo app already exists with registration, deed capture, valuations and notifications | None; the build is ahead. Note it in the spec |
| C5 | API paths | `/v1/...` | `/api/v1/...` | `/api/v1/...` behind a same-origin proxy | None; cosmetic |
| C6 | Release scope | D01: does the first launch include P2 valuation? | PRD: Release 1 is asset registration plus indicative valuation with professional review | Valuation is built and in use | Confirm that valuation stays in the first release |

---

## 3. Requirement by requirement

Status words: **Mostly built** (meets the acceptance text with small gaps), **Partly built** (a working part exists; named pieces are missing), **Not built**.

### 3.1 Identity, roles and authority (§03)

| ID | Status | What exists (evidence) | Gap to close |
| --- | --- | --- | --- |
| AUTH-01–05 | Partly built | OIDC sign-in with PKCE, state and nonce (`apps/web/app/auth/*`); tokens validated for issuer, audience and algorithm (`identity/tokens.py`); suspended, locked and closed accounts refused (`customer/router.py` `caller`); representative invitations for companies (`customer/invitations.py`); staff role granted by one admin and approved by another, never self-approved (`staff/router.py`); object-level checks on assets, documents and valuations; conflict-of-interest blocks on admin decisions (`asset/admin.py`) | Workspaces and workspace switch; membership suspension per workspace; configurable positions, roles and permissions (roles are fixed: customer, valuation_officer, platform_admin); scope grants (branch, region, portfolio, case); entitlements per module; explicit deny; "revoked access invalidates sessions within a defined limit" (today a revoked grant takes effect on the next request, a removed Keycloak role at the next token) |

### 3.2 Property management (§04)

| ID | Status | What exists | Gap to close |
| --- | --- | --- | --- |
| PROP-01 | Partly built | Create with type, name, province/district/village, map point, deed area (`asset/router.py` `create_asset`); edit type, name and source with before/after audit (`PATCH /assets/{id}`); unit and coordinate validation; `record_version` columns | Frontage, dimensions, land use, access and utilities as property facts (today they exist only as valuation answers); drafts; responsible staff; archive; search; stale edits returning a conflict (`If-Match` is not implemented, although `record_version` is stored) |
| PROP-02 | Not built | Asset type `LAND_AND_BUILDING` and a reviewer-entered `building_value` only | A building table (footprint, areas, floors, year, materials, condition, photos), multiple buildings per property, change history, unknown distinct from zero |
| PROP-03 | Partly built | Owner's asset list; party relationships with roles | Draft → Active → Archived lifecycle; sale, lease, pledge and dispute attributes; tags; portfolio map view; CSV export |
| PROP-04 | Partly built | UUID plus an opaque asset code (`PT-…`); deed duplicate flags in three classes reviewed by an admin (`registry.title_duplicate_flag`); a deed already registered becomes a link request | Matching by geometry overlap and area; split and merge lineage; reversible link/unlink; and, once multi-tenant, matching that does not reveal another tenant's record (today the link-request flow tells the user the deed exists, which is acceptable only in a single tenant) |

### 3.3 Documents, publication and PDF (§05)

| ID | Status | What exists | Gap to close |
| --- | --- | --- | --- |
| DOC-01 | Mostly built | Upload of images and PDF; type sniffed from bytes, size cap, malware scan, SHA-256, classification, encryption status, private storage with short-lived URLs (`evidence/router.py`); OCR suggestions with HIGH/LOW confidence that the person confirms (`ocr/`); nine deed sections each verified by a reviewer against cited documents | Immutable document versions; OCR extraction stored per field with its evidence (OCR is stateless today: suggestions are not kept); one deviation from the acceptance text — an uploader can open their own file while its scan is pending |
| SHR-01 | Not built | — | Disclosure policy per link (field allowlist, audience, exact or approximate coordinates, expiry, password, revocation) and a public projection |
| SHR-02 | Not built | — | QR codes, masked fact sheet and deed summary, PDF export with true redaction |
| SHR-03 | Not built | — | Draft → Review → Published → Expired/Revoked, with an approved snapshot per publication |

### 3.4 Land tax and administrative references (§06)

| ID | Status | What exists | Gap to close |
| --- | --- | --- | --- |
| TAX-01 | Not built | — | Obligations per property and year, with source and status |
| TAX-02 | Not built | — | Payments, receipts, partial payments, penalties, reminders (the notification outbox can carry reminders) |
| GIS-01 | Partly built | Provinces, districts and villages with Lao names, effective-dated revisions and an admin correction screen with a second approver (`reference/`, migrations `0002`, `0014`) | Village, district and land office directory (address, contact, coordinates, verified date) |

### 3.5 GIS and POI (§07)

| ID | Status | What exists | Gap to close |
| --- | --- | --- | --- |
| GIS-02 | Partly built | Map pin with source (map or GPS), WGS84, range checks; position from a Google Maps link or typed coordinates | Polygon drawing and validation; accuracy and timestamp on the point; calculated area shown beside deed area |
| GIS-03 | Partly built | `reference.poi` loaded from licensed sources with category, location and licence | Manual POI creation, visibility (private/public), evidence, verification, edit history, duplicate review |
| GIS-04 | Partly built | POI proximity level computed for a point and used in valuation (`/reference/poi-proximity`); road access as a declared answer | Radius search for users; labelled distances and methods; road type and width, frontage and legal access as facts; navigation link |

### 3.6 Valuation workflow and methods (§08, §09)

| ID | Status | What exists | Gap to close |
| --- | --- | --- | --- |
| VAL-01 | Partly built | Evaluation linked to asset and party; immutable once written; a new valuation supersedes the old one, history kept; input, snapshot and result digests (`valuation/router.py`, migration `0009`) | Case purpose, effective date, client, evaluator assignment; separate value types (acquisition, asking, market, collateral, forced-sale, replacement) |
| VAL-02 | Partly built | Six site criteria plus POI level with versioned adjustment rates (`valuation_engine/criteria.py`); a reviewer re-confirms the criteria | Zoning, soil, liquidity, development potential; building assessment; evidence, "unknown" and rationale per criterion |
| VAL-03 | Partly built | Cases that need a professional go to a valuer desk; one valuer proposes, a different valuer decides (`valuation/review.py`) | The spec's named states (Draft, Submitted, Under Review, Returned, Rejected); reviewer assignment by scope |
| VAL-04 | Partly built | Valuation page with method, inputs, adjustments, range, confidence, limitations, versions and the bilingual disclaimer | Printable report; comparables list; inspection date; approvals shown on the report |
| Market comparison | Partly built | Zone reference price from verified observations, one vote per firm, with excluded observations counted (`valuation_engine/market_evidence.py`) | Per-comparable adjustment toward the subject; currency normalisation at a recorded FX rate (LAK, USD and THB are accepted, but other-currency observations are excluded rather than converted); land-only versus improved comparables |
| Cost approach | Partly built | `depreciated_building_value` exists in the engine; a reviewer types a building value | A replacement-cost table (blocked on external fact EF-11); depreciation by component; automatic use for `LAND_AND_BUILDING` |
| Income approach | Not built | — | NOI, capitalisation rate or DCF, sensitivity |

### 3.7 Market and intelligence governance (§10)

| ID | Status | What exists | Gap to close |
| --- | --- | --- | --- |
| MKT-01 | Partly built | Manual observations with source class, price basis (appraised, transaction, asking), currency, date, contributor, reference and evidence document; maker-checker verification (`valuation/market.py`) | Authorized API ingestion; listing status; location precision; reuse rights; observation versions; de-duplication of repeated advertisements |
| MKT-02 | Partly built | Zone aggregation with eligibility rules and a stored dataset digest per valuation | A comparable search for people (type, geography, recency, area, access, source quality) with selected and excluded IDs kept per case |
| INT-01 | Not built | Document classification column only | Field classification, contribution policy, consent or legal-basis record, the contribution gateway and a separate analytical projection |
| INT-02 | Not built | — | Lineage, cohort minimums, suppression for sparse areas |
| INT-03 | Not built | — | Indexes, scores, model monitoring, partner APIs |

### 3.8 Enterprise extensions (§11)

| ID | Status | Note |
| --- | --- | --- |
| COL-01 | Not built | Phase 3 in the spec |
| DEV-01 | Not built | The public "Projects" page is a labelled example, not a feature |
| INV-01 | Not built | Phase 3 |
| LIST-01 | Not built | Phase 4; listed under "Coming next" on the landing page |

---

## 4. Cross-cutting sections

### 4.1 Data model (§13)

Built entity groups: identity projection, customer parties and mandates, evidence documents, registry (parcel, title, title parties, rights, field verification, duplicate flags), asset, valuation, reference geography, audit, notification outbox, contact. Missing groups: workspaces and grants, buildings, parcel geometry, property facts and events, document versions and extracted fields, tax, publication, governance, market sources and observation versions, enterprise.

Against the deed database design (`docs/land-title-database-design.md`, the same content as the copy in the spec folder apart from formatting), these P0 tables are still missing: parcel boundaries and geometry versions, encumbrances, `asset.buildings`, inspections, field-level extraction evidence.

### 4.2 API and events (§15)

| Spec contract | Today |
| --- | --- |
| Idempotency keys on retryable writes | Not implemented |
| Optimistic version checks (`If-Match`) | Not implemented; `record_version` is stored |
| Stable error codes | Implemented for domain errors (`code` in the error body), mapped to Lao and English messages |
| Pagination | Fixed limits (100–200 rows); no cursors |
| Domain events with an envelope | Only the notification outbox; no general event stream |

### 4.3 Security, privacy and compliance (§16)

| Control | Today | Gap |
| --- | --- | --- |
| Authentication | PKCE sign-in, sealed session cookies, POST-only sign-out, token validation | MFA for privileged roles is not configured in the realm |
| Authorization | Role checks, object-level checks, conflict-of-interest and maker-checker rules | Attribute scope; tenant isolation tests (no tenants yet) |
| Storage | Private bucket, signed short-lived URLs, malware quarantine, encryption status recorded | Key management is the storage service's default |
| Publication | Not applicable yet | All of it, with SHR-01–03 |
| Audit | Append-only `audit.audit_event` with actor, action, before/after | An audit log screen (UX-24) |
| Privacy | Consent records; 12-month retention on contact messages; GPS stripped from photos | Retention schedules per entity; export and deletion process |
| Resilience | Bounded proxy timeouts; retrying client; load baseline (WP-0045) | Backups, restore drills and an incident runbook are not in the repository |
| Threat prevention | Upload sniffing, SSRF limits on the Maps-link reader, same-origin checks, rate limits on uploads, OCR and contact | A written threat model for the new sharing and public surfaces |

### 4.4 Quality targets (§17)

Lao and English UI: built. LAK, USD and THB as explicit currencies: built for market prices. Deterministic valuation snapshots: built. WCAG 2.2 AA: partly (focus, labels and contrast were audited on the public site; no full audit). API latency and availability targets: a local load baseline exists; no production monitoring. Observability: a request log and an OpenTelemetry collector container exist, but the API and web app are not instrumented with OpenTelemetry. RPO/RTO: nothing in the repository backs them yet.

### 4.5 Screens (§12)

| Screens | Today |
| --- | --- |
| UX-01 registration | Keycloak sign-in in Lao and English; registration pages in Lao wait on SMS or SMTP (EF-08) |
| UX-02–03 workspace selector, onboarding | Not built |
| UX-04 dashboard | Not built (the assets list is the landing screen) |
| UX-05–06 property list/map, Property 360 | List and detail page built; no portfolio map; detail lacks address line and map |
| UX-07 create wizard | Built (who, where, deed) on web and mobile |
| UX-08 building editor | Not built |
| UX-09 document/OCR review | Built |
| UX-10 map/POI editor | Location picker built; POI editor not built |
| UX-11–12 tax | Not built |
| UX-13–15 sharing, public page, report preview | Not built |
| UX-16–19 valuation queue, wizard, comparables, review | Queue, questions and review built; comparable explorer not built |
| UX-20–22 market intake, duplicate review, contribution settings | Market intake and deed duplicate review built; contribution settings not built |
| UX-23–25 role admin, audit log, notifications | Staff roles and notifications built; audit log screen not built |
| UX-26–29 enterprise workspaces | Not built |

---

## 5. Epics and gates

| Epic | Spec priority | Status | Note |
| --- | --- | --- | --- |
| E01 Foundation | P0 | Mostly done | Repository, CI with five jobs, migrations with rollback proof, local environments. Observability instrumentation and production environments are open |
| E02 Identity and authority | P0 | Partly done | Sign-in and fixed roles; no workspaces, scope or entitlements (C1) |
| E03 Property core | P0 | Partly done | Records and list; no buildings, lifecycle or Property 360 completeness |
| E04 Evidence | P0 | Mostly done | Versions and stored OCR fields are open |
| E05 GIS | P0 | Partly done | Pin and administrative units; no polygon, offices or manual POI |
| E06 Sharing | P0 | Not started | |
| E07 Tax | P0 | Not started | |
| E08 Governance | P0 | Not started | The spec says to build this alongside data capture, not afterwards |
| E09 Valuation | P1 | Partly done | Ahead of the spec's order: it was built before E06–E08 |
| E10 Comparables | P1 | Partly done | Manual observations and zone prices; no comparable selection per case |
| E11 Enterprise | P2 | Not started | |
| E12 Market/AI | P2 | Not started | |

Gates: G0 (stakeholders approve scope, classification, authority model) is not passed, because BPP-DEV-001 is still a draft. G1 would fail today only on cross-tenant tests and workspace membership. G2 needs sharing, tax and a restore test. G3 is the closest: reproducible calculations, independent approval and evidence lineage already pass; report snapshot and comparable tests do not.

---

## 6. Recommended upgrade order

Each step is a candidate. None is authorized by this document.

| Step | What | Why this order | Depends on |
| --- | --- | --- | --- |
| U0 | C1–C3 are decided and recorded in `docs/adr/ADR-0002-single-tenant-pilot.md` (C1 deviates from TF-001 §6.2; C2 and C3 confirm existing decisions). Confirm C6. Answer the spec's D01–D07 where they block work | The record must match the decision before work builds on it | Operator |
| U1 | Deferred by decision C1. When revisited: `tenant_id` on every operational table with tenant-qualified keys, tenant context from verified claims, and cross-tenant negative tests | Not needed while one organisation uses the platform. It gets more expensive with every table added, so revisit before a second organisation joins | A new decision |
| U2 | Property core: buildings (PROP-02), lifecycle with archive (PROP-03), property facts (frontage, access, utilities, land use), `If-Match` conflicts, and the address line and map on the asset page | Small, self-contained, and it unblocks the cost approach and Property 360 | U0 |
| U3 | Evidence completion: document versions and stored OCR fields with evidence (DOC-01) | Closes the only "mostly built" item and feeds governance | U0 |
| U4 | Governance: field classification, contribution policy, legal-basis records, lineage (INT-01) | The spec asks for this alongside capture; later is a migration. Single-tenant for now: policy per platform, not per tenant | U3 |
| U5 | Sharing: disclosure policy, public projection, revocable links, QR, redacted PDF (SHR-01–03) | The spec's main Phase 1 outcome that is entirely absent. Needs a threat model first | U2, U4 |
| U6 | GIS: polygon and calculated area (GIS-02), office directory (GIS-01), manual POI (GIS-03) | Independent of U5; can run in parallel | U2 |
| U7 | Tax: obligations, payments, receipts, reminders (TAX-01–02) | Independent; blocked partly on Lao tax rules (spec "Discovery required") | U2, external facts |
| U8 | Valuation case model: purpose, effective date, value types, named states, printable report, comparable selection per case, FX normalisation | Builds on what exists; report shares the PDF work in U5 | U2, U5 |
| U9 | Cost approach automation, then income approach | Cost table is an external fact (EF-11) | U2, EF-11 |
| U10 | Enterprise and intelligence (COL, DEV, INV, LIST, INT-02–03) | Phase 3–5 in the spec | U4, U8 |

Operational work that can start at any time: MFA for privileged roles, backups with a restore drill, OpenTelemetry instrumentation, an audit log screen.

---

## 7. What was not checked

- The spec's tables were read as text extracted from the `.docx`; layout-only content (if any) was not seen.
- Statuses come from reading migrations, routes and screens, not from running each acceptance test in the spec.
- Lao legal, tax and valuation-licensing rules (spec D03) are external facts and were not researched.
- The mobile app was compared by its screen list only.
