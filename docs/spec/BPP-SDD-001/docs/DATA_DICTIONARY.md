# 05 — Data dictionary

> BPP-SDD-001 | v0.2.0-draft | Phase 1 implementation proposal; future phases are logical contracts. Baseline: BPP-DEV-001 and Phase 1 v0.1.0-alpha.1 (preserved in baseline/).

## Field conventions
UUID identifiers; UTC timestamptz; date for local civil dates; decimal money; ISO currencies; unknown NULL; JSONB has versioned schema validated in application. Classification below is conservative; derived fields inherit maximum sensitivity of sources. Public means only after approved projection, never direct database access.

### `iam.identities`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `issuer` | Issuer for identities; `issuer text NOT NULL` | restricted |
| `subject` | Subject for identities; `subject text NOT NULL` | restricted |
| `status` | Lifecycle state; `status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled'))` | restricted |

### `iam.tenants`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `kind` | Business subtype; validate against domain vocabulary; `kind text NOT NULL CHECK(kind IN ('personal','professional','enterprise'))` | restricted |
| `name` | Human-readable label; `name text NOT NULL` | restricted |
| `status` | Lifecycle state; `status text NOT NULL DEFAULT 'active'` | restricted |
| `locale` | Locale for tenants; `locale text NOT NULL DEFAULT 'lo'` | restricted |

### `iam.memberships`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | restricted |
| `identity_id` | Reference to identity; `identity_id uuid NOT NULL REFERENCES iam.identities(id)` | restricted |
| `status` | Lifecycle state; `status text NOT NULL DEFAULT 'invited' CHECK(status IN ('invited','active','revoked'))` | restricted |
| `version` | Revision or optimistic concurrency number; `version bigint NOT NULL DEFAULT 1` | restricted |

### `iam.positions`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | restricted |
| `name` | Human-readable label; `name text NOT NULL` | restricted |

### `iam.member_positions`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | restricted |
| `membership_id` | Reference to membership; `membership_id uuid NOT NULL` | restricted |
| `position_id` | Reference to position; `position_id uuid NOT NULL` | restricted |

### `iam.roles`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | restricted |
| `name` | Human-readable label; `name text NOT NULL` | restricted |

### `iam.permissions`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `code` | Code for permissions; `code text NOT NULL` | restricted |
| `module` | Module for permissions; `module text NOT NULL` | restricted |

### `iam.role_permissions`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | restricted |
| `role_id` | Reference to role; `role_id uuid NOT NULL` | restricted |
| `permission_id` | Reference to permission; `permission_id uuid NOT NULL REFERENCES iam.permissions(id)` | restricted |
| `effect` | Effect for role permissions; `effect text NOT NULL CHECK(effect IN ('allow','deny'))` | restricted |

### `iam.entitlements`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | restricted |
| `module` | Module for entitlements; `module text NOT NULL` | restricted |
| `state` | Workflow state; `state text NOT NULL CHECK(state IN ('active','disabled'))` | restricted |
| `quota` | Quota for entitlements; `quota bigint CHECK(quota>=0)` | restricted |

### `iam.invitations`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | restricted |
| `token_hash` | One-way hash of random credential; `token_hash bytea NOT NULL UNIQUE` | restricted |
| `expires_at` | Expires at for invitations; `expires_at timestamptz NOT NULL` | restricted |
| `accepted_at` | Accepted at for invitations; `accepted_at timestamptz` | restricted |
| `email_digest` | Keyed digest for invite matching; no plaintext email; `email_digest bytea NOT NULL` | restricted |

