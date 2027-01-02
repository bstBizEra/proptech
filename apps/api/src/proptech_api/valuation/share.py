"""Read-only share links for one issued valuation (WP-0130, experience map fix F).

The owner of a valuation creates a link for a lender: it expires (1 to 30 days), can be revoked, and counts its
views, each also an audit event (threat model §12 U-4, U-5). The token is 256 random bits; only its SHA-256 is
stored, and the lookup answers wrong, expired and revoked tokens alike, under a per-source hourly budget (U-1).
The token travels in a POST body, never in a URL path, so request logs do not hold it; the web page keeps it in
the URL fragment, which browsers send to no server. What the lender sees is built here from an allowlist (U-2):
the figure, range, confidence, area, zone, answers, limitations, the binding notice, and whether the owner recorded a
loan on the property (WP-0162; not which lender); never the owner's name, the deed, the asset code or the location point. No documents are shared (U-6) and there is no PDF yet (U-3).
"""

from __future__ import annotations

import hashlib
import secrets
import threading
import time
import uuid
from collections import defaultdict, deque
from datetime import datetime
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import Connection, text

from proptech_api.asset.router import my_parties, related_asset_ids
from proptech_api.identity.access import Caller, caller, transaction
from proptech_api.identity.accounts import write_audit
from proptech_api.reference.db import get_connection
from proptech_api.shared_kernel.client import client_source
from proptech_api.shared_kernel.schemas import Strict
from proptech_api.valuation import router as val

router = APIRouter(prefix="/api/v1", tags=["valuation-share"])

ACTIVE_PER_EVALUATION = 10     # live links per valuation; revoke one to make another
LOOKUPS_PER_HOUR = 60          # per network source; a lender opens a link a few times
# shortcut: in-process budget like the contact form; move to the shared store with FU-9.
_recent: dict[str, deque[float]] = defaultdict(deque)
_lock = threading.Lock()
NOT_FOUND = {404: {"description": "Valuation not found, or not visible to the caller (same answer)"}}


class ShareIn(Strict):
    days: int = Field(default=7, ge=1, le=30, description="Days until the link stops working")
    label: str | None = Field(default=None, max_length=80, description="Who the link is for; shown only to the owner")


class Share(BaseModel):
    id: uuid.UUID
    label: str | None
    created_at: datetime
    expires_at: datetime
    revoked_at: datetime | None
    view_count: int
    last_viewed_at: datetime | None
    active: bool


class ShareCreated(Share):
    token: str = Field(description="Shown once; only its hash is kept")


class SharedLookup(Strict):
    token: str = Field(min_length=20, max_length=100)


class SharedValuation(BaseModel):
    """The allowlisted view a link holder gets (threat model U-2)."""
    evaluation_no: str
    evaluation_type: str
    asset_type: str
    currency: str
    indicative_value: Decimal | None
    range_low_value: Decimal | None
    range_high_value: Decimal | None
    confidence: str | None
    issued_at: datetime
    superseded: bool
    eligible_area_sqm: Decimal
    zone_name_lo: str | None
    zone_level: str | None
    criteria: dict[str, str]
    adjustments: list[val.AppliedAdjustment]
    limitations: list[str]
    reproducible: bool
    disclaimer: dict[str, str]
    pledged: bool = Field(description="The owner says, as of now, that this property already secures a loan; not checked")
    expires_at: datetime


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _share(r) -> Share:
    return Share(id=r.id, label=r.label, created_at=r.created_at, expires_at=r.expires_at, revoked_at=r.revoked_at,
                 view_count=r.view_count, last_viewed_at=r.last_viewed_at, active=r.active)


SHARE_COLUMNS = "s.*, (s.revoked_at IS NULL AND s.expires_at > now()) AS active"


def _owned(conn: Connection, c: Caller, evaluation_id: uuid.UUID) -> None:
    if not val._visible(conn, c, evaluation_id):
        raise HTTPException(status_code=404, detail="valuation not found")


