"""Staff role management (WP-0031): platform admins grant and revoke the valuation officer role.

PropTech is the record for `valuation_officer` (ADR-0001 amendment 1). A grant is proposed by one
platform admin and approved or rejected by a different one; the person granted is never either of
them (also enforced by CHECKs). Any platform admin can revoke an active grant at once — removing
access never waits for a second person. Only `valuation_officer` is grantable here: platform
administrators are created in the identity provider only, so admins never create admins.

WP-0102: a grant expires at most 12 months after its approval (valid_months, default 12). A lapsed grant gives no
role and is shown as EXPIRED; proposing again marks it EXPIRED so the person can be re-approved. Grants approved
before WP-0102 have no expiry until they are granted again.

Admins name the person by their account reference (shown on the person's own account page); there
is no search of people (privacy, as for invitations).
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import Connection, text
from sqlalchemy.exc import IntegrityError

from proptech_api.identity.access import Caller, _require_admin, caller, transaction
from proptech_api.shared_kernel.schemas import Strict
from proptech_api.notifications.outbox import notify
from proptech_api.reference.db import get_connection

router = APIRouter(prefix="/api/v1/admin", tags=["admin-staff"])

StaffRole = Literal["valuation_officer"]
GrantStatus = Literal["PROPOSED", "ACTIVE", "REJECTED", "REVOKED", "EXPIRED"]


class StaffGrantIn(Strict):
    account_id: uuid.UUID
    role: StaffRole = "valuation_officer"
    reason: str = Field(min_length=3, max_length=1000)
    valid_months: int = Field(default=12, ge=1, le=12, description="How long the role lasts after approval (WP-0102)")


class StaffGrantDecisionIn(Strict):
    decision: Literal["APPROVE", "REJECT"]
    reason: str = Field(min_length=3, max_length=1000)


class StaffGrantRevokeIn(Strict):
    reason: str = Field(min_length=3, max_length=1000)


class StaffGrant(BaseModel):
    id: uuid.UUID
    account_id: uuid.UUID
    person_name_lo: str | None
    role: StaffRole
    status: GrantStatus
    proposed_by_name_lo: str | None
    proposed_by_me: bool
    proposed_at: datetime
    proposal_reason: str
    decided_by_name_lo: str | None
    decided_at: datetime | None
    decision_reason: str | None
    revoked_by_name_lo: str | None
    revoked_at: datetime | None
    revocation_reason: str | None
    valid_months: int
    expires_at: datetime | None


SELECT = """
    SELECT g.*, g.proposed_by_account = :me AS proposed_by_me,
           p.name_lo AS person_name_lo, pp.name_lo AS proposed_by_name_lo,
           dp.name_lo AS decided_by_name_lo, rp.name_lo AS revoked_by_name_lo
    FROM identity_projection.staff_role_grant g
    LEFT JOIN customer.person p  ON p.account_id  = g.account_id
    LEFT JOIN customer.person pp ON pp.account_id = g.proposed_by_account
    LEFT JOIN customer.person dp ON dp.account_id = g.decided_by_account
    LEFT JOIN customer.person rp ON rp.account_id = g.revoked_by_account
