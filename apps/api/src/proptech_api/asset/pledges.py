"""Loans an owner says their property secures (WP-0162).

People linked to the asset read, add and delete these records; nobody else sees them. A lender who opens the owner's
share link learns only whether one exists (valuation/share.py), never which lender. It is the owner's own statement,
not a registration at the land office, and BizProp+ gives no credit decision.
"""

from __future__ import annotations

import datetime as dt
import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import Connection, text

from proptech_api.asset.router import _require_asset, require_active
from proptech_api.identity.access import Caller, caller, transaction
from proptech_api.reference.db import get_connection
from proptech_api.shared_kernel.schemas import Strict

router = APIRouter(prefix="/api/v1", tags=["assets"])

NOT_FOUND = {404: {"description": "Asset or loan record not found, or not visible to the caller (same answer)"}}
ARCHIVED = {409: {"description": "ASSET_ARCHIVED"}}


class PledgeIn(Strict):
    lender: str = Field(min_length=1, max_length=120, pattern=r"\S")
    pledged_on: dt.date
    due_on: dt.date | None = Field(default=None, description="Null when there is no agreed end date")

    @model_validator(mode="after")
    def _ordered(self) -> PledgeIn:
        if self.due_on and self.due_on < self.pledged_on:
            raise ValueError("due_on cannot be before pledged_on")
        return self


class Pledge(BaseModel):
    id: uuid.UUID
    lender: str
    pledged_on: dt.date
    due_on: dt.date | None


@router.get("/assets/{asset_id}/pledges", response_model=list[Pledge], responses=NOT_FOUND)
def list_pledges(asset_id: uuid.UUID, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    _require_asset(conn, c, asset_id)
    rows = conn.execute(text("SELECT id, lender, pledged_on, due_on FROM asset.pledge WHERE asset_id = :a ORDER BY pledged_on, created_at"),
                        {"a": asset_id})
    return [Pledge(**r._mapping) for r in rows]


@router.post("/assets/{asset_id}/pledges", response_model=Pledge, status_code=201, responses={**NOT_FOUND, **ARCHIVED})
def add_pledge(asset_id: uuid.UUID, body: PledgeIn, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)):
    with transaction(conn):
        _require_asset(conn, c, asset_id)
        require_active(conn, asset_id)
        row = conn.execute(text("""INSERT INTO asset.pledge (asset_id, lender, pledged_on, due_on, created_by_account)
                                   VALUES (:a, :l, :p, :d, :acct) RETURNING id, lender, pledged_on, due_on"""),
                           {"a": asset_id, "l": body.lender.strip(), "p": body.pledged_on, "d": body.due_on, "acct": c.account.id}).one()
        c.audit(conn, "PLEDGE_ADDED", "asset", asset_id, after=_dates(row))
    return Pledge(**row._mapping)


@router.delete("/assets/{asset_id}/pledges/{pledge_id}", status_code=204, responses={**NOT_FOUND, **ARCHIVED})
def delete_pledge(asset_id: uuid.UUID, pledge_id: uuid.UUID, c: Caller = Depends(caller),
                  conn: Connection = Depends(get_connection)) -> None:
    """The loan is repaid, or the record was a mistake."""
    with transaction(conn):
        _require_asset(conn, c, asset_id)
        require_active(conn, asset_id)
        row = conn.execute(text("DELETE FROM asset.pledge WHERE id = :i AND asset_id = :a RETURNING id, pledged_on, due_on"),
                           {"i": pledge_id, "a": asset_id}).first()
        if row is None:
            raise HTTPException(status_code=404, detail="loan record not found")
        c.audit(conn, "PLEDGE_DELETED", "asset", asset_id, before=_dates(row))


def _dates(row) -> dict:
    """What the audit log keeps; not the lender's name."""
    return {"pledge_id": str(row.id), "pledged_on": row.pledged_on.isoformat(), "due_on": row.due_on and row.due_on.isoformat()}