### `ref.admin_units`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | reference / licensed |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | reference / licensed |
| `parent_id` | Reference to parent; `parent_id uuid REFERENCES ref.admin_units(id)` | reference / licensed |
| `kind` | Business subtype; validate against domain vocabulary; `kind text NOT NULL CHECK(kind IN ('province','district','village'))` | reference / licensed |
| `code` | Code for admin units; `code text NOT NULL` | reference / licensed |
| `names` | Names for admin units; `names jsonb NOT NULL` | reference / licensed |
| `source` | Provenance reference or source label; `source text NOT NULL` | reference / licensed |
| `effective_from` | Effective from for admin units; `effective_from date NOT NULL` | reference / licensed |
| `effective_to` | Effective to for admin units; `effective_to date` | reference / licensed |

### `ref.offices`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | reference / licensed |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | reference / licensed |
| `admin_unit_id` | Reference to admin unit; `admin_unit_id uuid NOT NULL REFERENCES ref.admin_units(id)` | reference / licensed |
| `kind` | Business subtype; validate against domain vocabulary; `kind text NOT NULL` | reference / licensed |
| `names` | Names for offices; `names jsonb NOT NULL` | reference / licensed |
| `point` | WGS84 longitude/latitude point; `point geometry(Point,4326)` | restricted |
| `source` | Provenance reference or source label; `source text NOT NULL` | reference / licensed |
| `verified_at` | Verified at for offices; `verified_at timestamptz` | reference / licensed |

### `registry.property_identity`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `status` | Lifecycle state; `status text NOT NULL DEFAULT 'candidate' CHECK(status IN ('candidate','confirmed','retired'))` | restricted |

### `registry.identity_lineage`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `predecessor_id` | Reference to predecessor; `predecessor_id uuid NOT NULL REFERENCES registry.property_identity(id)` | restricted |
| `successor_id` | Reference to successor; `successor_id uuid NOT NULL REFERENCES registry.property_identity(id)` | restricted |
| `kind` | Business subtype; validate against domain vocabulary; `kind text NOT NULL CHECK(kind IN ('split','merge','correction'))` | restricted |
| `reviewed_by` | Reviewed by for identity lineage; `reviewed_by uuid NOT NULL REFERENCES iam.identities(id)` | restricted |
| `reason` | Reason for identity lineage; `reason text NOT NULL` | restricted |

### `property.records`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | internal |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | internal |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | internal |
| `name` | Human-readable label; `name text NOT NULL` | internal |
| `kind` | Business subtype; validate against domain vocabulary; `kind text NOT NULL` | internal |
| `admin_unit_id` | Reference to admin unit; `admin_unit_id uuid REFERENCES ref.admin_units(id)` | internal |
| `status` | Lifecycle state; `status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','archived'))` | internal |
| `declared_area_m2` | User-declared land area in square metres; `declared_area_m2 numeric(18,3) CHECK(declared_area_m2>0)` | internal |
| `area_exception` | Reason area is unknown or not applicable; `area_exception text` | internal |
| `version` | Revision or optimistic concurrency number; `version bigint NOT NULL DEFAULT 1` | internal |

### `iam.role_grants`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | restricted |
| `membership_id` | Reference to membership; `membership_id uuid NOT NULL` | restricted |
| `role_id` | Reference to role; `role_id uuid NOT NULL` | restricted |
| `scope_type` | Scope type for role grants; `scope_type text NOT NULL CHECK(scope_type IN ('tenant','property'))` | restricted |
| `property_id` | Reference to property; `property_id uuid` | restricted |
| `valid_from` | Valid from for role grants; `valid_from timestamptz NOT NULL DEFAULT now()` | restricted |
| `valid_to` | Valid to for role grants; `valid_to timestamptz` | restricted |

### `registry.identity_links`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | restricted |
| `property_id` | Reference to property; `property_id uuid NOT NULL` | restricted |
| `canonical_id` | Reference to canonical; `canonical_id uuid NOT NULL REFERENCES registry.property_identity(id)` | restricted |
| `state` | Workflow state; `state text NOT NULL CHECK(state IN ('candidate','confirmed','rejected','unlinked'))` | restricted |
| `evidence_ref` | Evidence ref for identity links; `evidence_ref text NOT NULL` | restricted |
| `reviewed_by` | Reviewed by for identity links; `reviewed_by uuid REFERENCES iam.identities(id)` | restricted |

