# 04 — Physical database schema

> BPP-SDD-001 | v0.2.0-draft | Phase 1 implementation proposal; future phases are logical contracts. Baseline: BPP-DEV-001 and Phase 1 v0.1.0-alpha.1 (preserved in baseline/).

## Migration contract
`sql/001_phase1_proposed.sql` is a proposed one-time baseline for an empty disposable database. It creates schemas, tables, constraints, indexes, tenant fences and minimal NOLOGIN roles. It is not an upgrade migration for an existing repository. PostgreSQL/PostGIS versions and role provisioning need G0 validation. Global login bootstrap, publication lookup, resource-scoped authorization, immutable document content, tax reversal semantics, policy state transitions and production service grants require application/broker implementations; do not deploy this file alone. Custom GUC is trusted server context, not a security boundary against arbitrary SQL. No DB runtime was available for execution.

## Physical table inventory
All tenant tables have tenant_id, id composite PK, created_at and tenant FK; global tables have id PK, created_at. SQL is authoritative for exact syntax.

### `iam.identities`
Scope: restricted global/reference.
```sql
issuer text NOT NULL, subject text NOT NULL, status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled'))
```
Constraints: `UNIQUE(issuer,subject)`

### `iam.tenants`
Scope: restricted global/reference.
```sql
kind text NOT NULL CHECK(kind IN ('personal','professional','enterprise')), name text NOT NULL, status text NOT NULL DEFAULT 'active', locale text NOT NULL DEFAULT 'lo'
```
Constraints: column constraints above

### `iam.memberships`
Scope: tenant.
```sql
identity_id uuid NOT NULL REFERENCES iam.identities(id), status text NOT NULL DEFAULT 'invited' CHECK(status IN ('invited','active','revoked')), version bigint NOT NULL DEFAULT 1
```
Constraints: `UNIQUE(tenant_id,identity_id)`

### `iam.positions`
Scope: tenant.
```sql
name text NOT NULL
```
Constraints: `UNIQUE(tenant_id,name)`

### `iam.member_positions`
Scope: tenant.
```sql
membership_id uuid NOT NULL, position_id uuid NOT NULL
```
Constraints: `FOREIGN KEY (tenant_id, membership_id) REFERENCES iam.memberships(tenant_id,id),FOREIGN KEY (tenant_id, position_id) REFERENCES iam.positions(tenant_id,id),UNIQUE(tenant_id,membership_id,position_id)`

### `iam.roles`
Scope: tenant.
```sql
name text NOT NULL
```
Constraints: `UNIQUE(tenant_id,name)`

### `iam.permissions`
Scope: restricted global/reference.
```sql
code text NOT NULL, module text NOT NULL
```
Constraints: `UNIQUE(code)`

### `iam.role_permissions`
Scope: tenant.
```sql
role_id uuid NOT NULL, permission_id uuid NOT NULL REFERENCES iam.permissions(id), effect text NOT NULL CHECK(effect IN ('allow','deny'))
```
Constraints: `FOREIGN KEY (tenant_id, role_id) REFERENCES iam.roles(tenant_id,id),UNIQUE(tenant_id,role_id,permission_id)`

### `iam.entitlements`
Scope: tenant.
```sql
module text NOT NULL, state text NOT NULL CHECK(state IN ('active','disabled')), quota bigint CHECK(quota>=0)
```
Constraints: `UNIQUE(tenant_id,module)`

### `iam.invitations`
Scope: tenant.
```sql
token_hash bytea NOT NULL UNIQUE, expires_at timestamptz NOT NULL, accepted_at timestamptz, email_digest bytea NOT NULL
```
Constraints: column constraints above

### `ref.admin_units`
Scope: restricted global/reference.
```sql
parent_id uuid REFERENCES ref.admin_units(id), kind text NOT NULL CHECK(kind IN ('province','district','village')), code text NOT NULL, names jsonb NOT NULL, source text NOT NULL, effective_from date NOT NULL, effective_to date
```
Constraints: `UNIQUE(code,effective_from),CHECK(effective_to IS NULL OR effective_to>=effective_from)`

