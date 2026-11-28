"""Where an asset's details came from: a post link and a free-text note.

Staff capture listings by hand from social-media posts and groups (Facebook, TikTok, LINE…).
`source_url` keeps the post's link (http/https only) and `source_note` keeps anything else
(group name, contact said, date seen). Both are optional and editable; they describe the
capture, not ownership, and never change the deed or its verification state.

Revision ID: 0016
Revises: 0015
"""

from alembic import op

revision = "0016"
down_revision = "0015"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        ALTER TABLE asset.asset
            ADD COLUMN source_url  TEXT CHECK (source_url ~ '^https?://' AND length(source_url) <= 500),
            ADD COLUMN source_note TEXT CHECK (length(source_note) <= 1000)
    """)


def downgrade() -> None:
    op.execute("ALTER TABLE asset.asset DROP COLUMN source_note, DROP COLUMN source_url")
