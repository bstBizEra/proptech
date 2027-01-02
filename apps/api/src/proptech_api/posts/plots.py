"""Plots of a land project (WP-0161): a post for sale with a list of plots, and customers' requests to reserve one.

The project's text, contact and approval are those of its post (`router.py`); the owner changes plots, prices and states
without a new approval. Anyone reads the plots of a public post. A signed-in person asks to reserve an available plot
and gives that owner a name and phone number; only the owner and that person read them, and they are erased when the
request ends without a reservation. Accepting a request reserves the plot. bProp takes no money and makes no contract.

Every change locks the plot row first, so two people can never hold the same plot.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator, model_validator
from sqlalchemy import Connection, text

from proptech_api.identity.access import Caller, _require_consents, caller, transaction
from proptech_api.notifications.outbox import notify
from proptech_api.posts.router import NOT_FOUND, PUBLIC_POSTS, check_phone
from proptech_api.reference.db import get_connection
from proptech_api.shared_kernel.schemas import Strict
from proptech_api.subscriptions.access import NEEDED, require_service

router = APIRouter(prefix="/api/v1", tags=["plots"])

State = Literal["AVAILABLE", "RESERVED", "SOLD"]
PLOTS_PER_POST = 1000
REQUESTS_PER_DAY = 10       # of one account; cancelling a request does not give one back
_MISSING = {"code": "PLOT_NOT_FOUND", "detail": "not found"}
_404 = {404: {"description": "Not found, or not the caller's (same answer)"}}


class PlotIn(Strict):
    number: str = Field(min_length=1, max_length=20, description="The plot's number or name on the project's plan")
    area_sqm: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    price: Decimal | None = Field(default=None, gt=0, max_digits=18, decimal_places=2)
    currency: Literal["LAK", "USD", "THB"] | None = None
    state: State = "AVAILABLE"

    @model_validator(mode="after")
    def _price(self) -> PlotIn:
        if (self.price is None) != (self.currency is None):
            raise ValueError("a price needs its currency")
        return self


class PlotsIn(Strict):
    plots: list[PlotIn] = Field(min_length=1, max_length=300)


class Plot(BaseModel):
    id: uuid.UUID
    number: str
    area_sqm: Decimal
    price: Decimal | None
    currency: str | None
    state: State


class ReceivedRequest(BaseModel):
    id: uuid.UUID
    status: Literal["SENT", "ACCEPTED"]
    contact_name: str
    contact_phone: str
    message: str | None
    created_at: datetime


class OwnerPlot(Plot):
    requests: list[ReceivedRequest]


class PlotRequestIn(Strict):
    plot_id: uuid.UUID
    contact_name: str = Field(min_length=1, max_length=120)
    contact_phone: str = Field(max_length=32)
    message: str | None = Field(default=None, max_length=500)
    share_contact: Literal[True] = Field(description="The caller agrees that the project owner gets the name and phone number")

    _phone = field_validator("contact_phone")(check_phone)


class MyPlotRequest(BaseModel):
    id: uuid.UUID
    plot_id: uuid.UUID
    post_id: uuid.UUID
    post_title: str
    plot_number: str
    plot_state: State
    status: Literal["SENT", "ACCEPTED", "DECLINED", "CANCELLED"]
    created_at: datetime


class PlotRequestDecision(Strict):
    decision: Literal["ACCEPT", "DECLINE"]


_MY_REQUEST = """
    SELECT r.id, r.plot_id, r.status, r.created_at, l.post_id, l.number AS plot_number, l.state AS plot_state, o.title AS post_title
    FROM posts.plot_request r JOIN posts.plot l ON l.id = r.plot_id JOIN posts.post o ON o.id = l.post_id