### `ref.offices`
Scope: restricted global/reference.
```sql
admin_unit_id uuid NOT NULL REFERENCES ref.admin_units(id), kind text NOT NULL, names jsonb NOT NULL, point geometry(Point,4326), source text NOT NULL, verified_at timestamptz
```
Constraints: column constraints above

### `registry.property_identity`
Scope: restricted global/reference.
```sql
status text NOT NULL DEFAULT 'candidate' CHECK(status IN ('candidate','confirmed','retired'))
```
Constraints: column constraints above

### `registry.identity_lineage`
Scope: restricted global/reference.
```sql
predecessor_id uuid NOT NULL REFERENCES registry.property_identity(id), successor_id uuid NOT NULL REFERENCES registry.property_identity(id), kind text NOT NULL CHECK(kind IN ('split','merge','correction')), reviewed_by uuid NOT NULL REFERENCES iam.identities(id), reason text NOT NULL
```
Constraints: `CHECK(predecessor_id<>successor_id)`

### `property.records`
Scope: tenant.
```sql
name text NOT NULL, kind text NOT NULL, admin_unit_id uuid REFERENCES ref.admin_units(id), status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','archived')), declared_area_m2 numeric(18,3) CHECK(declared_area_m2>0), area_exception text, version bigint NOT NULL DEFAULT 1
```
Constraints: `CHECK(status<>'active' OR (admin_unit_id IS NOT NULL AND (declared_area_m2 IS NOT NULL OR nullif(trim(area_exception),'') IS NOT NULL)))`

### `iam.role_grants`
Scope: tenant.
```sql
membership_id uuid NOT NULL, role_id uuid NOT NULL, scope_type text NOT NULL CHECK(scope_type IN ('tenant','property')), property_id uuid, valid_from timestamptz NOT NULL DEFAULT now(), valid_to timestamptz
```
Constraints: `FOREIGN KEY (tenant_id, membership_id) REFERENCES iam.memberships(tenant_id,id),FOREIGN KEY (tenant_id, role_id) REFERENCES iam.roles(tenant_id,id),FOREIGN KEY (tenant_id, property_id) REFERENCES property.records(tenant_id,id),CHECK((scope_type='tenant' AND property_id IS NULL) OR (scope_type='property' AND property_id IS NOT NULL)),CHECK(valid_to IS NULL OR valid_to>valid_from)`

### `registry.identity_links`
Scope: tenant.
```sql
property_id uuid NOT NULL, canonical_id uuid NOT NULL REFERENCES registry.property_identity(id), state text NOT NULL CHECK(state IN ('candidate','confirmed','rejected','unlinked')), evidence_ref text NOT NULL, reviewed_by uuid REFERENCES iam.identities(id)
```
Constraints: `FOREIGN KEY (tenant_id, property_id) REFERENCES property.records(tenant_id,id)`

### `property.parties`
Scope: tenant.
```sql
name text NOT NULL, contact_ciphertext bytea, kind text NOT NULL
```
Constraints: column constraints above

### `property.interests`
Scope: tenant.
```sql
property_id uuid NOT NULL, party_id uuid NOT NULL, kind text NOT NULL, valid_from date, valid_to date, evidence_ref text
```
Constraints: `FOREIGN KEY (tenant_id, property_id) REFERENCES property.records(tenant_id,id),FOREIGN KEY (tenant_id, party_id) REFERENCES property.parties(tenant_id,id),CHECK(valid_to IS NULL OR valid_from IS NULL OR valid_to>=valid_from)`