### `property.parties`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | internal |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | internal |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | internal |
| `name` | Human-readable label; `name text NOT NULL` | internal |
| `contact_ciphertext` | Encrypted contact details; `contact_ciphertext bytea` | restricted |
| `kind` | Business subtype; validate against domain vocabulary; `kind text NOT NULL` | internal |

### `property.interests`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | internal |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | internal |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | internal |
| `property_id` | Reference to property; `property_id uuid NOT NULL` | internal |
| `party_id` | Reference to party; `party_id uuid NOT NULL` | restricted |
| `kind` | Business subtype; validate against domain vocabulary; `kind text NOT NULL` | internal |
| `valid_from` | Valid from for interests; `valid_from date` | internal |
| `valid_to` | Valid to for interests; `valid_to date` | internal |
| `evidence_ref` | Evidence ref for interests; `evidence_ref text` | restricted |

### `property.buildings`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | internal |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | internal |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | internal |
| `property_id` | Reference to property; `property_id uuid NOT NULL` | internal |
| `kind` | Business subtype; validate against domain vocabulary; `kind text NOT NULL` | internal |
| `construction_year` | Construction year for buildings; `construction_year integer CHECK(construction_year>=1)` | internal |
| `floor_area_m2` | Floor area m2 for buildings; `floor_area_m2 numeric(18,3) CHECK(floor_area_m2>0)` | internal |
| `width_m` | Width m for buildings; `width_m numeric(12,3) CHECK(width_m>0)` | internal |
| `length_m` | Length m for buildings; `length_m numeric(12,3) CHECK(length_m>0)` | internal |
| `floors` | Floors for buildings; `floors integer CHECK(floors>0)` | internal |
| `condition` | Condition for buildings; `condition text` | internal |
| `structure` | Structure for buildings; `structure text` | internal |

### `property.geometries`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | internal |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | internal |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | internal |
| `property_id` | Reference to property; `property_id uuid NOT NULL` | internal |
| `version` | Revision or optimistic concurrency number; `version integer NOT NULL CHECK(version>0)` | internal |
| `pin` | WGS84 location point; `pin geometry(Point,4326)` | restricted |
| `boundary` | WGS84 parcel multipolygon; not legal survey; `boundary geometry(MultiPolygon,4326)` | restricted |
| `source` | Provenance reference or source label; `source text NOT NULL` | internal |
| `accuracy_m` | Location accuracy in metres; `accuracy_m numeric CHECK(accuracy_m>0)` | internal |
| `captured_at` | Captured at for geometries; `captured_at timestamptz NOT NULL` | internal |
| `is_current` | Is current for geometries; `is_current boolean NOT NULL DEFAULT true` | internal |

### `property.pois`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | internal |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | internal |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | internal |
| `property_id` | Reference to property; `property_id uuid` | internal |
| `name` | Human-readable label; `name text NOT NULL` | internal |
| `category` | Category for pois; `category text NOT NULL` | internal |
| `point` | WGS84 longitude/latitude point; `point geometry(Point,4326) NOT NULL` | restricted |
| `visibility` | Visibility for pois; `visibility text NOT NULL DEFAULT 'private' CHECK(visibility IN ('private','internal','publication_candidate'))` | internal |
| `source` | Provenance reference or source label; `source text NOT NULL` | internal |
| `verified_at` | Verified at for pois; `verified_at timestamptz` | internal |

### `property.price_observations`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | internal |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | internal |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | internal |
| `property_id` | Reference to property; `property_id uuid NOT NULL` | internal |
| `kind` | Business subtype; validate against domain vocabulary; `kind text NOT NULL CHECK(kind IN ('owner_estimate','acquisition','asking'))` | internal |
| `amount` | Decimal monetary amount in stated currency; `amount numeric(20,4) NOT NULL CHECK(amount>=0)` | internal |
| `currency` | ISO 4217 code; reference validation required; `currency char(3) NOT NULL CHECK(currency ~ '^[A-Z]{3}$')` | internal |
| `observed_on` | Observation date, not transaction date unless verified; `observed_on date NOT NULL` | internal |
| `source` | Provenance reference or source label; `source text NOT NULL` | internal |

