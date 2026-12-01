-- BPP-SDD-001 v0.2.0-draft | disposable database only; not production-ready.
-- Run as migration owner, never application login. Requires PostgreSQL/PostGIS.
BEGIN;
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE SCHEMA iam;
CREATE SCHEMA ref;
CREATE SCHEMA registry;
CREATE SCHEMA property;
CREATE SCHEMA docs;
CREATE SCHEMA tax;
CREATE SCHEMA governance;
CREATE SCHEMA publication;
CREATE SCHEMA integration;
-- Provision login separately with secret manager; role below is NOLOGIN.
CREATE ROLE bpp_runtime NOLOGIN NOSUPERUSER NOBYPASSRLS;
CREATE ROLE bpp_registry NOLOGIN NOSUPERUSER NOBYPASSRLS;
CREATE ROLE bpp_publisher NOLOGIN NOSUPERUSER NOBYPASSRLS;
CREATE FUNCTION iam.current_tenant() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('bpp.tenant_id',true),'')::uuid
$$;


CREATE TABLE iam.identities (
  id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  issuer text NOT NULL, subject text NOT NULL, status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  PRIMARY KEY(id),
  UNIQUE(issuer,subject)
);

CREATE TABLE iam.tenants (
  id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  kind text NOT NULL CHECK(kind IN ('personal','professional','enterprise')), name text NOT NULL, status text NOT NULL DEFAULT 'active', locale text NOT NULL DEFAULT 'lo',
  PRIMARY KEY(id)
);

CREATE TABLE iam.memberships (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  identity_id uuid NOT NULL REFERENCES iam.identities(id), status text NOT NULL DEFAULT 'invited' CHECK(status IN ('invited','active','revoked')), version bigint NOT NULL DEFAULT 1,
  PRIMARY KEY(tenant_id,id),
  UNIQUE(tenant_id,identity_id)
);

CREATE TABLE iam.positions (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  name text NOT NULL,
  PRIMARY KEY(tenant_id,id),
  UNIQUE(tenant_id,name)
);

CREATE TABLE iam.member_positions (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  membership_id uuid NOT NULL, position_id uuid NOT NULL,
  PRIMARY KEY(tenant_id,id),
  FOREIGN KEY (tenant_id, membership_id) REFERENCES iam.memberships(tenant_id,id),FOREIGN KEY (tenant_id, position_id) REFERENCES iam.positions(tenant_id,id),UNIQUE(tenant_id,membership_id,position_id)
);

CREATE TABLE iam.roles (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  name text NOT NULL,
  PRIMARY KEY(tenant_id,id),
  UNIQUE(tenant_id,name)
);

CREATE TABLE iam.permissions (
  id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  code text NOT NULL, module text NOT NULL,
  PRIMARY KEY(id),
  UNIQUE(code)
);

CREATE TABLE iam.role_permissions (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  role_id uuid NOT NULL, permission_id uuid NOT NULL REFERENCES iam.permissions(id), effect text NOT NULL CHECK(effect IN ('allow','deny')),
  PRIMARY KEY(tenant_id,id),
  FOREIGN KEY (tenant_id, role_id) REFERENCES iam.roles(tenant_id,id),UNIQUE(tenant_id,role_id,permission_id)
);

CREATE TABLE iam.entitlements (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  module text NOT NULL, state text NOT NULL CHECK(state IN ('active','disabled')), quota bigint CHECK(quota>=0),
  PRIMARY KEY(tenant_id,id),
  UNIQUE(tenant_id,module)
);

CREATE TABLE iam.invitations (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  token_hash bytea NOT NULL UNIQUE, expires_at timestamptz NOT NULL, accepted_at timestamptz, email_digest bytea NOT NULL,
  PRIMARY KEY(tenant_id,id)
);

