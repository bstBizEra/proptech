"""What the worker can run (WP-0098). Each handler takes (conn, payload) and must be safe to run twice."""

from __future__ import annotations

from typing import Callable

from sqlalchemy import Connection

from proptech_api.contact.purge import purge_expired
from proptech_api.evidence.rescan import rescan
from proptech_api.evidence.scanner import get_scanner
from proptech_api.evidence.storage import _configured
from proptech_api.staff.reminders import remind_expiring


class NotConfigured(Exception):
    """A dependency the handler needs (S3, ClamAV) has no settings; the job is retried later."""


def evidence_rescan(conn: Connection, payload: dict) -> dict:
    store, scanner = _configured(), get_scanner()
    if store is None or scanner is None:
        raise NotConfigured
    return rescan(conn, store, scanner, int(payload.get("limit", 50)))


def contact_purge(conn: Connection, payload: dict) -> dict:
    return {"deleted": purge_expired(conn)}


def staff_expiry_reminders(conn: Connection, payload: dict) -> dict:
    return remind_expiring(conn)


Handler = Callable[[Connection, dict], object]
HANDLERS: dict[str, Handler] = {"evidence.rescan": evidence_rescan, "contact.purge": contact_purge,
                                "staff.expiry_reminders": staff_expiry_reminders}
# Seconds between scheduled runs: rescans pick up uploads made while ClamAV was down; purge keeps the 12-month promise.
# WP-0106: grant expiry reminders daily.
SCHEDULE: dict[str, int] = {"evidence.rescan": 300, "contact.purge": 86400, "staff.expiry_reminders": 86400}
