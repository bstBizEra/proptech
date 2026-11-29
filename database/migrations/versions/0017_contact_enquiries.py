"""The public contact channel: enquiries from the Contact us page (WP-0056).

Decision (operator asked the team to decide, 2026-11-29): enquiries are kept in PropTech's own database
and read by platform administrators in the admin area. No third-party form service and no mailbox is
involved, so nobody outside the platform receives the data and nothing waits on an external account.

Privacy by design:
- Only what is needed to reply: a name, one way to reach the person (email or phone), an optional
  organisation, who they are (topic), the message and the page language. No IP address, no device data.
- Sent only with consent to the stated purpose; the consent text's version is kept with the message.
- Kept for at most 12 months from receipt: rows older than that are deleted by the API whenever a new
  enquiry arrives, and a CHECK refuses an expiry beyond 12 months.
- Marking an enquiry handled records who and when; the audit log records the action without the message.

Revision ID: 0017
Revises: 0016
"""

from alembic import op

revision = "0017"
down_revision = "0016"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("CREATE SCHEMA IF NOT EXISTS contact")
    op.execute("""
        CREATE TABLE contact.enquiry (
            id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            name            TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
            reach           TEXT NOT NULL CHECK (length(btrim(reach)) BETWEEN 3 AND 160),
            organisation    TEXT CHECK (length(organisation) <= 160),
            topic           TEXT NOT NULL CHECK (topic IN ('owner', 'company', 'valuer', 'bank', 'developer', 'other')),
            message         TEXT NOT NULL CHECK (length(btrim(message)) BETWEEN 10 AND 3000),
            lang            TEXT NOT NULL CHECK (lang IN ('lo', 'en')),
            consent_version TEXT NOT NULL CHECK (length(consent_version) BETWEEN 1 AND 40),
            received_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
            expires_at      TIMESTAMPTZ NOT NULL DEFAULT now() + INTERVAL '12 months',
            handled_at      TIMESTAMPTZ,
            handled_by      UUID REFERENCES identity_projection.account (id),
            CONSTRAINT enquiry_retention CHECK (expires_at <= received_at + INTERVAL '12 months'),
            CONSTRAINT enquiry_handled CHECK ((handled_at IS NULL) = (handled_by IS NULL))
        )
    """)
    op.execute("CREATE INDEX enquiry_received ON contact.enquiry (received_at DESC)")
    op.execute("CREATE INDEX enquiry_expires ON contact.enquiry (expires_at)")
    op.execute("CREATE INDEX enquiry_reach ON contact.enquiry (lower(reach), received_at)")


def downgrade() -> None:
    op.execute("DROP TABLE contact.enquiry")
    op.execute("DROP SCHEMA contact")
