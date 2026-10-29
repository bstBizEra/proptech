"""Push delivery of in-app notifications (WP-0026). Run as a worker:

    python -m proptech_api.notifications.dispatch           # loop
    python -m proptech_api.notifications.dispatch --once    # one pass (cron, tests, operations)

Switched off unless a provider credential exists (PUSH_PROVIDER=expo and EXPO_ACCESS_TOKEN): without
it the worker exits without touching the database, so nothing is dropped and nothing is marked
sent. `outbox.notification` stays the source of truth; `outbox.push_dispatch` records delivery.

Per notification, in its own short transaction, holding a SKIP LOCKED row lock so several workers
never send the same notice twice:
- read in the app already → READ; older than PUSH_WINDOW → STALE; no live phone that was registered
  when the notice was made → NO_DEVICE (turning push on never replays the backlog);
- otherwise one generic message per live phone, in the account's language — never the content,
  which may sit on a shared lock screen — with only the notification id as data;
- a phone the provider no longer knows is revoked; a transient failure retries with exponential
  backoff up to MAX_ATTEMPTS, then FAILED; a rejected credential halts the run (circuit breaker)
  and leaves every notice PENDING for when the credential is fixed.
"""

from __future__ import annotations

import json
import os
import sys
import time
import urllib.error
import urllib.request
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Protocol

from sqlalchemy import Connection, text

PUSH_WINDOW = timedelta(hours=24)
MAX_ATTEMPTS = 5
TEXT = {"lo": ("PropTech", "ທ່ານມີການແຈ້ງເຕືອນໃໝ່"), "en": ("PropTech", "You have an update")}
RETRYABLE = {"NETWORK", "MessageRateExceeded", "ProviderError"}


@dataclass(frozen=True)
class PushMessage:
    to: str
    title: str
    body: str
    data: dict


@dataclass(frozen=True)
class PushResult:
    ok: bool
    error: str | None = None          # provider code: DeviceNotRegistered, MessageRateExceeded, ...


class CredentialRejected(Exception):
    """The provider refused our credential: stop sending, keep everything PENDING."""


class PushSender(Protocol):
    def send(self, messages: list[PushMessage]) -> list[PushResult]: ...


class ExpoPushSender:
    """Expo push API (https://docs.expo.dev/push-notifications/sending-notifications/)."""

    URL = "https://exp.host/--/api/v2/push/send"

    def __init__(self, access_token: str, timeout: float = 10.0) -> None:
        self.access_token, self.timeout = access_token, timeout

    def send(self, messages: list[PushMessage]) -> list[PushResult]:
        body = json.dumps([{"to": m.to, "title": m.title, "body": m.body, "data": m.data, "sound": "default"}
                           for m in messages]).encode()
        req = urllib.request.Request(self.URL, data=body, method="POST", headers={
            "Content-Type": "application/json", "Accept": "application/json",
            "Authorization": f"Bearer {self.access_token}"})
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as r:   # noqa: S310 (fixed https URL)
                tickets = json.load(r).get("data", [])
        except urllib.error.HTTPError as e:
            if e.code in (401, 403):
                raise CredentialRejected(f"push provider refused the credential ({e.code})") from None
            return [PushResult(False, "ProviderError")] * len(messages)
        except (urllib.error.URLError, TimeoutError, ValueError):
            return [PushResult(False, "NETWORK")] * len(messages)
        if len(tickets) != len(messages):
            return [PushResult(False, "ProviderError")] * len(messages)
        results = []
        for t in tickets:
            if t.get("status") == "ok":
                results.append(PushResult(True))
            else:
                code = (t.get("details") or {}).get("error") or "ProviderError"
                if code == "InvalidCredentials":
                    raise CredentialRejected("push provider refused the credential")
                results.append(PushResult(False, str(code)[:64]))
        return results


def sender_from_env(env: dict | None = None) -> PushSender | None:
    env = os.environ if env is None else env
    if env.get("PUSH_PROVIDER") == "expo" and env.get("EXPO_ACCESS_TOKEN"):
        return ExpoPushSender(env["EXPO_ACCESS_TOKEN"])
    return None                                                        # fail closed: delivery off


def backoff(attempts: int) -> timedelta:
    return timedelta(minutes=2 ** attempts)                            # 2, 4, 8, 16 min


def enqueue(conn: Connection, now: datetime) -> None:
    """Give every notification a dispatch row: PENDING if recent, STALE if older than the window."""
    conn.execute(text("""
        INSERT INTO outbox.push_dispatch (notification_id, status, next_attempt_at)
        SELECT n.id, CASE WHEN n.created_at > :cutoff THEN 'PENDING' ELSE 'STALE' END, :now
        FROM outbox.notification n
        WHERE NOT EXISTS (SELECT 1 FROM outbox.push_dispatch d WHERE d.notification_id = n.id)
        ON CONFLICT (notification_id) DO NOTHING
    """), {"cutoff": now - PUSH_WINDOW, "now": now})


