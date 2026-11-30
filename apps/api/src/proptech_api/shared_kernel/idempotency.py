"""Idempotency-Key for create requests (WP-0090, BPP-BE-001 decision B-3).

A handler calls `replayed()` at the start of its write transaction and, when it returns a record id, answers with
that record instead of creating one. After creating, it calls `record()` in the same transaction. Keys belong to one
account. The same key on another route or with another request is 422 IDEMPOTENCY_KEY_REUSED. A concurrent copy of
the same request waits on the key's primary key and gets 409 IDEMPOTENCY_KEY_IN_USE; its transaction rolls back, so
it never leaves a second record, and its retry is replayed. Without the header nothing changes.
"""

from __future__ import annotations

import hashlib
import uuid
from typing import Annotated

from fastapi import Header, HTTPException, Response
from sqlalchemy import Connection, text
from sqlalchemy.exc import IntegrityError

IdempotencyKey = Annotated[str | None, Header(
    alias="Idempotency-Key", pattern=r"^[!-~]{1,100}$",
    description="Optional. Repeat a create safely: the same key and request return the first record "
                "(Idempotent-Replayed: true) instead of creating another; the same key with a different request "
                "is 422 IDEMPOTENCY_KEY_REUSED. 1-100 visible ASCII characters.")]

REPLAY_HEADER = "Idempotent-Replayed"
REUSED = {"code": "IDEMPOTENCY_KEY_REUSED",
          "detail": "This Idempotency-Key was already used for a different request; use a new key."}
IN_USE = {"code": "IDEMPOTENCY_KEY_IN_USE",
          "detail": "A request with this Idempotency-Key is still running or just finished; retry it."}
# 422 is left to FastAPI so its validation-error schema stays in the contract.
RESPONSES = {409: {"description": "IDEMPOTENCY_KEY_IN_USE: the same key is being used by a concurrent request"}}


def digest(*parts: object) -> str:
    h = hashlib.sha256()
    for p in parts:
        h.update(p if isinstance(p, bytes) else str(p).encode())
        h.update(b"\x00")
    return h.hexdigest()


def replayed(conn: Connection, account_id: uuid.UUID, key: str | None, operation: str,
             request_digest: str) -> uuid.UUID | None:
    """The record an earlier request with this key created, or None to go ahead."""
    if key is None:
        return None
    row = conn.execute(text("""SELECT operation, request_digest, resource_id FROM workflow.idempotency_key
                               WHERE account_id = :a AND idempotency_key = :k"""),
                       {"a": account_id, "k": key}).first()
    if row is None:
        return None
    if (row.operation, row.request_digest) != (operation, request_digest):
        raise HTTPException(status_code=422, detail=REUSED)
    return row.resource_id


def record(conn: Connection, account_id: uuid.UUID, key: str | None, operation: str, request_digest: str,
           resource_id: uuid.UUID) -> None:
    """Remember the new record under the key, in the transaction that created it."""
    if key is None:
        return
    try:
        with conn.begin_nested():
            conn.execute(text("""INSERT INTO workflow.idempotency_key
                                     (account_id, idempotency_key, operation, request_digest, resource_id)
                                 VALUES (:a, :k, :o, :d, :r)"""),
                         {"a": account_id, "k": key, "o": operation, "d": request_digest, "r": resource_id})
    except IntegrityError as exc:
        raise HTTPException(status_code=409, detail=IN_USE) from exc


def mark_replayed(response: Response) -> None:
    response.headers[REPLAY_HEADER] = "true"
