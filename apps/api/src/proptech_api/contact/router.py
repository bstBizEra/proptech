"""Public contact channel (WP-0056): the Contact us page sends an enquiry; platform admins read it.

No sign-in is needed to send (institutions and developers write before they have an account), so the
endpoint defends itself: strict fields and lengths, required consent, a hidden honeypot field, a
per-source hourly budget kept in memory (WP-0058: one client cannot use up the channel, and no address is
stored), a site-wide hourly backstop and a per-sender daily budget, the last two counted in the database
so they hold across workers and restarts. The data minimisation and 12-month retention are set out in
migration 0017; expired messages are deleted by `python -m proptech_api.contact.purge` (run daily), and
also whenever a message is sent or the inbox is read.
"""

from __future__ import annotations

import ipaddress
import os
import threading
import time
import uuid
from collections import defaultdict, deque
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import Connection, text

from proptech_api.identity.access import Caller, _require_admin, caller, transaction
from proptech_api.shared_kernel.schemas import Strict
from proptech_api.identity.accounts import write_audit
from proptech_api.contact.purge import purge_expired
from proptech_api.notifications.outbox import notify
from proptech_api.reference.db import get_connection

router = APIRouter(tags=["contact"])

Topic = Literal["owner", "company", "valuer", "bank", "developer", "other"]
CONSENT_VERSION = "CONTACT-2026-11"     # the consent text shown on the Contact page; bump when it changes
SOURCE_PER_HOUR = 5                    # one network source (WP-0058): one client cannot use up the channel
SITE_PER_HOUR = 300                    # backstop for all sources together, well above normal traffic
SENDER_PER_DAY = 3                     # one email or phone
_recent: dict[str, deque[float]] = defaultdict(deque)   # in memory only: no address is ever stored
_lock = threading.Lock()


def _is_trusted(hop: str, proxies: list[str]) -> bool:
    for entry in proxies:
        if hop == entry:
            return True
        try:
            if ipaddress.ip_address(hop) in ipaddress.ip_network(entry, strict=False):
                return True
        except ValueError:
            continue
    return False


def _source(request: Request) -> str:
    """The client's address (WP-0113 PT-01): the socket peer, unless the peer is a trusted proxy.

    X-Forwarded-For is read right to left only through proxies listed in TRUSTED_PROXIES (comma-separated
    addresses or CIDRs); the first hop that is not a trusted proxy is the client. With none configured the
    header is ignored, so a client cannot rotate its own header to dodge the per-source limit.
    """
    peer = request.client.host if request.client else "unknown"
    proxies = [p.strip() for p in os.environ.get("TRUSTED_PROXIES", "").split(",") if p.strip()]
    forwarded = request.headers.get("x-forwarded-for", "")
    hops = [h.strip() for h in forwarded.split(",") if h.strip()] + [peer]
    for hop in reversed(hops):
        if not _is_trusted(hop, proxies):
            return hop
    return hops[0]                          # every hop is a trusted proxy: the leftmost is the best we know


def _allow_source(source: str) -> bool:
    now = time.monotonic()
    with _lock:
        q = _recent[source]
        while q and now - q[0] > 3600:
            q.popleft()
        if len(q) >= SOURCE_PER_HOUR:
            return False
        q.append(now)
        return True


class EnquiryIn(Strict):
    name: str = Field(min_length=1, max_length=120)
    reach: str = Field(min_length=3, max_length=160, description="Email or phone to reply to")
    organisation: str | None = Field(default=None, max_length=160)
    topic: Topic
    message: str = Field(min_length=10, max_length=3000)
    lang: Literal["lo", "en"] = "lo"
    consent: Literal[True] = Field(description="The sender agrees to the stated purpose and retention")
    consent_version: Literal["CONTACT-2026-11"] = CONSENT_VERSION
    website: str = Field(default="", max_length=200, description="Leave empty (spam trap)")


class EnquiryReceived(BaseModel):
    received: Literal[True] = True


class Enquiry(BaseModel):
    id: uuid.UUID
    name: str
    reach: str
    organisation: str | None
    topic: Topic
    message: str
    lang: Literal["lo", "en"]
    received_at: datetime
    expires_at: datetime
    handled_at: datetime | None