def _finish(conn: Connection, nid: uuid.UUID, status: str, now: datetime, devices: int = 0, error: str | None = None):
    conn.execute(text("""UPDATE outbox.push_dispatch SET status = :s, devices = :d, last_error = :e, updated_at = :now
                         WHERE notification_id = :n"""), {"s": status, "d": devices, "e": error, "now": now, "n": nid})


def run_once(conn: Connection, sender: PushSender, now: datetime | None = None, batch: int = 50) -> dict[str, int]:
    """One pass. Returns counts by outcome (and `halted` when the credential was refused)."""
    now = now or datetime.now(timezone.utc)
    counts: dict[str, int] = {}
    with _tx(conn):
        enqueue(conn, now)
    for _ in range(batch):
        tx = conn.begin_nested() if conn.in_transaction() else conn.begin()
        try:
            row = conn.execute(text("""
                SELECT d.notification_id, d.attempts, n.recipient_account, n.read_at, n.created_at, a.preferred_language
                FROM outbox.push_dispatch d
                JOIN outbox.notification n ON n.id = d.notification_id
                JOIN identity_projection.account a ON a.id = n.recipient_account
                WHERE d.status = 'PENDING' AND d.next_attempt_at <= :now
                ORDER BY d.next_attempt_at, d.notification_id
                FOR UPDATE OF d SKIP LOCKED LIMIT 1
            """), {"now": now}).first()
            outcome = _deliver(conn, sender, row, now) if row is not None else None
        except BaseException:
            tx.rollback()
            raise
        if outcome is None or outcome == "halted":
            tx.rollback()                                  # nothing to do, or the credential was refused
            if outcome:
                counts[outcome] = 1
            break
        tx.commit()
        counts[outcome] = counts.get(outcome, 0) + 1
    return counts


def _tx(conn: Connection):
    return conn.begin_nested() if conn.in_transaction() else conn.begin()


def _deliver(conn: Connection, sender: PushSender, row, now: datetime) -> str:
    nid = row.notification_id
    if row.read_at is not None:
        _finish(conn, nid, "READ", now)
        return "READ"
    if row.created_at <= now - PUSH_WINDOW:
        _finish(conn, nid, "STALE", now)
        return "STALE"
    # Only phones that were registered when the notice was made: turning push on never replays history.
    devices = conn.execute(text("""SELECT id, token FROM outbox.push_device
                                   WHERE account_id = :a AND revoked_at IS NULL AND created_at <= :made
                                   ORDER BY created_at"""),
                           {"a": row.recipient_account, "made": row.created_at}).all()
    if not devices:
        _finish(conn, nid, "NO_DEVICE", now)
        return "NO_DEVICE"
    title, body = TEXT.get(row.preferred_language, TEXT["lo"])
    messages = [PushMessage(d.token, title, body, {"notification_id": str(nid), "url": "/notifications"}) for d in devices]
    try:
        results = sender.send(messages)
    except CredentialRejected:
        return "halted"
    delivered, errors = 0, []
    for d, r in zip(devices, results):
        if r.ok:
            delivered += 1
        elif r.error == "DeviceNotRegistered":
            conn.execute(text("""UPDATE outbox.push_device SET revoked_at = :now, revoked_reason = 'NOT_REGISTERED'
                                 WHERE id = :d AND revoked_at IS NULL"""), {"now": now, "d": d.id})
            errors.append(r.error)
        else:
            errors.append(r.error or "ProviderError")
    if delivered:
        _finish(conn, nid, "SENT", now, devices=delivered)
        return "SENT"
    retryable = [e for e in errors if e in RETRYABLE]
    if not retryable:                                   # every phone is gone or refused this message for good
        _finish(conn, nid, "NO_DEVICE" if set(errors) == {"DeviceNotRegistered"} else "FAILED", now, error=errors[0])
        return "NO_DEVICE" if set(errors) == {"DeviceNotRegistered"} else "FAILED"
    attempts = row.attempts + 1
    if attempts >= MAX_ATTEMPTS:
        conn.execute(text("""UPDATE outbox.push_dispatch SET attempts = :n WHERE notification_id = :i"""),
                     {"n": attempts, "i": nid})
        _finish(conn, nid, "FAILED", now, error=retryable[0])
        return "FAILED"
    conn.execute(text("""UPDATE outbox.push_dispatch SET attempts = :n, next_attempt_at = :at, last_error = :e,
                         updated_at = :now WHERE notification_id = :i"""),
                 {"n": attempts, "at": now + backoff(attempts), "e": retryable[0], "now": now, "i": nid})
    return "RETRY"


def main(argv: list[str]) -> int:
    sender = sender_from_env()
    if sender is None:
        print("push delivery disabled: set PUSH_PROVIDER=expo and EXPO_ACCESS_TOKEN to enable", file=sys.stderr)
        return 0
    from proptech_api.reference.db import engine
    interval = float(os.environ.get("PUSH_INTERVAL_SECONDS", "15"))
    while True:
        with engine().connect() as conn:
            counts = run_once(conn, sender)
        print(json.dumps({"at": datetime.now(timezone.utc).isoformat(timespec="seconds"), **counts}), flush=True)
        if "--once" in argv or counts.get("halted"):
            return 1 if counts.get("halted") else 0
        time.sleep(interval)


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
