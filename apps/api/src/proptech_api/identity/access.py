"""Shared access kernel for every API module: the signed-in caller, the transaction helper and
the role and consent gates. It lives in identity so that profile, company and property code can
all use it without depending on each other (WP-0065)."""

from __future__ import annotations

import uuid
from contextlib import contextmanager
from typing import Iterator

from fastapi import Depends, Header, HTTPException
from sqlalchemy import Connection, text

from proptech_api.identity.accounts import Account, sync_account, write_audit
from proptech_api.identity.router import require_principal
from proptech_api.identity.staff import effective_principal
from proptech_api.identity.tokens import Principal
from proptech_api.reference.db import get_connection

# Versions of the documents a user must accept (FR-REG-01). The texts themselves are a
# legal deliverable (EF-13); bumping a version here re-prompts every user.
CURRENT_DOCUMENTS = {"TERMS": "DRAFT-2026-10-28", "PRIVACY": "DRAFT-2026-10-28"}


@contextmanager
def transaction(conn: Connection) -> Iterator[None]:
    with conn.begin_nested() if conn.in_transaction() else conn.begin():
        yield


class Caller:
    def __init__(self, principal: Principal, account: Account, correlation_id: str | None) -> None:
        self.principal = principal
        self.account = account
        self.correlation_id = correlation_id

    def audit(self, conn: Connection, action: str, resource_type: str, resource_id: object,
              before: dict | None = None, after: dict | None = None, reason: str | None = None) -> None:
        write_audit(conn, principal=self.principal, account_id=self.account.id, action=action,
                    resource_type=resource_type, resource_id=str(resource_id), before=before,
                    after=after, reason=reason, correlation_id=self.correlation_id)


def caller(
    principal: Principal = Depends(require_principal),
    conn: Connection = Depends(get_connection),
    x_correlation_id: str | None = Header(default=None),
) -> Caller:
    # Staff roles are read in the same committed transaction: a read outside it would leave the connection
    # inside an open transaction, and every endpoint's own transaction() would become an uncommitted savepoint.
    with transaction(conn):
        account = sync_account(conn, principal, x_correlation_id)
        principal = effective_principal(conn, principal, account.id)
    if account.status in ("SUSPENDED", "LOCKED", "CLOSED"):
        raise HTTPException(status_code=403, detail={"code": "ACCOUNT_SUSPENDED", "status": account.status,
                                                     "detail": f"account {account.status.lower()}"})
    return Caller(principal, account, x_correlation_id)


def _missing_consents(conn: Connection, account_id: uuid.UUID) -> list[str]:
    accepted = {(r.document, r.document_version) for r in conn.execute(text(
        "SELECT document, document_version FROM customer.consent WHERE account_id = :a"), {"a": account_id})}
    return [doc for doc, ver in CURRENT_DOCUMENTS.items() if (doc, ver) not in accepted]


def _require_consents(conn: Connection, c: Caller) -> None:
    missing = _missing_consents(conn, c.account.id)
    if missing:
        raise HTTPException(status_code=428, detail={"code": "CONSENT_REQUIRED", "documents": missing})


def _person_party_id(conn: Connection, account_id: uuid.UUID) -> uuid.UUID | None:
    return conn.execute(text("SELECT party_id FROM customer.person WHERE account_id = :a"),
                        {"a": account_id}).scalar()


def _require_admin(c: Caller) -> None:
    if "platform_admin" not in c.principal.roles:
        raise HTTPException(status_code=403, detail="platform_admin role required")


def _require_valuer(c: Caller) -> None:
    """Market prices and valuation review are a valuer's work, separate from platform administration (WP-0028)."""
    if "valuation_officer" not in c.principal.roles:
        raise HTTPException(status_code=403, detail="valuation_officer role required")
