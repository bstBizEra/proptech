"""Reference geography: Lao administrative units, POIs and main roads (WP-0010).

- Renames the empty `bopen_reference` schema to `reference` (C-2 schema-naming
  leg; Mandate §16 forbids carrying bOPEN semantics into PropTech names).
- Province → district → village hierarchy with an OPTIONAL sub-district tier
  (tasseng / village cluster): villages always reference their district, and
  a sub-district only when one is recorded, enforced to be in the same district.
- Every unit is effective-dated (EC-03: renamed/merged/split units keep history);
  at most one current version per natural key.
- Every row carries source, source version and verification status
  (TF-001 §6.3: source, confidence and validation status on every geometry).
- POIs and roads carry their licence: OSM-derived rows are ODbL and are kept in
  their own tables, never merged into NGD-licensed administrative geometry.

Revision ID: 0002
Revises: 0001
"""

from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

VERIFICATION = "('UNVERIFIED', 'VERIFIED', 'REJECTED')"

# Columns shared by every effective-dated reference row.
COMMON = f"""
    valid_from          DATE NOT NULL,
    valid_to            DATE,
    source_id           TEXT NOT NULL,
    source_version      TEXT NOT NULL,
    source_feature_id   TEXT,
    verification_status TEXT NOT NULL DEFAULT 'UNVERIFIED'
                        CHECK (verification_status IN {VERIFICATION}),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    record_version      INTEGER NOT NULL DEFAULT 1,
    CHECK (valid_to IS NULL OR valid_to > valid_from)
"""

POI_CATEGORIES = (
    "('MARKET', 'SCHOOL', 'HOSPITAL_OR_CLINIC', 'BANK', 'GOVERNMENT_OFFICE')"
)


def upgrade() -> None:
    op.execute('ALTER SCHEMA "bopen_reference" RENAME TO "reference"')

    op.execute(f"""
        CREATE TABLE reference.admin_province (
            id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            iso_3166_2     TEXT NOT NULL,
            province_code  CHAR(2),
            name_lo        TEXT NOT NULL,
            name_en        TEXT NOT NULL,
            boundary       geometry(MultiPolygon, 4326),
            {COMMON}
        )""")
    op.execute("""CREATE UNIQUE INDEX admin_province_current_iso
                  ON reference.admin_province (iso_3166_2) WHERE valid_to IS NULL""")

    op.execute(f"""
        CREATE TABLE reference.admin_district (
            id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            province_id    UUID NOT NULL REFERENCES reference.admin_province (id),
            district_code  TEXT,
            name_lo        TEXT,
            name_en        TEXT NOT NULL,
            boundary       geometry(MultiPolygon, 4326),
            {COMMON},
            UNIQUE (id, province_id)
        )""")
    op.execute("""CREATE UNIQUE INDEX admin_district_current_source
                  ON reference.admin_district (source_id, source_feature_id)
                  WHERE valid_to IS NULL""")
    op.execute("CREATE INDEX admin_district_province ON reference.admin_district (province_id)")

    op.execute(f"""
        CREATE TABLE reference.admin_subdistrict (
            id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            district_id    UUID NOT NULL REFERENCES reference.admin_district (id),
            kind           TEXT NOT NULL CHECK (kind IN ('TASSENG', 'VILLAGE_CLUSTER')),
            subdistrict_code TEXT,
            name_lo        TEXT,
            name_en        TEXT,
            boundary       geometry(MultiPolygon, 4326),
            {COMMON},
            CHECK (name_lo IS NOT NULL OR name_en IS NOT NULL),
            UNIQUE (id, district_id)
        )""")
    op.execute("CREATE INDEX admin_subdistrict_district ON reference.admin_subdistrict (district_id)")

    op.execute(f"""
        CREATE TABLE reference.admin_village (
            id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            district_id    UUID NOT NULL REFERENCES reference.admin_district (id),
            subdistrict_id UUID,
            village_code   TEXT,
            name_lo        TEXT,
            name_en        TEXT,
            location       geometry(Point, 4326),
            boundary       geometry(MultiPolygon, 4326),
            {COMMON},
            CHECK (name_lo IS NOT NULL OR name_en IS NOT NULL),
            FOREIGN KEY (subdistrict_id, district_id)
                REFERENCES reference.admin_subdistrict (id, district_id)
        )""")
    op.execute("CREATE INDEX admin_village_district ON reference.admin_village (district_id)")
    op.execute("""CREATE UNIQUE INDEX admin_village_current_source
                  ON reference.admin_village (source_id, source_feature_id)
                  WHERE valid_to IS NULL AND source_feature_id IS NOT NULL""")

    op.execute(f"""
        CREATE TABLE reference.poi (
            id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            category       TEXT NOT NULL CHECK (category IN {POI_CATEGORIES}),
            name           TEXT,
            location       geometry(Point, 4326) NOT NULL,
            license        TEXT NOT NULL,
            {COMMON}
        )""")
    op.execute("""CREATE UNIQUE INDEX poi_current_source
                  ON reference.poi (source_id, source_feature_id) WHERE valid_to IS NULL""")

    op.execute(f"""
        CREATE TABLE reference.main_road (
            id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            road_class     TEXT NOT NULL CHECK (road_class IN ('TRUNK', 'PRIMARY', 'SECONDARY')),
            name           TEXT,
            geom           geometry(MultiLineString, 4326) NOT NULL,
            license        TEXT NOT NULL,
            {COMMON}
        )""")
    op.execute("""CREATE UNIQUE INDEX main_road_current_source
                  ON reference.main_road (source_id, source_feature_id) WHERE valid_to IS NULL""")

    for table, column in (
        ("admin_province", "boundary"),
        ("admin_district", "boundary"),
        ("admin_subdistrict", "boundary"),
        ("admin_village", "boundary"),
        ("admin_village", "location"),
    ):
        op.execute(f"CREATE INDEX {table}_{column}_gist ON reference.{table} USING GIST ({column})")
    # Distance queries run on geography (metres); index the cast they use.
    op.execute("CREATE INDEX poi_location_geog ON reference.poi USING GIST ((location::geography))")
    op.execute("CREATE INDEX main_road_geom_geog ON reference.main_road USING GIST ((geom::geography))")


def downgrade() -> None:
    for table in ("main_road", "poi", "admin_village", "admin_subdistrict",
                  "admin_district", "admin_province"):
        op.execute(f"DROP TABLE reference.{table}")
    op.execute('ALTER SCHEMA "reference" RENAME TO "bopen_reference"')
