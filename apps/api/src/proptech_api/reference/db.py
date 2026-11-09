"""Database access (TF-001 §2: SQLAlchemy 2.x Core) and the per-request connection (WP-0046).

Why get_connection is shaped this way: request handlers are synchronous and run on the shared worker threads
(40 by default). A synchronous `yield` dependency also takes AND returns its connection on those threads. Under
a burst (WP-0045: 300 virtual users) every worker thread was waiting for a pooled connection, while the
connections were held by finished requests whose clean-up needed a worker thread to return them. Nothing was
ever returned: the API stopped answering, /health included, and did not recover when the traffic stopped.

So, per request:
  1. wait for a free connection in the event loop, on a semaphore sized to the pool (no thread held while
     waiting); give up after DB_ACQUIRE_TIMEOUT_S with 503 "busy" and Retry-After, never queue without end;
  2. take and return the connection on a small thread set of its own, so returning one never waits behind
     request work; a slot from step 1 guarantees the pool has a connection, so taking one does not block.
Handlers keep running on the shared threads and never wait for the pool.
"""

from __future__ import annotations

import asyncio
import os
from collections.abc import AsyncIterator
from functools import lru_cache

import anyio
from anyio import to_thread
from fastapi import HTTPException
from sqlalchemy import Connection, Engine, create_engine

DB_POOL_SIZE = int(os.environ.get("DB_POOL_SIZE", "5"))
DB_MAX_OVERFLOW = int(os.environ.get("DB_MAX_OVERFLOW", "10"))
DB_ACQUIRE_TIMEOUT_S = float(os.environ.get("DB_ACQUIRE_TIMEOUT_S", "10"))   # below the BFF's 20 s read deadline


@lru_cache(maxsize=1)
def engine() -> Engine:
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise RuntimeError("DATABASE_URL is not set")
    return create_engine(url, pool_pre_ping=True, pool_size=DB_POOL_SIZE, max_overflow=DB_MAX_OVERFLOW)


def capacity(eng: Engine) -> int:
    """Connections the pool can hand out at once (pool size + overflow)."""
    return eng.pool.size() + max(eng.pool._max_overflow, 0)   # noqa: SLF001 - SQLAlchemy exposes no public getter


_gates: dict[int, tuple[asyncio.AbstractEventLoop, Engine, anyio.Semaphore, anyio.CapacityLimiter]] = {}


def _gate(eng: Engine) -> tuple[anyio.Semaphore, anyio.CapacityLimiter]:
    """One semaphore and one connection-thread limiter per (event loop, engine); tests run several loops."""
    loop = asyncio.get_running_loop()
    key = id(loop)
    got = _gates.get(key)
    if got is None or got[0] is not loop or got[1] is not eng:
        n = capacity(eng)
        got = (loop, eng, anyio.Semaphore(n), anyio.CapacityLimiter(n))
        _gates[key] = got
    return got[2], got[3]


async def get_connection() -> AsyncIterator[Connection]:
    """FastAPI dependency: one connection per request, returned on every path (see the module docstring)."""
    eng = engine()
    slots, threads = _gate(eng)
    try:
        with anyio.fail_after(DB_ACQUIRE_TIMEOUT_S):
            await slots.acquire()
    except TimeoutError:
        raise HTTPException(status_code=503, detail={"code": "SERVICE_BUSY",
                            "detail": "the service is busy; try again shortly"}, headers={"Retry-After": "5"}) from None
    try:
        conn = await to_thread.run_sync(eng.connect, limiter=threads)
        try:
            yield conn
        finally:
            await to_thread.run_sync(conn.close, limiter=threads)
    finally:
        slots.release()
