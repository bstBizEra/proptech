"""In-app notifications (WP-0025): the inbox of decisions a person was waiting on.

Rows are written by `outbox.notify()` inside the transaction that records a decision. They
carry codes only (kind, outcome, link); clients render the words in Lao or English. A link is attached only when the recipient can open what it points to — the database
refuses a link on a REJECTED / ENDED / REVOKED outcome (migration 0011).
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import Connection, text

from proptech_api.customer.router import Caller, caller, transaction
from proptech_api.notifications.outbox import Kind, LinkType
from proptech_api.reference.db import get_connection

router = APIRouter(prefix="/api/v1", tags=["notifications"])
PAGE = 50
MAX_DEVICES = 5                                   # live phones per account; the oldest gives way
TOKEN = r"^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$"


class Notification(BaseModel):
    id: uuid.UUID
    kind: Kind
    outcome: str
    link_type: LinkType | None
    link_id: uuid.UUID | None
    created_at: datetime
    read: bool


class Inbox(BaseModel):
    unread: int
    items: list[Notification]


@router.get("/notifications", response_model=Inbox)
def inbox(c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> Inbox:
    rows = conn.execute(text("""
        SELECT id, kind, outcome, link_type, link_id, created_at, read_at IS NOT NULL AS read
        FROM outbox.notification WHERE recipient_account = :a ORDER BY created_at DESC, id DESC LIMIT :n
    """), {"a": c.account.id, "n": PAGE})
    unread = conn.execute(text("""SELECT count(*) FROM outbox.notification
                                  WHERE recipient_account = :a AND read_at IS NULL"""), {"a": c.account.id}).scalar()
    return Inbox(unread=unread, items=[Notification(**r._mapping) for r in rows])


@router.post("/notifications/{notification_id}/read", status_code=204)
def mark_read(notification_id: uuid.UUID, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> Response:
    with transaction(conn):
        found = conn.execute(text("""SELECT read_at FROM outbox.notification
                                     WHERE id = :i AND recipient_account = :a FOR UPDATE"""),
                             {"i": notification_id, "a": c.account.id}).first()
        if found is None:
            raise HTTPException(status_code=404, detail="notification not found")   # someone else's looks missing
        if found.read_at is None:
            conn.execute(text("UPDATE outbox.notification SET read_at = clock_timestamp() WHERE id = :i"),
                         {"i": notification_id})
    return Response(status_code=204)


@router.post("/notifications/read-all", status_code=204)
def mark_all_read(c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> Response:
    with transaction(conn):
        conn.execute(text("""UPDATE outbox.notification SET read_at = clock_timestamp()
                             WHERE recipient_account = :a AND read_at IS NULL"""), {"a": c.account.id})
    return Response(status_code=204)


# --- phones that asked to be notified (WP-0026) -----------------------------------------------

class DeviceIn(BaseModel):
    platform: Literal["ios", "android"]
    token: str = Field(pattern=TOKEN, max_length=230)


class DeviceTokenIn(BaseModel):
    token: str = Field(pattern=TOKEN, max_length=230)


@router.post("/push-devices", status_code=204)
def register_device(body: DeviceIn, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> Response:
    """Register this phone for push. A token has one live owner: another account's live row is moved."""
    with transaction(conn):
        live = conn.execute(text("""SELECT id, account_id FROM outbox.push_device
                                    WHERE token = :t AND revoked_at IS NULL FOR UPDATE"""), {"t": body.token}).first()
        if live is not None and live.account_id == c.account.id:
            conn.execute(text("""UPDATE outbox.push_device SET last_seen_at = clock_timestamp(), platform = :p
                                 WHERE id = :i"""), {"p": body.platform, "i": live.id})
            return Response(status_code=204)
        if live is not None:                              # the phone changed hands: the old account stops receiving
            conn.execute(text("""UPDATE outbox.push_device SET revoked_at = clock_timestamp(), revoked_reason = 'MOVED'
                                 WHERE id = :i"""), {"i": live.id})
        device = conn.execute(text("""INSERT INTO outbox.push_device (account_id, platform, token)
                                      VALUES (:a, :p, :t) RETURNING id"""),
                              {"a": c.account.id, "p": body.platform, "t": body.token}).scalar()
        conn.execute(text("""
            UPDATE outbox.push_device SET revoked_at = clock_timestamp(), revoked_reason = 'LIMIT'
            WHERE id IN (SELECT id FROM outbox.push_device WHERE account_id = :a AND revoked_at IS NULL
                         ORDER BY created_at DESC, id DESC OFFSET :n)
        """), {"a": c.account.id, "n": MAX_DEVICES})
        c.audit(conn, "PUSH_DEVICE_REGISTERED", "push_device", device,
                after={"platform": body.platform, "moved_from_other_account": live is not None})   # never the token
    return Response(status_code=204)


@router.post("/push-devices/unregister", status_code=204)
def unregister_device(body: DeviceTokenIn, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> Response:
    """Stop pushing to this phone (sign-out). Someone else's or an unknown token is silently ignored."""
    with transaction(conn):
        gone = conn.execute(text("""UPDATE outbox.push_device SET revoked_at = clock_timestamp(), revoked_reason = 'SIGNED_OUT'
                                    WHERE token = :t AND account_id = :a AND revoked_at IS NULL RETURNING id"""),
                            {"t": body.token, "a": c.account.id}).scalar()
        if gone is not None:
            c.audit(conn, "PUSH_DEVICE_REVOKED", "push_device", gone, after={"reason": "SIGNED_OUT"})
    return Response(status_code=204)