CREATE TABLE ref.admin_units (
  id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  parent_id uuid REFERENCES ref.admin_units(id), kind text NOT NULL CHECK(kind IN ('province','district','village')), code text NOT NULL, names jsonb NOT NULL, source text NOT NULL, effective_from date NOT NULL, effective_to date,
  PRIMARY KEY(id),
  UNIQUE(code,effective_from),CHECK(effective_to IS NULL OR effective_to>=effective_from)
);

CREATE TABLE ref.offices (
  id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  admin_unit_id uuid NOT NULL REFERENCES ref.admin_units(id), kind text NOT NULL, names jsonb NOT NULL, point geometry(Point,4326), source text NOT NULL, verified_at timestamptz,
  PRIMARY KEY(id)
);

CREATE TABLE registry.property_identity (
  id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'candidate' CHECK(status IN ('candidate','confirmed','retired')),
  PRIMARY KEY(id)
);

CREATE TABLE registry.identity_lineage (
  id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  predecessor_id uuid NOT NULL REFERENCES registry.property_identity(id), successor_id uuid NOT NULL REFERENCES registry.property_identity(id), kind text NOT NULL CHECK(kind IN ('split','merge','correction')), reviewed_by uuid NOT NULL REFERENCES iam.identities(id), reason text NOT NULL,
  PRIMARY KEY(id),
  CHECK(predecessor_id<>successor_id)
);

CREATE TABLE property.records (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  name text NOT NULL, kind text NOT NULL, admin_unit_id uuid REFERENCES ref.admin_units(id), status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','archived')), declared_area_m2 numeric(18,3) CHECK(declared_area_m2>0), area_exception text, version bigint NOT NULL DEFAULT 1,
  PRIMARY KEY(tenant_id,id),
  CHECK(status<>'active' OR (admin_unit_id IS NOT NULL AND (declared_area_m2 IS NOT NULL OR nullif(trim(area_exception),'') IS NOT NULL)))
);

CREATE TABLE iam.role_grants (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  membership_id uuid NOT NULL, role_id uuid NOT NULL, scope_type text NOT NULL CHECK(scope_type IN ('tenant','property')), property_id uuid, valid_from timestamptz NOT NULL DEFAULT now(), valid_to timestamptz,
  PRIMARY KEY(tenant_id,id),
  FOREIGN KEY (tenant_id, membership_id) REFERENCES iam.memberships(tenant_id,id),FOREIGN KEY (tenant_id, role_id) REFERENCES iam.roles(tenant_id,id),FOREIGN KEY (tenant_id, property_id) REFERENCES property.records(tenant_id,id),CHECK((scope_type='tenant' AND property_id IS NULL) OR (scope_type='property' AND property_id IS NOT NULL)),CHECK(valid_to IS NULL OR valid_to>valid_from)
);

CREATE TABLE registry.identity_links (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  property_id uuid NOT NULL, canonical_id uuid NOT NULL REFERENCES registry.property_identity(id), state text NOT NULL CHECK(state IN ('candidate','confirmed','rejected','unlinked')), evidence_ref text NOT NULL, reviewed_by uuid REFERENCES iam.identities(id),
  PRIMARY KEY(tenant_id,id),
  FOREIGN KEY (tenant_id, property_id) REFERENCES property.records(tenant_id,id)
);

CREATE TABLE property.parties (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  name text NOT NULL, contact_ciphertext bytea, kind text NOT NULL,
  PRIMARY KEY(tenant_id,id)
);

CREATE TABLE property.interests (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  property_id uuid NOT NULL, party_id uuid NOT NULL, kind text NOT NULL, valid_from date, valid_to date, evidence_ref text,
  PRIMARY KEY(tenant_id,id),
  FOREIGN KEY (tenant_id, property_id) REFERENCES property.records(tenant_id,id),FOREIGN KEY (tenant_id, party_id) REFERENCES property.parties(tenant_id,id),CHECK(valid_to IS NULL OR valid_from IS NULL OR valid_to>=valid_from)
);

