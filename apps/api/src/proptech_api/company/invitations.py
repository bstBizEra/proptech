"""Representative invitations (WP-0014; FR-PRO-02 / S-E2-05).

A privacy-safe way to add representatives: no person search or directory. A VERIFIED
representative creates an invitation; the one-time code is shown once and handed over
out of band; the person who redeems it gets a CLAIMED mandate that an admin still
verifies (FR-PRO-03). Codes are stored only as SHA-256.

Abuse controls: only VERIFIED representatives invite (a mere claimant cannot populate an
organization); the inviter must still be VERIFIED when the code is redeemed; codes are
single-use and expire; at most MAX_PENDING open invitations per organization; failed
redemptions are audited and throttled; an invalid, used, revoked or expired code gets
the same answer (no oracle).
"""

from __future__ import annotations

import hashlib
import secrets
import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.responses import JSONResponse
from pydantic import Field
from sqlalchemy import Connection, text

from proptech_api.company import schemas as s
from proptech_api.company.router import _require_member
from proptech_api.identity.access import Caller, _person_party_id, _require_consents, caller, transaction
from proptech_api.reference.db import get_connection
from proptech_api.shared_kernel.codes import ALPHABET

router = APIRouter(prefix="/api/v1", tags=["invitations"])

CODE_LENGTH = 12  # 60 bits
MAX_PENDING = 10
FAILED_ACCEPT_LIMIT = 5
FAILED_ACCEPT_WINDOW = "15 minutes"
INVALID = {"code": "INVALID_INVITATION", "detail": "This code is not valid. It may be mistyped, used, revoked or expired."}


def new_code() -> str:
    raw = "".join(secrets.choice(ALPHABET) for _ in range(CODE_LENGTH))
    return "-".join(raw[i:i + 4] for i in range(0, CODE_LENGTH, 4))


def normalize(code: str) -> str:
    """Forgiving input: case, separators and the usual look-alikes (O→0, I/L→1)."""
    cleaned = "".join(ch for ch in code.upper() if ch.isalnum())
    return cleaned.translate(str.maketrans({"O": "0", "I": "1", "L": "1"}))


def digest(code: str) -> str:
    return hashlib.sha256(normalize(code).encode("ascii")).hexdigest()


class InvitationIn(s.Strict):
    role: Literal["DIRECTOR", "AUTHORIZED_SIGNATORY", "DELEGATE"]
    expires_in_hours: int = Field(default=72, ge=1, le=336)


class InvitationCreated(s.BaseModel):
    id: uuid.UUID
    code: str  # shown once; only its hash is stored
    role: str
    expires_at: datetime


class Invitation(s.BaseModel):
    id: uuid.UUID
    role: str
    status: str
    code_hint: str
    expires_at: datetime
    created_at: datetime
    invited_by_name_lo: str
    expired: bool


class AcceptIn(s.Strict):
    code: str = Field(min_length=8, max_length=40)


def _require_verified_member(conn: Connection, c: Caller, org_id: uuid.UUID) -> s.Mandate:
    _, mandate = _require_member(conn, c, org_id)
    if mandate.status != "VERIFIED":
        raise HTTPException(status_code=403, detail={"code": "INVITE_NEEDS_VERIFIED_REP",
                            "detail": "only a verified representative can manage invitations"})
    return mandate


@router.post("/organizations/{org_id}/invitations", response_model=InvitationCreated, status_code=201,
             responses={429: {"description": "Too many requests: open invitations per organization; try again later"}})
def create_invitation(org_id: uuid.UUID, body: InvitationIn, c: Caller = Depends(caller),
                      conn: Connection = Depends(get_connection)) -> InvitationCreated:
    with transaction(conn):
        mandate = _require_verified_member(conn, c, org_id)
        pending = conn.execute(text("""
            SELECT count(*) FROM customer.representative_invitation
            WHERE organization_party_id = :o AND status = 'PENDING' AND expires_at > now()
        """), {"o": org_id}).scalar()
        if pending >= MAX_PENDING:
            raise HTTPException(status_code=429, detail=f"at most {MAX_PENDING} open invitations per organization")
        code = new_code()
        row = conn.execute(text("""
            INSERT INTO customer.representative_invitation
                (organization_party_id, invited_by_mandate_id, role, code_sha256, code_hint, expires_at)
            VALUES (:o, :m, :role, :h, :hint, now() + make_interval(hours => :hrs))
            RETURNING id, expires_at
        """), {"o": org_id, "m": mandate.id, "role": body.role, "h": digest(code),
               "hint": normalize(code)[-4:], "hrs": body.expires_in_hours}).one()
        c.audit(conn, "INVITATION_CREATED", "organization", org_id,
                after={"invitation_id": str(row.id), "role": body.role, "expires_at": row.expires_at.isoformat()})
    return InvitationCreated(id=row.id, code=code, role=body.role, expires_at=row.expires_at)


