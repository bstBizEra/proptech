"""Loans an owner says their property secures (WP-0162).

One row while the loan exists; the owner deletes it once it is repaid or if it was a mistake, and the audit log keeps
that it existed. It is the owner's own statement, not a registration at the land office, and holds no amount.

Revision ID: 0036
Revises: 0035
"""

from alembic import op

revision = "0036"
down_revision = "0035"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE asset.pledge (
            id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            asset_id           UUID NOT NULL REFERENCES asset.asset (id),
            lender             TEXT NOT NULL CHECK (length(lender) BETWEEN 1 AND 120),
            pledged_on         DATE NOT NULL,
            due_on             DATE,
            created_by_account UUID NOT NULL REFERENCES identity_projection.account (id),
            created_at         TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
            CHECK (due_on IS NULL OR due_on >= pledged_on)
        )""")
    op.execute("CREATE INDEX pledge_asset ON asset.pledge (asset_id)")


def downgrade() -> None:
    op.execute("DROP TABLE asset.pledge")
