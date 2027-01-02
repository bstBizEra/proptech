"""Staff inbox (WP-0120, slice S3 of docs/design/backoffice/plan.md; API audit 4.1, BA-01).

One read-only call returns, for each review queue a platform admin works, how many items wait and since when.
The list endpoints stop at 200 rows, so counting their rows under-reported long queues; these are true counts.
Each count uses the same filter as its list endpoint, so the dashboard and the queue never disagree. No items,
no names: counts and one timestamp per queue. Decisions stay on the existing POST routes.
"""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends
from sqlalchemy import Connection, text

from proptech_api.identity.access import Caller, _require_admin, caller
from proptech_api.reference.db import get_connection
from proptech_api.shared_kernel.schemas import Strict

router = APIRouter(prefix="/api/v1/admin", tags=["admin-staff"])

QueueName = Literal["mandates", "organizations", "asset_claims", "link_requests", "posts"]


class StaffInboxQueue(Strict):
    queue: QueueName
    count: int
    oldest_at: datetime | None


class StaffInbox(Strict):
    queues: list[StaffInboxQueue]


# Filters mirror admin_list_mandates and admin_list_organizations (company/router.py) and list_claims
# (asset/admin.py) with status CLAIMED and REQUESTED, and admin_list_posts (posts/router.py).
_COUNTS = text("""
    SELECT 'mandates' AS queue, count(*) AS count, min(m.granted_at) AS oldest_at
    FROM customer.representative_mandate m WHERE m.status = 'CLAIMED'
    UNION ALL
    SELECT 'organizations', count(*), min(pa.created_at)
    FROM customer.organization o JOIN customer.party pa ON pa.id = o.party_id
    WHERE pa.verification_level = 'BASIC' AND pa.status = 'ACTIVE'
    UNION ALL
    SELECT 'asset_claims', count(*), min(r.created_at) FROM asset.party_relationship r WHERE r.status = 'CLAIMED'
    UNION ALL
    SELECT 'link_requests', count(*), min(r.created_at) FROM asset.party_relationship r WHERE r.status = 'REQUESTED'
    UNION ALL
    SELECT 'posts', count(*), min(o.updated_at) FROM posts.post o WHERE o.status = 'PENDING'
""")


@router.get("/inbox", response_model=StaffInbox)
def inbox(c: Caller = Depends(caller), conn: Connection = Depends(get_connection)) -> StaffInbox:
    _require_admin(c)
    return StaffInbox(queues=[StaffInboxQueue(**r._mapping) for r in conn.execute(_COUNTS)])
