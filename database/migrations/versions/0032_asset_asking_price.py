"""The asking price on an asset's post (WP-0149).

When an asset was found through a post (Facebook, TikTok, LINE…), `asking_price` keeps the total price the post
asked and `asking_currency` its currency. A valuer can turn the post into an ASKING price observation for the
market survey; the observation then goes through its own maker-checker decision. An asking price is what a seller
hoped for, not a sale, and never changes the deed, the asset's valuation or its verification state.

Revision ID: 0032
Revises: 0031
"""

from alembic import op

revision = "0032"
down_revision = "0031"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        ALTER TABLE asset.asset
            ADD COLUMN asking_price    NUMERIC(18, 2) CHECK (asking_price > 0 AND asking_price <= 1000000000000),
            ADD COLUMN asking_currency TEXT NOT NULL DEFAULT 'LAK' CHECK (asking_currency IN ('LAK', 'USD', 'THB'))
    """)


def downgrade() -> None:
    op.execute("ALTER TABLE asset.asset DROP COLUMN asking_currency, DROP COLUMN asking_price")
