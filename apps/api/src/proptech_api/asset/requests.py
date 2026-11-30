"""Requests to be linked to an asset that is already registered (WP-0019; FR-AST-02 CLAIM path).

Someone whose deed number is already on PropTech — a co-owner, spouse, heir, lender —
asks to be linked to it. The request is a REQUESTED relationship:
- it grants no access to the asset or its documents (knowing a number reveals nothing);
- the requester sees only their own request (number, role, status) and attaches their own
  evidence to it;
- the owner does not see it until a reviewer verifies it (a pending request is personal data
  of the requester);
- only an evidence-linked admin decision makes it VERIFIED (ownership roles need a cited document).
"""

from __future__ import annotations

import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy import Connection, text
from sqlalchemy.exc import IntegrityError

from proptech_api.asset import schemas as a
from proptech_api.asset.domain import display_ltd
from proptech_api.asset.router import _ltd_or_422, _require_holder, my_parties
from proptech_api.identity.access import Caller, _require_consents, caller, transaction
from proptech_api.shared_kernel.schemas import Strict
from proptech_api.reference.db import get_connection

router = APIRouter(prefix="/api/v1", tags=["asset-requests"])

REQUESTS_PER_HOUR = 5
NO_SUCH_TITLE = {"code": "NO_SUCH_TITLE", "detail": "No deed with this number is registered on BizProp+; register the asset instead."}
# WP-0069 (gap G3): the deed is on an archived asset, which nobody may join (WP-0062) and which registration refuses
# as a duplicate; a reviewer has to sort it out, so the answer ends at support instead of sending the person back.
TITLE_ARCHIVED = {"code": "TITLE_ARCHIVED", "detail": "This deed is on an archived record on BizProp+; contact support "
                  "with your deed so a reviewer can help."}
ALREADY_LINKED = {"code": "ALREADY_LINKED", "detail": "you already have a request or a relationship for this deed"}


class ClaimRequestIn(Strict):
    ltd_number: str
    holder_party_id: uuid.UUID
    my_role: a.AssetRole


class ClaimRequest(BaseModel):
    id: uuid.UUID
    ltd_display: str
    party_name_lo: str
    role: str
    status: str
    created_at: datetime
    decided_at: datetime | None
    asset_id: uuid.UUID | None      # only once VERIFIED: before that the requester learns nothing about the asset


def _my_requests(conn: Connection, account_id: uuid.UUID, only: uuid.UUID | None = None) -> list[ClaimRequest]:
    parties = my_parties(conn, account_id)
    if not parties:
        return []
    rows = conn.execute(text("""
        SELECT r.id, t.ltd_number, COALESCE(pe.name_lo, o.legal_name_lo) AS party_name_lo, r.role, r.status,
               r.created_at, r.decided_at, r.asset_id
        FROM asset.party_relationship r
        JOIN asset.asset_parcel ap ON ap.asset_id = r.asset_id AND ap.relationship = 'PRIMARY' AND ap.effective_to IS NULL
        JOIN registry.land_title t ON t.parcel_id = ap.parcel_id AND t.record_status = 'CURRENT'
        LEFT JOIN customer.person pe ON pe.party_id = r.party_id
        LEFT JOIN customer.organization o ON o.party_id = r.party_id
        WHERE r.origin = 'CLAIM_EXISTING' AND r.party_id = ANY(:p) AND (CAST(:only AS uuid) IS NULL OR r.id = :only)
        ORDER BY r.created_at DESC
    """), {"p": parties, "only": only})
    return [ClaimRequest(id=r.id, ltd_display=display_ltd(r.ltd_number), party_name_lo=r.party_name_lo, role=r.role,
                         status=r.status, created_at=r.created_at, decided_at=r.decided_at,
                         asset_id=r.asset_id if r.status == "VERIFIED" else None) for r in rows]


@router.post("/asset-claims", response_model=ClaimRequest, status_code=201,
             responses={404: {"description": "NO_SUCH_TITLE"}, 409: {"description": "TITLE_ARCHIVED or ALREADY_LINKED"},
                        429: {"description": "Too many requests: link requests per account; try again later"}})
