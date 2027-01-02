"""Writing a notification (WP-0025). Called inside the transaction that records the decision, so a
decision and its notification commit or fail together. No dependency on any router (no cycles)."""

from __future__ import annotations

import uuid
from typing import Literal

from sqlalchemy import Connection, text

Kind = Literal["ASSET_CLAIM_DECIDED", "ASSET_REQUEST_DECIDED", "ASSET_PARTY_ADDED", "MANDATE_DECIDED", "VALUATION_REVIEWED",
               "STAFF_ROLE_DECIDED", "CONTACT_RECEIVED", "STAFF_ROLE_EXPIRING", "VALUATION_REVIEW_NEEDED",
               "VALUATION_PROPOSED", "STAFF_ROLE_PROPOSED", "POST_RECEIVED", "POST_DECIDED",
               "PLOT_REQUESTED", "PLOT_REQUEST_DECIDED", "SUBSCRIPTION_REQUESTED", "SUBSCRIPTION_DECIDED"]
LinkType = Literal["ASSET", "EVALUATION", "ORGANIZATION"]
OPENABLE = {"VERIFIED", "ISSUED", "DECLINED"}


def notify(conn: Connection, recipient: uuid.UUID, kind: Kind, outcome: str, subject_id: uuid.UUID,
           link_type: LinkType | None = None, link_id: uuid.UUID | None = None) -> None:
    """Record one notification in the caller's transaction. Links are dropped unless the outcome opens them."""
    if outcome not in OPENABLE:
        link_type = link_id = None
    conn.execute(text("""
        INSERT INTO outbox.notification (recipient_account, kind, outcome, subject_id, link_type, link_id)
        VALUES (:r, :k, :o, :s, :lt, :li)
        ON CONFLICT ON CONSTRAINT notification_once DO NOTHING
    """), {"r": recipient, "k": kind, "o": outcome, "s": subject_id, "lt": link_type, "li": link_id})