CREATE TABLE property.buildings (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  property_id uuid NOT NULL, kind text NOT NULL, construction_year integer CHECK(construction_year>=1), floor_area_m2 numeric(18,3) CHECK(floor_area_m2>0), width_m numeric(12,3) CHECK(width_m>0), length_m numeric(12,3) CHECK(length_m>0), floors integer CHECK(floors>0), condition text, structure text,
  PRIMARY KEY(tenant_id,id),
  FOREIGN KEY (tenant_id, property_id) REFERENCES property.records(tenant_id,id)
);

CREATE TABLE property.geometries (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  property_id uuid NOT NULL, version integer NOT NULL CHECK(version>0), pin geometry(Point,4326), boundary geometry(MultiPolygon,4326), source text NOT NULL, accuracy_m numeric CHECK(accuracy_m>0), captured_at timestamptz NOT NULL, is_current boolean NOT NULL DEFAULT true,
  PRIMARY KEY(tenant_id,id),
  FOREIGN KEY (tenant_id, property_id) REFERENCES property.records(tenant_id,id),UNIQUE(tenant_id,property_id,version),CHECK(pin IS NOT NULL OR boundary IS NOT NULL),CHECK(boundary IS NULL OR (ST_IsValid(boundary) AND NOT ST_IsEmpty(boundary) AND ST_CoveredBy(boundary,ST_MakeEnvelope(-180,-90,180,90,4326)))),CHECK(pin IS NULL OR (NOT ST_IsEmpty(pin) AND ST_X(pin) BETWEEN -180 AND 180 AND ST_Y(pin) BETWEEN -90 AND 90))
);

CREATE TABLE property.pois (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  property_id uuid, name text NOT NULL, category text NOT NULL, point geometry(Point,4326) NOT NULL, visibility text NOT NULL DEFAULT 'private' CHECK(visibility IN ('private','internal','publication_candidate')), source text NOT NULL, verified_at timestamptz,
  PRIMARY KEY(tenant_id,id),
  FOREIGN KEY (tenant_id, property_id) REFERENCES property.records(tenant_id,id),CHECK(NOT ST_IsEmpty(point) AND ST_X(point) BETWEEN -180 AND 180 AND ST_Y(point) BETWEEN -90 AND 90)
);

CREATE TABLE property.price_observations (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  property_id uuid NOT NULL, kind text NOT NULL CHECK(kind IN ('owner_estimate','acquisition','asking')), amount numeric(20,4) NOT NULL CHECK(amount>=0), currency char(3) NOT NULL CHECK(currency ~ '^[A-Z]{3}$'), observed_on date NOT NULL, source text NOT NULL,
  PRIMARY KEY(tenant_id,id),
  FOREIGN KEY (tenant_id, property_id) REFERENCES property.records(tenant_id,id)
);

CREATE TABLE docs.documents (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  property_id uuid NOT NULL, category text NOT NULL, classification text NOT NULL DEFAULT 'restricted' CHECK(classification IN ('public','internal','confidential','restricted')),
  PRIMARY KEY(tenant_id,id),
  FOREIGN KEY (tenant_id, property_id) REFERENCES property.records(tenant_id,id)
);

CREATE TABLE docs.versions (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  document_id uuid NOT NULL, version integer NOT NULL CHECK(version>0), storage_key text NOT NULL UNIQUE, checksum bytea NOT NULL CHECK(octet_length(checksum)=32), scan_status text NOT NULL DEFAULT 'quarantine' CHECK(scan_status IN ('quarantine','clean','infected','failed')), uploaded_by uuid NOT NULL REFERENCES iam.identities(id), mime_type text NOT NULL, size_bytes bigint NOT NULL CHECK(size_bytes>0),
  PRIMARY KEY(tenant_id,id),
  FOREIGN KEY (tenant_id, document_id) REFERENCES docs.documents(tenant_id,id),UNIQUE(tenant_id,document_id,version)
);