### `property.buildings`
Scope: tenant.
```sql
property_id uuid NOT NULL, kind text NOT NULL, construction_year integer CHECK(construction_year>=1), floor_area_m2 numeric(18,3) CHECK(floor_area_m2>0), width_m numeric(12,3) CHECK(width_m>0), length_m numeric(12,3) CHECK(length_m>0), floors integer CHECK(floors>0), condition text, structure text
```
Constraints: `FOREIGN KEY (tenant_id, property_id) REFERENCES property.records(tenant_id,id)`

### `property.geometries`
Scope: tenant.
```sql
property_id uuid NOT NULL, version integer NOT NULL CHECK(version>0), pin geometry(Point,4326), boundary geometry(MultiPolygon,4326), source text NOT NULL, accuracy_m numeric CHECK(accuracy_m>0), captured_at timestamptz NOT NULL, is_current boolean NOT NULL DEFAULT true
```
Constraints: `FOREIGN KEY (tenant_id, property_id) REFERENCES property.records(tenant_id,id),UNIQUE(tenant_id,property_id,version),CHECK(pin IS NOT NULL OR boundary IS NOT NULL),CHECK(boundary IS NULL OR (ST_IsValid(boundary) AND NOT ST_IsEmpty(boundary) AND ST_CoveredBy(boundary,ST_MakeEnvelope(-180,-90,180,90,4326)))),CHECK(pin IS NULL OR (NOT ST_IsEmpty(pin) AND ST_X(pin) BETWEEN -180 AND 180 AND ST_Y(pin) BETWEEN -90 AND 90))`

### `property.pois`
Scope: tenant.
```sql
property_id uuid, name text NOT NULL, category text NOT NULL, point geometry(Point,4326) NOT NULL, visibility text NOT NULL DEFAULT 'private' CHECK(visibility IN ('private','internal','publication_candidate')), source text NOT NULL, verified_at timestamptz
```
Constraints: `FOREIGN KEY (tenant_id, property_id) REFERENCES property.records(tenant_id,id),CHECK(NOT ST_IsEmpty(point) AND ST_X(point) BETWEEN -180 AND 180 AND ST_Y(point) BETWEEN -90 AND 90)`

### `property.price_observations`
Scope: tenant.
```sql
property_id uuid NOT NULL, kind text NOT NULL CHECK(kind IN ('owner_estimate','acquisition','asking')), amount numeric(20,4) NOT NULL CHECK(amount>=0), currency char(3) NOT NULL CHECK(currency ~ '^[A-Z]{3}$'), observed_on date NOT NULL, source text NOT NULL
```
Constraints: `FOREIGN KEY (tenant_id, property_id) REFERENCES property.records(tenant_id,id)`

### `docs.documents`
Scope: tenant.
```sql
property_id uuid NOT NULL, category text NOT NULL, classification text NOT NULL DEFAULT 'restricted' CHECK(classification IN ('public','internal','confidential','restricted'))
```
Constraints: `FOREIGN KEY (tenant_id, property_id) REFERENCES property.records(tenant_id,id)`

### `docs.versions`
Scope: tenant.
```sql
document_id uuid NOT NULL, version integer NOT NULL CHECK(version>0), storage_key text NOT NULL UNIQUE, checksum bytea NOT NULL CHECK(octet_length(checksum)=32), scan_status text NOT NULL DEFAULT 'quarantine' CHECK(scan_status IN ('quarantine','clean','infected','failed')), uploaded_by uuid NOT NULL REFERENCES iam.identities(id), mime_type text NOT NULL, size_bytes bigint NOT NULL CHECK(size_bytes>0)
```
Constraints: `FOREIGN KEY (tenant_id, document_id) REFERENCES docs.documents(tenant_id,id),UNIQUE(tenant_id,document_id,version)`

### `docs.extracted_fields`
Scope: tenant.
```sql
version_id uuid NOT NULL, field_code text NOT NULL, value_ciphertext bytea NOT NULL, confidence numeric CHECK(confidence BETWEEN 0 AND 1), state text NOT NULL CHECK(state IN ('unreviewed','reviewed','rejected')), reviewed_by uuid REFERENCES iam.identities(id)
```
Constraints: `FOREIGN KEY (tenant_id, version_id) REFERENCES docs.versions(tenant_id,id),UNIQUE(tenant_id,version_id,field_code)`

