"""Requests to join an asset that is already registered (WP-0019; FR-AST-02 CLAIM path, FR-AST-03).

A co-owner, spouse, heir or lender whose deed number is already on PropTech asks to be
linked. The request is a party relationship in a new state, REQUESTED, which — unlike
CLAIMED — grants NO access to the asset: knowing a deed number must never reveal the
owner's data. Only a reviewer's evidence-linked decision turns it into VERIFIED.

- `origin` tells a registration apart from a request on an existing asset.
- Requesters attach their own evidence to the request itself (subject ASSET_RELATIONSHIP),
  so they never need access to the owner's documents.

Revision ID: 0008
Revises: 0007
"""

from alembic import op

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE asset.party_relationship DROP CONSTRAINT party_relationship_status_check")
    op.execute("""ALTER TABLE asset.party_relationship ADD CONSTRAINT party_relationship_status_check
                  CHECK (status IN ('REQUESTED', 'CLAIMED', 'VERIFIED', 'REJECTED', 'ENDED'))""")
    op.execute("""ALTER TABLE asset.party_relationship ADD COLUMN origin TEXT NOT NULL DEFAULT 'REGISTRATION'
                  CHECK (origin IN ('REGISTRATION', 'CLAIM_EXISTING'))""")
    # A request on an existing asset starts REQUESTED; a registration starts CLAIMED.
    op.execute("""ALTER TABLE asset.party_relationship ADD CONSTRAINT party_relationship_request_starts_requested
                  CHECK (status <> 'REQUESTED' OR origin = 'CLAIM_EXISTING')""")
    op.execute("DROP INDEX asset.asset_relationship_live_once")
    op.execute("""CREATE UNIQUE INDEX asset_relationship_live_once ON asset.party_relationship (asset_id, party_id, role)
                  WHERE status IN ('REQUESTED', 'CLAIMED', 'VERIFIED')""")
    op.execute("CREATE INDEX asset_relationship_requests ON asset.party_relationship (created_at) WHERE status = 'REQUESTED'")

    op.execute("ALTER TABLE evidence.document_link DROP CONSTRAINT document_link_subject_type_check")
    op.execute("""ALTER TABLE evidence.document_link ADD CONSTRAINT document_link_subject_type_check
                  CHECK (subject_type IN ('PARTY', 'MANDATE', 'TITLE', 'ASSET', 'ASSET_RELATIONSHIP'))""")


def downgrade() -> None:
    op.execute("ALTER TABLE evidence.document_link DROP CONSTRAINT document_link_subject_type_check")
    op.execute("""ALTER TABLE evidence.document_link ADD CONSTRAINT document_link_subject_type_check
                  CHECK (subject_type IN ('PARTY', 'MANDATE', 'TITLE', 'ASSET'))""")
    op.execute("DROP INDEX asset.asset_relationship_requests")
    op.execute("DROP INDEX asset.asset_relationship_live_once")
    op.execute("""CREATE UNIQUE INDEX asset_relationship_live_once ON asset.party_relationship (asset_id, party_id, role)
                  WHERE status IN ('CLAIMED', 'VERIFIED')""")
    op.execute("ALTER TABLE asset.party_relationship DROP CONSTRAINT party_relationship_request_starts_requested")
    op.execute("ALTER TABLE asset.party_relationship DROP COLUMN origin")
    op.execute("ALTER TABLE asset.party_relationship DROP CONSTRAINT party_relationship_status_check")
    op.execute("""ALTER TABLE asset.party_relationship ADD CONSTRAINT party_relationship_status_check
                  CHECK (status IN ('CLAIMED', 'VERIFIED', 'REJECTED', 'ENDED'))""")
