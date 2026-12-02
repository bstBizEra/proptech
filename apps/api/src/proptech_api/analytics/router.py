"""Funnel counts and the ratified KPIs (WP-0132, experience map fix H; PRD section 6, charter SI-1 and SI-3).

Before an account exists, the web app reports two steps (landing view, register clicked) as anonymous daily
counts: the request has no body, nothing about the visitor is stored, and the browser skips it when it asks not
to be tracked (Global Privacy Control, Do Not Track). A per-source hourly budget keeps one client from inflating
a count; its addresses stay in process memory only. Every later stop is counted from records the platform
already keeps. Platform administrators read the totals; nothing per person is returned.

SI-1 registration completion = accounts created / registration starts (the realm signs in only verified emails).
SI-3 self-evaluation completion = owner requests that ended with an issued figure, directly or after professional
review / owner requests. Both count accounts or requests created in the window.
"""

from __future__ import annotations

import threading
import time
from collections import defaultdict, deque
from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel
from sqlalchemy import Connection, text

from proptech_api.identity.access import Caller, _require_admin, caller, transaction
from proptech_api.reference.db import get_connection
from proptech_api.shared_kernel.client import client_source

router = APIRouter(prefix="/api/v1", tags=["analytics"])

Step = Literal["LANDING_VIEW", "REGISTER_START"]
EVENTS_PER_HOUR = 30            # per source and step; a person loads the landing page a few times at most
# shortcut: in-process budget like the contact form and share links; move to the shared store with FU-9.
_recent: dict[tuple[str, str], deque[float]] = defaultdict(deque)
_lock = threading.Lock()
TARGETS = {"SI-1": 0.60, "SI-3": 0.70}       # PRD section 6, ratified 2026-08-19


def _allow(key: tuple[str, str]) -> bool:
    now = time.monotonic()
    with _lock:
        q = _recent[key]
        while q and now - q[0] > 3600:
            q.popleft()
        if not q:                                  # drop idle sources so many addresses cannot grow memory
            _recent.pop(key, None)
            q = _recent[key]
        if len(q) >= EVENTS_PER_HOUR:
            return False
        q.append(now)
        return True


@router.post("/funnel/{step}", status_code=204, response_class=Response,
             responses={429: {"description": "TOO_MANY: try again later"}})
def count_step(step: Step, request: Request, conn: Connection = Depends(get_connection)) -> Response:
    """No sign-in and no body: add one to today's count for this step."""
    if not _allow((client_source(request), step)):
        raise HTTPException(status_code=429, detail={"code": "TOO_MANY", "detail": "too many events; try again later"})
    with transaction(conn):
        conn.execute(text("""
            INSERT INTO analytics.funnel_daily (day, step, count) VALUES (current_date, :s, 1)
            ON CONFLICT (day, step) DO UPDATE SET count = analytics.funnel_daily.count + 1"""), {"s": step})
    return Response(status_code=204)


class Kpi(BaseModel):
    value: float | None          # None when the denominator is 0
    target: float
    numerator: int
    denominator: int


class Funnel(BaseModel):
    since: date
    until: date
    stops: dict[str, int]
    kpis: dict[str, Kpi]


STOPS = ("landing_view", "register_start", "account_created", "profile_completed", "asset_registered",
         "valuation_requested")
STOPS_SQL = """
    WITH cohort AS (SELECT id FROM identity_projection.account WHERE created_at::date BETWEEN :a AND :b),
    owner_requests AS (
        SELECT e.id, e.outcome FROM valuation.evaluation e
        WHERE e.evaluation_type = 'AUTOMATED_INDICATIVE' AND e.created_at::date BETWEEN :a AND :b)
    SELECT
      (SELECT coalesce(sum(count), 0) FROM analytics.funnel_daily
        WHERE step = 'LANDING_VIEW' AND day BETWEEN :a AND :b) AS landing_view,
      (SELECT coalesce(sum(count), 0) FROM analytics.funnel_daily
        WHERE step = 'REGISTER_START' AND day BETWEEN :a AND :b) AS register_start,
      (SELECT count(*) FROM cohort) AS account_created,
      (SELECT count(*) FROM cohort k WHERE EXISTS (SELECT 1 FROM customer.person p WHERE p.account_id = k.id)
        AND (SELECT count(DISTINCT document) FROM customer.consent c
             WHERE c.account_id = k.id AND c.document IN ('TERMS', 'PRIVACY')) = 2) AS profile_completed,
      (SELECT count(*) FROM cohort k
        WHERE EXISTS (SELECT 1 FROM asset.asset x WHERE x.created_by_account = k.id)) AS asset_registered,
      (SELECT count(*) FROM cohort k WHERE EXISTS (SELECT 1 FROM valuation.evaluation e
        WHERE e.requested_by_account = k.id AND e.evaluation_type = 'AUTOMATED_INDICATIVE')) AS valuation_requested,
      (SELECT count(*) FROM owner_requests) AS requests,
      (SELECT count(*) FROM owner_requests r WHERE r.outcome = 'ISSUED' OR EXISTS (
        SELECT 1 FROM valuation.evaluation n WHERE n.supersedes_id = r.id
          AND n.evaluation_type = 'PROFESSIONAL_REVIEW' AND n.outcome = 'ISSUED')) AS requests_issued
"""


def _kpi(name: str, num: int, den: int) -> Kpi:
    return Kpi(value=round(num / den, 4) if den else None, target=TARGETS[name], numerator=num, denominator=den)


@router.get("/admin/funnel", response_model=Funnel)
def funnel(days: int = Query(default=30, ge=1, le=366), c: Caller = Depends(caller),
           conn: Connection = Depends(get_connection)) -> Funnel:
    """Platform admin: the route from landing page to an issued valuation, and SI-1 and SI-3, over the last days."""
    _require_admin(c)
    until = date.today()
    since = until - timedelta(days=days - 1)
    r = conn.execute(text(STOPS_SQL), {"a": since, "b": until}).one()._mapping
    return Funnel(since=since, until=until, stops={k: int(r[k]) for k in STOPS}, kpis={
        "SI-1": _kpi("SI-1", int(r["account_created"]), int(r["register_start"])),
        "SI-3": _kpi("SI-3", int(r["requests_issued"]), int(r["requests"]))})
