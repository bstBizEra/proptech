"""API health-probe smoke test."""

from fastapi.testclient import TestClient

from proptech_api.main import app


def test_health() -> None:
    response = TestClient(app).get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["valuation_model_version"]
