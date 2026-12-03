"""Read-only share links for one issued valuation (WP-0130, experience map fix F; threat model §12 U-1, U-4, U-5).

Only the SHA-256 of the 256-bit link token is stored, so a database reader cannot open a shared valuation.
A link lives at most 31 days, is revoked by status (never deleted, so the owner keeps the history), and counts
its views; each view is also an audit event. Downgrading drops every link, which revokes them all.

Revision ID: 0029
Revises: 0028
"""

from alembic import op

revision = "0029"
down_revision = "0028"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE valuation.share (
            id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            evaluation_id      UUID NOT NULL REFERENCES valuation.evaluation (id),
            token_sha256       TEXT NOT NULL UNIQUE CHECK (token_sha256 ~ '^[0-9a-f]{64}$'),
            label              TEXT CHECK (length(label) <= 80),
            created_by_account UUID NOT NULL REFERENCES identity_projection.account (id),
            created_at         TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
            expires_at         TIMESTAMPTZ NOT NULL,
            revoked_at         TIMESTAMPTZ,
            revoked_by_account UUID REFERENCES identity_projection.account (id),
            view_count         INTEGER NOT NULL DEFAULT 0 CHECK (view_count >= 0),
            last_viewed_at     TIMESTAMPTZ,
            CHECK (expires_at > created_at - interval '1 minute' AND expires_at <= created_at + interval '31 days'),
            CHECK ((revoked_at IS NULL) = (revoked_by_account IS NULL))
        )""")
    op.execute("CREATE INDEX share_evaluation ON valuation.share (evaluation_id)")


def downgrade() -> None:
    op.execute("DROP TABLE valuation.share")