CREATE TABLE docs.extracted_fields (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  version_id uuid NOT NULL, field_code text NOT NULL, value_ciphertext bytea NOT NULL, confidence numeric CHECK(confidence BETWEEN 0 AND 1), state text NOT NULL CHECK(state IN ('unreviewed','reviewed','rejected')), reviewed_by uuid REFERENCES iam.identities(id),
  PRIMARY KEY(tenant_id,id),
  FOREIGN KEY (tenant_id, version_id) REFERENCES docs.versions(tenant_id,id),UNIQUE(tenant_id,version_id,field_code)
);

CREATE TABLE tax.obligations (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  property_id uuid NOT NULL, tax_year integer NOT NULL CHECK(tax_year BETWEEN 1900 AND 9999), kind text NOT NULL, revision integer NOT NULL CHECK(revision>0), currency char(3) NOT NULL CHECK(currency ~ '^[A-Z]{3}$'), amount numeric(20,4) NOT NULL CHECK(amount>=0), due_at date, source text NOT NULL, is_current boolean NOT NULL DEFAULT true,
  PRIMARY KEY(tenant_id,id),
  FOREIGN KEY (tenant_id, property_id) REFERENCES property.records(tenant_id,id),UNIQUE(tenant_id,property_id,tax_year,kind,revision),UNIQUE(tenant_id,id,currency)
);

CREATE TABLE tax.entries (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  obligation_id uuid NOT NULL, kind text NOT NULL CHECK(kind IN ('charge','payment','reverse_charge','reverse_payment')), amount numeric(20,4) NOT NULL CHECK(amount>0), currency char(3) NOT NULL, status text NOT NULL CHECK(status IN ('pending','accepted','rejected')), reversal_of uuid, external_ref text, receipt_version_id uuid, idempotency_key text NOT NULL,
  PRIMARY KEY(tenant_id,id),
  FOREIGN KEY(tenant_id,obligation_id,currency) REFERENCES tax.obligations(tenant_id,id,currency),FOREIGN KEY (tenant_id, receipt_version_id) REFERENCES docs.versions(tenant_id,id),UNIQUE(tenant_id,idempotency_key),UNIQUE(tenant_id,obligation_id,id),CHECK((kind IN ('reverse_charge','reverse_payment'))=(reversal_of IS NOT NULL))
);

CREATE TABLE tax.reminders (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  obligation_id uuid NOT NULL, scheduled_at timestamptz NOT NULL, state text NOT NULL DEFAULT 'pending',
  PRIMARY KEY(tenant_id,id),
  FOREIGN KEY (tenant_id, obligation_id) REFERENCES tax.obligations(tenant_id,id)
);

CREATE TABLE governance.policies (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  purpose text NOT NULL CHECK(purpose IN ('publication','analytics','training','internal')), version integer NOT NULL CHECK(version>0), field_rules jsonb NOT NULL, legal_basis text, rights_evidence text, state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','approved','withdrawn')), effective_from timestamptz, effective_to timestamptz, approved_by uuid REFERENCES iam.identities(id), retention_days integer CHECK(retention_days>0),
  PRIMARY KEY(tenant_id,id),
  UNIQUE(tenant_id,purpose,version),CHECK(state<>'approved' OR (legal_basis IS NOT NULL AND rights_evidence IS NOT NULL AND approved_by IS NOT NULL AND effective_from IS NOT NULL AND retention_days IS NOT NULL)),CHECK(effective_to IS NULL OR effective_from IS NULL OR effective_to>effective_from)
);

CREATE TABLE publication.shares (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  property_id uuid NOT NULL, token_hash bytea NOT NULL UNIQUE CHECK(octet_length(token_hash)=32), audience text NOT NULL CHECK(audience IN ('public','private','internal')), state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','published','revoked')), expires_at timestamptz, created_by uuid NOT NULL REFERENCES iam.identities(id),
  PRIMARY KEY(tenant_id,id),
  FOREIGN KEY (tenant_id, property_id) REFERENCES property.records(tenant_id,id)
);

