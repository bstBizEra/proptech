# 01 — System design

> BPP-SDD-001 | v0.2.0-draft | Phase 1 implementation proposal; future phases are logical contracts. Baseline: BPP-DEV-001 and Phase 1 v0.1.0-alpha.1 (preserved in baseline/).

## Scope and component boundaries
| Component | Responsibility | Trust boundary |
|---|---|---|
| Web/PWA | Lao/English workspace, public profile, field capture | Untrusted client; never authoritative |
| API gateway | OIDC verification, request ID, rate limit | TLS; no direct database access from browser |
| Identity broker | Account bootstrap and membership discovery | Restricted identity service |
| Core API | Domain commands, permission evaluation, transactional writes | Tenant-local DB transaction |
| Registry broker | Candidate matching and reviewed BPID links | Restricted global service |
| File worker | Scan, extract, render; policy recheck | Quarantine and scoped service identity |
| Publication broker | Resolve token, verify audience, serve snapshot | No private source reads on public path |
| Intelligence gateway | Eligibility, projection, lineage and withdrawal | Separate analytical storage |
| Outbox relay | Publish reference-only events | At-least-once; consumer deduplication |

```mermaid
flowchart TD
 U[Web or PWA] --> G[OIDC API gateway]
 G --> I[Identity broker]
 G --> C[Core modular API]
 C --> D[(PostgreSQL PostGIS)]
 C --> Q[Quarantine storage]
 Q --> W[Scan and PDF workers]
 W --> S[Private storage]
 C --> R[Restricted identity broker]
 C --> O[Transactional outbox]
 O --> A[Governance gateway]
 A --> M[(Approved analytics)]
 U --> P[Publication broker]
 P --> V[Immutable disclosure snapshot]
```
## Request and transaction sequence
1. Validate issuer, audience, signature, expiry and subject. Resolve identity; do not link by email alone.
2. Resolve selected workspace membership and entitlement, action and resource scope. Reject denied or unknown policies.
3. Begin transaction; set tenant context with parameterized `SELECT set_config('bpp.tenant_id', $1, true)`; use non-owner role.
4. Load resource within scope, check version/state, mutate and insert audit and outbox records atomically. Commit before external side effects.
5. Workers re-evaluate authorization/purpose against current policy, deduplicate event, update job and retry transient failures with bounded backoff. Never rely on a stale event as authorization.

## Service evolution
Phase 2 consumes property and price references, adds immutable valuation versions; Phase 3 consumes approved valuation references and adds collateral/project records; Phase 4 ingests licensed observations, not raw tenant records; Phase 5 consumes policy-authorized feature datasets with versioned model outputs. No future module may bypass the governance gateway. Prefer modular monolith, no premature network services; isolate privileged brokers even if deployed in the same controlled environment.

## Deployment and nonfunctional targets
Separate dev/staging/pilot; synthetic fixtures only until legal approval. TLS, secret manager, encrypted backups, structured logs without PII, trace IDs, queue depth/lag and policy-denial metrics. Provisional targets: p95 ordinary read <500 ms under a workload to be agreed; 99.5% monthly availability; RPO 24h/RTO 4h; verify by load test and restore drill. Runtime, queue, map provider and object store chosen at G0; no version claim. Migration forward fixes preferred; backup and verified restore before destructive changes.

## Unresolved decision register
| ID | Decision or validation | Owner | Gate |
|---|---|---|---|
| D01 | Repository, stack versions, branch policy, deployment topology | Engineering | G0 |
| D02 | Lao title types, administrative terminology and registry rights | Legal/land specialist | Before official claims |
| D03 | Tax rules, official payment confirmation | Tax specialist | Before automation |
| D04 | Privacy, residency, retention, financial secrecy | Legal/security | Before real-data pilot |
| D05 | Map, OCR, tiles, reference data licensing | Procurement | Before provider use |
| D06 | Valuation standards and social data reuse rights | Legal/product | Before P2/P4 |
| D07 | Pricing, quotas, pilot partners, workload and budget | Product | Before commercial release |
| D08 | Identity/tenant broker design, service roles, secret provisioning | Security/architect | G1 |
| D09 | Token lookup broker, revocation and storage deletion procedure | Security | G5 |
| D10 | Sparse cohort threshold, location generalization, training withdrawal | Data steward/legal | G6 |
| D11 | Tax revision carry-forward, reversal approval rules | Product/tax specialist | G4 |
| D12 | Branch/province/team scope extension, dual-control exceptions | Product/security | G1 |
| D13 | SQL engine version, PostGIS installation, migration and test harness | Engineering | G0 |
| D14 | Backup retention, audit retention and lawful purge exceptions | Legal/operations | G7 |

## Acceptance and evidence
G0 inventory and ADR approval; G1 multi-workspace and isolation; G2 property and GIS; G3 document scanning and directory; G4 tax/POI; G5 share/PDF; G6 lineage and withdrawal; G7 UAT, security, legal, restore drill. Trace tests in API_CONTRACTS.md. No actual code deployment or SQL execution claimed. Previous documents remain normative where not explicitly refined; conflicts need ADR review.
