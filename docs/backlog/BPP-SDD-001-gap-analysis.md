# Gap analysis: BPP-SDD-001 v0.2.0-draft against the current build

**Compared:** [BPP-SDD-001 v0.2.0-draft](../spec/BPP-SDD-001/README.md) (BizProp+ Detailed System Design and Database Architecture, 1 December 2026, "Phase 1 implementation proposal; future phases are logical contracts") against the repository at `main` `4928517` (migrations `0001`–`0022`).

**Purpose:** show, document by document, what the SDD describes that the build already does (BUILT), partly does (PARTLY), does not do (MISSING), or contradicts a recorded decision (CONFLICTS), and which decisions that leaves for the operator.

**Status of this document:** advisory. It proposes; it authorizes nothing. The SDD is a proposal (AGENTS.md §3, level 11): it does not override the PRD, ADR-0001, ADR-0002 or the technology freeze. Every follow-up below is a candidate until the operator approves it and a Work Package is opened.

**How it was made:** three read-only agents compared five SDD documents each with the code, migrations, tests and decisions; key claims were re-checked by hand (the single `tenant_id` column in migration 0006, the uploader's access to a PENDING upload, 412 for a stale version, the cited tests). Nothing was run. A row without a repository path is UNVERIFIED, not BUILT. Abbreviations: **R** = `apps/api/src/proptech_api/`, **T** = `apps/api/tests/`, **M** = `database/migrations/versions/`. The SDD's test IDs (T01–T18, S19–S25) and gates (G0–G7) do not exist in this repository.

Provenance: source — the SDD package (hash-checked, see its README) and the repository above. Timestamp — 2026-12-01. Agent — Claude (Motor Agent), WP-0077.

---

## 1. Summary

The SDD was written without this repository. It describes the target BizProp+ platform: multi-tenant workspaces enforced in the database, ten seed roles over an action catalogue, a global property identity (BPID) broker, tax ledger, publication broker, analytics gateway and a domain-event outbox. The build is a single-tenant pilot (ADR-0002) with three fixed roles and per-record party scope, and it already has much of the property core the SDD asks for.

- **Already built, matching the SDD's intent:** OIDC validation and issuer+subject identity; deny-by-default with existence hidden; append-only audit; maker-checker for staff roles, valuation review and reference data; assets with archive/restore, buildings and optimistic versions; private object storage with MIME sniffing, ClamAV scanning, per-request authorization and 60 s download URLs; a transactional notification outbox with a SKIP LOCKED worker; duplicate-deed refusal that does not reveal the other record.
- **Contradicts recorded decisions (operator decisions, §3):** everything tenant-scoped (workspaces, `X-Workspace-ID`, RLS, `set_config('bpp.tenant_id')`, tenant-qualified keys), and the SDD's open stack decisions D01/D13, which the technology freeze has already settled.
- **Not built:** tax, sharing/publication/PDF/QR, governance and analytics, parcel geometry and its versions, document versions, the action catalogue and grant tiers, MFA for staff, database roles, backup/restore, dependency scanning.
- **Differs in shape, not intent:** 412 (built) versus 409 (SDD) for a stale version; FastAPI `detail` errors versus the SDD's `{error:{…}}` envelope; API-proxied uploads versus presigned upload slots; plain lists versus cursor paging.
- **Two places fail open** where the SDD requires fail-closed: during a scanner outage the uploader can still open their own PENDING file, and OCR still reads it. Both are deliberate today; the SDD forbids them (§3, D-5).

## 2. Document by document

### 2.1 SYSTEM_DESIGN.md

| SDD item | Status | Evidence | Gap / note |
|---|---|---|---|
| Web/PWA, Lao/English | PARTLY | `apps/web` (Next.js), `apps/mobile` (Expo) | Not a PWA; no workspace UI; field capture is the mobile app |
| API gateway: OIDC, request ID, rate limit | PARTLY | R/identity/tokens.py; `X-Correlation-Id` in R/identity/access.py; R/observability/request_log.py | Correlation ID is client-supplied; rate limits only on uploads, OCR, contact, market and invitations, no general limit |
| Core API: permission evaluation, transactional writes | PARTLY | `transaction`, `_require_admin`, `_require_valuer` in R/identity/access.py; per-record checks in R/asset/router.py | Fixed role gates, no policy evaluator |
| Registry broker (BPID matching) | PARTLY | Duplicate-deed refusal and flags, T/test_assets_db.py | No global BPID (§2.12) |
| File worker: quarantine, scan, recheck | PARTLY | M/0006 scan states; R/evidence/scanner.py, rescan.py | No separate quarantine area; no render/PDF worker |
| Publication broker; intelligence gateway | MISSING | — | Sharing and analytics not built |
| Outbox relay | PARTLY | M/0011, M/0012; R/notifications/dispatch.py | Notifications only, not domain events |
| Step 3: `set_config('bpp.tenant_id')`, non-owner DB role | CONFLICTS | Only `proptech.actor/reason` set in R/reference/admin.py; no `CREATE ROLE` in M | Tenant context contradicts ADR-0002; the non-owner runtime role is missing regardless (§3, D-3) |
| Step 4: audit and outbox in the same transaction | BUILT | M/0003 append-only `audit.audit_event`; M/0011 | |
| Version check | BUILT | M/0019 `record_version`, If-Match, 412/428 | Assets and buildings only |
| Modular monolith | BUILT | R/main.py, one app with all routers | |
| NFR targets, restore drill | PARTLY | T/test_load_baseline.py; `infrastructure/` | No restore drill evidence |
| D01, D13 stack decisions open until G0 | CONFLICTS | `docs/technology-freeze.md`, ADR-0001 | Already decided |
| D08 identity/tenant broker, G1 multi-workspace | CONFLICTS | ADR-0002 | Deferred until a second organisation |

### 2.2 DOMAIN_MODEL.md

| SDD item | Status | Evidence | Gap / note |
|---|---|---|---|
| Tenant membership invited → active → revoked | CONFLICTS / PARTLY | M/0005 company invitations; M/0013 staff grants | Company mandates, not tenant memberships |
| Canonical identity candidate → confirmed → retired | PARTLY | M/0007 `asset.party_relationship`; M/0008 requests; M/0022 one live link per party | Party links, not BPID lineage |
| Property draft → active → archived | PARTLY | M/0007 status ACTIVE/ARCHIVED; archive/restore in R/asset/router.py | No draft state |
| Buildings | BUILT | M/0021; R/asset/buildings.py | |
| Geometry version history | MISSING | M/0007 point only | Designed in `docs/land-title-database-design.md` §16, not built |
| Documents quarantine → clean / infected / failed | PARTLY | M/0006 PENDING/CLEAN/INFECTED | No FAILED state, no document versions |
| Tax, publication, governance | MISSING | — | |
| Valuation (Phase 2): immutable versions, maker-checker | PARTLY | M/0009, M/0010; T/test_valuation_review_db.py | Built early, different shape from "cases/versions" |
| UUIDs, numeric money, SRID 4326, m² | BUILT | M/0002, M/0007, M/0009; R/shared_kernel/money.py | |
| IDs grant no access | BUILT | T/test_assets_db.py `test_knowing_an_asset_id_grants_nothing` | |

### 2.3 MULTI_TENANT.md

| SDD item | Status | Evidence | Gap / note |
|---|---|---|---|
| Personal / professional / enterprise workspaces, switching | CONFLICTS | ADR-0002 | |
| Tenant-qualified keys, forced RLS, transaction-local context | CONFLICTS | Only `evidence.document.tenant_id TEXT DEFAULT 'T01'` (M/0006) and the `t01/` object-key prefix | |
| Invitation token: random, hashed, expiring, single use | BUILT (for companies) | R/company/invitations.py; M/0005 | |
| Tenant suspend / close | PARTLY | Account SUSPENDED/LOCKED/CLOSED refused in R/identity/access.py | Per account, not per tenant |
| No owner or BYPASSRLS runtime role; scoped worker roles | MISSING | No role DDL in M | Independent of tenancy (§3, D-3) |
| Break-glass support access | MISSING | — | |
| Isolation tests | PARTLY | Per-record denial tests in T/test_assets_db.py, T/test_evidence_db.py | No cross-tenant tests (no tenants) |

### 2.4 IDENTITY_ACCESS.md

| SDD item | Status | Evidence | Gap / note |
|---|---|---|---|
| OIDC: issuer, audience, expiry; PKCE, state, nonce | BUILT | R/identity/tokens.py; ADR-0001; T/test_identity_tokens.py | Keycloak |
| Identity is issuer + subject, never email | BUILT | R/identity/accounts.py `ON CONFLICT (issuer, subject)` | |
| MFA for privileged functions | MISSING | No `acr` check in the API | Staff roles (§3, D-6) |
| Never log tokens | BUILT | R/observability/request_log.py logs method and path | |
| Policy evaluator (membership, entitlement, deny, time window, field policy) | MISSING / CONFLICTS | Fixed role gates | |
| Grant ceiling, no self-grant | PARTLY | R/staff/router.py self-grant block; M/0013 | Only `valuation_officer` is grantable |
| Independent reviewer, no self-approval | BUILT | M/0010, M/0013, M/0014; T/test_staff_grants_db.py | |
| Revocation takes effect at once | BUILT | Staff roles re-read every request | No cache to invalidate |
| Deny by default, existence hidden (404) | BUILT | R/asset/router.py | |
| Audit of grants and decisions | PARTLY | `audit.audit_event` | Denied sensitive actions not audited (UNVERIFIED) |

### 2.5 PERMISSION_MATRIX.md

| SDD item | Status | Evidence | Gap / note |
|---|---|---|---|
| Ten seed roles | CONFLICTS / MISSING | Three roles: customer, valuation_officer, platform_admin (R/identity/access.py, R/staff/) | Different role model (§3, D-2) |
| Action catalogue (`property.*`, `document.*`, `tax.*`, `share.*` …) | MISSING | Endpoint-level gates only | |
| Grant tiers A / S / G, scoped assignment | PARTLY | Per-record party and mandate scope (FR-AST-04) | No grant objects |
| Segregation of duties | PARTLY | Maker-checker for valuation, staff roles, reference data | Tax and publication do not exist |
| Platform admin as a separate support identity | PARTLY | IdP claim; conflict-of-interest blocks in R/asset/admin.py | |
| Generated role × action test matrix | MISSING | — | Candidate WP (§4, #2) |

### 2.6 API_CONTRACTS.md

| SDD item | Status | Evidence | Gap / note |
|---|---|---|---|
| `/v1` prefix | PARTLY | `/api/v1/...` in `contracts/openapi/openapi.json` | Different base path |
| `X-Workspace-ID` | CONFLICTS | ADR-0002 | |
| `Idempotency-Key` on POST | MISSING | — | Some `ON CONFLICT` guards instead |
| `If-Match`: 428 missing, 409 stale | PARTLY | R/asset/router.py `require_version` | Build returns **412** for stale (§3, D-8) |
| Cursor paging | MISSING | Lists return arrays | |
| Error body `{error:{code,message,request_id,fields}}` | CONFLICTS (shape) | FastAPI `detail` with `code` | Changing it breaks generated client types (§3, D-8) |
| `Cache-Control: no-store` on restricted responses | PARTLY | Presigned downloads only (R/evidence/storage.py) | |
| Workspaces, memberships | CONFLICTS | ADR-0002 | Nearest: `/me`, `/organizations` |
| Properties: list, create, read, edit, archive, buildings | BUILT | `/assets…` routes; T/test_assets_db.py | Named "asset" |
| Property geometry | MISSING | Only `/assets/{id}/site-facts`, `/reference/locate` | |
| Admin units | BUILT | `/reference/…` routes and admin revisions | Split by level |
| Offices; create POI | MISSING | — | |
| POI radius search | PARTLY | `/reference/poi-proximity` | Licensed reference POIs only |
| Document upload slot (quarantine) | CONFLICTS (shape) | POST `/documents` proxies bytes through the API | The freeze allows either (§3, D-4) |
| Document versions | MISSING | — | |
| Download | PARTLY | POST `/documents/{id}/url`, 60 s presigned | Uploader may open own PENDING file (§3, D-5) |
| Field review | PARTLY | `/admin/titles/{id}/verification` | Per deed, not per document |
| Tax (4), shares and exports (6), governance (4) routes | MISSING | — | |
| Price observation | PARTLY | `/admin/price-observations` (valuer) | No owner estimate |
| Audit read | PARTLY | `/admin/decisions` | No general audit API |

### 2.7 EVENT_CATALOG.md

| SDD item | Status | Evidence | Gap / note |
|---|---|---|---|
| Event envelope | MISSING | `outbox.notification` holds notifications | Its `tenant_id` field conflicts with ADR-0002 |
| Outbox row in the state-change transaction | BUILT | R/notifications/outbox.py `notify()` | |
| SKIP LOCKED worker with backoff | BUILT | R/notifications/dispatch.py | No jitter |
| Dead letter and audited replay | PARTLY | FAILED after max attempts, T/test_push_db.py | No replay |
| Consumer receipts | PARTLY | `notification_once` constraint | One consumer (push) |
| Domain events (`property.*`, `document.verified`, `tax.*`, `share.*` …) | MISSING | — | §3, D-9 |
| No PII in payloads | PARTLY | Generic push text, T/test_push_db.py | |

### 2.8 STORAGE_ARCHITECTURE.md

| SDD item | Status | Evidence | Gap / note |
|---|---|---|---|
| Private S3-compatible store, opaque keys | BUILT | R/evidence/storage.py; SeaweedFS in CI | Keys `t01/{type}/{id}` |
| Separate quarantine / clean / derivative / export areas | MISSING | One key space | |
| MIME sniffing, size, checksum, active-content rejection | BUILT | R/evidence/content.py; T/test_evidence_db.py | |
| Scan before release, fail closed | PARTLY | R/evidence/scanner.py, rescan.py | Fails open for the uploader's own PENDING file and for OCR (`test_a_down_scanner_does_not_block_reading`) |
| Originals immutable, corrections as versions | MISSING | — | |
| Encryption at rest | PARTLY | `encryption_status` per document | May be NONE; production OPEN (C-9) |
| OCR as suggestions only | BUILT | R/ocr/router.py; T/test_deed_ocr.py | |
| Per-request authorization and clean check | BUILT | R/evidence/router.py; T/test_evidence_db.py | |
| Share broker, PDF/QR redaction | MISSING | — | |
| Orphan reconciliation, retention, legal hold, restore test | MISSING | — | Infected bytes are deleted |

### 2.9 DATA_GOVERNANCE.md

| SDD item | Status | Evidence | Gap / note |
|---|---|---|---|
| Four data classes | PARTLY | `evidence.document.classification` (M/0006) | Documents only; no column-level register |
| Purpose matrix, contribution workflow, analytical store, lineage, small-cohort suppression | MISSING | — | Analytics not built |
| Retention schedules | PARTLY | 12-month contact retention (R/contact/purge.py) | |
| Audit of document access and admin actions | BUILT | `DOCUMENT_URL_ISSUED` without the URL; M/0003 | |
| Legal hold, privileged purge | MISSING | — | |

### 2.10 THREAT_MODEL.md

| Threat | Today | Evidence | Gap |
|---|---|---|---|
| IDOR / cross-tenant join | PARTLY | Per-record party checks; T/test_assets_db.py, T/test_evidence_db.py | No tenants, so no RLS or composite keys |
| Privilege escalation / stale roles | PARTLY | Maker-checker M/0013; T/test_staff_grants_db.py | No grant expiry, MFA or explicit deny |
| Arbitrary SQL / GUC spoof | PARTLY | Bound `text()` parameters | Column names in R/asset/buildings.py are formatted from an allowlist (UNVERIFIED); no DB-role separation |
| Global matching inference | BUILT | Duplicate refused without revealing the other record (T/test_assets_db.py) | No timing review |
| Malware / OCR injection | PARTLY | ClamAV; T/test_evidence_db.py, T/test_deed_ocr.py | Fail-open cases (§2.8) |
| PDF / QR leakage; share token guessing | MISSING | No sharing feature | Needed before U5 |
| Ledger fraud | MISSING | No tax ledger | |
| GIS private inference | PARTLY | Only public reference POIs | |
| Analytics purpose creep | MISSING | No analytics | |
| Audit tampering | BUILT | M/0003 append-only triggers; T/test_identity_db.py | No external log copy |
| Backup leakage / ransomware | MISSING | No backup or restore | |
| Insider misuse | PARTLY | Staff actions audited; admin and valuer separated | No break-glass, no alerts |
| Supply chain | PARTLY | Frozen lockfiles, SHA-pinned actions, seed `SHA256SUMS` | No dependency scan, SBOM or provenance |
| DoS / runaway jobs | PARTLY | 429 throttles, size cap, T/test_load_baseline.py | No quotas or queue monitoring |

### 2.11 Data layer: DATABASE_SCHEMA.md, DATABASE_ERD.md, DATA_DICTIONARY.md, `sql/001_phase1_proposed.sql`

The SQL is a one-time baseline for an empty database, not an upgrade: it cannot be applied to this database (Alembic migrations `0001`–`0022`). 37 of its 39 tables carry `tenant_id`, a `(tenant_id, id)` key, a foreign key to `iam.tenants` and forced row-level security, all of which conflict with ADR-0002. The table below rates each table's business content separately from that.

| SDD table | Repo equivalent | Status | Note |
|---|---|---|---|
| iam.identities | identity_projection.account (M/0003) | BUILT | Same issuer+subject key |
| iam.tenants, memberships, positions, member_positions, entitlements | — | CONFLICTS | ADR-0002; TF-001 §1 gives entitlements to bOPEN |
| iam.roles, permissions, role_permissions | Roles fixed in code | MISSING | No permission catalogue |
| iam.invitations | customer.representative_invitation (M/0005) | PARTLY | Organisation-scoped |
| iam.role_grants | identity_projection.staff_role_grant (M/0013) | PARTLY | `valuation_officer` only |
| ref.admin_units | reference.admin_province/district/subdistrict/village (M/0002), admin_unit_revision (M/0014) | BUILT | One table per level, with validity and revisions |
| ref.offices | — | MISSING | |
| registry.property_identity, identity_lineage | — | MISSING | No BPID; titles superseded only |
| registry.identity_links | registry.title_duplicate_flag (M/0007) | PARTLY | Duplicate flags, not canonical links |
| property.records | asset.asset (M/0007, 0016, 0019, 0020) | BUILT | The repo keeps parcel, title and asset apart (INV-LTD-03) |
| property.parties | customer.party/person/organization (M/0004) | BUILT | Contact details in plain columns |
| property.interests | asset.party_relationship, registry.title_party, registry.land_right | BUILT | |
| property.buildings | asset.building (M/0021) | BUILT | |
| property.geometries | asset.asset.location (point) | PARTLY | No polygon or versions |
| property.pois | reference.poi (M/0002) | PARTLY | No private POIs |
| property.price_observations | valuation.price_observation (M/0009) | PARTLY | Market comparables, not owner estimates |
| docs.documents | evidence.document, document_link (M/0006) | BUILT | |
| docs.versions | evidence.document | PARTLY | One row per object, no version chain |
| docs.extracted_fields | registry.title_field_verification (M/0007) | PARTLY | OCR output not stored |
| tax.obligations, entries, reminders | — | MISSING | |
| governance.policies, contributions; publication.shares, share_recipients, snapshots, exports | — | MISSING | |
| governance.audit_events | audit.audit_event (M/0003) | BUILT | Append-only |
| integration.outbox | outbox.notification, push_dispatch (M/0011, 0012) | PARTLY | Notifications only |
| integration.idempotency, consumer_receipts | — | MISSING | |

Totals across the 39 tables (business content): 9 BUILT, 12 PARTLY, 13 MISSING, 5 CONFLICTS.

| Other data-layer item | Status | Evidence | Gap / note |
|---|---|---|---|
| Partial unique indexes for current rows | BUILT | `land_title_current_per_parcel`, `asset_one_primary_parcel` (M/0007) | |
| GiST on geography | BUILT | `poi_location_geog`, `main_road_geom_geog` (M/0002) | No parcel index |
| Immutable audit and snapshots | PARTLY | M/0003; no-delete on titles and parcels (M/0007) | No snapshots |
| Column-level classification | PARTLY | Documents only | |
| Encrypted contact and extracted values (`*_ciphertext`) | MISSING | Plain columns | §3, D-10 |
| Phase 2–5 logical model | PARTLY | Valuation only (M/0009, 0010) | Finance, market, intelligence missing |

### 2.12 PROPERTY_IDENTITY.md and GIS_ARCHITECTURE.md

| SDD item | Status | Evidence | Gap / note |
|---|---|---|---|
| Opaque BPID in a restricted registry | MISSING | `asset_code` `PT-…` is per record | |
| Keyed-hash deed matching | CONFLICTS (shape) | `ltd_number CHAR(15) UNIQUE` in plain text (M/0007) | Single tenant: a known deed becomes a link request |
| Candidate signals: deed, polygon overlap, pin distance, area | PARTLY | `title_duplicate_flag.matched_on` (M/0007) | No polygon or distance signal |
| No automatic merge; a reviewer decides | BUILT | R/asset/admin.py | |
| Split / merge lineage | MISSING | Supersession only | |
| One confirmed link per record | PARTLY | `asset_relationship_live_once` (M/0022) | Party links, not canonical links |
| Point and MultiPolygon in SRID 4326 | PARTLY | Admin boundaries MultiPolygon (M/0002); asset point only | No parcel polygon (GIS-02) |
| Geometry validation, vertex limit | PARTLY | Pin range checks in R/asset/router.py | No polygon validation |
| Do not repair self-intersections silently | CONFLICTS (reference data) | `ST_MakeValid` in R/reference/loaders.py | Boundary import repairs silently (§3, D-11) |
| Declared versus computed area | PARTLY | Deed, survey and GIS area columns (M/0007) | Nothing computes the area |
| `ST_DWithin` on geography with GiST | BUILT | R/reference/router.py; M/0002 | |
| Versioned province → district → village | BUILT | M/0002, M/0014, R/reference/admin.py | |
| Offices; private POIs | MISSING | — | |
| MapLibre | BUILT | `apps/mobile`, `apps/web` package manifests; technology freeze | |
| Geometry history | MISSING | — | Designed in `docs/land-title-database-design.md` §16 |

## 3. Decisions for the operator

None of these is resolved here. Each needs the operator's decision, and D-1, D-2 and D-7 need an ADR.

| ID | Decision | Options | Affects |
|---|---|---|---|
| D-1 | **Tenancy.** Keep ADR-0002 (single tenant until a second organisation), or adopt the SDD's tenant model now | Keep ADR-0002 and treat every tenant fence in the SDD as future work; or write an ADR that supersedes ADR-0002. Also: does BizProp+ or bOPEN own tenancy (TF-001 §1)? | §2.1, 2.3, 2.6, 2.7, 2.11, 2.12 |
| D-2 | **Role model.** Three fixed roles with per-record scope, or the SDD's ten roles over an action catalogue with grant tiers | Keep, map, or adopt (the SDD calls seeding it G1 work) | §2.4, 2.5 |
| D-3 | **Database roles.** A non-owner runtime role and scoped worker roles are missing, whatever is decided on tenancy | Add them as a hardening Work Package, or accept the risk | §2.1, 2.3, 2.10 |
| D-4 | **Upload model.** API-proxied upload (built) or presigned upload slots with a quarantine area (SDD); the freeze allows either | Keep, or move | §2.6, 2.8 |
| D-5 | **Fail open.** During a scanner outage the uploader can open their own PENDING file and OCR still reads it; the SDD requires fail-closed | Keep as a recorded deviation, or close both | §2.8, 2.10 |
| D-6 | **MFA** for platform_admin and valuation_officer | Keycloak policy, an API-side `acr` check, or both | §2.4, 2.10 |
| D-7 | **Property model.** The SDD's single `property.records` versus the repo's separate parcel, title and asset (INV-LTD-03) | Decide before geometry or identity work; and whether a BPID is wanted while there is one tenant | §2.11, 2.12 |
| D-8 | **API conventions.** 412 versus 409 for a stale version; FastAPI `detail` versus the `{error:{…}}` envelope; `Idempotency-Key`; cursor paging | Keep the built shapes and record the difference, or migrate (the error envelope breaks generated client types) | §2.6 |
| D-9 | **Events.** Extend the notification outbox into a general domain-event envelope, or keep events per feature | | §2.7 |
| D-10 | **Encrypted fields.** Contact details and extracted deed values are plain columns; the SDD stores them as ciphertext | Require, or rely on database and disk encryption | §2.11 |
| D-11 | **Reference boundary import.** `ST_MakeValid` repairs invalid admin boundaries silently; the SDD rejects invalid input | Keep with a logged repair, or reject | §2.12 |
| D-12 | **Order of the missing Phase 1 areas:** sharing/publication, tax, governance, geometry, offices, document versions | Sequence them; sharing (U5) already needs a threat model first | §2.6–2.12 |
| D-13 | **Delivery form.** The SDD's SQL is a baseline for an empty database | Agree that any adopted table arrives as Alembic migrations `0023` and later | §2.11 |

## 4. Candidate Work Packages: the gap documents

These are the gap documents the operator approved in principle on 2026-12-01, now adjusted to use the SDD. Each is a candidate until it is opened as a Work Package.

| # | Candidate | What it writes | How it uses the SDD | Depends on |
|---|---|---|---|---|
| 1 | Threat model | `docs/security/threat-model.md`: today's surfaces (sign-in, deeds, documents, OCR, Maps-link reader, valuations, admin, public site) and the planned sharing surface; each threat with its existing control and test, or a follow-up | Starts from the SDD's 15 threats (§2.10) and adds the ones only the build has | — |
| 2 | Permission matrix | `docs/security/permission-matrix.md`: each endpoint against customer, owner, valuation_officer, platform_admin, plus an API test that fails when a route is missing from the matrix or allows a role the matrix denies | One column maps each endpoint to the SDD action name (§2.5), so a later move to SDD roles is a lookup | D-2 only if the operator adopts SDD roles first |
| 3 | Error-code catalog | Generated from the code: code, HTTP status, Lao and English text, endpoints; checked in CI | Records the 412/409 and envelope differences (D-8) | PR #19 (WP-0070) merged |
| 4 | Data dictionary | Generated from the migrated database, with a drift check in the database CI job | The SDD dictionary stays the target; §2.11 links the two | — |
| 5 | Property identity | A short description of today's rules (unique 15-digit LTD, parcel/title/asset split, three duplicate classes, deed → link request) and the open PROP-04 gaps | The SDD's BPID protocol is the target (§2.12) | D-7 for anything beyond describing today |

## 5. Not checked

- Web and mobile code beyond file names; the Keycloak realm configuration (MFA); cache and search scoping; restore-drill evidence; the SDD's data dictionary field by field; whether party contact data is encrypted at rest.
- The [BPP-DEV-001 gap analysis](BPP-DEV-001-gap-analysis.md) still cites `customer/router.py`, which WP-0065 split into `identity/access.py`, `profile/` and `company/`; its file paths may be stale, and its findings were re-checked against code here rather than copied.
