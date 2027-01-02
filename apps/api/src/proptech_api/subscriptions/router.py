"""Plans and subscriptions (WP-0163, WP-0165, ADR-0005).

An administrator writes plans; a plan is closed, never edited, so nobody's price changes under them. A person asks for
a plan, gets a code to write on the payment, and pays outside bProp the way the plan says. Another administrator than
the person finds the payment and starts the subscription, or declines it, or stops a running one. Administrators see
the code, not who asked.

A plan may begin with a free trial. The person starts it without an administrator, once; nothing is charged when it ends.
"""

from __future__ import annotations

import secrets
import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import Connection, text

from proptech_api.identity.access import Caller, _require_admin, _require_consents, caller, transaction
from proptech_api.notifications.outbox import notify
from proptech_api.reference.db import get_connection
from proptech_api.shared_kernel.schemas import Strict
from proptech_api.subscriptions.access import Service

router = APIRouter(prefix="/api/v1", tags=["subscriptions"])

Status = Literal["REQUESTED", "ACTIVE", "DECLINED", "CANCELLED", "STOPPED"]
CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"      # no 0/O or 1/I: people copy it onto a bank transfer
REQUESTS_PER_DAY = 10


class PlanIn(Strict):
    name_lo: str = Field(min_length=1, max_length=80)
    name_en: str = Field(min_length=1, max_length=80)
    services: set[Service] = Field(min_length=1)
    price: Decimal = Field(gt=0, max_digits=18, decimal_places=2)
    currency: Literal["LAK", "USD", "THB"]
    months: int = Field(ge=1, le=36)
    trial_days: Literal[0, 7, 14] = Field(default=0, description="Free days for a person new to these services; 0 is no trial")
    how_to_pay: str = Field(min_length=10, max_length=1000, description="Shown to people who ask for the plan")


class Plan(BaseModel):
    id: uuid.UUID
    name_lo: str
    name_en: str
    services: list[Service]
    price: Decimal
    currency: str
    months: int
    trial_days: int
    how_to_pay: str
    closed_at: datetime | None


class Subscription(BaseModel):
    id: uuid.UUID
    plan: Plan
    code: str = Field(description="Written on the payment, so an administrator can find it")
    status: Status
    trial: bool
    running: bool
    note: str | None
    starts_at: datetime | None
    ends_at: datetime | None
    created_at: datetime


class SubscriptionIn(Strict):
    plan_id: uuid.UUID
    trial: bool = Field(default=False, description="Start the plan's free trial now instead of asking to pay")


class SubscriptionDecision(Strict):
    decision: Literal["START", "DECLINE", "STOP"]
    note: str | None = Field(default=None, min_length=5, max_length=500, description="Shown to the person; required to decline or stop")

    @model_validator(mode="after")
    def _needs_note(self) -> SubscriptionDecision:
        if self.decision != "START" and not self.note:
            raise ValueError("declining or stopping needs a note for the person")
        return self


_MISSING = {"code": "SUBSCRIPTION_NOT_FOUND", "detail": "not found"}
_404 = {404: {"description": "Not found, or not the caller's (same answer)"}}
_SELECT = """SELECT u.*, u.status = 'ACTIVE' AND now() >= u.starts_at AND now() < u.ends_at AS running, to_jsonb(p) AS plan
             FROM subscriptions.subscription u JOIN subscriptions.plan p ON p.id = u.plan_id"""


def _code() -> str:
    return "".join(secrets.choice(CODE_LETTERS) for _ in range(8))


def _list(conn: Connection, where: str, **params) -> list[Subscription]:
    return [Subscription(**{**r._mapping, "running": bool(r.running)}) for r in conn.execute(text(f"{_SELECT} WHERE {where}"), params)]


