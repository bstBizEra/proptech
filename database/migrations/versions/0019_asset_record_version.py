"""Optimistic version checks on assets (WP-0062 slice 2, BPP-DEV-001 section 15).

`record_version` counts changes to the asset row; a client sends the version it last read as
`If-Match`, and a stale version is refused (412) instead of silently overwriting a newer edit.
`updated_at` records when the row last changed. Existing assets start at version 1.

Revision ID: 0019
Revises: 0018
"""

from alembic import op

revision = "0019"
down_revision = "0018"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        ALTER TABLE asset.asset
            ADD COLUMN record_version INTEGER NOT NULL DEFAULT 1 CHECK (record_version >= 1),
            ADD COLUMN updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
    """)
    op.execute("UPDATE asset.asset SET updated_at = created_at")


def downgrade() -> None:
    op.execute("ALTER TABLE asset.asset DROP COLUMN updated_at, DROP COLUMN record_version")