"""


def _out(row) -> StaffGrant:
    """A lapsed ACTIVE grant is reported as EXPIRED: it no longer gives the role (identity/staff.py)."""
    data = dict(row._mapping)
    if data["status"] == "ACTIVE" and data["expires_at"] and data["expires_at"] <= datetime.now(timezone.utc):
        data["status"] = "EXPIRED"
    return StaffGrant(**data)


def _grant(conn: Connection, c: Caller, grant_id: uuid.UUID) -> StaffGrant:
    row = conn.execute(text(SELECT + " WHERE g.id = :g"), {"g": grant_id, "me": c.account.id}).first()
    return _out(row)


def _locked(conn: Connection, grant_id: uuid.UUID):
    row = conn.execute(text("""SELECT id, account_id, status, proposed_by_account FROM identity_projection.staff_role_grant
                               WHERE id = :g FOR UPDATE"""), {"g": grant_id}).first()
    if row is None:
        raise HTTPException(status_code=404, detail="grant not found")
    return row


@router.get("/staff-roles", response_model=list[StaffGrant])
def list_grants(status: GrantStatus | None = None, c: Caller = Depends(caller),
                conn: Connection = Depends(get_connection)) -> list[StaffGrant]:
    _require_admin(c)
    lapsed = "(g.status = 'ACTIVE' AND g.expires_at <= now())"
    where = {None: " WHERE g.status IN ('PROPOSED', 'ACTIVE')",
             "ACTIVE": f" WHERE g.status = 'ACTIVE' AND NOT coalesce({lapsed}, false)",
             "EXPIRED": f" WHERE (g.status = 'EXPIRED' OR {lapsed})"}.get(status, " WHERE g.status = :s")
    rows = conn.execute(text(SELECT + where + " ORDER BY g.proposed_at DESC LIMIT 200"),
                        {"s": status, "me": c.account.id})
    return [_out(r) for r in rows]


@router.post("/staff-roles", response_model=StaffGrant, status_code=201)
def propose(body: StaffGrantIn, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> StaffGrant:
    _require_admin(c)
    if body.account_id == c.account.id:
        raise HTTPException(status_code=403, detail={"code": "SELF_GRANT", "detail": "you cannot propose a role for yourself"})
    with transaction(conn):
        target = conn.execute(text("""SELECT a.status, p.name_lo FROM identity_projection.account a
                                      LEFT JOIN customer.person p ON p.account_id = a.id WHERE a.id = :a"""),
                              {"a": body.account_id}).first()
        if target is None:
            raise HTTPException(status_code=404, detail="account not found")
        if target.status != "ACTIVE" or target.name_lo is None:
            # A staff role goes to a known, verified person: an active account with a profile.
            raise HTTPException(status_code=422, detail={"code": "ACCOUNT_NOT_READY",
                                                         "detail": "the account must be active and have a profile"})
        # WP-0102: a lapsed grant still counts as open until it is closed; close it so the person can be re-approved.
        for lapsed_id in conn.execute(text("""UPDATE identity_projection.staff_role_grant SET status = 'EXPIRED'
                                              WHERE account_id = :a AND role = :r AND status = 'ACTIVE'
                                                AND expires_at <= clock_timestamp() RETURNING id"""),
                                      {"a": body.account_id, "r": body.role}).scalars().all():
            c.audit(conn, "STAFF_ROLE_EXPIRED", "staff_role_grant", lapsed_id,
                    before={"status": "ACTIVE"}, after={"status": "EXPIRED"})
        try:
            with conn.begin_nested():
                grant_id = conn.execute(text("""
                    INSERT INTO identity_projection.staff_role_grant
                        (account_id, role, proposed_by_account, proposal_reason, valid_months)
                    VALUES (:a, :r, :me, :why, :months) RETURNING id
                """), {"a": body.account_id, "r": body.role, "me": c.account.id, "why": body.reason,
                       "months": body.valid_months}).scalar()
        except IntegrityError:
            raise HTTPException(status_code=409, detail={"code": "GRANT_OPEN",
                                                         "detail": "this person already has this role or a pending proposal"}) from None
        c.audit(conn, "STAFF_ROLE_PROPOSED", "staff_role_grant", grant_id,
                after={"account_id": str(body.account_id), "role": body.role, "valid_months": body.valid_months},
                reason=body.reason)
        # WP-0139: a different administrator must approve it, and the person themselves may not.
        for admin in conn.execute(text("""SELECT id FROM identity_projection.account
                WHERE platform_admin AND status = 'ACTIVE' AND id NOT IN (:me, :who)"""),
                {"me": c.account.id, "who": body.account_id}).scalars():
            notify(conn, admin, "STAFF_ROLE_PROPOSED", "RECEIVED", grant_id)
    return _grant(conn, c, grant_id)


@router.post("/staff-roles/{grant_id}/decision", response_model=StaffGrant)
def decide(grant_id: uuid.UUID, body: StaffGrantDecisionIn, c: Caller = Depends(caller),
           conn: Connection = Depends(get_connection)) -> StaffGrant:
    _require_admin(c)
    with transaction(conn):
        row = _locked(conn, grant_id)
        if c.account.id in (row.proposed_by_account, row.account_id):
            raise HTTPException(status_code=403, detail={"code": "MAKER_CHECKER",
                                                         "detail": "a different administrator must decide this proposal"})
        if row.status != "PROPOSED":
            raise HTTPException(status_code=409, detail={"code": "ALREADY_DECIDED", "detail": f"this grant is {row.status}"})
        status = "ACTIVE" if body.decision == "APPROVE" else "REJECTED"
        # WP-0102: an approval expires valid_months after this decision (one timestamp for both columns).
        expires_at = conn.execute(text("""
            WITH t AS (SELECT clock_timestamp() AS ts)
            UPDATE identity_projection.staff_role_grant g
            SET status = :s, decided_by_account = :me, decided_at = t.ts, decision_reason = :why,
                expires_at = CASE WHEN :s = 'ACTIVE' THEN t.ts + make_interval(months => g.valid_months) END
            FROM t WHERE g.id = :g RETURNING g.expires_at"""),
            {"s": status, "me": c.account.id, "why": body.reason, "g": grant_id}).scalar()
        c.audit(conn, "STAFF_ROLE_APPROVED" if status == "ACTIVE" else "STAFF_ROLE_REJECTED", "staff_role_grant",
                grant_id, before={"status": "PROPOSED"},
                after={"status": status, "expires_at": expires_at.isoformat() if expires_at else None}, reason=body.reason)
        if status == "ACTIVE":      # a rejected proposal is not notified: the person was never told of it (WP-0034)
            notify(conn, row.account_id, "STAFF_ROLE_DECIDED", "VERIFIED", grant_id)
    return _grant(conn, c, grant_id)


@router.post("/staff-roles/{grant_id}/revoke", response_model=StaffGrant)
def revoke(grant_id: uuid.UUID, body: StaffGrantRevokeIn, c: Caller = Depends(caller),
           conn: Connection = Depends(get_connection)) -> StaffGrant:
    _require_admin(c)
    with transaction(conn):
        row = _locked(conn, grant_id)
        if row.status != "ACTIVE":
            raise HTTPException(status_code=409, detail={"code": "NOT_ACTIVE", "detail": f"this grant is {row.status}"})
        conn.execute(text("""UPDATE identity_projection.staff_role_grant
                             SET status = 'REVOKED', revoked_by_account = :me, revoked_at = clock_timestamp(),
                                 revocation_reason = :why WHERE id = :g"""),
                     {"me": c.account.id, "why": body.reason, "g": grant_id})
        c.audit(conn, "STAFF_ROLE_REVOKED", "staff_role_grant", grant_id,
                before={"status": "ACTIVE"}, after={"status": "REVOKED"}, reason=body.reason)
        notify(conn, row.account_id, "STAFF_ROLE_DECIDED", "REVOKED", grant_id)
    return _grant(conn, c, grant_id)
