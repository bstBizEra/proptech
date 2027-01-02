"""Every place that starts the API sets a keep-alive longer than the web proxy's idle-socket reuse (WP-0037).

uvicorn closes idle connections after 5 s by default; Node's HTTP agent (used by the Next.js proxy) reuses an
idle pooled socket for about the same time. With equal timeouts a request can be written to a socket the API is
closing, and the proxy answers 500 "socket hang up" (CI run 42050768098, location picker on mobile-web)."""

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
STARTERS = [ROOT / ".github" / "workflows" / "ci.yml", ROOT / "infrastructure" / "production" / "api.Dockerfile"]
MIN_KEEP_ALIVE_S = 30


def _starts():
    for path in STARTERS:
        for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            if re.search(r"\buvicorn\s+proptech_api\.main:app\b", line):
                yield path.name, n, line


def test_the_api_is_started_somewhere() -> None:
    assert list(_starts()), "no uvicorn start found: update STARTERS"


def test_every_api_start_sets_a_long_keep_alive() -> None:
    for name, n, line in _starts():
        m = re.search(r"--timeout-keep-alive\s+(\d+)", line)
        assert m, f"{name}:{n} starts the API without --timeout-keep-alive"
        assert int(m.group(1)) >= MIN_KEEP_ALIVE_S, f"{name}:{n} keep-alive {m.group(1)} s is too short"