CREATE TABLE publication.share_recipients (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  share_id uuid NOT NULL, identity_id uuid NOT NULL REFERENCES iam.identities(id),
  PRIMARY KEY(tenant_id,id),
  FOREIGN KEY (tenant_id, share_id) REFERENCES publication.shares(tenant_id,id),UNIQUE(tenant_id,share_id,identity_id)
);

CREATE TABLE publication.snapshots (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  share_id uuid NOT NULL, version integer NOT NULL CHECK(version>0), projection jsonb NOT NULL, policy_id uuid NOT NULL, approved_by uuid NOT NULL REFERENCES iam.identities(id),
  PRIMARY KEY(tenant_id,id),
  FOREIGN KEY (tenant_id, share_id) REFERENCES publication.shares(tenant_id,id),FOREIGN KEY (tenant_id, policy_id) REFERENCES governance.policies(tenant_id,id),UNIQUE(tenant_id,share_id,version)
);

CREATE TABLE publication.exports (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  snapshot_id uuid NOT NULL, checksum bytea, storage_key text UNIQUE, purpose text NOT NULL, created_by uuid NOT NULL REFERENCES iam.identities(id), state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','ready','failed','revoked')),
  PRIMARY KEY(tenant_id,id),
  FOREIGN KEY (tenant_id, snapshot_id) REFERENCES publication.snapshots(tenant_id,id)
);

CREATE TABLE governance.contributions (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  property_id uuid NOT NULL, policy_id uuid NOT NULL, purpose text NOT NULL CHECK(purpose IN ('analytics','training')), source_version bigint NOT NULL, state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','authorized','rejected','withdrawn')), lineage jsonb NOT NULL, projected_at timestamptz, withdrawn_at timestamptz,
  PRIMARY KEY(tenant_id,id),
  FOREIGN KEY (tenant_id, property_id) REFERENCES property.records(tenant_id,id),FOREIGN KEY (tenant_id, policy_id) REFERENCES governance.policies(tenant_id,id),UNIQUE(tenant_id,property_id,policy_id,purpose,source_version)
);

CREATE TABLE governance.audit_events (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  actor_id uuid REFERENCES iam.identities(id), action text NOT NULL, resource_type text NOT NULL, resource_id uuid, correlation_id uuid NOT NULL, safe_metadata jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY(tenant_id,id)
);

CREATE TABLE integration.outbox (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  event_type text NOT NULL, schema_version integer NOT NULL CHECK(schema_version>0), resource_id uuid NOT NULL, actor_id uuid REFERENCES iam.identities(id), correlation_id uuid NOT NULL, delivery_state text NOT NULL DEFAULT 'pending', attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0), next_attempt_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(tenant_id,id)
);

CREATE TABLE integration.idempotency (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  actor_id uuid NOT NULL REFERENCES iam.identities(id), route text NOT NULL, key text NOT NULL, request_hash bytea NOT NULL, resource_id uuid, expires_at timestamptz NOT NULL,
  PRIMARY KEY(tenant_id,id),
  UNIQUE(tenant_id,actor_id,route,key)
);

CREATE TABLE integration.consumer_receipts (
  tenant_id uuid NOT NULL REFERENCES iam.tenants(id), id uuid NOT NULL DEFAULT gen_random_uuid(), created_at timestamptz NOT NULL DEFAULT now(),
  consumer text NOT NULL, event_id uuid NOT NULL,
  PRIMARY KEY(tenant_id,id),
  UNIQUE(tenant_id,consumer,event_id)
);