### `tax.obligations`
Scope: tenant.
```sql
property_id uuid NOT NULL, tax_year integer NOT NULL CHECK(tax_year BETWEEN 1900 AND 9999), kind text NOT NULL, revision integer NOT NULL CHECK(revision>0), currency char(3) NOT NULL CHECK(currency ~ '^[A-Z]{3}$'), amount numeric(20,4) NOT NULL CHECK(amount>=0), due_at date, source text NOT NULL, is_current boolean NOT NULL DEFAULT true
```
Constraints: `FOREIGN KEY (tenant_id, property_id) REFERENCES property.records(tenant_id,id),UNIQUE(tenant_id,property_id,tax_year,kind,revision),UNIQUE(tenant_id,id,currency)`

### `tax.entries`
Scope: tenant.
```sql
obligation_id uuid NOT NULL, kind text NOT NULL CHECK(kind IN ('charge','payment','reverse_charge','reverse_payment')), amount numeric(20,4) NOT NULL CHECK(amount>0), currency char(3) NOT NULL, status text NOT NULL CHECK(status IN ('pending','accepted','rejected')), reversal_of uuid, external_ref text, receipt_version_id uuid, idempotency_key text NOT NULL
```
Constraints: `FOREIGN KEY(tenant_id,obligation_id,currency) REFERENCES tax.obligations(tenant_id,id,currency),FOREIGN KEY (tenant_id, receipt_version_id) REFERENCES docs.versions(tenant_id,id),UNIQUE(tenant_id,idempotency_key),UNIQUE(tenant_id,obligation_id,id),CHECK((kind IN ('reverse_charge','reverse_payment'))=(reversal_of IS NOT NULL))`

### `tax.reminders`
Scope: tenant.
```sql
obligation_id uuid NOT NULL, scheduled_at timestamptz NOT NULL, state text NOT NULL DEFAULT 'pending'
```
Constraints: `FOREIGN KEY (tenant_id, obligation_id) REFERENCES tax.obligations(tenant_id,id)`

### `governance.policies`
Scope: tenant.
```sql
purpose text NOT NULL CHECK(purpose IN ('publication','analytics','training','internal')), version integer NOT NULL CHECK(version>0), field_rules jsonb NOT NULL, legal_basis text, rights_evidence text, state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','approved','withdrawn')), effective_from timestamptz, effective_to timestamptz, approved_by uuid REFERENCES iam.identities(id), retention_days integer CHECK(retention_days>0)
```
Constraints: `UNIQUE(tenant_id,purpose,version),CHECK(state<>'approved' OR (legal_basis IS NOT NULL AND rights_evidence IS NOT NULL AND approved_by IS NOT NULL AND effective_from IS NOT NULL AND retention_days IS NOT NULL)),CHECK(effective_to IS NULL OR effective_from IS NULL OR effective_to>effective_from)`

### `publication.shares`
Scope: tenant.
```sql
property_id uuid NOT NULL, token_hash bytea NOT NULL UNIQUE CHECK(octet_length(token_hash)=32), audience text NOT NULL CHECK(audience IN ('public','private','internal')), state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','published','revoked')), expires_at timestamptz, created_by uuid NOT NULL REFERENCES iam.identities(id)
```
Constraints: `FOREIGN KEY (tenant_id, property_id) REFERENCES property.records(tenant_id,id)`

### `publication.share_recipients`
Scope: tenant.
```sql
share_id uuid NOT NULL, identity_id uuid NOT NULL REFERENCES iam.identities(id)
```
Constraints: `FOREIGN KEY (tenant_id, share_id) REFERENCES publication.shares(tenant_id,id),UNIQUE(tenant_id,share_id,identity_id)`