@router.post("/valuations/{evaluation_id}/shares", response_model=ShareCreated, status_code=201, responses={
    **NOT_FOUND, 409: {"description": "NOT_SHAREABLE: only a current issued valuation; SHARE_LIMIT: too many live links"}})
def create_share(evaluation_id: uuid.UUID, body: ShareIn, response: Response, c: Caller = Depends(caller),
                 conn: Connection = Depends(get_connection)):
    response.headers["Cache-Control"] = "no-store"
    with transaction(conn):
        _owned(conn, c, evaluation_id)
        e = conn.execute(text("""
            SELECT outcome, EXISTS (SELECT 1 FROM valuation.evaluation n WHERE n.supersedes_id = e.id) AS superseded
            FROM valuation.evaluation e WHERE e.id = :e"""), {"e": evaluation_id}).one()
        if e.outcome != "ISSUED" or e.superseded:
            raise HTTPException(status_code=409, detail={"code": "NOT_SHAREABLE",
                                                         "detail": "only a current issued valuation can be shared"})
        conn.execute(text("SELECT pg_advisory_xact_lock(hashtext(:e))"), {"e": str(evaluation_id)})   # one count at a time
        live = conn.execute(text("""SELECT count(*) FROM valuation.share
            WHERE evaluation_id = :e AND revoked_at IS NULL AND expires_at > now()"""), {"e": evaluation_id}).scalar()
        if live >= ACTIVE_PER_EVALUATION:
            raise HTTPException(status_code=409, detail={"code": "SHARE_LIMIT",
                                                         "detail": "too many live links; revoke one first"})
        token = secrets.token_urlsafe(32)                          # 256 bits (U-1)
        label = (body.label or "").strip() or None
        r = conn.execute(text(f"""
            WITH s AS (INSERT INTO valuation.share (evaluation_id, token_sha256, label, created_by_account, expires_at)
                       VALUES (:e, :h, :l, :a, now() + make_interval(days => :d)) RETURNING *)
            SELECT {SHARE_COLUMNS} FROM s"""),
            {"e": evaluation_id, "h": _hash(token), "l": label, "a": c.account.id, "d": body.days}).one()
        c.audit(conn, "VALUATION_SHARE_CREATED", "valuation_share", r.id,
                after={"evaluation_id": str(evaluation_id), "label": label, "expires_at": r.expires_at.isoformat()})
    return ShareCreated(**_share(r).model_dump(), token=token)