ALTER TABLE tax.entries ADD FOREIGN KEY(tenant_id,obligation_id,reversal_of) REFERENCES tax.entries(tenant_id,obligation_id,id);
CREATE UNIQUE INDEX geometry_current ON property.geometries(tenant_id,property_id) WHERE is_current;
CREATE UNIQUE INDEX tax_current ON tax.obligations(tenant_id,property_id,tax_year,kind) WHERE is_current;
CREATE UNIQUE INDEX identity_link_current ON registry.identity_links(tenant_id,property_id) WHERE state='confirmed';
CREATE INDEX property_search ON property.records(tenant_id,status,admin_unit_id,id);
CREATE INDEX geom_boundary ON property.geometries USING gist(boundary);
CREATE INDEX poi_distance ON property.pois USING gist((point::geography));
CREATE INDEX office_distance ON ref.offices USING gist((point::geography));
CREATE INDEX outbox_pending ON integration.outbox(tenant_id,next_attempt_at) WHERE delivery_state='pending';
CREATE INDEX audit_time ON governance.audit_events(tenant_id,created_at,id);
CREATE INDEX tax_ledger ON tax.entries(tenant_id,obligation_id,status);
CREATE FUNCTION governance.reject_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'immutable record'; END $$;
CREATE TRIGGER snapshots_immutable BEFORE UPDATE OR DELETE ON publication.snapshots FOR EACH ROW EXECUTE FUNCTION governance.reject_mutation();
CREATE TRIGGER audit_immutable BEFORE UPDATE OR DELETE ON governance.audit_events FOR EACH ROW EXECUTE FUNCTION governance.reject_mutation();
-- All RLS below are tenant fences, NOT full resource/field authorization.
-- Trusted server validates membership and action before setting transaction-local context.
-- Never expose runtime credentials or arbitrary SQL execution to end users.


ALTER TABLE iam.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE iam.memberships FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON iam.memberships TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA iam, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON iam.memberships TO bpp_runtime;

ALTER TABLE iam.positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE iam.positions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON iam.positions TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA iam, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON iam.positions TO bpp_runtime;

ALTER TABLE iam.member_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE iam.member_positions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON iam.member_positions TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA iam, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON iam.member_positions TO bpp_runtime;

ALTER TABLE iam.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE iam.roles FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON iam.roles TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA iam, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON iam.roles TO bpp_runtime;

ALTER TABLE iam.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE iam.role_permissions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON iam.role_permissions TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA iam, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON iam.role_permissions TO bpp_runtime;

ALTER TABLE iam.entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE iam.entitlements FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON iam.entitlements TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA iam, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON iam.entitlements TO bpp_runtime;

ALTER TABLE iam.invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE iam.invitations FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON iam.invitations TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA iam, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON iam.invitations TO bpp_runtime;

ALTER TABLE property.records ENABLE ROW LEVEL SECURITY;
ALTER TABLE property.records FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON property.records TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA property, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON property.records TO bpp_runtime;

ALTER TABLE iam.role_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE iam.role_grants FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON iam.role_grants TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA iam, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON iam.role_grants TO bpp_runtime;

ALTER TABLE registry.identity_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE registry.identity_links FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON registry.identity_links TO bpp_registry USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA registry, iam TO bpp_registry;

GRANT SELECT, INSERT, UPDATE ON registry.identity_links TO bpp_registry;

ALTER TABLE property.parties ENABLE ROW LEVEL SECURITY;
ALTER TABLE property.parties FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON property.parties TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA property, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON property.parties TO bpp_runtime;

ALTER TABLE property.interests ENABLE ROW LEVEL SECURITY;
ALTER TABLE property.interests FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON property.interests TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA property, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON property.interests TO bpp_runtime;

ALTER TABLE property.buildings ENABLE ROW LEVEL SECURITY;
ALTER TABLE property.buildings FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON property.buildings TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA property, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON property.buildings TO bpp_runtime;

ALTER TABLE property.geometries ENABLE ROW LEVEL SECURITY;
ALTER TABLE property.geometries FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON property.geometries TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA property, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON property.geometries TO bpp_runtime;

ALTER TABLE property.pois ENABLE ROW LEVEL SECURITY;
ALTER TABLE property.pois FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON property.pois TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA property, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON property.pois TO bpp_runtime;

ALTER TABLE property.price_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE property.price_observations FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON property.price_observations TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA property, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON property.price_observations TO bpp_runtime;

