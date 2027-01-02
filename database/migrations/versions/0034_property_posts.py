"""Property posts: land, houses and projects for sale, for rent or seeking investment (WP-0159).

A signed-in person writes a post with the contact details they agree to publish, and may link one public TikTok
or Facebook video or post (only its address is stored). A post is public only after an administrator approves
exactly that version, for 90 days. Deleting a post removes the row and its contact details; the audit trail keeps
the action only. Notification kinds: POST_RECEIVED (administrators, outcome RECEIVED) and POST_DECIDED (the
author, VERIFIED or REJECTED), both without a link.

Revision ID: 0034
Revises: 0033
"""

from alembic import op

revision = "0034"
down_revision = "0033"
branch_labels = None
depends_on = None

KINDS_OLD = ("('ASSET_CLAIM_DECIDED', 'ASSET_REQUEST_DECIDED', 'ASSET_PARTY_ADDED', 'MANDATE_DECIDED', 'VALUATION_REVIEWED', "
             "'STAFF_ROLE_DECIDED', 'CONTACT_RECEIVED', 'STAFF_ROLE_EXPIRING', 'VALUATION_REVIEW_NEEDED', "
             "'VALUATION_PROPOSED', 'STAFF_ROLE_PROPOSED')")
KINDS_NEW = KINDS_OLD[:-1] + ", 'POST_RECEIVED', 'POST_DECIDED')"


def _kinds(kinds: str) -> None:
    op.execute("ALTER TABLE outbox.notification DROP CONSTRAINT notification_kind_check")
    op.execute(f"ALTER TABLE outbox.notification ADD CONSTRAINT notification_kind_check CHECK (kind IN {kinds})")


def upgrade() -> None:
    op.execute("CREATE SCHEMA IF NOT EXISTS posts")
    op.execute("""
        CREATE TABLE posts.post (
            id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            author_account  UUID NOT NULL REFERENCES identity_projection.account (id),
            purpose         TEXT NOT NULL CHECK (purpose IN ('SALE', 'RENT', 'INVEST')),
            property_type   TEXT NOT NULL CHECK (property_type IN ('LAND', 'LAND_AND_BUILDING', 'CONDO', 'OTHER')),
            title           TEXT NOT NULL CHECK (length(title) BETWEEN 5 AND 120),
            body            TEXT NOT NULL CHECK (length(body) BETWEEN 20 AND 4000),
            province_id     UUID NOT NULL,
            district_id     UUID NOT NULL,
            place           TEXT CHECK (length(place) <= 200),
            area_sqm        NUMERIC(14,2) CHECK (area_sqm > 0),
            price           NUMERIC(18,2) CHECK (price > 0),
            currency        TEXT CHECK (currency IN ('LAK', 'THB', 'USD')),
            price_per       TEXT CHECK (price_per IN ('TOTAL', 'SQM', 'MONTH', 'YEAR')),
            contact_name    TEXT NOT NULL CHECK (length(contact_name) BETWEEN 1 AND 120),
            contact_phone   TEXT NOT NULL CHECK (contact_phone ~ '^[+]?[0-9 ()-]{6,32}$'),
            video_url       TEXT CHECK (length(video_url) <= 500 AND video_url ~ '^https://www[.](tiktok|facebook)[.]com/'),
            status          TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PUBLISHED', 'REJECTED')),
            review_note     TEXT CHECK (length(review_note) <= 500),
            reviewed_by     UUID REFERENCES identity_projection.account (id),
            published_at    TIMESTAMPTZ,
            expires_at      TIMESTAMPTZ,
            created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
            record_version  INTEGER NOT NULL DEFAULT 1,
            FOREIGN KEY (district_id, province_id) REFERENCES reference.admin_district (id, province_id),
            CHECK (num_nonnulls(price, currency, price_per) IN (0, 3)),
            CHECK (price_per IS NULL OR (purpose = 'RENT') = (price_per IN ('MONTH', 'YEAR'))),
            CHECK (reviewed_by IS NULL OR reviewed_by <> author_account),
            CHECK (status = 'PENDING' OR reviewed_by IS NOT NULL),
            CHECK (status <> 'REJECTED' OR review_note IS NOT NULL),
            CHECK (status <> 'PUBLISHED' OR (published_at IS NOT NULL AND expires_at IS NOT NULL))
        )""")
    op.execute("CREATE INDEX post_public ON posts.post (published_at DESC) WHERE status = 'PUBLISHED'")
    op.execute("CREATE INDEX post_author ON posts.post (author_account)")
    _kinds(KINDS_NEW)


def downgrade() -> None:
    # Notifications are permanent (append-only trigger): refuse rather than leave rows the old check rejects.
    op.execute("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM outbox.notification WHERE kind IN ('POST_RECEIVED', 'POST_DECIDED')) THEN
                RAISE EXCEPTION 'property post notifications exist; they are permanent, so 0034 cannot be downgraded';
            END IF;
        END $$""")
    _kinds(KINDS_OLD)
    op.execute("DROP TABLE posts.post")
    op.execute("DROP SCHEMA posts")