### `docs.documents`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | restricted |
| `property_id` | Reference to property; `property_id uuid NOT NULL` | restricted |
| `category` | Category for documents; `category text NOT NULL` | restricted |
| `classification` | Classification for documents; `classification text NOT NULL DEFAULT 'restricted' CHECK(classification IN ('public','internal','confidential','restricted'))` | restricted |

### `docs.versions`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | restricted |
| `document_id` | Reference to document; `document_id uuid NOT NULL` | restricted |
| `version` | Revision or optimistic concurrency number; `version integer NOT NULL CHECK(version>0)` | restricted |
| `storage_key` | Storage key for versions; `storage_key text NOT NULL UNIQUE` | restricted |
| `checksum` | SHA-256 digest of immutable bytes; `checksum bytea NOT NULL CHECK(octet_length(checksum)=32)` | restricted |
| `scan_status` | Scan status for versions; `scan_status text NOT NULL DEFAULT 'quarantine' CHECK(scan_status IN ('quarantine','clean','infected','failed'))` | restricted |
| `uploaded_by` | Uploaded by for versions; `uploaded_by uuid NOT NULL REFERENCES iam.identities(id)` | restricted |
| `mime_type` | Mime type for versions; `mime_type text NOT NULL` | restricted |
| `size_bytes` | Size bytes for versions; `size_bytes bigint NOT NULL CHECK(size_bytes>0)` | restricted |

### `docs.extracted_fields`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | restricted |
| `version_id` | Reference to version; `version_id uuid NOT NULL` | restricted |
| `field_code` | Field code for extracted fields; `field_code text NOT NULL` | restricted |
| `value_ciphertext` | Encrypted extracted metadata; `value_ciphertext bytea NOT NULL` | restricted |
| `confidence` | Confidence for extracted fields; `confidence numeric CHECK(confidence BETWEEN 0 AND 1)` | restricted |
| `state` | Workflow state; `state text NOT NULL CHECK(state IN ('unreviewed','reviewed','rejected'))` | restricted |
| `reviewed_by` | Reviewed by for extracted fields; `reviewed_by uuid REFERENCES iam.identities(id)` | restricted |

### `tax.obligations`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | restricted |
| `property_id` | Reference to property; `property_id uuid NOT NULL` | restricted |
| `tax_year` | Tax year for obligations; `tax_year integer NOT NULL CHECK(tax_year BETWEEN 1900 AND 9999)` | restricted |
| `kind` | Business subtype; validate against domain vocabulary; `kind text NOT NULL` | restricted |
| `revision` | Revision for obligations; `revision integer NOT NULL CHECK(revision>0)` | restricted |
| `currency` | ISO 4217 code; reference validation required; `currency char(3) NOT NULL CHECK(currency ~ '^[A-Z]{3}$')` | restricted |
| `amount` | Decimal monetary amount in stated currency; `amount numeric(20,4) NOT NULL CHECK(amount>=0)` | restricted |
| `due_at` | Due at for obligations; `due_at date` | restricted |
| `source` | Provenance reference or source label; `source text NOT NULL` | restricted |
| `is_current` | Is current for obligations; `is_current boolean NOT NULL DEFAULT true` | restricted |

