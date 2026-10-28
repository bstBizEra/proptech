"""Representative invitations (WP-0014; FR-PRO-02, S-E2-05).

Privacy-safe onboarding of further representatives: no person search, no directory.
A VERIFIED representative creates an invitation; the system returns a one-time code
to hand over out of band; whoever redeems it gets a CLAIMED mandate that an admin
still verifies (FR-PRO-03).

- Only the SHA-256 of the code is stored; the code itself is shown once.
- Single use: redeeming sets status ACCEPTED under a row lock; expiry is enforced.
- Provenance: the resulting mandate records which mandate invited it.

Revision ID: 0005
Revises: 0004
"""

from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE customer.representative_invitation (
            id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            organization_party_id UUID NOT NULL REFERENCES customer.organization (party_id),
            invited_by_mandate_id UUID NOT NULL REFERENCES customer.representative_mandate (id),
            role                  TEXT NOT NULL CHECK (role IN ('DIRECTOR', 'AUTHORIZED_SIGNATORY', 'DELEGATE')),
            code_sha256           TEXT NOT NULL UNIQUE CHECK (code_sha256 ~ '^[0-9a-f]{64}$'),
            code_hint             TEXT NOT NULL CHECK (length(code_hint) = 4),
            status                TEXT NOT NULL DEFAULT 'PENDING'
                                  CHECK (status IN ('PENDING', 'ACCEPTED', 'REVOKED')),
            expires_at            TIMESTAMPTZ NOT NULL,
            created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
            accepted_mandate_id   UUID REFERENCES customer.representative_mandate (id),
            closed_at             TIMESTAMPTZ,
            CHECK (expires_at > created_at),
            CHECK ((status = 'ACCEPTED') = (accepted_mandate_id IS NOT NULL))
        )""")
    op.execute("""CREATE INDEX invitation_org_pending ON customer.representative_invitation
                  (organization_party_id) WHERE status = 'PENDING'""")
    op.execute("""ALTER TABLE customer.representative_mandate
                  ADD COLUMN invited_by_mandate_id UUID REFERENCES customer.representative_mandate (id)""")


def downgrade() -> None:
    op.execute("ALTER TABLE customer.representative_mandate DROP COLUMN invited_by_mandate_id")
    op.execute("DROP TABLE customer.representative_invitation")
