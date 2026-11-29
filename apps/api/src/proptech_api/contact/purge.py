"""Delete contact messages past their retention date (WP-0058).

    python -m proptech_api.contact.purge

The Contact page promises that a message is kept for at most 12 months (migration 0017 sets
expires_at). Run this daily (cron, Task Scheduler or a platform job) so expired messages are
deleted even when nobody sends or reads messages; the API also purges on every send and inbox read.
Exit code: 0 done.
"""

from __future__ import annotations

import sys

from sqlalchemy import Connection, text

from proptech_api.reference.db import engine


def purge_expired(conn: Connection) -> int:
    """Delete expired messages in the caller's transaction; returns how many were deleted."""
    return conn.execute(text("DELETE FROM contact.enquiry WHERE expires_at < now()")).rowcount


def main() -> int:
    with engine().begin() as conn:
        print({"deleted": purge_expired(conn)})
    return 0


if __name__ == "__main__":
    sys.exit(main())
