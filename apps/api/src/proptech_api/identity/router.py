"""Authenticated identity endpoints (ADR-0001). Every route requires a valid bearer token."""

from __future__ import annotations

import uuid
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel
from sqlalchemy import Connection

from proptech_api.identity.accounts import Account, set_preferred_language, sync_account
from proptech_api.identity.staff import effective_principal
from proptech_api.identity.tokens import (
    IdentityNotConfigured,
    InvalidToken,
    Principal,
    TokenVerifier,
    default_verifier,
)
from proptech_api.reference.db import get_connection

router = APIRouter(prefix="/api/v1", tags=["identity"])

_UNAUTHORIZED = {"WWW-Authenticate": 'Bearer error="invalid_token"'}


def get_verifier() -> TokenVerifier:
    try:
        return default_verifier()
    except IdentityNotConfigured as exc:
        # Fail closed: without an issuer no request can be authenticated.
        raise HTTPException(status_code=503, detail="identity provider not configured") from exc


def require_principal(
    authorization: str | None = Header(default=None),
    verifier: TokenVerifier = Depends(get_verifier),
) -> Principal:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="bearer token required",
                            headers={"WWW-Authenticate": "Bearer"})
    try:
        return verifier.verify(authorization.removeprefix("Bearer ").strip())
    except InvalidToken as exc:
        raise HTTPException(status_code=401, detail="invalid token", headers=_UNAUTHORIZED) from exc


class Me(BaseModel):
    account_id: uuid.UUID
    status: str
    preferred_language: Literal["lo", "en"]
    roles: list[str]
    contact_verified: bool
    second_step_needed: bool = False    # staff roles are held back until a sign-in with an authenticator code


class MeUpdate(BaseModel):
    preferred_language: Literal["lo", "en"]


def _me(account: Account, principal: Principal) -> Me:
    return Me(account_id=account.id, status=account.status,
              preferred_language=account.preferred_language,  # type: ignore[arg-type]
              roles=sorted(principal.roles), contact_verified=principal.contact_verified,
              second_step_needed=principal.second_step_needed)


@router.get("/me", response_model=Me)
def get_me(
    principal: Principal = Depends(require_principal),
    conn: Connection = Depends(get_connection),
    x_correlation_id: str | None = Header(default=None),
) -> Me:
    with conn.begin_nested() if conn.in_transaction() else conn.begin():
        account = sync_account(conn, principal, x_correlation_id)
        principal = effective_principal(conn, principal, account.id)        # staff roles granted in PropTech (WP-0031)
    return _me(account, principal)


@router.patch("/me", response_model=Me)
def patch_me(
    body: MeUpdate,
    principal: Principal = Depends(require_principal),
    conn: Connection = Depends(get_connection),
    x_correlation_id: str | None = Header(default=None),
) -> Me:
    with conn.begin_nested() if conn.in_transaction() else conn.begin():
        account = sync_account(conn, principal, x_correlation_id)
        if account.status in ("SUSPENDED", "LOCKED", "CLOSED"):
            raise HTTPException(status_code=403, detail={"code": "ACCOUNT_SUSPENDED", "status": account.status,
                                                         "detail": f"account {account.status.lower()}"})
        account = set_preferred_language(conn, principal, account, body.preferred_language, x_correlation_id)
        principal = effective_principal(conn, principal, account.id)
    return _me(account, principal)
