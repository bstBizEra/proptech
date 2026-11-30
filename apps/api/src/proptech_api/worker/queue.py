"""The job queue on workflow.job (WP-0098): enqueue, claim with a lease, complete, fail with backoff, bury."""

from __future__ import annotations

import json
import uuid
from dataclasses import dataclass

from sqlalchemy import Connection, text

LEASE_SECONDS = 300
BACKOFF_BASE_SECONDS = 30
BACKOFF_MAX_SECONDS = 3600
UNFINISHED = "status IN ('QUEUED', 'RUNNING') AND dedupe_key IS NOT NULL"


@dataclass(frozen=True)
class Job:
    id: uuid.UUID
    kind: str
    payload: dict
    attempts: int
    max_attempts: int


def enqueue(conn: Connection, kind: str, payload: dict | None = None, *, dedupe_key: str | None = None,
            delay_seconds: int = 0, max_attempts: int = 5) -> uuid.UUID | None:
    """Queue a job; None when an unfinished job with the same (kind, dedupe_key) already exists."""
    return conn.execute(text(f"""
        INSERT INTO workflow.job (kind, payload, dedupe_key, run_after, max_attempts)
        VALUES (:k, CAST(:p AS jsonb), :d, now() + make_interval(secs => :s), :m)
        ON CONFLICT (kind, dedupe_key) WHERE {UNFINISHED} DO NOTHING RETURNING id"""),
        {"k": kind, "p": json.dumps(payload or {}), "d": dedupe_key, "s": delay_seconds, "m": max_attempts}).scalar()


def claim(conn: Connection, worker_id: str, kinds: list[str], lease_seconds: int = LEASE_SECONDS) -> Job | None:
    """Take the oldest due job of these kinds, or one whose lease expired; SKIP LOCKED keeps workers apart."""
    row = conn.execute(text("""
        UPDATE workflow.job SET status = 'RUNNING', attempts = attempts + 1, lease_owner = :w,
               lease_expires_at = now() + make_interval(secs => :l), started_at = now()
        WHERE id = (SELECT id FROM workflow.job
                    WHERE kind = ANY(:k) AND attempts < max_attempts
                      AND ((status = 'QUEUED' AND run_after <= now()) OR (status = 'RUNNING' AND lease_expires_at < now()))
                    ORDER BY run_after, created_at LIMIT 1 FOR UPDATE SKIP LOCKED)
        RETURNING id, kind, payload, attempts, max_attempts"""),
        {"w": worker_id, "k": list(kinds), "l": lease_seconds}).first()
    return Job(**row._mapping) if row else None


def complete(conn: Connection, job_id: uuid.UUID, worker_id: str) -> bool:
    """Mark DONE; False when the lease was lost to another worker (that worker's result stands)."""
    return conn.execute(text("""
        UPDATE workflow.job SET status = 'DONE', finished_at = now(), lease_owner = NULL, lease_expires_at = NULL
        WHERE id = :j AND status = 'RUNNING' AND lease_owner = :w"""), {"j": job_id, "w": worker_id}).rowcount == 1


def fail(conn: Connection, job_id: uuid.UUID, worker_id: str, error: str) -> bool:
    """Requeue with exponential backoff, or DEAD after max_attempts. `error` is a class name, never a message."""
    return conn.execute(text("""
        UPDATE workflow.job SET last_error = :e, lease_owner = NULL, lease_expires_at = NULL,
               status = CASE WHEN attempts >= max_attempts THEN 'DEAD' ELSE 'QUEUED' END,
               finished_at = CASE WHEN attempts >= max_attempts THEN now() END,
               run_after = now() + make_interval(secs => least(:base * power(2, attempts - 1), :cap))
        WHERE id = :j AND status = 'RUNNING' AND lease_owner = :w"""),
        {"j": job_id, "w": worker_id, "e": error, "base": BACKOFF_BASE_SECONDS, "cap": BACKOFF_MAX_SECONDS}
    ).rowcount == 1


def bury_expired(conn: Connection) -> int:
    """A job whose worker died on its last attempt can never be claimed again: mark it DEAD."""
    return conn.execute(text("""
        UPDATE workflow.job SET status = 'DEAD', finished_at = now(), last_error = 'LeaseExpired',
               lease_owner = NULL, lease_expires_at = NULL
        WHERE status = 'RUNNING' AND lease_expires_at < now() AND attempts >= max_attempts""")).rowcount
