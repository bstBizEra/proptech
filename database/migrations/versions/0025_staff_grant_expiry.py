"""Staff role grants expire (WP-0102, operator decision 2026-12-01: mandatory, at most 12 months).

- `valid_months` (1 to 12, default 12) is set on the proposal; `expires_at` is set by the approval, at most
  valid_months after the decision. The trigger refuses an approval without an expiry or with a later one.
- A new status EXPIRED: an ACTIVE grant may become EXPIRED only once its expiry has passed. EXPIRED is final.
- Grants approved before this migration keep expires_at NULL (no expiry) until they are granted again.
Everything WP-0031 enforced stays: proposal first, maker-checker, no self grants, one open grant, no deletes.

Revision ID: 0025
Revises: 0024
"""

from alembic import op

revision = "0025"
down_revision = "0024"
branch_labels = None
depends_on = None

TRANSITION = """
    CREATE OR REPLACE FUNCTION identity_projection.staff_grant_transition() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
        IF TG_OP = 'INSERT' THEN
            IF NEW.status = 'PROPOSED' AND NEW.expires_at IS NULL THEN RETURN NEW; END IF;
            RAISE EXCEPTION 'staff role grant must start as PROPOSED, without an expiry' USING ERRCODE = 'insufficient_privilege';
        END IF;
        IF TG_OP = 'UPDATE'
           AND (NEW.id, NEW.account_id, NEW.role, NEW.proposed_by_account, NEW.proposed_at, NEW.proposal_reason, NEW.valid_months)
               IS NOT DISTINCT FROM
               (OLD.id, OLD.account_id, OLD.role, OLD.proposed_by_account, OLD.proposed_at, OLD.proposal_reason, OLD.valid_months)
           AND (
                -- approval: an expiry after the decision and at most valid_months later; a rejection has none
                (OLD.status = 'PROPOSED' AND NEW.status = 'ACTIVE' AND NEW.revoked_by_account IS NULL
                 AND NEW.expires_at > NEW.decided_at
                 AND NEW.expires_at <= NEW.decided_at + make_interval(months => NEW.valid_months))
             OR (OLD.status = 'PROPOSED' AND NEW.status = 'REJECTED' AND NEW.revoked_by_account IS NULL
                 AND NEW.expires_at IS NULL)
                -- revocation and expiry never rewrite the approval
             OR (OLD.status = 'ACTIVE' AND NEW.status IN ('REVOKED', 'EXPIRED')
                 AND (NEW.decided_by_account, NEW.decided_at, NEW.decision_reason, NEW.expires_at) IS NOT DISTINCT FROM
                     (OLD.decided_by_account, OLD.decided_at, OLD.decision_reason, OLD.expires_at)
                 AND (NEW.status = 'REVOKED' OR (OLD.expires_at IS NOT NULL AND OLD.expires_at <= clock_timestamp()))))
        THEN
            RETURN NEW;
        END IF;
        RAISE EXCEPTION 'staff role grant: % from % is not allowed', TG_OP, OLD.status
            USING ERRCODE = 'insufficient_privilege';
    END $$"""

WP0031_TRANSITION = """
    CREATE OR REPLACE FUNCTION identity_projection.staff_grant_transition() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
        IF TG_OP = 'INSERT' THEN
            IF NEW.status = 'PROPOSED' THEN RETURN NEW; END IF;  -- every grant starts as a proposal
            RAISE EXCEPTION 'staff role grant must start as PROPOSED' USING ERRCODE = 'insufficient_privilege';
        END IF;
        IF TG_OP = 'UPDATE'
           AND (NEW.id, NEW.account_id, NEW.role, NEW.proposed_by_account, NEW.proposed_at, NEW.proposal_reason)
               IS NOT DISTINCT FROM
               (OLD.id, OLD.account_id, OLD.role, OLD.proposed_by_account, OLD.proposed_at, OLD.proposal_reason)
           AND ((OLD.status = 'PROPOSED' AND NEW.status IN ('ACTIVE', 'REJECTED') AND NEW.revoked_by_account IS NULL)
                OR (OLD.status = 'ACTIVE' AND NEW.status = 'REVOKED'
                    AND (NEW.decided_by_account, NEW.decided_at, NEW.decision_reason) IS NOT DISTINCT FROM
                        (OLD.decided_by_account, OLD.decided_at, OLD.decision_reason))) THEN
            RETURN NEW;
        END IF;
        RAISE EXCEPTION 'staff role grant: % from % is not allowed', TG_OP, OLD.status
            USING ERRCODE = 'insufficient_privilege';
    END $$"""


def upgrade() -> None:
    op.execute("""ALTER TABLE identity_projection.staff_role_grant
                  ADD COLUMN valid_months INTEGER NOT NULL DEFAULT 12 CHECK (valid_months BETWEEN 1 AND 12),
                  ADD COLUMN expires_at TIMESTAMPTZ""")
    op.execute("ALTER TABLE identity_projection.staff_role_grant DROP CONSTRAINT staff_role_grant_status_check")
    op.execute("""ALTER TABLE identity_projection.staff_role_grant ADD CONSTRAINT staff_role_grant_status_check
                  CHECK (status IN ('PROPOSED', 'ACTIVE', 'REJECTED', 'REVOKED', 'EXPIRED'))""")
    op.execute(TRANSITION)


def downgrade() -> None:
    # Dropping expiries would make expiring grants open-ended without anyone deciding it: stop instead.
    op.execute("""
        DO $$
        BEGIN
            IF EXISTS (SELECT 1 FROM identity_projection.staff_role_grant
                       WHERE status = 'EXPIRED' OR expires_at IS NOT NULL) THEN
                RAISE EXCEPTION 'staff role grants with an expiry exist; migration 0025 cannot be downgraded';
            END IF;
        END $$""")
    op.execute(WP0031_TRANSITION)
    op.execute("ALTER TABLE identity_projection.staff_role_grant DROP CONSTRAINT staff_role_grant_status_check")
    op.execute("""ALTER TABLE identity_projection.staff_role_grant ADD CONSTRAINT staff_role_grant_status_check
                  CHECK (status IN ('PROPOSED', 'ACTIVE', 'REJECTED', 'REVOKED'))""")
    op.execute("ALTER TABLE identity_projection.staff_role_grant DROP COLUMN expires_at, DROP COLUMN valid_months")
