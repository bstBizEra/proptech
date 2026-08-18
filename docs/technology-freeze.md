# PropTech Asset Evaluation — Technology Freeze

**Document ID:** `PROPTECH-TF-001`
**Version:** `1.0`
**Decision status:** `APPROVED_WITH_CONDITIONS` — ratified by operator 2026-08-19 (via structured decision prompt). The three §19 binding conditions remain open and gate the transition to unrestricted development; building toward their closure is authorized.
**Scope:** Registration → Profile → Asset Portfolio → Self-Evaluation → Indicative Valuation
**Architecture posture:** Modular monolith with controlled extraction paths
**Platform dependency:** bOPEN multi-tenant core

> **Operator ruling (2026-08-19, recorded at intake):** Do not build from bOPEN —
> build PropTech directly. PropTech is a standalone product in this repository
> with its own stack and build; bOPEN is consumed strictly as a platform
> dependency over contracts (OIDC identity, tenancy, entitlements). The bOPEN
> codebase is never a source tree to build from or within.

## 1. Freeze Decision

PropTech Asset Evaluation will be implemented as a downstream bOPEN product module.

* **bOPEN owns:** tenant, identity federation, membership, roles, entitlements, module lifecycle and platform administration.
* **PropTech owns:** customer profile extensions, land assets, ownership claims, valuation requests, valuation rules, calculations, reports and market evidence.
* **Lao Land Title Registry owns:** digitized title-deed records and their legal provenance.
* **PropTech must not modify official title data through the valuation workflow.**

The initial production architecture is a **modular monolith**, not microservices. Modules remain logically isolated through schemas, interfaces, events and ownership boundaries so they can be extracted later without redesigning the domain.

---

# 2. Frozen Technology Stack

| Layer                   | Frozen selection                                     | Decision                                        |
| ----------------------- | ---------------------------------------------------- | ----------------------------------------------- |
| Web application         | Next.js + React + TypeScript                         | Customer and administrative portals             |
| UI system               | Tailwind CSS + shadcn/ui                             | Standardized responsive components              |
| Mapping                 | MapLibre GL JS                                       | Vendor-neutral interactive maps                 |
| API                     | Python + FastAPI                                     | Domain and integration APIs                     |
| Validation              | Pydantic                                             | Request, response and configuration validation  |
| ORM                     | SQLAlchemy 2.x                                       | Persistence and transaction management          |
| Database migration      | Alembic                                              | Forward-controlled schema migrations            |
| Primary database        | PostgreSQL 17                                        | Transactional system of record                  |
| Geospatial extension    | PostGIS 3.6                                          | Parcel geometry and spatial analysis            |
| Cache and rate control  | Redis-compatible service                             | Non-authoritative temporary data only           |
| Background processing   | Python workers with PostgreSQL transactional outbox  | Reports, images and asynchronous calculations   |
| Object storage          | S3-compatible object storage                         | Title images, evidence and reports              |
| Authentication          | bOPEN SSO/OIDC                                       | No PropTech-local password authority            |
| Authorization           | bOPEN entitlement + PropTech resource policy         | Tenant, role and asset-level access             |
| API contract            | OpenAPI 3.1                                          | Machine-readable integration contract           |
| Containers              | OCI-compatible containers                            | Consistent build and runtime packaging          |
| Local distribution      | Docker Compose                                       | Development and controlled pilot                |
| Production distribution | Kubernetes + Helm                                    | Production deployment                           |
| Reverse proxy           | Ingress controller selected by deployment platform   | TLS termination and routing                     |
| Observability           | OpenTelemetry + Prometheus + Grafana                 | Traces, metrics and dashboards                  |
| Central logging         | Structured JSON logs                                 | Searchable operational evidence                 |
| Error monitoring        | OpenTelemetry-compatible error tracking              | Runtime exception management                    |
| CI/CD                   | GitHub Actions                                       | Build, security and release gates               |
| Infrastructure          | Terraform                                            | Reproducible infrastructure                     |
| Testing                 | Pytest + Playwright                                  | Backend, integration and end-to-end tests       |
| API testing             | Schemathesis or equivalent OpenAPI contract tests    | Contract conformance                            |
| Security scanning       | Trivy + dependency audit + secret scanning           | Build and supply-chain controls                 |
| Document output         | Server-side HTML-to-PDF renderer                     | Versioned evaluation reports                    |