def request_link(body: ClaimRequestIn, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    if c.account.status != "ACTIVE":
        raise HTTPException(status_code=403, detail="verify your email or phone before requesting access to an asset")
    ltd = _ltd_or_422(body.ltd_number)
    with transaction(conn):
        _require_consents(conn, c)
        _require_holder(conn, c, body.holder_party_id)
        # Every attempt counts, matched or not: each answer says whether a deed number is on PropTech.
        recent = conn.execute(text("""SELECT count(*) FROM audit.audit_event WHERE actor_account_id = :a
                                      AND action = 'ASSET_LINK_REQUESTED' AND occurred_at > now() - interval '1 hour'"""),
                              {"a": c.account.id}).scalar()
        if recent >= REQUESTS_PER_HOUR:
            raise HTTPException(status_code=429, detail="too many requests; try again later")
        match = conn.execute(text("""
            SELECT ap.asset_id, x.status FROM registry.land_title t
            JOIN asset.asset_parcel ap ON ap.parcel_id = t.parcel_id AND ap.relationship = 'PRIMARY' AND ap.effective_to IS NULL
            JOIN asset.asset x ON x.id = ap.asset_id
            WHERE t.ltd_number = :l AND t.record_status = 'CURRENT' ORDER BY x.status = 'ACTIVE' DESC, x.created_at LIMIT 1
        """), {"l": ltd}).first()
        archived = match is not None and match.status != "ACTIVE"
        asset_id = match.asset_id if match and not archived else None
        c.audit(conn, "ASSET_LINK_REQUESTED", "asset", match.asset_id if match else None,
                after={"ltd_number": ltd, "party_id": str(body.holder_party_id), "role": body.my_role,
                       "matched": asset_id is not None, "archived": archived})
    if archived:
        raise HTTPException(status_code=409, detail=TITLE_ARCHIVED)
    if asset_id is None:
        raise HTTPException(status_code=404, detail=NO_SUCH_TITLE)
    with transaction(conn):
        # WP-0073: the asset may have been archived since the first transaction; hold it until the insert commits.
        if conn.execute(text("SELECT status FROM asset.asset WHERE id = :a FOR SHARE"), {"a": asset_id}).scalar() != "ACTIVE":
            raise HTTPException(status_code=409, detail=TITLE_ARCHIVED)
        live = conn.execute(text("""SELECT 1 FROM asset.party_relationship WHERE asset_id = :a AND party_id = :p
                                    AND status IN ('REQUESTED', 'CLAIMED', 'VERIFIED')"""),
                            {"a": asset_id, "p": body.holder_party_id}).first()
        if live:
            raise HTTPException(status_code=409, detail=ALREADY_LINKED)
        try:
            rel = conn.execute(text("""
                INSERT INTO asset.party_relationship (asset_id, party_id, role, status, origin, created_by_account)
                VALUES (:a, :p, :r, 'REQUESTED', 'CLAIM_EXISTING', :acct) RETURNING id
            """), {"a": asset_id, "p": body.holder_party_id, "r": body.my_role, "acct": c.account.id}).scalar()
        except IntegrityError as exc:
            # WP-0074: another account of this party inserted after our check; the index answers for both.
            if exc.orig.diag.constraint_name != "asset_relationship_live_once":
                raise
            raise HTTPException(status_code=409, detail=ALREADY_LINKED) from exc
        c.audit(conn, "ASSET_RELATIONSHIP_REQUESTED", "asset_relationship", rel,
                after={"asset_id": str(asset_id), "party_id": str(body.holder_party_id), "role": body.my_role,
                       "status": "REQUESTED"})
    return _my_requests(conn, c.account.id, rel)[0]


@router.get("/asset-claims", response_model=list[ClaimRequest])
def list_my_requests(c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    return _my_requests(conn, c.account.id)


@router.post("/asset-claims/{request_id}/withdraw", status_code=204)
def withdraw_request(request_id: uuid.UUID, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    with transaction(conn):
        ended = conn.execute(text("""
            UPDATE asset.party_relationship SET status = 'ENDED', effective_to = current_date
            WHERE id = :r AND status = 'REQUESTED' AND origin = 'CLAIM_EXISTING' AND party_id = ANY(:p) RETURNING id
        """), {"r": request_id, "p": my_parties(conn, c.account.id)}).scalar()
        if ended is None:
            raise HTTPException(status_code=404, detail="no open request with this id")
        c.audit(conn, "ASSET_RELATIONSHIP_WITHDRAWN", "asset_relationship", request_id, after={"status": "ENDED"})
    return Response(status_code=204)
