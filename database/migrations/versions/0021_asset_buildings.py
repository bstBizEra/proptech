"""Buildings on an asset (WP-0062 slice 5, BPP-DEV-001 PROP-02).

Any number of buildings per asset. Every measurement is nullable and NULL means unknown, never
zero. A building is removed by status (REMOVED), not deleted, so its history stays. Each row has
its own record_version for If-Match checks. UUID keys and no single-owner shortcuts, per ADR-0002.

Revision ID: 0021
Revises: 0020
"""

from alembic import op

revision = "0021"
down_revision = "0020"
branch_labels = None
depends_on = None

TYPES = "'HOUSE', 'SHOPHOUSE', 'APARTMENT', 'OFFICE', 'WAREHOUSE', 'FACTORY', 'OUTBUILDING', 'OTHER'"
CONDITIONS = "'NEW', 'GOOD', 'FAIR', 'POOR', 'DERELICT'"


def upgrade() -> None:
    op.execute(f"""
        CREATE TABLE asset.building (
            id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            asset_id             UUID NOT NULL REFERENCES asset.asset (id),
            building_type        TEXT NOT NULL CHECK (building_type IN ({TYPES})),
            name                 TEXT CHECK (length(name) <= 120),
            construction_year    INTEGER CHECK (construction_year BETWEEN 1900 AND 2100),
            renovation_year      INTEGER CHECK (renovation_year BETWEEN 1900 AND 2100),
            floor_count          INTEGER CHECK (floor_count BETWEEN 1 AND 200),
            gross_floor_area_sqm NUMERIC(12,2) CHECK (gross_floor_area_sqm > 0),
            usable_area_sqm      NUMERIC(12,2) CHECK (usable_area_sqm > 0),
            footprint_area_sqm   NUMERIC(12,2) CHECK (footprint_area_sqm > 0),
            completion_percent   NUMERIC(5,2) CHECK (completion_percent BETWEEN 0 AND 100),
            condition            TEXT CHECK (condition IN ({CONDITIONS})),
            status               TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REMOVED')),
            record_version       INTEGER NOT NULL DEFAULT 1 CHECK (record_version >= 1),
            created_by_account   UUID NOT NULL REFERENCES identity_projection.account (id),
            created_at           TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),   -- insertion order, even within one transaction
            updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
            CHECK (renovation_year IS NULL OR construction_year IS NULL OR renovation_year >= construction_year),
            CHECK (usable_area_sqm IS NULL OR gross_floor_area_sqm IS NULL OR usable_area_sqm <= gross_floor_area_sqm)
        )""")
    op.execute("CREATE INDEX building_asset ON asset.building (asset_id) WHERE status = 'ACTIVE'")


def downgrade() -> None:
    op.execute("DROP TABLE asset.building")
