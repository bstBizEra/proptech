"""API health-probe smoke test."""

from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from proptech_api.main import app
from proptech_api.reference.db import get_connection


def test_health() -> None:
    response = TestClient(app).get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["valuation_model_version"]


def test_ready_needs_the_database(monkeypatch) -> None:
    class Db:
        def execute(self, _sql):
            if down:
                raise OperationalError("SELECT 1", {}, Exception("connection refused"))

    monkeypatch.setitem(app.dependency_overrides, get_connection, Db)
    down = False
    assert TestClient(app).get("/ready").status_code == 200
    down = True
    response = TestClient(app, raise_server_exceptions=False).get("/ready")
    assert response.status_code == 500      # any 5xx is "not ready"; the reason stays in the log
    assert "refused" not in response.text
