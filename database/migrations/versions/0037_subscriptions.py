"""Subscriptions to services: plans an administrator writes, and the people who ask for one (WP-0163, ADR-0005).

A plan names the services it opens, its price, its length and how to pay. It is never edited, only closed. A subscription
waits until an administrator has found the payment, then runs from starts_at to ends_at. No payment passes through here.
Notification kinds: SUBSCRIPTION_REQUESTED (administrators, RECEIVED) and SUBSCRIPTION_DECIDED (the person, VERIFIED or
REJECTED), both without a link.

Revision ID: 0037
Revises: 0036
"""

from alembic import op

revision = "0037"
down_revision = "0036"
branch_labels = None
depends_on = None

KINDS_OLD = ("('ASSET_CLAIM_DECIDED', 'ASSET_REQUEST_DECIDED', 'ASSET_PARTY_ADDED', 'MANDATE_DECIDED', 'VALUATION_REVIEWED', "
             "'STAFF_ROLE_DECIDED', 'CONTACT_RECEIVED', 'STAFF_ROLE_EXPIRING', 'VALUATION_REVIEW_NEEDED', "
             "'VALUATION_PROPOSED', 'STAFF_ROLE_PROPOSED', 'POST_RECEIVED', 'POST_DECIDED', "
             "'PLOT_REQUESTED', 'PLOT_REQUEST_DECIDED')")
KINDS_NEW = KINDS_OLD[:-1] + ", 'SUBSCRIPTION_REQUESTED', 'SUBSCRIPTION_DECIDED')"


def _kinds(kinds: str) -> None:
    op.execute("ALTER TABLE outbox.notification DROP CONSTRAINT notification_kind_check")
    op.execute(f"ALTER TABLE outbox.notification ADD CONSTRAINT notification_kind_check CHECK (kind IN {kinds})")


def upgrade() -> None:
    op.execute("CREATE SCHEMA subscriptions")
    op.execute("""
        CREATE TABLE subscriptions.plan (
            id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            name_lo      TEXT NOT NULL CHECK (length(name_lo) BETWEEN 1 AND 80),
            name_en      TEXT NOT NULL CHECK (length(name_en) BETWEEN 1 AND 80),
            services     TEXT[] NOT NULL CHECK (cardinality(services) > 0
                             AND services <@ ARRAY['VALUATION', 'POSTS', 'LAND_PROJECTS', 'PRICES']),
            price        NUMERIC(18,2) NOT NULL CHECK (price > 0),
            currency     TEXT NOT NULL CHECK (currency IN ('LAK', 'USD', 'THB')),
            months       INTEGER NOT NULL CHECK (months BETWEEN 1 AND 36),
            how_to_pay   TEXT NOT NULL CHECK (length(how_to_pay) BETWEEN 10 AND 1000),
            created_by   UUID NOT NULL REFERENCES identity_projection.account (id),
            created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
            closed_at    TIMESTAMPTZ
        )""")
    op.execute("""
        CREATE TABLE subscriptions.subscription (
            id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            plan_id      UUID NOT NULL REFERENCES subscriptions.plan (id),
            account_id   UUID NOT NULL REFERENCES identity_projection.account (id),
            code         TEXT NOT NULL UNIQUE,
            status       TEXT NOT NULL DEFAULT 'REQUESTED'
                         CHECK (status IN ('REQUESTED', 'ACTIVE', 'DECLINED', 'CANCELLED', 'STOPPED')),
            note         TEXT CHECK (length(note) <= 500),
            decided_by   UUID REFERENCES identity_projection.account (id),
            starts_at    TIMESTAMPTZ,
            ends_at      TIMESTAMPTZ,
            created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
            CHECK (ends_at > starts_at),
            CHECK (status <> 'ACTIVE' OR num_nonnulls(starts_at, ends_at, decided_by) = 3)
        )""")
    op.execute("""CREATE UNIQUE INDEX subscription_waiting ON subscriptions.subscription (plan_id, account_id)
                  WHERE status = 'REQUESTED'""")
    op.execute("CREATE INDEX subscription_account ON subscriptions.subscription (account_id, created_at DESC)")
    _kinds(KINDS_NEW)


def downgrade() -> None:
    # Notifications are permanent (append-only trigger): refuse rather than leave rows the old check rejects.
    op.execute("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM outbox.notification WHERE kind IN ('SUBSCRIPTION_REQUESTED', 'SUBSCRIPTION_DECIDED')) THEN
                RAISE EXCEPTION 'subscription notifications exist; they are permanent, so 0037 cannot be downgraded';
            END IF;
        END $$""")
    _kinds(KINDS_OLD)
    op.execute("DROP TABLE subscriptions.subscription")
    op.execute("DROP TABLE subscriptions.plan")
    op.execute("DROP SCHEMA subscriptions")
