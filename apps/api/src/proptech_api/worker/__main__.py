"""Run the background worker until stopped (WP-0098).

    WORKER_ENABLED=1 python -m proptech_api.worker

Off by default: without WORKER_ENABLED=1 it exits at once and never connects. WORKER_POLL_SECONDS (default 10)
is the pause after a pass that found nothing to do. Exit code: 0.
"""

from __future__ import annotations

import os
import socket
import sys
import time

from proptech_api.reference.db import engine
from proptech_api.worker import run_once


def main() -> int:
    if os.environ.get("WORKER_ENABLED") != "1":
        print("worker disabled: set WORKER_ENABLED=1 to run it", file=sys.stderr)
        return 0
    worker_id = f"{socket.gethostname()}:{os.getpid()}"
    poll = float(os.environ.get("WORKER_POLL_SECONDS", "10"))
    with engine().connect() as conn:
        try:
            while True:
                if run_once(conn, worker_id) == 0:
                    time.sleep(poll)
        except KeyboardInterrupt:
            return 0


if __name__ == "__main__":
    sys.exit(main())
