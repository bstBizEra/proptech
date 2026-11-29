"""Public contact channel (WP-0056): the Contact us page sends an enquiry; platform admins read it.

No sign-in is needed to send (institutions and developers write before they have an account), so the
endpoint defends itself: strict fields and lengths, required consent, a hidden honeypot field, a
site-wide hourly budget and a per-sender daily budget, both counted in the database so they hold across
workers and restarts. The data minimisation and 12-month retention are set out in migration 0017.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import Connection, text

from proptech_api.customer.router import Caller, _require_admin, caller, transaction
from proptech_api.customer.schemas import Strict
from proptech_api.identity.accounts import write_audit
from proptech_api.notifications.outbox import notify
from proptech_api.reference.db import get_connection

router = APIRouter(tags=["contact"])

Topic = Literal["owner", "company", "valuer", "bank", "developer", "other"]
CONSENT_VERSION = "CONTACT-2026-11"     # the consent text shown on the Contact page; bump when it changes
SITE_PER_HOUR = 60                     # all senders together: a flood waits instead of filling the table
SENDER_PER_DAY = 3                     # one email or phone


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


@router.post("/api/v1/contact", response_model=EnquiryReceived, status_code=202)
def send_enquiry(body: EnquiryIn, conn: Connection = Depends(get_connection)) -> EnquiryReceived:
    if body.website:
        return EnquiryReceived()    # a bot filled the hidden field: accept quietly, keep nothing
    name, reach, message = body.name.strip(), body.reach.strip(), body.message.strip()
    if not name or len(reach) < 3 or len(message) < 10:
        raise HTTPException(status_code=422, detail={"code": "EMPTY", "detail": "name, reach and message are required"})
    with transaction(conn):
        conn.execute(text("DELETE FROM contact.enquiry WHERE expires_at < now()"))     # retention: 12 months at most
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
