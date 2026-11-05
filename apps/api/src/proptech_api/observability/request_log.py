"""Request start/finish log (WP-0038 evidence): which requests reached the API, and which never finished.

uvicorn's access log writes a line only when a response completes, so a request that hangs leaves no
trace (CI runs 42060469359 and 42068281583: the browser waited, the API log showed nothing). This ASGI
middleware logs one line when a request arrives and one when it ends, with status and duration. It logs
the method and path only - never the query string, headers or body, which can carry coordinates or
personal data. Off unless PROPTECH_REQUEST_LOG=1 (CI turns it on).
"""

from __future__ import annotations

import itertools
import logging
import time

log = logging.getLogger("uvicorn.error")
_ids = itertools.count(1)


class RequestLog:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        rid, method, path = next(_ids), scope["method"], scope["path"]
        started = time.perf_counter()
        status: list[int] = []
        log.info("req %d start %s %s", rid, method, path)

        async def tracked(message):
            if message["type"] == "http.response.start":
                status.append(message["status"])
            await send(message)

        try:
            await self.app(scope, receive, tracked)
        finally:
            elapsed = (time.perf_counter() - started) * 1000
            log.info("req %d end %s %s %s %.0fms", rid, status[0] if status else "none", method, path, elapsed)
