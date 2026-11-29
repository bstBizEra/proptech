"""Staff role grants: PropTech is the record for the valuation officer role (WP-0031, ADR-0001 amendment 1).

`identity_projection.staff_role_grant` holds one row per grant of a staff role to an account. The
identity provider's claim for the same role is no longer honoured, so every valuation officer is
traceable to two named platform administrators and a reason.

- Every grant starts PROPOSED (trigger), by one platform admin, then ACTIVE or REJECTED by a different one (maker-checker);
  ACTIVE can be REVOKED by any platform admin, at once. Nothing else changes, nothing is deleted.
- Three different people: the proposer, the decider and the person granted (CHECKs), so nobody
  grants themselves a role or approves their own proposal.
- At most one open (PROPOSED or ACTIVE) grant per account and role.
- Only `valuation_officer` can be granted here. `platform_admin` stays with the identity provider:
  administrators never create administrators (no self-expanding authority).

Revision ID: 0013
Revises: 0012
"""

from alembic import op

revision = "0013"
down_revision = "0012"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE identity_projection.staff_role_grant (
            id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            account_id          UUID NOT NULL REFERENCES identity_projection.account (id),
            role                TEXT NOT NULL CHECK (role IN ('valuation_officer')),
            status              TEXT NOT NULL DEFAULT 'PROPOSED' CHECK (status IN ('PROPOSED', 'ACTIVE', 'REJECTED', 'REVOKED')),
            proposed_by_account UUID NOT NULL REFERENCES identity_projection.account (id),
            proposed_at         TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
            proposal_reason     TEXT NOT NULL CHECK (length(btrim(proposal_reason)) >= 3),
            decided_by_account  UUID REFERENCES identity_projection.account (id),
            decided_at          TIMESTAMPTZ,
            decision_reason     TEXT CHECK (length(btrim(decision_reason)) >= 3),
            revoked_by_account  UUID REFERENCES identity_projection.account (id),
            revoked_at          TIMESTAMPTZ,
            revocation_reason   TEXT CHECK (length(btrim(revocation_reason)) >= 3),
            CONSTRAINT staff_grant_not_self_proposed CHECK (proposed_by_account <> account_id),
            CONSTRAINT staff_grant_maker_checker CHECK (decided_by_account IS NULL
                OR (decided_by_account <> proposed_by_account AND decided_by_account <> account_id)),
            CONSTRAINT staff_grant_decided CHECK ((status = 'PROPOSED') =
                (decided_by_account IS NULL AND decided_at IS NULL AND decision_reason IS NULL)),
            CONSTRAINT staff_grant_revoked CHECK ((status = 'REVOKED') =
                (revoked_by_account IS NOT NULL AND revoked_at IS NOT NULL AND revocation_reason IS NOT NULL))
        )""")
    op.execute("""CREATE UNIQUE INDEX staff_grant_one_open ON identity_projection.staff_role_grant (account_id, role)
                  WHERE status IN ('PROPOSED', 'ACTIVE')""")
    op.execute("""CREATE INDEX staff_grant_active ON identity_projection.staff_role_grant (account_id)
                  WHERE status = 'ACTIVE'""")
    op.execute("""
        CREATE FUNCTION identity_projection.staff_grant_transition() RETURNS trigger LANGUAGE plpgsql AS $$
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
        END $$""")
    op.execute("""CREATE TRIGGER staff_grant_transition BEFORE INSERT OR UPDATE OR DELETE ON identity_projection.staff_role_grant
                  FOR EACH ROW EXECUTE FUNCTION identity_projection.staff_grant_transition()""")
    op.execute("""
        CREATE FUNCTION identity_projection.staff_grant_no_truncate() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            RAISE EXCEPTION 'staff role grants are a permanent record (TRUNCATE rejected)'
                USING ERRCODE = 'insufficient_privilege';
        END $$""")
    op.execute("""CREATE TRIGGER staff_grant_no_truncate BEFORE TRUNCATE ON identity_projection.staff_role_grant
                  FOR EACH STATEMENT EXECUTE FUNCTION identity_projection.staff_grant_no_truncate()""")


def downgrade() -> None:
    op.execute("DROP TABLE identity_projection.staff_role_grant")
    op.execute("DROP FUNCTION identity_projection.staff_grant_transition()")
    op.execute("DROP FUNCTION identity_projection.staff_grant_no_truncate()")