"""


def _missing() -> HTTPException:
    return HTTPException(status_code=404, detail=_MISSING)


def _require_active(c: Caller) -> None:
    if c.account.status != "ACTIVE":
        raise HTTPException(status_code=403, detail={"code": "ACCOUNT_NOT_ACTIVE", "detail": "verify your contact details first"})


def _plots(conn: Connection, post_id: uuid.UUID) -> list[dict]:
    """In the order people count them: A-2 before A-10."""
    rows = [dict(r._mapping) for r in conn.execute(text("SELECT * FROM posts.plot WHERE post_id = :i"), {"i": post_id})]
    return sorted(rows, key=lambda r: [(0, int(s), "") if s.isdecimal() else (1, 0, s) for s in _parts(r["number"])])


def _parts(number: str) -> list[str]:
    parts, digits = [""], False
    for ch in number.lower():
        if ch.isdecimal() != digits:
            parts.append("")
            digits = not digits
        parts[-1] += ch
    return parts


def _owner_plots(conn: Connection, post_id: uuid.UUID) -> list[OwnerPlot]:
    requests: dict[uuid.UUID, list[ReceivedRequest]] = {}
    for r in conn.execute(text("""
            SELECT r.* FROM posts.plot_request r JOIN posts.plot l ON l.id = r.plot_id
            WHERE l.post_id = :i AND r.status IN ('SENT', 'ACCEPTED') ORDER BY r.created_at, r.id"""), {"i": post_id}):
        requests.setdefault(r.plot_id, []).append(ReceivedRequest(**r._mapping))
    return [OwnerPlot(**p, requests=requests.get(p["id"], [])) for p in _plots(conn, post_id)]


def _lock_plot(conn: Connection, plot_id: uuid.UUID, owner: uuid.UUID | None = None):
    """The plot with its post's owner, locked; 404 unless it belongs to `owner` when one is given."""
    row = conn.execute(text("""
        SELECT l.*, o.author_account FROM posts.plot l JOIN posts.post o ON o.id = l.post_id WHERE l.id = :i FOR UPDATE OF l"""),
        {"i": plot_id}).first()
    if row is None or (owner is not None and row.author_account != owner):
        raise _missing()
    return row


def _close(conn: Connection, c: Caller, plot_id: uuid.UUID, statuses: tuple[str, ...]) -> None:
    """Decline the plot's requests in these statuses, erase their contact details and tell those customers."""
    for r in conn.execute(text("""
            UPDATE posts.plot_request SET status = 'DECLINED', contact_name = NULL, contact_phone = NULL, message = NULL, updated_at = now()
            WHERE plot_id = :p AND status = ANY(:s) RETURNING id, customer_account"""), {"p": plot_id, "s": list(statuses)}).all():
        c.audit(conn, "PLOT_REQUEST_DECIDED", "plot_request", r.id, after={"status": "DECLINED"})
        notify(conn, r.customer_account, "PLOT_REQUEST_DECIDED", "REJECTED", r.id)


def _own_post(conn: Connection, post_id: uuid.UUID, owner: uuid.UUID, lock: bool = False):
    row = conn.execute(text(f"SELECT purpose FROM posts.post WHERE id = :i AND author_account = :me {'FOR UPDATE' if lock else ''}"),
                       {"i": post_id, "me": owner}).first()
    if row is None:
        raise _missing()
    return row


def _record(plot) -> dict:
    """What the audit trail keeps of a plot."""
    return {"number": plot.number, "state": plot.state, "price": None if plot.price is None else f"{plot.price} {plot.currency}"}


def _number_taken(conn: Connection, post_id: uuid.UUID, numbers: list[str], except_plot: uuid.UUID | None = None) -> None:
    lowered = [n.lower() for n in numbers]
    if len(set(lowered)) < len(lowered) or conn.execute(text("""
            SELECT 1 FROM posts.plot WHERE post_id = :i AND lower(number) = ANY(:n) AND id IS DISTINCT FROM CAST(:x AS uuid)"""),
            {"i": post_id, "n": lowered, "x": except_plot}).first():
        raise HTTPException(status_code=409, detail={"code": "PLOT_NUMBER_TAKEN", "detail": "this plot number is already in the list"})


# --- everyone ------------------------------------------------------------------

@router.get("/posts/{post_id}/plots", response_model=list[Plot], responses=NOT_FOUND)
def read_plots(post_id: uuid.UUID, conn: Connection = Depends(get_connection)) -> list[Plot]:
    """The plots of a published post: size, price and state, nothing about who asked for one."""
    if conn.execute(text(f"SELECT 1 FROM posts.post o WHERE o.id = :i AND {PUBLIC_POSTS}"), {"i": post_id}).first() is None:
        raise _missing()
    return [Plot(**p) for p in _plots(conn, post_id)]


# --- the project owner -----------------------------------------------------------

