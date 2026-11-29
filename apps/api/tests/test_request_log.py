"""Request start/finish log and its summary (WP-0038 evidence for stalled requests)."""

import importlib.util
import logging
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from proptech_api.observability.request_log import RequestLog

ROOT = Path(__file__).resolve().parents[3]
spec = importlib.util.spec_from_file_location("unfinished_requests", ROOT / ".github" / "scripts" / "unfinished_requests.py")
summary = importlib.util.module_from_spec(spec)
spec.loader.exec_module(summary)


def _app() -> FastAPI:
    app = FastAPI()

    @app.get("/ok")
    def ok():
        return {"ok": True}

    @app.get("/refused")
    def refused():
        raise HTTPException(status_code=422, detail="no")

    @app.get("/boom")
    def boom():
        raise RuntimeError("bug")

    app.add_middleware(RequestLog)
    return app


def test_each_request_logs_its_start_and_its_end_with_status_but_never_the_query(caplog) -> None:
    caplog.set_level(logging.INFO, logger="uvicorn.error")
    client = TestClient(_app(), raise_server_exceptions=False)
    client.get("/ok", params={"lat": "17.9757", "lon": "102.6331"})
    client.get("/refused")
    client.get("/boom")
    lines = [r.getMessage() for r in caplog.records]
    assert any(l.endswith("start GET /ok") for l in lines)
    assert any(" end 200 GET /ok " in l for l in lines)
    assert any(" end 422 GET /refused " in l for l in lines)
    assert any(" end 500 GET /boom " in l or " end none GET /boom " in l for l in lines)   # logged even on a crash
    assert not any("17.9757" in l or "lat=" in l for l in lines)                          # no coordinates in logs
    unfinished, slow = summary.summarise(lines, slow_ms=10_000)
    assert unfinished == [] and slow == []


def test_the_summary_names_requests_that_never_finished_and_slow_ones() -> None:
    log = [
        "INFO:     req 1 start GET /api/v1/reference/provinces",
        "INFO:     req 1 end 200 GET /api/v1/reference/provinces 12ms",
        "INFO:     req 2 start GET /api/v1/admin/titles/abc",
        "INFO:     req 3 start GET /api/v1/reference/locate",
        "INFO:     req 3 end 200 GET /api/v1/reference/locate 3100ms",
    ]
    unfinished, slow = summary.summarise(log, slow_ms=2000)
    assert unfinished == ["req 2 GET /api/v1/admin/titles/abc"]
    assert slow == ["3100ms 200 GET /api/v1/reference/locate (req 3)"]


def test_the_summary_reads_the_bff_log_lines_too() -> None:
    # WP-0043: the web BFF writes the same format (plus the token step's time) to /tmp/web.log.
    log = [
        "bff req 1 start GET /bff/admin/titles/t1",
        "bff req 2 start GET /bff/admin/documents",
        "bff req 2 end 200 GET /bff/admin/documents 2600ms auth=2550ms",
        "   ▲ Next.js 16.4.1",
    ]
    unfinished, slow = summary.summarise(log, slow_ms=2000)
    assert unfinished == ["req 1 GET /bff/admin/titles/t1"]
    assert slow == ["2600ms 200 GET /bff/admin/documents (req 2)"]