### `publication.snapshots`
Scope: tenant.
```sql
share_id uuid NOT NULL, version integer NOT NULL CHECK(version>0), projection jsonb NOT NULL, policy_id uuid NOT NULL, approved_by uuid NOT NULL REFERENCES iam.identities(id)
```
Constraints: `FOREIGN KEY (tenant_id, share_id) REFERENCES publication.shares(tenant_id,id),FOREIGN KEY (tenant_id, policy_id) REFERENCES governance.policies(tenant_id,id),UNIQUE(tenant_id,share_id,version)`

### `publication.exports`
Scope: tenant.
```sql
snapshot_id uuid NOT NULL, checksum bytea, storage_key text UNIQUE, purpose text NOT NULL, created_by uuid NOT NULL REFERENCES iam.identities(id), state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','ready','failed','revoked'))
```
Constraints: `FOREIGN KEY (tenant_id, snapshot_id) REFERENCES publication.snapshots(tenant_id,id)`

### `governance.contributions`
Scope: tenant.
```sql
property_id uuid NOT NULL, policy_id uuid NOT NULL, purpose text NOT NULL CHECK(purpose IN ('analytics','training')), source_version bigint NOT NULL, state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','authorized','rejected','withdrawn')), lineage jsonb NOT NULL, projected_at timestamptz, withdrawn_at timestamptz
```
Constraints: `FOREIGN KEY (tenant_id, property_id) REFERENCES property.records(tenant_id,id),FOREIGN KEY (tenant_id, policy_id) REFERENCES governance.policies(tenant_id,id),UNIQUE(tenant_id,property_id,policy_id,purpose,source_version)`

### `governance.audit_events`
Scope: tenant.
```sql
actor_id uuid REFERENCES iam.identities(id), action text NOT NULL, resource_type text NOT NULL, resource_id uuid, correlation_id uuid NOT NULL, safe_metadata jsonb NOT NULL DEFAULT '{}'
```
Constraints: column constraints above

### `integration.outbox`
Scope: tenant.
```sql
event_type text NOT NULL, schema_version integer NOT NULL CHECK(schema_version>0), resource_id uuid NOT NULL, actor_id uuid REFERENCES iam.identities(id), correlation_id uuid NOT NULL, delivery_state text NOT NULL DEFAULT 'pending', attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0), next_attempt_at timestamptz NOT NULL DEFAULT now()
```
Constraints: column constraints above

### `integration.idempotency`
Scope: tenant.
```sql
actor_id uuid NOT NULL REFERENCES iam.identities(id), route text NOT NULL, key text NOT NULL, request_hash bytea NOT NULL, resource_id uuid, expires_at timestamptz NOT NULL
```
Constraints: `UNIQUE(tenant_id,actor_id,route,key)`

### `integration.consumer_receipts`
Scope: tenant.
```sql
consumer text NOT NULL, event_id uuid NOT NULL
```
Constraints: `UNIQUE(tenant_id,consumer,event_id)`

## Transaction and index requirements
Partial unique indexes enforce current geometry, current tax revision and confirmed identity link. GiST supports parcel and geography proximity; B-tree supports tenant/status/location and audit/ledger. Add tenant-qualified indexes on foreign keys after workload profiling; PostgreSQL does not create referencing indexes automatically. Avoid unsafe dynamic SQL. Explicit version compare-and-swap for property edits; concurrent changes return 409. Use lock order tenant → property → child → ledger/share. Retention purge requires audited privileged procedure; no generic DELETE grants. Backfill and validate constraints before adding them to populated tables.

## Migration acceptance
Install from scratch in agreed PostgreSQL/PostGIS container; confirm all FK and unique checks; inspect grants and forced RLS; run tests as runtime, not owner; test no context, foreign context, connection pool reuse, invalid geometries, duplicate current rows, currency mismatch, immutable audit and snapshots; review explain plans. Production migration requires backup/restore rehearsal, migration checksum and rollback/forward-fix runbook.