### `tax.entries`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | restricted |
| `obligation_id` | Reference to obligation; `obligation_id uuid NOT NULL` | restricted |
| `kind` | Business subtype; validate against domain vocabulary; `kind text NOT NULL CHECK(kind IN ('charge','payment','reverse_charge','reverse_payment'))` | restricted |
| `amount` | Decimal monetary amount in stated currency; `amount numeric(20,4) NOT NULL CHECK(amount>0)` | restricted |
| `currency` | ISO 4217 code; reference validation required; `currency char(3) NOT NULL` | restricted |
| `status` | Lifecycle state; `status text NOT NULL CHECK(status IN ('pending','accepted','rejected'))` | restricted |
| `reversal_of` | Reversal of for entries; `reversal_of uuid` | restricted |
| `external_ref` | External ref for entries; `external_ref text` | restricted |
| `receipt_version_id` | Reference to receipt version; `receipt_version_id uuid` | restricted |
| `idempotency_key` | Idempotency key for entries; `idempotency_key text NOT NULL` | restricted |

### `tax.reminders`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | restricted |
| `obligation_id` | Reference to obligation; `obligation_id uuid NOT NULL` | restricted |
| `scheduled_at` | Scheduled at for reminders; `scheduled_at timestamptz NOT NULL` | restricted |
| `state` | Workflow state; `state text NOT NULL DEFAULT 'pending'` | restricted |

### `governance.policies`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | restricted |
| `purpose` | Purpose for policies; `purpose text NOT NULL CHECK(purpose IN ('publication','analytics','training','internal'))` | restricted |
| `version` | Revision or optimistic concurrency number; `version integer NOT NULL CHECK(version>0)` | restricted |
| `field_rules` | Versioned purpose-specific allowlist and transforms; `field_rules jsonb NOT NULL` | restricted |
| `legal_basis` | Reviewed basis for processing; not self-certification; `legal_basis text` | restricted |
| `rights_evidence` | Reference to authorization evidence; `rights_evidence text` | restricted |
| `state` | Workflow state; `state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','approved','withdrawn'))` | restricted |
| `effective_from` | Effective from for policies; `effective_from timestamptz` | restricted |
| `effective_to` | Effective to for policies; `effective_to timestamptz` | restricted |
| `approved_by` | Approved by for policies; `approved_by uuid REFERENCES iam.identities(id)` | restricted |
| `retention_days` | Retention days for policies; `retention_days integer CHECK(retention_days>0)` | restricted |

### `publication.shares`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | internal |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | internal |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | internal |
| `property_id` | Reference to property; `property_id uuid NOT NULL` | internal |
| `token_hash` | One-way hash of random credential; `token_hash bytea NOT NULL UNIQUE CHECK(octet_length(token_hash)=32)` | restricted |
| `audience` | Audience for shares; `audience text NOT NULL CHECK(audience IN ('public','private','internal'))` | internal |
| `state` | Workflow state; `state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','published','revoked'))` | internal |
| `expires_at` | Expires at for shares; `expires_at timestamptz` | internal |
| `created_by` | Created by for shares; `created_by uuid NOT NULL REFERENCES iam.identities(id)` | internal |

### `publication.share_recipients`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | internal |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | internal |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | internal |
| `share_id` | Reference to share; `share_id uuid NOT NULL` | internal |
| `identity_id` | Reference to identity; `identity_id uuid NOT NULL REFERENCES iam.identities(id)` | internal |

### `publication.snapshots`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | internal |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | internal |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | internal |
| `share_id` | Reference to share; `share_id uuid NOT NULL` | internal |
| `version` | Revision or optimistic concurrency number; `version integer NOT NULL CHECK(version>0)` | internal |
| `projection` | Approved disclosure fields only; `projection jsonb NOT NULL` | restricted |
| `policy_id` | Reference to policy; `policy_id uuid NOT NULL` | internal |
| `approved_by` | Approved by for snapshots; `approved_by uuid NOT NULL REFERENCES iam.identities(id)` | internal |

