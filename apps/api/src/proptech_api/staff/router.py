"""Staff role management (WP-0031): platform admins grant and revoke the valuation officer role.

PropTech is the record for `valuation_officer` (ADR-0001 amendment 1). A grant is proposed by one
platform admin and approved or rejected by a different one; the person granted is never either of
them (also enforced by CHECKs). Any platform admin can revoke an active grant at once — removing
access never waits for a second person. Only `valuation_officer` is grantable here: platform
administrators are created in the identity provider only, so admins never create admins.

Admins name the person by their account reference (shown on the person's own account page); there
is no search of people (privacy, as for invitations).
"""

from __future__ import annotations

import uuid
from datetime import datetime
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
GrantStatus = Literal["PROPOSED", "ACTIVE", "REJECTED", "REVOKED"]


class StaffGrantIn(Strict):
    account_id: uuid.UUID
    role: StaffRole = "valuation_officer"
    reason: str = Field(min_length=3, max_length=1000)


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


def _grant(conn: Connection, c: Caller, grant_id: uuid.UUID) -> StaffGrant:
    row = conn.execute(text(SELECT + " WHERE g.id = :g"), {"g": grant_id, "me": c.account.id}).first()
    return StaffGrant(**row._mapping)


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
    where = " WHERE g.status = :s" if status else " WHERE g.status IN ('PROPOSED', 'ACTIVE')"
    rows = conn.execute(text(SELECT + where + " ORDER BY g.proposed_at DESC LIMIT 200"),
                        {"s": status, "me": c.account.id})
    return [StaffGrant(**r._mapping) for r in rows]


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
        try:
            with conn.begin_nested():
                grant_id = conn.execute(text("""
                    INSERT INTO identity_projection.staff_role_grant (account_id, role, proposed_by_account, proposal_reason)
                    VALUES (:a, :r, :me, :why) RETURNING id
                """), {"a": body.account_id, "r": body.role, "me": c.account.id, "why": body.reason}).scalar()
        except IntegrityError:
            raise HTTPException(status_code=409, detail={"code": "GRANT_OPEN",
                                                         "detail": "this person already has this role or a pending proposal"}) from None
        c.audit(conn, "STAFF_ROLE_PROPOSED", "staff_role_grant", grant_id,
                after={"account_id": str(body.account_id), "role": body.role}, reason=body.reason)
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
        conn.execute(text("""UPDATE identity_projection.staff_role_grant
                             SET status = :s, decided_by_account = :me, decided_at = clock_timestamp(), decision_reason = :why
                             WHERE id = :g"""), {"s": status, "me": c.account.id, "why": body.reason, "g": grant_id})
        c.audit(conn, "STAFF_ROLE_APPROVED" if status == "ACTIVE" else "STAFF_ROLE_REJECTED", "staff_role_grant",
                grant_id, before={"status": "PROPOSED"}, after={"status": status}, reason=body.reason)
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