PostgreSQL 17 remains a supported release, while current PostgreSQL documentation lists versions 14–18 as supported. The selected major version will accept compatible security and bug-fix updates without reopening the freeze. PostgreSQL documents minor releases within a major version as storage-compatible. [PostgreSQL documentation](https://www.postgresql.org/docs/current/index.html), [upgrade guidance](https://www.postgresql.org/docs/current/upgrading.html)

PostGIS is frozen because it provides native geometry/geography types, spatial indexes and spatial-processing functions inside PostgreSQL. [PostGIS documentation](https://postgis.net/docs/), [spatial data model](https://postgis.net/docs/using_postgis_dbmanagement.html)

FastAPI remains container-deployable, standards-based and compatible with replicated worker deployment. [FastAPI deployment guidance](https://fastapi.tiangolo.com/deployment/), [container guidance](https://fastapi.tiangolo.com/deployment/docker/)

---

# 3. Version-Control Policy

The technology freeze controls products and major versions. Exact patch versions must be locked in machine-readable dependency files.

| Component           | Pinning rule                                        |
| ------------------- | --------------------------------------------------- |
| Python              | Exact minor version in container image              |
| Python packages     | Exact versions with lockfile hashes                 |
| Node.js             | Exact LTS minor version                             |
| npm packages        | Exact lockfile                                      |
| PostgreSQL          | Major version 17; approved minor updates permitted  |
| PostGIS             | Major/minor line 3.6; patch updates permitted       |
| Container images    | Immutable digest, not mutable tags                  |
| Helm charts         | Exact chart version                                 |
| GitHub Actions      | Commit SHA, not floating version tag                |
| Terraform providers | Exact tested versions                               |
| API contracts       | Explicit semantic version                           |
| Valuation models    | Immutable model and ruleset version                 |

Automated dependency updates may create pull requests, but they cannot bypass compatibility, security and regression gates.

---

# 4. System Context

```mermaid
flowchart TD
    WEB["PropTech Web"] --> API["PropTech API"]
    API --> BOPEN["bOPEN Identity and Entitlement"]
    API --> DB["PostgreSQL and PostGIS"]
    API --> OBJ["S3 Object Storage"]
    API --> OUT["Transactional Outbox"]
    OUT --> WORK["Background Workers"]
    WORK --> OBJ
    WORK --> DB
```

## Trust boundaries

1. The browser is untrusted.
2. bOPEN identity claims are verified by the PropTech API.
3. Tenant context is derived from verified claims—not accepted from an arbitrary request field.
4. PostgreSQL is the authoritative operational database.
5. Redis is never the system of record.
6. Object storage contains binary evidence; PostgreSQL contains metadata, digest, ownership and access policy.
7. Workers may only process committed outbox messages.
8. Valuation results become immutable after issuance.

---

# 5. Frozen Application Modules

The codebase must use these bounded modules:

```text
proptech/
├── identity_adapter/
├── customer_profile/
├── land_registry/
├── asset_portfolio/
├── ownership_claim/
├── valuation_request/
├── valuation_engine/
├── market_evidence/
├── document_evidence/
├── reporting/
├── notification/
├── administration/
├── audit/
└── shared_kernel/
```

## Module ownership

| Module              | Responsibility                                                          |
| ------------------- | ----------------------------------------------------------------------- |
| `identity_adapter`  | Validate bOPEN-issued identity and entitlement claims                   |
| `customer_profile`  | PropTech-specific individual and organization information               |
| `land_registry`     | Read and manage digitized Lao title records under controlled authority  |
| `asset_portfolio`   | Customer-to-asset relationships                                         |
| `ownership_claim`   | Ownership assertion, evidence and verification                          |
| `valuation_request` | Evaluation lifecycle and frozen asset snapshots                         |
| `valuation_engine`  | Deterministic baseline and adjustment calculation                       |
| `market_evidence`   | Reference prices, comparable transactions and provenance                |
| `document_evidence` | Document metadata, digest and object-storage coordination               |
| `reporting`         | Indicative evaluation reports                                           |
| `notification`      | In-app, email or SMS notification requests                              |
| `administration`    | Configuration interfaces and authorized operations                      |
| `audit`             | Append-only security and business events                                |
| `shared_kernel`     | IDs, money, area, tenancy and common primitives only                    |

Business logic must not be placed in controllers, UI components or database triggers.

---

# 6. Database Freeze

## 6.1 Database architecture

Use one PostgreSQL cluster for the initial release with logical schema separation:

```text
bopen_reference
identity_projection
customer
registry
asset
valuation
market
evidence
workflow
audit
outbox
```

The PropTech database does not duplicate the bOPEN identity system of record. It stores only the minimum local identity projection required for business relationships and auditability.

## 6.2 Mandatory identifiers

Use application-generated UUIDs for primary keys.

Every tenant-scoped operational table must contain:

```text
id
tenant_id
created_at
created_by
updated_at
updated_by
record_version
```

Where applicable:

```text
status
effective_from
effective_to
source_id
source_version
data_classification
```

The Lao title-deed business identifier remains separate from the database primary key:

```text
xxxxxx xx xxx xxxx
record province district village
```

Never use a mutable or externally assigned business identifier as the physical primary key.

## 6.3 Geospatial standard

* Database storage coordinate system: `EPSG:4326`
* Parcel geometries: PostGIS `geometry(MultiPolygon, 4326)`
* Location points: `geometry(Point, 4326)`
* Spatial indexes: GiST
* Measurements and valuation calculations requiring local accuracy must use an approved projected coordinate system or `geography`.
* Raw uploaded survey geometry must be retained separately from normalized geometry.
* Every geometry record must preserve source, capture method, confidence and validation status.

## 6.4 Money and area

Money must use:

```text
amount NUMERIC(20, 4)
currency CHAR(3)
```

Land and building measurements must use decimal numeric fields, never floating-point storage:

```text
area_sqm NUMERIC(18, 4)
frontage_m NUMERIC(14, 4)
unit_price NUMERIC(20, 4)
```

The application must not silently convert LAK, USD or THB. Exchange rate, source, effective timestamp and calculation direction must be recorded.

---

# 7. Valuation Engine Freeze

## 7.1 Release-one method

Release one uses a deterministic rules engine:

```text
Land Baseline           = Eligible Area × Reference Unit Price

Adjusted Land Value     = Land Baseline × ∏(1 + rᵢ)   for i = 1..n

Indicative Asset Value  = Adjusted Land Value + Depreciated Building Value
```

Machine-learning valuation is **not approved for Release 1**.

## 7.2 Required valuation artifacts

Every issued evaluation must bind:

* `evaluation_request_id`
* `asset_snapshot_id`
* `model_version`
* `ruleset_version`
* `market_dataset_version`
* `currency`
* `exchange_rate_reference`
* `baseline_value`
* Ordered adjustments
* Final indicative value
* Confidence classification
* Calculation timestamp
* Calculation input digest
* Result digest
* Report digest

Historical results must never be recalculated in place.

## 7.3 Adjustment model

Future price-increase or price-reduction criteria must be configuration-driven:

```text
criterion_code
criterion_version
asset_type
jurisdiction
effective_from
effective_to
input_type
operator
threshold
adjustment_type
adjustment_value
minimum_cap
maximum_cap
evidence_requirement
approval_status
```

Rules cannot be edited after activation. A correction creates a new version.

---

# 8. API Freeze

## API style

* REST over HTTPS
* JSON request and response bodies
* OpenAPI 3.1 contract
* `/api/v1/` version prefix
* UTC timestamps using ISO 8601
* Idempotency keys for retriable commands
* Cursor pagination for large collections
* Problem-details error format
* Optimistic concurrency through `record_version`
* Correlation ID on every request

## Initial API groups

```text
/api/v1/profile
/api/v1/assets
/api/v1/assets/{asset_id}/parties
/api/v1/ownership-claims
/api/v1/title-records
/api/v1/evaluation-requests
/api/v1/evaluations
/api/v1/evaluation-reports
/api/v1/market-evidence
/api/v1/documents
/api/v1/admin/valuation-rules
```

Direct browser access to the database or object store is prohibited, except for short-lived, narrowly scoped signed upload/download URLs issued by the API.

---

# 9. Authentication and Authorization Freeze

## Authentication

* PropTech delegates authentication to bOPEN through OIDC.
* PropTech does not create a second password database.
* The API validates issuer, audience, signature, expiry and required claims.
* Access tokens must not be stored in browser local storage.
* Service-to-service access uses workload identity or short-lived credentials.

## Authorization

Authorization combines:

```text
Tenant Membership + Entitlement + Role + Resource Relationship + Record State
```

Initial roles:

```text
CUSTOMER
CUSTOMER_REPRESENTATIVE
VALUATION_OFFICER
TITLE_VERIFIER
APPRAISER
TENANT_ADMIN
AUDITOR
SUPPORT_OPERATOR
SYSTEM_WORKER
```

A customer may view an asset only when an active, authorized `asset_party` relationship exists. Knowing an `asset_id` is never sufficient authority.

---

# 10. Document and Evidence Freeze

Object storage is used for:

* Title-deed images
* Identity and ownership evidence
* Parcel maps
* Site photographs
* Supporting documents
* Generated evaluation reports

Every object record must include:

```text
object_key
tenant_id
document_type
media_type
size_bytes
sha256_digest
uploaded_by
uploaded_at
malware_scan_status
retention_class
encryption_status
source
```

Controls:

* Private buckets only
* Encryption in transit and at rest
* Signed URLs with short expiry
* File-type validation
* Size limits
* Malware scanning
* Tenant-isolated object prefixes
* Digest verification
* No executable content
* No public permanent URLs

---

# 11. Workflow and Asynchronous Processing

For the initial release, use:

```text
PostgreSQL transaction
→ outbox event
→ worker claim
→ idempotent processing
→ result/evidence
→ completion event
```

This prevents a database commit from succeeding while the corresponding event is lost.

Temporal is **deferred**, not prohibited. It becomes eligible when the platform demonstrates long-running workflows, multi-service compensation, complex timers or replay requirements that materially exceed the transactional-outbox model. Temporal's event history and replay model are designed for durable execution across failures, but introducing it before that operational need would add avoidable platform overhead. [Temporal durable execution](https://docs.temporal.io/temporal), [workflow execution](https://docs.temporal.io/workflow-execution)

---

# 12. Deployment Freeze

## Local and integration environments

Docker Compose must provide:

```text
proptech-web
proptech-api
proptech-worker
postgres-postgis
redis
s3-compatible-storage
otel-collector
```

bOPEN may run externally or through an approved local integration profile.

## Production

Production uses:

* Kubernetes
* Helm release packaging
* Managed PostgreSQL where available
* S3-compatible managed object storage
* Managed secrets
* TLS at ingress
* Horizontal application scaling
* Separate API and worker workloads
* Automated database backup
* Point-in-time recovery
* Multi-zone deployment where infrastructure permits

## Environment sequence

```text
LOCAL
→ CI
→ INTEGRATION
→ STAGING
→ PILOT
→ PRODUCTION
```

No environment may share production credentials or production customer data with lower environments.

---

# 13. Repository Freeze

Recommended repository structure:

```text
proptech/
├── AGENTS.md
├── apps/
│   ├── web/
│   ├── api/
│   └── worker/
├── packages/
│   ├── api-client/
│   ├── ui/
│   ├── domain-types/
│   └── observability/
├── database/
│   ├── migrations/
│   ├── seeds/
│   └── reference-data/
├── contracts/
│   ├── openapi/
│   ├── events/
│   └── schemas/
├── infrastructure/
│   ├── compose/
│   ├── helm/
│   └── terraform/
├── tests/
│   ├── contract/
│   ├── integration/
│   ├── e2e/
│   ├── security/
│   └── performance/
├── docs/
│   ├── architecture/
│   ├── adr/
│   ├── data/
│   ├── security/
│   └── runbooks/
└── .github/
    └── workflows/
```

A monorepo is frozen for the initial product because the web application, API contracts, domain types and migrations must change atomically.

---

# 14. CI/CD Quality Gates

A release is ineligible when any mandatory gate fails.

| Gate              | Requirement                                              |
| ----------------- | -------------------------------------------------------- |
| Authority         | Authorized work package and approved scope               |
| Formatting        | Formatter and linter pass                                |
| Type safety       | Python and TypeScript type checks pass                   |
| Unit tests        | Critical domain rules fully covered                      |
| Integration tests | PostgreSQL, PostGIS, storage and identity adapters pass  |
| Migration test    | Upgrade from previous production schema succeeds         |
| Contract test     | OpenAPI and client contract compatible                   |
| Tenant isolation  | Cross-tenant negative tests pass                         |
| Authorization     | Resource-policy matrix passes                            |
| Calculation       | Golden valuation vectors pass exactly                    |
| Security          | Secrets, dependencies, containers and code scans pass    |
| Evidence          | Build, test and scan receipts produced                   |
| Image integrity   | Immutable image digest and SBOM generated                |
| Deployment        | Staging smoke and rollback tests pass                    |
| Approval          | Production authority is valid and unexpired              |

For financial calculations, tests must compare exact decimal results—not approximate floating-point values.

---

# 15. Security and Privacy Freeze

Mandatory controls:

* Tenant isolation at application and database layers
* Least-privilege service accounts
* Field-level protection for sensitive identifiers
* Encryption in transit and at rest
* Append-only audit trail
* Rate limiting
* Account lockout and abuse controls through bOPEN
* Secure headers and CSP
* CSRF protection where cookie-based sessions are used
* Malware scanning
* Dependency and container scanning
* Secrets stored outside the repository
* Backup encryption
* Restore testing
* Data-retention classification
* Customer consent records
* Administrative-action justification
* Export and access logging

Production logs must not contain:

* Passwords
* Access tokens
* Complete identity-document numbers
* Raw identity documents
* Signed object-storage URLs
* Sensitive valuation evidence
* Unmasked financial identifiers

---

# 16. Explicitly Deferred Technologies

The following are outside Release 1:

* Microservices decomposition
* GraphQL
* Event-streaming platform such as Kafka
* Elasticsearch or OpenSearch
* Blockchain title registry
* Machine-learning valuation
* Vector database
* Data lakehouse
* Native mobile application
* Multi-region active-active database
* Temporal workflow platform
* Public marketplace
* Bank-grade certified appraisal
* Automated government-title mutation

A deferred technology requires evidence of a business or operational need before adoption.

---

# 17. Prohibited Substitutions

Without an approved Architecture Decision Record, teams must not:

* Replace PostgreSQL with a document database.
* Store parcel geometry only as JSON.
* create a PropTech-local identity authority.
* duplicate bOPEN tenant or entitlement logic.
* place valuation rules exclusively in frontend code.
* use binary floating-point for money.
* overwrite historical valuation results.
* make object-storage evidence publicly accessible.
* deploy mutable container tags.
* introduce direct database access from the web client.
* add independent microservices for each domain module.
* treat customer-entered ownership as legally verified.
* label automated results as official appraisals.

---

# 18. Change-Control Mechanism

A frozen technology may change only through a `TECH_CHANGE_PROPOSAL`.

Required fields:

```yaml
change_id:
requested_component:
current_decision:
proposed_decision:
business_driver:
technical_driver:
alternatives_considered:
data_migration_impact:
security_impact:
tenant_isolation_impact:
operational_impact:
cost_impact:
rollback_plan:
proof_of_concept:
benchmark_evidence:
compatibility_evidence:
decision_authority:
```

## Change categories

| Category              | Example                                         | Authority                              |
| --------------------- | ----------------------------------------------- | -------------------------------------- |
| Patch                 | Security patch within frozen version line       | Automated if all gates pass            |
| Minor                 | Compatible library enhancement                  | Engineering approval                   |
| Major                 | PostgreSQL, framework or runtime major upgrade  | Architecture ballot                    |
| Structural            | Modular monolith to microservices               | Architecture and product ballot        |
| System-of-record      | Change database or identity authority           | Executive architecture approval        |
| Valuation methodology | Change calculation method                       | Business, risk and valuation approval  |

Emergency security patches may use an expedited process but still require test evidence, deployment receipt and post-implementation review.

---

# 19. Exit Criteria for `TECH_FREEZE_APPROVED`

The technology freeze becomes approved only when:

* bOPEN integration contracts are baselined.
* Tenant-isolation model is validated.
* Land-title database boundary is confirmed.
* PostgreSQL/PostGIS proof of concept passes.
* Asset and valuation schemas are reviewed.
* OIDC authentication works end to end.
* Authorization matrix is approved.
* Evaluation golden test vectors are defined.
* Object-storage security pattern is tested.
* Backup and restore are demonstrated.
* Docker Compose environment starts deterministically.
* Helm staging deployment succeeds.
* Security threat model is approved.
* Operational runbooks exist.
* Technology owners accept the freeze.
* Exceptions and deferred decisions are recorded.

## Final verdict

**Recommended decision: `APPROVE_WITH_CONDITIONS`.**

The stack is appropriate for the PropTech Asset Evaluation scope, but implementation should not move to unrestricted development until three binding conditions are satisfied:

1. **bOPEN identity, tenant and entitlement contracts are frozen.**
2. **The Lao Land Title Registry–PropTech system-of-record boundary is formally approved.**
3. **The valuation calculation contract and immutable evidence model pass golden-vector tests.**

After those conditions are closed, the project may transition:

```text
TECH_FREEZE_PROPOSED
→ TECH_FREEZE_APPROVED
→ IMPLEMENTATION_READY
→ SANDBOX_TESTED
```

<!-- Editorial notes at intake (2026-08-19):
     - §7.1 and §9 formulas arrived in LaTeX-style bracket notation that does not
       render in Markdown; converted to equivalent plain-text form, semantics
       unchanged.
     - The operator ruling block under the header was added at intake to record
       the delivery instruction accompanying this document; it is not part of the
       original TF-001 text. -->
