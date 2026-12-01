"""What the worker can run (WP-0098). Each handler takes (conn, payload) and must be safe to run twice."""

from __future__ import annotations

from typing import Callable

from sqlalchemy import Connection

from proptech_api.contact.purge import purge_expired
from proptech_api.evidence.rescan import rescan
from proptech_api.evidence.scanner import get_scanner
from proptech_api.evidence.storage import _configured


class NotConfigured(Exception):
    """A dependency the handler needs (S3, ClamAV) has no settings; the job is retried later."""


def evidence_rescan(conn: Connection, payload: dict) -> dict:
    store, scanner = _configured(), get_scanner()
    if store is None or scanner is None:
        raise NotConfigured
    return rescan(conn, store, scanner, int(payload.get("limit", 50)))


def contact_purge(conn: Connection, payload: dict) -> dict:
    return {"deleted": purge_expired(conn)}


Handler = Callable[[Connection, dict], object]
HANDLERS: dict[str, Handler] = {"evidence.rescan": evidence_rescan, "contact.purge": contact_purge}
# Seconds between scheduled runs: rescans pick up uploads made while ClamAV was down; purge keeps the 12-month promise.
SCHEDULE: dict[str, int] = {"evidence.rescan": 300, "contact.purge": 86400}