@router.get("/valuations/{evaluation_id}/shares", response_model=list[Share], responses=NOT_FOUND)
def list_shares(evaluation_id: uuid.UUID, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    _owned(conn, c, evaluation_id)
    rows = conn.execute(text(f"SELECT {SHARE_COLUMNS} FROM valuation.share s WHERE s.evaluation_id = :e "
                             "ORDER BY s.created_at DESC"), {"e": evaluation_id}).all()
    return [_share(r) for r in rows]


@router.post("/valuations/{evaluation_id}/shares/{share_id}/revoke", response_model=Share,
             responses={404: {"description": "Valuation or link not found, or not visible to the caller (same answer)"}})
def revoke_share(evaluation_id: uuid.UUID, share_id: uuid.UUID, c: Caller = Depends(caller),
                 conn: Connection = Depends(get_connection)):
    with transaction(conn):
        _owned(conn, c, evaluation_id)
        r = conn.execute(text(f"""
            WITH s AS (UPDATE valuation.share SET revoked_at = now(), revoked_by_account = :a
                       WHERE id = :s AND evaluation_id = :e AND revoked_at IS NULL RETURNING *)
            SELECT {SHARE_COLUMNS} FROM s"""), {"s": share_id, "e": evaluation_id, "a": c.account.id}).first()
        if r is None:                                             # unknown, or already revoked: nothing changes
            r = conn.execute(text(f"SELECT {SHARE_COLUMNS} FROM valuation.share s WHERE s.id = :s AND s.evaluation_id = :e"),
                             {"s": share_id, "e": evaluation_id}).first()
            if r is None:
                raise HTTPException(status_code=404, detail="share not found")
            return _share(r)
        c.audit(conn, "VALUATION_SHARE_REVOKED", "valuation_share", r.id, after={"evaluation_id": str(evaluation_id)})
    return _share(r)


def _creator_still_sees(conn: Connection, s) -> bool:
    """A link dies with its creator's access: an account suspended or closed, or no longer related to the asset."""
    active = conn.execute(text("SELECT status = 'ACTIVE' FROM identity_projection.account WHERE id = :a"),
                          {"a": s.created_by_account}).scalar()
    e = conn.execute(text("SELECT asset_id, requesting_party_id FROM valuation.evaluation WHERE id = :e"),
                     {"e": s.evaluation_id}).one()
    return bool(active) and e.requesting_party_id in my_parties(conn, s.created_by_account)         and e.asset_id in related_asset_ids(conn, s.created_by_account)


def _allow(source: str) -> bool:
    now = time.monotonic()
    with _lock:
        q = _recent[source]
        while q and now - q[0] > 3600:
            q.popleft()
        if not q:                                  # drop idle sources so many addresses cannot grow memory
            _recent.pop(source, None)
            q = _recent[source]
        if len(q) >= LOOKUPS_PER_HOUR:
            return False
        q.append(now)
        return True


@router.post("/shared-valuation", response_model=SharedValuation, responses={
    404: {"description": "Wrong, expired or revoked link (same answer)"}, 429: {"description": "TOO_MANY: try again later"}})
def open_shared_valuation(body: SharedLookup, request: Request, response: Response,
                          conn: Connection = Depends(get_connection)):
    """No sign-in: the link holder (a lender) reads one valuation. Every view re-checks the link (U-4)."""
    response.headers["Cache-Control"] = "no-store"
    if not _allow(client_source(request)):
        raise HTTPException(status_code=429, detail={"code": "TOO_MANY", "detail": "too many requests; try again later"})
    with transaction(conn):
        s = conn.execute(text("""
            UPDATE valuation.share SET view_count = view_count + 1, last_viewed_at = now()
            WHERE token_sha256 = :h AND revoked_at IS NULL AND expires_at > now()
            RETURNING id, evaluation_id, expires_at, created_by_account"""), {"h": _hash(body.token)}).first()
        if s is None or not _creator_still_sees(conn, s):
            raise HTTPException(status_code=404, detail="link not found")     # rolls back the count
        write_audit(conn, principal=None, account_id=None, action="VALUATION_SHARE_VIEWED",
                    resource_type="valuation_share", resource_id=str(s.id))
        v = val._load(conn, s.evaluation_id)
        asset = conn.execute(text("""SELECT asset_type, EXISTS (SELECT 1 FROM asset.pledge g WHERE g.asset_id = x.id) AS pledged
                                     FROM asset.asset x WHERE id = :a"""), {"a": v.asset_id}).one()
    return SharedValuation(
        evaluation_no=v.evaluation_no, evaluation_type=v.evaluation_type, asset_type=asset.asset_type, currency=v.currency,
        indicative_value=v.indicative_value, range_low_value=v.range_low_value, range_high_value=v.range_high_value,
        confidence=v.confidence, issued_at=v.created_at, superseded=v.superseded, eligible_area_sqm=v.eligible_area_sqm,
        zone_name_lo=v.market.zone_name_lo if v.market else None, zone_level=v.market.zone_level if v.market else None,
        criteria=v.criteria, adjustments=v.adjustments, limitations=v.limitations, reproducible=v.reproducible,
        disclaimer=v.disclaimer, pledged=asset.pledged, expires_at=s.expires_at)
