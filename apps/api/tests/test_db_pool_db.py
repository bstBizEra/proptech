"""The API survives a burst larger than its connection pool and recovers by itself (WP-0046).

WP-0045's stress step (300 virtual users) found the API stopped answering for good: every worker thread
waited for a pooled connection while finished requests needed a worker thread to give theirs back. These
tests rebuild that situation in miniature (a 2-connection pool, 3 worker threads, 40 simultaneous requests)
and require that every request gets an answer (200, or 503 "busy" after the acquire timeout, never a hang or
a 500), that no connection is left checked out, and that the next request is served at once.

Needs TEST_DATABASE_URL (a migrated database); skipped without it.
"""

import asyncio
import os
import time

import pytest

DB_URL = os.environ.get("TEST_DATABASE_URL")
if not DB_URL:
    if os.environ.get("REQUIRE_DB") == "1":
        raise RuntimeError("REQUIRE_DB=1 but TEST_DATABASE_URL is not set")
    pytest.skip("TEST_DATABASE_URL not set", allow_module_level=True)

import anyio.to_thread  # noqa: E402
import httpx  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402

from proptech_api.main import app  # noqa: E402
from proptech_api.reference import db  # noqa: E402

BURST = 40


@pytest.fixture
def tiny_pool(monkeypatch):
    eng = create_engine(DB_URL, pool_size=2, max_overflow=0, pool_timeout=2)
    monkeypatch.setattr(db, "engine", lambda: eng)
    monkeypatch.setattr(db, "DB_ACQUIRE_TIMEOUT_S", 3.0, raising=False)   # absent before WP-0046
    app.dependency_overrides.pop(db.get_connection, None)
    yield eng
    eng.dispose()


async def _burst(path: str) -> tuple[list[int], float]:
    limiter = anyio.to_thread.current_default_thread_limiter()
    saved = limiter.total_tokens
    limiter.total_tokens = 3                                    # far fewer threads than requests, as under load
    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
            t0 = time.perf_counter()
            rs = await asyncio.wait_for(asyncio.gather(*(c.get(path) for _ in range(BURST))), timeout=60)
            return [r.status_code for r in rs], time.perf_counter() - t0
    finally:
        limiter.total_tokens = saved


def test_a_burst_larger_than_the_pool_is_answered_and_leaves_no_connection_held(tiny_pool):
    statuses, elapsed = asyncio.run(_burst("/api/v1/reference/provinces"))
    assert set(statuses) <= {200, 503}, f"unexpected answers {sorted(set(statuses))}"
    assert statuses.count(200) > 0
    assert tiny_pool.pool.checkedout() == 0, "a connection was not returned"
    assert elapsed < 45, f"the burst took {elapsed:.1f} s"


def test_the_api_serves_the_next_request_at_once_after_a_burst(tiny_pool):
    asyncio.run(_burst("/api/v1/reference/provinces"))
    t0 = time.perf_counter()
    statuses, _ = asyncio.run(_burst_one())
    assert statuses == [200]
    assert time.perf_counter() - t0 < 2


async def _burst_one() -> tuple[list[int], float]:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
        r = await asyncio.wait_for(c.get("/api/v1/reference/provinces"), timeout=10)
        return [r.status_code], 0.0


def test_a_request_that_cannot_get_a_connection_in_time_is_told_to_retry(tiny_pool, monkeypatch):
    monkeypatch.setattr(db, "DB_ACQUIRE_TIMEOUT_S", 0.2)

    async def hold_both_then_ask() -> httpx.Response:
        held = [tiny_pool.connect(), tiny_pool.connect()]          # the whole pool, outside any request
        slots, _ = db._gate(tiny_pool)
        for _ in range(2):
            await slots.acquire()
        try:
            transport = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
                return await asyncio.wait_for(c.get("/api/v1/reference/provinces"), timeout=10)
        finally:
            for _ in range(2):
                slots.release()
            for h in held:
                h.close()

    r = asyncio.run(hold_both_then_ask())
    assert r.status_code == 503
    assert r.headers.get("Retry-After") == "5"
    assert r.json()["detail"]["code"] == "SERVICE_BUSY"
    assert tiny_pool.pool.checkedout() == 0
