"""Baseline: the eleven logical schemas (TF-001 §6.1) and PostGIS.

Revision ID: 0001
Revises: None
"""

from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None

SCHEMAS = (
    "bopen_reference",
    "identity_projection",
    "customer",
    "registry",
    "asset",
    "valuation",
    "market",
    "evidence",
    "workflow",
    "audit",
    "outbox",
)


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis")
    for schema in SCHEMAS:
        op.execute(f'CREATE SCHEMA IF NOT EXISTS "{schema}"')


def downgrade() -> None:
    # Schemas are dropped only when empty; this baseline never force-drops data.
    for schema in reversed(SCHEMAS):
        op.execute(f'DROP SCHEMA IF EXISTS "{schema}" RESTRICT')
