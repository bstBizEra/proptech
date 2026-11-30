"""Background worker (WP-0098, BPP-BE-001 BE-13, decision B-2).

One pass: bury jobs whose worker died on their last attempt, keep one scheduled job queued per kind, then claim
and run due jobs until none is left or the pass limit is reached. Each job runs in its own transaction after the
claim has committed, so a crash leaves it RUNNING until its lease expires and another worker takes it.
Start it with `python -m proptech_api.worker` (off unless WORKER_ENABLED=1).
"""

from __future__ import annotations

from sqlalchemy import Connection, text

from proptech_api.identity.access import transaction
from proptech_api.worker import handlers, queue
from proptech_api.worker.handlers import HANDLERS, SCHEDULE, Handler

__all__ = ["handlers", "queue", "run_once", "schedule"]


def schedule(conn: Connection, intervals: dict[str, int]) -> None:
    """Queue each kind once: due now the first time, then its interval after the last run that finished."""
    for kind, seconds in intervals.items():
        with transaction(conn):
            conn.execute(text(f"""
                INSERT INTO workflow.job (kind, dedupe_key, run_after)
                SELECT :k, :k, greatest(now(), coalesce(
                    (SELECT max(finished_at) FROM workflow.job WHERE kind = :k AND status = 'DONE')
                    + make_interval(secs => :s), now()))
                ON CONFLICT (kind, dedupe_key) WHERE {queue.UNFINISHED} DO NOTHING"""), {"k": kind, "s": seconds})


def run_once(conn: Connection, worker_id: str, registry: dict[str, Handler] = HANDLERS,
             intervals: dict[str, int] | None = None, max_jobs: int = 20) -> int:
    """Run one pass; returns how many jobs finished DONE."""
    with transaction(conn):
        queue.bury_expired(conn)
    schedule(conn, SCHEDULE if intervals is None else intervals)
    done = 0
    for _ in range(max_jobs):
        with transaction(conn):
            job = queue.claim(conn, worker_id, list(registry))
        if job is None:
            break
        try:
            with transaction(conn):
                registry[job.kind](conn, job.payload)
                ok = queue.complete(conn, job.id, worker_id)
        except Exception as exc:  # any handler failure is retried; only the class name is kept
            with transaction(conn):
                queue.fail(conn, job.id, worker_id, type(exc).__name__)
            continue
        done += ok
    return done
