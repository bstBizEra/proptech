# Open decisions and dependencies

> BPP-BE-001 | v1.0.0-rc.5 | Candidate, not approved or runtime verified.

All RC01–RC17, FE-D01–FE-D16 and earlier decisions remain pending; rc.5 does not close them. See original rc.3 RECONCILIATION and rc.4 OPEN_DECISIONS. New backend decisions below are additive.

| ID | Decision | Owner/gate | Interim |
| --- | --- | --- | --- |
| BE-D01 | Backend framework, DB driver and ORM | ARCH/G0 | No scaffold |
| BE-D02 | Exact ownership and public ports, dependency checkpoints | ARCH/G0 | Proposed maps only |
| BE-D03 | Trusted OIDC and bootstrap broker provisioning | SEC/G1 | No real identities |
| BE-D04 | Action seeds, field scopes and grant ceilings | SEC/G1 | Default deny |
| BE-D05 | RLS grants and compromised-runtime threat | DBA/SEC/G1 | Disposable testing only |
| BE-D06 | Idempotency key scope and replay persistence | API/DBA/G1 | No unsafe retry |
| BE-D07 | Initial geometry version and spatial limits | GIS/G2 | Mutation disabled |
| BE-D08 | Upload protocol, scanner and immutable generation | OPS/G3 | No live upload |
| BE-D09 | Tax revisions and correction ledger | PRODUCT/DBA/G4 | Block revision with entries |
| BE-D10 | Publication and download broker, archived source | SEC/G5 | Disabled |
| BE-D11 | Export cancellation, job/lease/receipt migrations | DBA/OPS/G5 | Workers disabled |
| BE-D12 | Purpose authorization, lineage, withdrawal and rights | DATA/LEGAL/G6 | No contribution |
| BE-D13 | Reference import, support and entitlement history | ARCH/SEC/G1 | Privileged routes disabled |
| BE-D14 | Performance, retry and telemetry thresholds | OPS/G7 | Unmeasured |
| BE-D15 | RTO/RPO and recovery drills | OPS/G7 | 4h/24h planning only |
| BE-D16 | Native localization and legal compliance | PRODUCT/LEGAL/G7 | Synthetic only |

## rc.5.1 repository position (appended 2026-12-01)

Repository facts at `bstBizEra/proptech` `5199fb4` that bear on these decisions. None is closed here; the owner and gate in the table above still decide. Details in REPOSITORY_RECONCILIATION.md.

| ID | Repository fact |
| --- | --- |
| BE-D01 | Python, FastAPI 0.116.1, SQLAlchemy 2.0.43 Core with `text()` SQL, psycopg 3.2.9, Alembic; rc.5 BE-01 proposes TypeScript. |
| BE-D02 | One package `apps/api/src/proptech_api/` with feature folders; no `packages/domain` or M01–M17 layout. |
| BE-D03 | ADR-0001: provider-neutral OIDC, Keycloak reference IdP; production IdP reserved to the operator. |
| BE-D04 | Permission matrix in `docs/security/permission-matrix.yaml`, checked by a test. |
| BE-D05 | ADR-0002 (ACCEPTED): single-tenant pilot, `tenant_id` deferred, no RLS policies. Multi-tenant RLS needs a superseding ADR first. |
| BE-D06 | `If-Match`/ETag version checks exist on assets and buildings; no Idempotency-Key handling. |
| BE-D08 | Evidence uploads with ClamAV scanning and S3 storage exist; upload protocol differs from rc.5. |
| BE-D11 | `apps/worker/` is reserved and empty; no job or lease tables. |
| BE-D14 | No performance thresholds measured in the repository either. |