@router.post("/api/v1/contact", response_model=EnquiryReceived, status_code=202,
             responses={429: {"description": "TOO_MANY: too many messages; try again later"}})
def send_enquiry(body: EnquiryIn, request: Request, conn: Connection = Depends(get_connection)) -> EnquiryReceived:
    if body.website:
        return EnquiryReceived()    # a bot filled the hidden field: accept quietly, keep nothing
    name, reach, message = body.name.strip(), body.reach.strip(), body.message.strip()
    if not name or len(reach) < 3 or len(message) < 10:
        raise HTTPException(status_code=422, detail={"code": "FIELDS_REQUIRED", "detail": "name, reach and message are required"})
    if not _allow_source(_source(request)):
        raise HTTPException(status_code=429, detail={"code": "TOO_MANY", "detail": "too many messages; try again later"})
    with transaction(conn):
        purge_expired(conn)                                       # also run daily by the purge job (WP-0058)
        # Serialise the budget check so two concurrent sends cannot both pass it.
        conn.execute(text("SELECT pg_advisory_xact_lock(hashtext('contact.enquiry'))"))
        site = conn.execute(text("SELECT count(*) FROM contact.enquiry WHERE received_at > now() - INTERVAL '1 hour'")).scalar()
        sender = conn.execute(text("""SELECT count(*) FROM contact.enquiry
                                      WHERE lower(reach) = lower(:r) AND received_at > now() - INTERVAL '1 day'"""),
                              {"r": reach}).scalar()
        if site >= SITE_PER_HOUR or sender >= SENDER_PER_DAY:
            raise HTTPException(status_code=429, detail={"code": "TOO_MANY", "detail": "too many messages; try again later"})
        enquiry_id = conn.execute(text("""
            INSERT INTO contact.enquiry (name, reach, organisation, topic, message, lang, consent_version)
            VALUES (:n, :r, :o, :t, :m, :l, :v) RETURNING id
        """), {"n": name, "r": reach, "o": (body.organisation or "").strip() or None, "t": body.topic, "m": message,
               "l": body.lang, "v": body.consent_version}).scalar()
        # Every active administrator hears of it in the same transaction; the notice names the event, not the sender.
        admins = conn.execute(text("SELECT id FROM identity_projection.account WHERE platform_admin AND status = 'ACTIVE'")).scalars().all()
        for admin_id in admins:
            notify(conn, admin_id, "CONTACT_RECEIVED", "RECEIVED", enquiry_id)
    return EnquiryReceived()


@router.get("/api/v1/admin/contact", response_model=list[Enquiry], tags=["admin-contact"])
def list_enquiries(status: Literal["OPEN", "HANDLED"] = "OPEN", c: Caller = Depends(caller),
                   conn: Connection = Depends(get_connection)) -> list[Enquiry]:
    _require_admin(c)
    with transaction(conn):
        purge_expired(conn)
    where = "handled_at IS NULL" if status == "OPEN" else "handled_at IS NOT NULL"
    rows = conn.execute(text(f"""SELECT id, name, reach, organisation, topic, message, lang, received_at, expires_at, handled_at
                                 FROM contact.enquiry WHERE {where} AND expires_at >= now()
                                 ORDER BY received_at DESC LIMIT 200"""))
    return [Enquiry(**r._mapping) for r in rows]


@router.post("/api/v1/admin/contact/{enquiry_id}/handled", response_model=Enquiry, tags=["admin-contact"])
def mark_handled(enquiry_id: uuid.UUID, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> Enquiry:
    _require_admin(c)
    with transaction(conn):
        row = conn.execute(text("""
            UPDATE contact.enquiry SET handled_at = now(), handled_by = :me
            WHERE id = :e AND handled_at IS NULL AND expires_at >= now()
            RETURNING id, name, reach, organisation, topic, message, lang, received_at, expires_at, handled_at
        """), {"e": enquiry_id, "me": c.account.id}).first()
        if row is None:
            raise HTTPException(status_code=404, detail="open enquiry not found")
        # The audit trail names the action and the enquiry, never the sender's details or message.
        write_audit(conn, principal=c.principal, account_id=c.account.id, action="contact.enquiry.handled",
                    resource_type="contact_enquiry", resource_id=str(enquiry_id), correlation_id=c.correlation_id)
    return Enquiry(**row._mapping)