@router.get("/organizations/{org_id}/invitations", response_model=list[Invitation])
def list_invitations(org_id: uuid.UUID, c: Caller = Depends(caller),
                     conn: Connection = Depends(get_connection)) -> list[Invitation]:
    _require_member(conn, c, org_id)
    rows = conn.execute(text("""
        SELECT i.id, i.role, i.status, i.code_hint, i.expires_at, i.created_at,
               p.name_lo AS invited_by_name_lo, i.expires_at <= now() AS expired
        FROM customer.representative_invitation i
        JOIN customer.representative_mandate m ON m.id = i.invited_by_mandate_id
        JOIN customer.person p ON p.party_id = m.person_party_id
        WHERE i.organization_party_id = :o ORDER BY i.created_at DESC LIMIT 50
    """), {"o": org_id})
    return [Invitation(**r._mapping) for r in rows]


@router.post("/organizations/{org_id}/invitations/{invitation_id}/revoke", status_code=204)
def revoke_invitation(org_id: uuid.UUID, invitation_id: uuid.UUID, c: Caller = Depends(caller),
                      conn: Connection = Depends(get_connection)) -> Response:
    with transaction(conn):
        _require_verified_member(conn, c, org_id)
        revoked = conn.execute(text("""
            UPDATE customer.representative_invitation SET status = 'REVOKED', closed_at = now()
            WHERE id = :i AND organization_party_id = :o AND status = 'PENDING' RETURNING id
        """), {"i": invitation_id, "o": org_id}).scalar()
        if revoked is None:
            raise HTTPException(status_code=404, detail="no open invitation with this id")
        c.audit(conn, "INVITATION_REVOKED", "organization", org_id, after={"invitation_id": str(invitation_id)})
    return Response(status_code=204)


@router.post("/invitations/accept", response_model=s.OrganizationSummary,
             responses={404: {"description": "INVALID_INVITATION: mistyped, used, revoked or expired (one answer for all)"},
                        429: {"description": "Too many requests: invalid invitation codes; try again later"}})
def accept_invitation(body: AcceptIn, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    failed = False
    with transaction(conn):
        recent_failures = conn.execute(text(f"""
            SELECT count(*) FROM audit.audit_event
            WHERE actor_account_id = :a AND action = 'INVITATION_ACCEPT_FAILED'
              AND occurred_at > now() - interval '{FAILED_ACCEPT_WINDOW}'
        """), {"a": c.account.id}).scalar()
        if recent_failures >= FAILED_ACCEPT_LIMIT:
            raise HTTPException(status_code=429, detail="too many invalid codes; try again later")
        _require_consents(conn, c)
        if c.account.status != "ACTIVE":
            raise HTTPException(status_code=403, detail="verify your email or phone before accepting an invitation")
        person = _person_party_id(conn, c.account.id)
        if person is None:
            raise HTTPException(status_code=409, detail="create your personal profile first")

        inv = conn.execute(text("""
            SELECT i.id, i.organization_party_id, i.invited_by_mandate_id, i.role
            FROM customer.representative_invitation i
            JOIN customer.representative_mandate inviter ON inviter.id = i.invited_by_mandate_id
            JOIN customer.party org ON org.id = i.organization_party_id
            WHERE i.code_sha256 = :h AND i.status = 'PENDING' AND i.expires_at > now()
              AND inviter.status = 'VERIFIED' AND org.status = 'ACTIVE'
            FOR UPDATE OF i
        """), {"h": digest(body.code)}).first()
        if inv is None:
            # Same answer for wrong, used, revoked, expired or orphaned codes (no oracle).
            c.audit(conn, "INVITATION_ACCEPT_FAILED", "invitation", None)
            failed = True
        else:
            already = conn.execute(text("""
                SELECT 1 FROM customer.representative_mandate
                WHERE organization_party_id = :o AND person_party_id = :p AND status IN ('CLAIMED', 'VERIFIED')
            """), {"o": inv.organization_party_id, "p": person}).first()
            if already:
                raise HTTPException(status_code=409, detail="you already represent this organization")
            mandate_id = conn.execute(text("""
                INSERT INTO customer.representative_mandate
                    (organization_party_id, person_party_id, role, invited_by_mandate_id)
                VALUES (:o, :p, :role, :by) RETURNING id
            """), {"o": inv.organization_party_id, "p": person, "role": inv.role,
                   "by": inv.invited_by_mandate_id}).scalar()
            conn.execute(text("""
                UPDATE customer.representative_invitation
                SET status = 'ACCEPTED', accepted_mandate_id = :m, closed_at = now() WHERE id = :i
            """), {"m": mandate_id, "i": inv.id})
            c.audit(conn, "INVITATION_ACCEPTED", "organization", inv.organization_party_id,
                    after={"invitation_id": str(inv.id), "mandate_id": str(mandate_id), "role": inv.role})
            c.audit(conn, "MANDATE_CLAIMED", "mandate", mandate_id,
                    after={"organization_id": str(inv.organization_party_id), "role": inv.role,
                           "status": "CLAIMED", "invited_by_mandate_id": str(inv.invited_by_mandate_id)})
    if failed:
        return JSONResponse(status_code=404, content=INVALID)  # failure audit committed above
    row = conn.execute(text("""
        SELECT o.party_id AS id, o.legal_name_lo, o.legal_name_en, o.enterprise_form, pa.verification_level
        FROM customer.organization o JOIN customer.party pa ON pa.id = o.party_id WHERE o.party_id = :o
    """), {"o": inv.organization_party_id}).one()
    return s.OrganizationSummary(**row._mapping, my_mandate=s.Mandate(id=mandate_id, role=inv.role, status="CLAIMED"))
