"""Plots of a land project, and customers' requests to reserve one (WP-0161).

A project is a property post for sale (0034) with plots: the post carries its text, contact and approval. A plot is
AVAILABLE, RESERVED or SOLD, as the project owner says. A signed-in person asks for one plot with the contact details
they agree to give that owner; those details are erased when the request is declined or cancelled. One request
per plot is accepted at a time. Nothing here takes money or makes a contract. Notification kinds: PLOT_REQUESTED (the
owner, RECEIVED or ENDED) and PLOT_REQUEST_DECIDED (the customer, VERIFIED or REJECTED), both without a link.

Revision ID: 0035
Revises: 0034
"""

from alembic import op

revision = "0035"
down_revision = "0034"
branch_labels = None
depends_on = None

KINDS_OLD = ("('ASSET_CLAIM_DECIDED', 'ASSET_REQUEST_DECIDED', 'ASSET_PARTY_ADDED', 'MANDATE_DECIDED', 'VALUATION_REVIEWED', "
             "'STAFF_ROLE_DECIDED', 'CONTACT_RECEIVED', 'STAFF_ROLE_EXPIRING', 'VALUATION_REVIEW_NEEDED', "
             "'VALUATION_PROPOSED', 'STAFF_ROLE_PROPOSED', 'POST_RECEIVED', 'POST_DECIDED')")
KINDS_NEW = KINDS_OLD[:-1] + ", 'PLOT_REQUESTED', 'PLOT_REQUEST_DECIDED')"


def _kinds(kinds: str) -> None:
    op.execute("ALTER TABLE outbox.notification DROP CONSTRAINT notification_kind_check")
    op.execute(f"ALTER TABLE outbox.notification ADD CONSTRAINT notification_kind_check CHECK (kind IN {kinds})")


def upgrade() -> None:
    op.execute("""
        CREATE TABLE posts.plot (
            id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            post_id         UUID NOT NULL REFERENCES posts.post (id) ON DELETE CASCADE,
            number          TEXT NOT NULL CHECK (length(number) BETWEEN 1 AND 20),
            area_sqm        NUMERIC(14,2) NOT NULL CHECK (area_sqm > 0),
            price           NUMERIC(18,2) CHECK (price > 0),
            currency        TEXT CHECK (currency IN ('LAK', 'THB', 'USD')),
            state           TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK (state IN ('AVAILABLE', 'RESERVED', 'SOLD')),
            updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
            CHECK ((price IS NULL) = (currency IS NULL))
        )""")
    op.execute("CREATE UNIQUE INDEX plot_number ON posts.plot (post_id, lower(number))")
    op.execute("""
        CREATE TABLE posts.plot_request (
            id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            plot_id           UUID NOT NULL REFERENCES posts.plot (id) ON DELETE CASCADE,
            customer_account  UUID NOT NULL REFERENCES identity_projection.account (id),
            contact_name      TEXT CHECK (length(contact_name) BETWEEN 1 AND 120),
            contact_phone     TEXT CHECK (contact_phone ~ '^[+]?[0-9 ()-]{6,32}$'),
            message           TEXT CHECK (length(message) <= 500),
            status            TEXT NOT NULL DEFAULT 'SENT' CHECK (status IN ('SENT', 'ACCEPTED', 'DECLINED', 'CANCELLED')),
            created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
            CHECK (CASE WHEN status IN ('SENT', 'ACCEPTED') THEN num_nonnulls(contact_name, contact_phone) = 2
                        ELSE num_nonnulls(contact_name, contact_phone, message) = 0 END)
        )""")
    op.execute("CREATE UNIQUE INDEX plot_request_accepted ON posts.plot_request (plot_id) WHERE status = 'ACCEPTED'")
    op.execute("""CREATE UNIQUE INDEX plot_request_open ON posts.plot_request (plot_id, customer_account)
                  WHERE status IN ('SENT', 'ACCEPTED')""")
    op.execute("CREATE INDEX plot_request_customer ON posts.plot_request (customer_account, created_at DESC)")
    _kinds(KINDS_NEW)


def downgrade() -> None:
    # Notifications are permanent (append-only trigger): refuse rather than leave rows the old check rejects.
    op.execute("""
        DO $$ BEGIN
            IF EXISTS (SELECT 1 FROM outbox.notification WHERE kind IN ('PLOT_REQUESTED', 'PLOT_REQUEST_DECIDED')) THEN
                RAISE EXCEPTION 'plot request notifications exist; they are permanent, so 0035 cannot be downgraded';
            END IF;
        END $$""")
    _kinds(KINDS_OLD)
    op.execute("DROP TABLE posts.plot_request")
    op.execute("DROP TABLE posts.plot")