@router.get("/plans", response_model=list[Plan])
def list_plans(c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> list[Plan]:
    """Plans a person can ask for; none means every service is open without a subscription."""
    return [Plan(**r._mapping) for r in conn.execute(text("SELECT * FROM subscriptions.plan WHERE closed_at IS NULL ORDER BY price, id"))]


@router.get("/my/subscriptions", response_model=list[Subscription])
def my_subscriptions(c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> list[Subscription]:
    return _list(conn, "u.account_id = :me ORDER BY u.created_at DESC LIMIT 100", me=c.account.id)


@router.post("/my/subscriptions", response_model=Subscription, status_code=201,
             responses={**_404, 409: {"description": "TRIAL_USED: no trial on this plan, or the person already had one of its services"}, 429: {"description": "TOO_MANY: too many requests in one day"}})
def ask_for_plan(body: SubscriptionIn, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> Subscription:
    if c.account.status != "ACTIVE":
        raise HTTPException(status_code=403, detail={"code": "ACCOUNT_NOT_ACTIVE", "detail": "verify your contact details first"})
    with transaction(conn):
        _require_consents(conn, c)
        conn.execute(text("SELECT pg_advisory_xact_lock(hashtext('subscriptions'), hashtext(:a))"), {"a": str(c.account.id)})
        if conn.execute(text("SELECT 1 FROM subscriptions.plan WHERE id = :p AND closed_at IS NULL FOR SHARE"), {"p": body.plan_id}).first() is None:
            raise HTTPException(status_code=404, detail={"code": "PLAN_CLOSED", "detail": "this plan is no longer offered"})
        if body.trial:
            return _start_trial(conn, c, body.plan_id)
        if waiting := _list(conn, "u.plan_id = :p AND u.account_id = :me AND u.status = 'REQUESTED'", p=body.plan_id, me=c.account.id):
            return waiting[0]                          # asking twice gives the same code
        if conn.execute(text("""SELECT count(*) FROM subscriptions.subscription
                                WHERE account_id = :me AND created_at > now() - INTERVAL '1 day'"""), {"me": c.account.id}).scalar() >= REQUESTS_PER_DAY:
            raise HTTPException(status_code=429, detail={"code": "TOO_MANY", "detail": "too many requests today; try again tomorrow"})
        sub_id = conn.execute(text("INSERT INTO subscriptions.subscription (plan_id, account_id, code) VALUES (:p, :me, :code) RETURNING id"),
                              {"p": body.plan_id, "me": c.account.id, "code": _code()}).scalar()
        c.audit(conn, "SUBSCRIPTION_REQUESTED", "subscription", sub_id, after={"plan_id": str(body.plan_id)})
        for admin_id in conn.execute(text("""SELECT id FROM identity_projection.account
                                             WHERE platform_admin AND status = 'ACTIVE' AND id <> :me"""), {"me": c.account.id}).scalars().all():
            notify(conn, admin_id, "SUBSCRIPTION_REQUESTED", "RECEIVED", sub_id)
        return _list(conn, "u.id = :i", i=sub_id)[0]


def _start_trial(conn: Connection, c: Caller, plan_id: uuid.UUID) -> Subscription:
    """A trial is for a person who never had any of the plan's services, so a new plan is not a second trial."""
    sub_id = conn.execute(text("""
        INSERT INTO subscriptions.subscription (plan_id, account_id, code, status, trial, starts_at, ends_at)
        SELECT p.id, :me, :code, 'ACTIVE', TRUE, now(), now() + make_interval(days => p.trial_days)
        FROM subscriptions.plan p
        WHERE p.id = :p AND p.trial_days > 0
          AND NOT EXISTS (SELECT 1 FROM subscriptions.subscription u JOIN subscriptions.plan o ON o.id = u.plan_id
                          WHERE u.account_id = :me AND u.starts_at IS NOT NULL AND o.services && p.services)
        RETURNING id"""), {"p": plan_id, "me": c.account.id, "code": _code()}).scalar()
    if sub_id is None:
        raise HTTPException(status_code=409, detail={"code": "TRIAL_USED", "detail": "no free trial of this plan for you"})
    c.audit(conn, "SUBSCRIPTION_TRIAL_STARTED", "subscription", sub_id, after={"plan_id": str(plan_id)})
    return _list(conn, "u.id = :i", i=sub_id)[0]


@router.delete("/my/subscriptions/{subscription_id}", status_code=204, responses=_404)
def take_back(subscription_id: uuid.UUID, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> None:
    """Take back a request that has not started. A running subscription simply ends on its date."""
    with transaction(conn):
        if conn.execute(text("""UPDATE subscriptions.subscription SET status = 'CANCELLED', updated_at = now()
                                WHERE id = :i AND account_id = :me AND status = 'REQUESTED'"""),
                        {"i": subscription_id, "me": c.account.id}).rowcount == 0:
            raise HTTPException(status_code=404, detail=_MISSING)
        c.audit(conn, "SUBSCRIPTION_CANCELLED", "subscription", subscription_id)


@router.post("/admin/plans", response_model=Plan, status_code=201, tags=["admin-subscriptions"])
def add_plan(body: PlanIn, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> Plan:
    """Offer a plan. From now on its services need a subscription."""
    _require_admin(c)
    with transaction(conn):
        row = conn.execute(text("""INSERT INTO subscriptions.plan (name_lo, name_en, services, price, currency, months, trial_days, how_to_pay, created_by)
                                   VALUES (:name_lo, :name_en, :services, :price, :currency, :months, :trial_days, :how_to_pay, :me) RETURNING *"""),
                           {**body.model_dump(), "services": sorted(body.services), "me": c.account.id}).one()
        c.audit(conn, "PLAN_ADDED", "plan", row.id, after={"services": sorted(body.services), "price": str(body.price),
                                                           "currency": body.currency, "months": body.months, "trial_days": body.trial_days, "how_to_pay": body.how_to_pay})
        return Plan(**row._mapping)


@router.post("/admin/plans/{plan_id}/close", response_model=Plan, tags=["admin-subscriptions"], responses=_404)
def close_plan(plan_id: uuid.UUID, c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> Plan:
    """Stop offering a plan. Running subscriptions go on to their end; waiting requests can still be started."""
    _require_admin(c)
    with transaction(conn):
        row = conn.execute(text("UPDATE subscriptions.plan SET closed_at = now() WHERE id = :i AND closed_at IS NULL RETURNING *"), {"i": plan_id}).first()
        if row is None:
            raise HTTPException(status_code=404, detail=_MISSING)
        c.audit(conn, "PLAN_CLOSED", "plan", plan_id)
        return Plan(**row._mapping)


@router.get("/admin/subscriptions", response_model=list[Subscription], tags=["admin-subscriptions"])
def admin_subscriptions(status: Status = Query(default="REQUESTED"), c: Caller = Depends(caller),
                        conn: Connection = Depends(get_connection)) -> list[Subscription]:
    """Waiting requests oldest first; the others newest first."""
    _require_admin(c)
    return _list(conn, f"u.status = :s ORDER BY u.updated_at {'' if status == 'REQUESTED' else 'DESC'} LIMIT 200", s=status)


@router.post("/admin/subscriptions/{subscription_id}/decision", response_model=Subscription, tags=["admin-subscriptions"], responses=_404)
def decide(subscription_id: uuid.UUID, body: SubscriptionDecision, c: Caller = Depends(caller),
           conn: Connection = Depends(get_connection)) -> Subscription:
    """START a paid request (after any running period of the same plan), DECLINE a waiting one, or STOP a started one."""
    _require_admin(c)
    with transaction(conn):
        row = conn.execute(text("SELECT account_id, plan_id, status FROM subscriptions.subscription WHERE id = :i"), {"i": subscription_id}).first()
        if row is None:
            raise HTTPException(status_code=404, detail=_MISSING)
        if row.account_id == c.account.id:
            raise HTTPException(status_code=403, detail={"code": "MAKER_CHECKER", "detail": "another administrator decides your own subscription"})
        # One person's periods follow each other, so their decisions are taken one at a time.
        conn.execute(text("SELECT pg_advisory_xact_lock(hashtext('subscriptions'), hashtext(:a))"), {"a": str(row.account_id)})
        was, now_is = {"START": ("REQUESTED", "ACTIVE"), "DECLINE": ("REQUESTED", "DECLINED"), "STOP": ("ACTIVE", "STOPPED")}[body.decision]
        done = conn.execute(text("""
            WITH t AS (SELECT p.months, greatest(now(), (SELECT max(o.ends_at) FROM subscriptions.subscription o
                                                         WHERE o.account_id = :a AND o.plan_id = :p AND o.status = 'ACTIVE')) AS start
                       FROM subscriptions.plan p WHERE p.id = :p)
            UPDATE subscriptions.subscription u SET status = :to, note = :n, decided_by = :me, updated_at = now(),
                   starts_at = CASE WHEN :go THEN t.start ELSE u.starts_at END,
                   ends_at = CASE WHEN :go THEN t.start + make_interval(months => t.months) ELSE u.ends_at END
            FROM t WHERE u.id = :i AND u.status = :from"""),
            {"a": row.account_id, "p": row.plan_id, "to": now_is, "from": was, "n": body.note, "me": c.account.id,
             "go": body.decision == "START", "i": subscription_id}).rowcount
        if not done:
            raise HTTPException(status_code=409, detail={"code": "ALREADY_DECIDED", "detail": "this request was already decided or taken back"})
        c.audit(conn, "SUBSCRIPTION_DECIDED", "subscription", subscription_id, before={"status": was}, after={"status": now_is})
        # Starting and stopping are two notices about the same subscription, told apart by their outcome.
        notify(conn, row.account_id, "SUBSCRIPTION_DECIDED", "VERIFIED" if body.decision == "START" else "REJECTED", subscription_id)
        return _list(conn, "u.id = :i", i=subscription_id)[0]