ALTER TABLE docs.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE docs.documents FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON docs.documents TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA docs, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON docs.documents TO bpp_runtime;

ALTER TABLE docs.versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE docs.versions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON docs.versions TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA docs, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON docs.versions TO bpp_runtime;

ALTER TABLE docs.extracted_fields ENABLE ROW LEVEL SECURITY;
ALTER TABLE docs.extracted_fields FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON docs.extracted_fields TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA docs, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON docs.extracted_fields TO bpp_runtime;

ALTER TABLE tax.obligations ENABLE ROW LEVEL SECURITY;
ALTER TABLE tax.obligations FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON tax.obligations TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA tax, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON tax.obligations TO bpp_runtime;

ALTER TABLE tax.entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE tax.entries FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON tax.entries TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA tax, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON tax.entries TO bpp_runtime;

ALTER TABLE tax.reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE tax.reminders FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON tax.reminders TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA tax, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON tax.reminders TO bpp_runtime;

ALTER TABLE governance.policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE governance.policies FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON governance.policies TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA governance, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON governance.policies TO bpp_runtime;

ALTER TABLE publication.shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE publication.shares FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON publication.shares TO bpp_publisher USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA publication, iam TO bpp_publisher;

GRANT SELECT, INSERT, UPDATE ON publication.shares TO bpp_publisher;

ALTER TABLE publication.share_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE publication.share_recipients FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON publication.share_recipients TO bpp_publisher USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA publication, iam TO bpp_publisher;

GRANT SELECT, INSERT, UPDATE ON publication.share_recipients TO bpp_publisher;

ALTER TABLE publication.snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE publication.snapshots FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON publication.snapshots TO bpp_publisher USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA publication, iam TO bpp_publisher;

GRANT SELECT, INSERT ON publication.snapshots TO bpp_publisher;

ALTER TABLE publication.exports ENABLE ROW LEVEL SECURITY;
ALTER TABLE publication.exports FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON publication.exports TO bpp_publisher USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA publication, iam TO bpp_publisher;

GRANT SELECT, INSERT, UPDATE ON publication.exports TO bpp_publisher;

ALTER TABLE governance.contributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE governance.contributions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON governance.contributions TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA governance, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON governance.contributions TO bpp_runtime;

ALTER TABLE governance.audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE governance.audit_events FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON governance.audit_events TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA governance, iam TO bpp_runtime;

GRANT SELECT, INSERT ON governance.audit_events TO bpp_runtime;

ALTER TABLE integration.outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE integration.outbox FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON integration.outbox TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA integration, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON integration.outbox TO bpp_runtime;

ALTER TABLE integration.idempotency ENABLE ROW LEVEL SECURITY;
ALTER TABLE integration.idempotency FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON integration.idempotency TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA integration, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON integration.idempotency TO bpp_runtime;

ALTER TABLE integration.consumer_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE integration.consumer_receipts FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_fence ON integration.consumer_receipts TO bpp_runtime USING (tenant_id=iam.current_tenant()) WITH CHECK (tenant_id=iam.current_tenant());
GRANT USAGE ON SCHEMA integration, iam TO bpp_runtime;

GRANT SELECT, INSERT, UPDATE ON integration.consumer_receipts TO bpp_runtime;

GRANT USAGE ON SCHEMA ref TO bpp_runtime;
GRANT SELECT ON ref.admin_units,ref.offices,iam.permissions TO bpp_runtime;
GRANT SELECT,INSERT,UPDATE ON registry.property_identity TO bpp_registry;
GRANT SELECT,INSERT ON registry.identity_lineage TO bpp_registry;
-- Global identity/tenant bootstrap and membership discovery require separate reviewed broker;
-- no direct runtime grants to iam.identities or iam.tenants. No public DB login or grants.
-- Publication broker resolves token hash to tenant through a separate reviewed lookup;
-- this prototype intentionally does not expose a global token lookup function.
COMMIT;