### `publication.exports`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | internal |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | internal |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | internal |
| `snapshot_id` | Reference to snapshot; `snapshot_id uuid NOT NULL` | internal |
| `checksum` | SHA-256 digest of immutable bytes; `checksum bytea` | internal |
| `storage_key` | Storage key for exports; `storage_key text UNIQUE` | restricted |
| `purpose` | Purpose for exports; `purpose text NOT NULL` | internal |
| `created_by` | Created by for exports; `created_by uuid NOT NULL REFERENCES iam.identities(id)` | internal |
| `state` | Workflow state; `state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','ready','failed','revoked'))` | internal |

### `governance.contributions`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | restricted |
| `property_id` | Reference to property; `property_id uuid NOT NULL` | restricted |
| `policy_id` | Reference to policy; `policy_id uuid NOT NULL` | restricted |
| `purpose` | Purpose for contributions; `purpose text NOT NULL CHECK(purpose IN ('analytics','training'))` | restricted |
| `source_version` | Property record revision used for projection; `source_version bigint NOT NULL` | restricted |
| `state` | Workflow state; `state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','authorized','rejected','withdrawn'))` | restricted |
| `lineage` | Source, policy, transforms and downstream references; `lineage jsonb NOT NULL` | restricted |
| `projected_at` | Projected at for contributions; `projected_at timestamptz` | restricted |
| `withdrawn_at` | Withdrawn at for contributions; `withdrawn_at timestamptz` | restricted |

### `governance.audit_events`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | restricted |
| `actor_id` | Reference to actor; `actor_id uuid REFERENCES iam.identities(id)` | restricted |
| `action` | Action for audit events; `action text NOT NULL` | restricted |
| `resource_type` | Resource type for audit events; `resource_type text NOT NULL` | restricted |
| `resource_id` | Reference to resource; `resource_id uuid` | restricted |
| `correlation_id` | Request/workflow trace identifier; `correlation_id uuid NOT NULL` | restricted |
| `safe_metadata` | Allowlisted audit facts without secrets or PII; `safe_metadata jsonb NOT NULL DEFAULT '{}'` | restricted |

### `integration.outbox`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | restricted |
| `event_type` | Event type for outbox; `event_type text NOT NULL` | restricted |
| `schema_version` | Schema version for outbox; `schema_version integer NOT NULL CHECK(schema_version>0)` | restricted |
| `resource_id` | Reference to resource; `resource_id uuid NOT NULL` | restricted |
| `actor_id` | Reference to actor; `actor_id uuid REFERENCES iam.identities(id)` | restricted |
| `correlation_id` | Request/workflow trace identifier; `correlation_id uuid NOT NULL` | restricted |
| `delivery_state` | Delivery state for outbox; `delivery_state text NOT NULL DEFAULT 'pending'` | restricted |
| `attempts` | Attempts for outbox; `attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0)` | restricted |
| `next_attempt_at` | Next attempt at for outbox; `next_attempt_at timestamptz NOT NULL DEFAULT now()` | restricted |

### `integration.idempotency`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | restricted |
| `actor_id` | Reference to actor; `actor_id uuid NOT NULL REFERENCES iam.identities(id)` | restricted |
| `route` | Route for idempotency; `route text NOT NULL` | restricted |
| `key` | Key for idempotency; `key text NOT NULL` | restricted |
| `request_hash` | Canonical request digest for idempotency; `request_hash bytea NOT NULL` | restricted |
| `resource_id` | Reference to resource; `resource_id uuid` | restricted |
| `expires_at` | Expires at for idempotency; `expires_at timestamptz NOT NULL` | restricted |

### `integration.consumer_receipts`
| Field | Definition / SQL declaration | Classification |
|---|---|---|
| `id` | Opaque record identifier; `id uuid NOT NULL` | restricted |
| `created_at` | Creation timestamp UTC; `created_at timestamptz NOT NULL` | restricted |
| `tenant_id` | Owning workspace; never client-authoritative; `tenant_id uuid NOT NULL` | restricted |
| `consumer` | Consumer for consumer receipts; `consumer text NOT NULL` | restricted |
| `event_id` | Reference to event; `event_id uuid NOT NULL` | restricted |