@router.get("/my/posts/{post_id}/plots", response_model=list[OwnerPlot], responses=_404)
def my_plots(post_id: uuid.UUID, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> list[OwnerPlot]:
    _own_post(conn, post_id, c.account.id)
    return _owner_plots(conn, post_id)


@router.post("/my/posts/{post_id}/plots", response_model=list[OwnerPlot], status_code=201, responses={**_404, **NEEDED})
def add_plots(post_id: uuid.UUID, body: PlotsIn, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> list[OwnerPlot]:
    """Add plots to the caller's own post for sale; all of them or none."""
    _require_active(c)
    with transaction(conn):
        if _own_post(conn, post_id, c.account.id, lock=True).purpose != "SALE":
            raise HTTPException(status_code=422, detail="only a post for sale has plots")
        require_service(conn, c.account.id, "LAND_PROJECTS")
        _number_taken(conn, post_id, [p.number for p in body.plots])
        have = conn.execute(text("SELECT count(*) FROM posts.plot WHERE post_id = :i"), {"i": post_id}).scalar()
        if have + len(body.plots) > PLOTS_PER_POST:
            raise HTTPException(status_code=422, detail=f"a project holds at most {PLOTS_PER_POST} plots")
        conn.execute(text("""INSERT INTO posts.plot (post_id, number, area_sqm, price, currency, state)
                             VALUES (:post_id, :number, :area_sqm, :price, :currency, :state)"""),
                     [{**p.model_dump(), "post_id": post_id} for p in body.plots])
        c.audit(conn, "PLOTS_ADDED", "post", post_id, after={"plots": len(body.plots)})
        return _owner_plots(conn, post_id)


@router.put("/my/plots/{plot_id}", response_model=Plot, responses=_404)
def change_plot(plot_id: uuid.UUID, body: PlotIn, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> Plot:
    """Change a plot. Making it available again ends its reservation; selling it declines the requests still waiting."""
    _require_active(c)
    with transaction(conn):
        old = _lock_plot(conn, plot_id, c.account.id)
        _number_taken(conn, old.post_id, [body.number], plot_id)
        row = conn.execute(text("""UPDATE posts.plot SET number = :number, area_sqm = :area_sqm, price = :price, currency = :currency,
                                   state = :state, updated_at = now() WHERE id = :i RETURNING *"""), {**body.model_dump(), "i": plot_id}).one()
        if body.state == "AVAILABLE":
            _close(conn, c, plot_id, ("ACCEPTED",))
        if body.state == "SOLD":
            _close(conn, c, plot_id, ("SENT",))
        c.audit(conn, "PLOT_CHANGED", "plot", plot_id, before=_record(old), after=_record(row))
        return Plot(**row._mapping)


@router.delete("/my/plots/{plot_id}", status_code=204, responses=_404)
def delete_plot(plot_id: uuid.UUID, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> None:
    """Remove a plot nobody is waiting for."""
    with transaction(conn):
        plot = _lock_plot(conn, plot_id, c.account.id)
        if plot.state != "SOLD" and conn.execute(text(
                "SELECT 1 FROM posts.plot_request WHERE plot_id = :i AND status IN ('SENT', 'ACCEPTED')"), {"i": plot_id}).first():
            raise HTTPException(status_code=409, detail={"code": "PLOT_REQUESTS_OPEN", "detail": "answer the requests for this plot first"})
        conn.execute(text("DELETE FROM posts.plot WHERE id = :i"), {"i": plot_id})
        c.audit(conn, "PLOT_DELETED", "plot", plot_id)


@router.post("/my/plot-requests/{request_id}/decision", status_code=204, responses=_404)
def decide_request(request_id: uuid.UUID, body: PlotRequestDecision, c: Caller = Depends(caller),
                   conn: Connection = Depends(get_connection)) -> None:
    """The project owner reserves the plot for this customer, or declines the request."""
    _require_active(c)
    with transaction(conn):
        plot_id = conn.execute(text("SELECT plot_id FROM posts.plot_request WHERE id = :i"), {"i": request_id}).scalar()
        plot = _lock_plot(conn, plot_id, c.account.id)
        r = conn.execute(text("SELECT status, customer_account FROM posts.plot_request WHERE id = :i"), {"i": request_id}).one()
        accept = body.decision == "ACCEPT"
        if r.status != "SENT" or (accept and plot.state != "AVAILABLE"):
            raise HTTPException(status_code=409, detail={"code": "DECISION_STALE", "detail": "the plot or the request changed; read it again"})
        conn.execute(text("""
            UPDATE posts.plot_request SET status = CASE WHEN :ok THEN 'ACCEPTED' ELSE 'DECLINED' END, updated_at = now(),
                   contact_name = CASE WHEN :ok THEN contact_name END, contact_phone = CASE WHEN :ok THEN contact_phone END,
                   message = CASE WHEN :ok THEN message END WHERE id = :i"""), {"ok": accept, "i": request_id})
        if accept:
            conn.execute(text("UPDATE posts.plot SET state = 'RESERVED', updated_at = now() WHERE id = :i"), {"i": plot_id})
        c.audit(conn, "PLOT_REQUEST_DECIDED", "plot_request", request_id, after={"status": "ACCEPTED" if accept else "DECLINED"})
        notify(conn, r.customer_account, "PLOT_REQUEST_DECIDED", "VERIFIED" if accept else "REJECTED", request_id)


# --- the customer ------------------------------------------------------------------

@router.get("/my/plot-requests", response_model=list[MyPlotRequest])
def my_requests(c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> list[MyPlotRequest]:
    """Plots the caller asked for, newest first; kept in view when the project itself is no longer public."""
    return [MyPlotRequest(**r._mapping) for r in conn.execute(
        text(f"{_MY_REQUEST} WHERE r.customer_account = :me ORDER BY r.created_at DESC, r.id LIMIT 200"), {"me": c.account.id})]


@router.post("/my/plot-requests", response_model=MyPlotRequest, status_code=201,
             responses={**_404, 429: {"description": "TOO_MANY: too many requests in one day"}})
def ask_for_plot(body: PlotRequestIn, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> MyPlotRequest:
    """Ask the owner of a public project to reserve one available plot."""
    _require_active(c)
    with transaction(conn):
        _require_consents(conn, c)
        conn.execute(text("SELECT pg_advisory_xact_lock(hashtext('posts.plot_request'), hashtext(:a))"), {"a": str(c.account.id)})
        plot = _lock_plot(conn, body.plot_id)
        if conn.execute(text(f"SELECT 1 FROM posts.post o WHERE o.id = :i AND {PUBLIC_POSTS}"), {"i": plot.post_id}).first() is None:
            raise _missing()
        if plot.author_account == c.account.id:
            raise HTTPException(status_code=422, detail="this is your own project")
        if plot.state != "AVAILABLE" or conn.execute(text("""
                SELECT 1 FROM posts.plot_request WHERE plot_id = :p AND customer_account = :me AND status IN ('SENT', 'ACCEPTED')"""),
                {"p": plot.id, "me": c.account.id}).first():
            raise HTTPException(status_code=409, detail={"code": "PLOT_NOT_AVAILABLE", "detail": "the plot is taken, or you already asked for it"})
        today = conn.execute(text("""SELECT count(*) FROM posts.plot_request
                                     WHERE customer_account = :me AND created_at > now() - INTERVAL '1 day'"""), {"me": c.account.id}).scalar()
        if today >= REQUESTS_PER_DAY:
            raise HTTPException(status_code=429, detail={"code": "TOO_MANY", "detail": "too many requests today; try again tomorrow"})
        request_id = conn.execute(text("""
            INSERT INTO posts.plot_request (plot_id, customer_account, contact_name, contact_phone, message)
            VALUES (:p, :me, :n, :t, :m) RETURNING id"""),
            {"p": plot.id, "me": c.account.id, "n": body.contact_name, "t": body.contact_phone, "m": body.message or None}).scalar()
        c.audit(conn, "PLOT_REQUESTED", "plot_request", request_id)
        notify(conn, plot.author_account, "PLOT_REQUESTED", "RECEIVED", request_id)
        return MyPlotRequest(**conn.execute(text(f"{_MY_REQUEST} WHERE r.id = :i"), {"i": request_id}).one()._mapping)


@router.delete("/my/plot-requests/{request_id}", status_code=204, responses=_404)
def cancel_request(request_id: uuid.UUID, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> None:
    """The customer takes the request back; a plot reserved for them is available again."""
    with transaction(conn):
        plot_id = conn.execute(text("SELECT plot_id FROM posts.plot_request WHERE id = :i AND customer_account = :me"),
                               {"i": request_id, "me": c.account.id}).scalar()
        plot = _lock_plot(conn, plot_id)
        status = conn.execute(text("SELECT status FROM posts.plot_request WHERE id = :i"), {"i": request_id}).scalar()
        if status not in ("SENT", "ACCEPTED") or plot.state == "SOLD":
            raise HTTPException(status_code=409, detail={"code": "DECISION_STALE", "detail": "the plot or the request changed; read it again"})
        conn.execute(text("""UPDATE posts.plot_request SET status = 'CANCELLED', contact_name = NULL, contact_phone = NULL, message = NULL,
                             updated_at = now() WHERE id = :i"""), {"i": request_id})
        if status == "ACCEPTED":
            conn.execute(text("UPDATE posts.plot SET state = 'AVAILABLE', updated_at = now() WHERE id = :i"), {"i": plot_id})
        c.audit(conn, "PLOT_REQUEST_CANCELLED", "plot_request", request_id, before={"status": status})
        notify(conn, plot.author_account, "PLOT_REQUESTED", "ENDED", request_id)
