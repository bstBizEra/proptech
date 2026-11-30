-- Disposable review only; requires 001. No privilege expansion. Not executed.
BEGIN;
ALTER TABLE iam.roles ADD COLUMN version bigint NOT NULL DEFAULT 1 CHECK(version>0);
ALTER TABLE iam.role_grants ADD COLUMN revoked_at timestamptz;
ALTER TABLE iam.invitations ADD COLUMN intended_role_ids uuid[]; -- validate role ceiling and tenant inside broker; legacy NULL cannot be accepted
ALTER TABLE iam.entitlements ADD COLUMN version bigint NOT NULL DEFAULT 1 CHECK(version>0);
ALTER TABLE property.buildings ADD COLUMN version bigint NOT NULL DEFAULT 1 CHECK(version>0), ADD COLUMN archived_at timestamptz;
ALTER TABLE property.pois ADD COLUMN version bigint NOT NULL DEFAULT 1 CHECK(version>0), ADD COLUMN archived_at timestamptz;
ALTER TABLE property.price_observations ADD COLUMN supersedes_id uuid, ADD COLUMN correction_reason text, ADD FOREIGN KEY(tenant_id,supersedes_id) REFERENCES property.price_observations(tenant_id,id);
CREATE UNIQUE INDEX price_one_successor ON property.price_observations(tenant_id,supersedes_id) WHERE supersedes_id IS NOT NULL;
ALTER TABLE docs.versions ADD COLUMN object_generation text, ADD COLUMN completed_at timestamptz;
ALTER TABLE docs.documents ADD COLUMN review_version bigint NOT NULL DEFAULT 1 CHECK(review_version>0);
ALTER TABLE tax.entries ADD COLUMN recorded_by uuid REFERENCES iam.identities(id), ADD COLUMN reviewed_by uuid REFERENCES iam.identities(id), ADD COLUMN reviewed_at timestamptz, ADD COLUMN review_reason text, ADD CHECK(reviewed_by IS NULL OR (recorded_by IS NOT NULL AND reviewed_by<>recorded_by));
ALTER TABLE governance.policies ADD COLUMN created_by uuid REFERENCES iam.identities(id), ADD COLUMN row_version bigint NOT NULL DEFAULT 1 CHECK(row_version>0), ADD CHECK(approved_by IS NULL OR created_by IS NULL OR approved_by<>created_by);
ALTER TABLE publication.shares ADD COLUMN version bigint NOT NULL DEFAULT 1 CHECK(version>0), ADD COLUMN draft_fields text[], ADD COLUMN precision text CHECK(precision IN ('none','village','district','exact'));
ALTER TABLE integration.outbox ADD COLUMN resource_version bigint CHECK(resource_version>0);
-- Existing export state constraint must be identified by catalog before alteration; keep cancellation disabled until reviewed.
-- No reference import, support session, broker grants, scan/impact job or entitlement history tables yet; corresponding operations remain blocked.
COMMIT;
