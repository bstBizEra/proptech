"""Database access for read-mostly reference data (TF-001 §2: SQLAlchemy 2.x Core)."""

from __future__ import annotations

import os
from collections.abc import Iterator
from functools import lru_cache

from sqlalchemy import Connection, Engine, create_engine


@lru_cache(maxsize=1)
def engine() -> Engine:
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise RuntimeError("DATABASE_URL is not set")
    return create_engine(url, pool_pre_ping=True)


def get_connection() -> Iterator[Connection]:
    """FastAPI dependency: one connection per request, read-only transaction."""
    with engine().connect() as conn:
        yield conn
