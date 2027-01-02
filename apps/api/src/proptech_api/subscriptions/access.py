"""Does this person need a subscription for a service, and do they have one (WP-0163, ADR-0005)?

A service needs one only while an open plan sells it, so with no plan everything stays open. A subscription keeps
working until its end even after its plan closed.
"""

from __future__ import annotations

import uuid
from typing import Literal

from fastapi import HTTPException
from sqlalchemy import Connection, text

Service = Literal["VALUATION", "POSTS", "LAND_PROJECTS", "PRICES"]
NEEDED = {402: {"description": "SUBSCRIPTION_NEEDED: an open plan sells this service and the caller has no running subscription to it"}}


def require_service(conn: Connection, account_id: uuid.UUID, service: Service) -> None:
    if conn.execute(text("""
        SELECT EXISTS (SELECT 1 FROM subscriptions.plan WHERE closed_at IS NULL AND :s = ANY(services))
           AND NOT EXISTS (SELECT 1 FROM subscriptions.subscription u JOIN subscriptions.plan p ON p.id = u.plan_id
                           WHERE u.account_id = :a AND u.status = 'ACTIVE' AND :s = ANY(p.services)
                             AND now() >= u.starts_at AND now() < u.ends_at)"""), {"s": service, "a": account_id}).scalar():
        raise HTTPException(status_code=402, detail={"code": "SUBSCRIPTION_NEEDED", "detail": "this service needs a subscription",
                                                     "service": service})
