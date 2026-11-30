"""Idempotency-Key on the four create routes (WP-0090, decision B-3) on real PostgreSQL, rolled back per test."""

import os

import pytest
from sqlalchemy import text

DB_URL = os.environ.get("TEST_DATABASE_URL")
if not DB_URL:
    if os.environ.get("REQUIRE_DB") == "1":
        raise RuntimeError("REQUIRE_DB=1 but TEST_DATABASE_URL is not set")
    pytest.skip("TEST_DATABASE_URL not set", allow_module_level=True)

from tests.evidence_support import PDF, PNG, scanner, store  # noqa: E402,F401  (pytest fixtures)
from tests.profiles_support import (  # noqa: E402,F401  (pytest fixtures)
    User, admin, audit, client, conn, engine, grant_valuer, idp, noy, other, unit_ids, valuer,
)
from tests.test_assets_db import deed, location, onboarded  # noqa: E402
from tests.test_valuation_db import NEUTRAL, land, me  # noqa: E402,F401  (land is a fixture)


def key(k):
    return {"Idempotency-Key": k}


def count(conn, table):
    return conn.execute(text(f"SELECT count(*) FROM {table}")).scalar()


def asset_body(user, conn, **kw):
    return {"holder_party_id": user.get("/api/v1/profile").json()["party_id"], "my_role": "OWNER",
            "asset_type": "LAND_AND_BUILDING", "location": location(conn), "title": None, **kw}


def test_a_repeated_asset_create_returns_the_first_asset(noy, conn) -> None:
    onboarded(noy)
    body = asset_body(noy, conn)
    first = noy.post("/api/v1/assets", json=body, headers=key("create-1"))
    assert first.status_code == 201, first.text
    assert first.headers.get("Idempotent-Replayed") is None
    again = noy.post("/api/v1/assets", json=body, headers=key("create-1"))
    assert again.status_code == 201, again.text
    assert again.headers["Idempotent-Replayed"] == "true"
    assert again.json()["id"] == first.json()["id"]
    assert count(conn, "asset.asset") == 1 and audit(conn, "ASSET_CREATED") == 1


def test_without_a_key_every_create_is_new(noy, conn) -> None:
    onboarded(noy)
    body = asset_body(noy, conn)
    assert noy.post("/api/v1/assets", json=body).status_code == 201
    assert noy.post("/api/v1/assets", json=body).status_code == 201
    assert count(conn, "asset.asset") == 2


def test_a_key_reused_for_another_request_is_refused(noy, conn) -> None:
    onboarded(noy)
    assert noy.post("/api/v1/assets", json=asset_body(noy, conn), headers=key("k")).status_code == 201
    other_body = noy.post("/api/v1/assets", json=asset_body(noy, conn, nickname="Rice field"), headers=key("k"))
    assert other_body.status_code == 422 and other_body.json()["detail"]["code"] == "IDEMPOTENCY_KEY_REUSED"
    asset_id = noy.get("/api/v1/assets").json()[0]["id"]
    other_route = noy.post(f"/api/v1/assets/{asset_id}/buildings", json={"building_type": "HOUSE"}, headers=key("k"))
    assert other_route.status_code == 422 and other_route.json()["detail"]["code"] == "IDEMPOTENCY_KEY_REUSED"
    assert count(conn, "asset.asset") == 1 and count(conn, "asset.building") == 0


def test_keys_belong_to_one_account(noy, other, conn) -> None:
    onboarded(noy)
    onboarded(other, "ທ້າວ ອື່ນ ທົດສອບ")
    a = noy.post("/api/v1/assets", json=asset_body(noy, conn), headers=key("shared"))
    b = other.post("/api/v1/assets", json=asset_body(other, conn), headers=key("shared"))
    assert a.status_code == b.status_code == 201
    assert a.json()["id"] != b.json()["id"] and b.headers.get("Idempotent-Replayed") is None


def test_a_malformed_key_is_rejected(noy, conn) -> None:
    onboarded(noy)
    for bad in ("", "x" * 101, "has space"):
        r = noy.post("/api/v1/assets", json=asset_body(noy, conn), headers=key(bad))
        assert r.status_code == 422, (bad, r.text)
    assert count(conn, "asset.asset") == 0


def test_a_refused_create_does_not_use_up_the_key(noy, conn) -> None:
    onboarded(noy)
    noy.post("/api/v1/assets", json=asset_body(noy, conn, title=deed()))
    dup = noy.post("/api/v1/assets", json=asset_body(noy, conn, title=deed()), headers=key("dup"))
    assert dup.status_code == 409
    retry = noy.post("/api/v1/assets", json=asset_body(noy, conn, title=deed()), headers=key("dup"))
    assert retry.status_code == 409 and retry.headers.get("Idempotent-Replayed") is None


def test_a_concurrent_copy_that_loses_the_key_race_is_409_and_creates_nothing(noy, conn) -> None:
    """The loser of two concurrent first requests reaches record() after the winner committed the key."""
    from fastapi import HTTPException

    from proptech_api.shared_kernel import idempotency as idem
    onboarded(noy)
    asset_id = noy.post("/api/v1/assets", json=asset_body(noy, conn), headers=key("race")).json()["id"]
    account = conn.execute(text("SELECT account_id FROM workflow.idempotency_key WHERE idempotency_key = 'race'")).scalar()
    with pytest.raises(HTTPException) as err:
        idem.record(conn, account, "race", "create_asset", "0" * 64, asset_id)
    assert err.value.status_code == 409 and err.value.detail["code"] == "IDEMPOTENCY_KEY_IN_USE"


def test_a_repeated_building_add_returns_the_first_building(noy, conn) -> None:
    onboarded(noy)
    asset_id = noy.post("/api/v1/assets", json=asset_body(noy, conn)).json()["id"]
    url = f"/api/v1/assets/{asset_id}/buildings"
    first = noy.post(url, json={"building_type": "HOUSE", "floor_count": 2}, headers=key("b-1"))
    again = noy.post(url, json={"building_type": "HOUSE", "floor_count": 2}, headers=key("b-1"))
    assert first.status_code == again.status_code == 201, again.text
    assert again.json()["id"] == first.json()["id"] and again.headers["Idempotent-Replayed"] == "true"
    assert again.headers["ETag"] == first.headers["ETag"]
    assert count(conn, "asset.building") == 1 and audit(conn, "BUILDING_ADDED") == 1


def test_a_repeated_valuation_request_returns_the_first_valuation(land, noy, conn) -> None:
    url = f"/api/v1/assets/{land['id']}/valuations"
    body = {"party_id": me(noy), "criteria": NEUTRAL}
    first = noy.post(url, json=body, headers=key("v-1"))
    again = noy.post(url, json=body, headers=key("v-1"))
    assert first.status_code == again.status_code == 201, again.text
    assert again.json()["id"] == first.json()["id"] and again.headers["Idempotent-Replayed"] == "true"
    assert count(conn, "valuation.evaluation") == 1 and audit(conn, "VALUATION_REQUESTED") == 1


def test_a_repeated_upload_returns_the_first_document(noy, conn, store, scanner) -> None:
    onboarded(noy)
    params = {"subject_type": "PARTY", "subject_id": me(noy), "document_type": "PERSONAL_ID",
              "filename": "id.pdf"}
    first = noy.post("/api/v1/documents", content=PDF, params=params, headers=key("u-1"))
    again = noy.post("/api/v1/documents", content=PDF, params=params, headers=key("u-1"))
    assert first.status_code == again.status_code == 201, again.text
    assert again.json()["id"] == first.json()["id"] and again.headers["Idempotent-Replayed"] == "true"
    assert len(store.objects) == 1 and count(conn, "evidence.document") == 1
    other_file = noy.post("/api/v1/documents", content=PNG, params=params, headers=key("u-1"))
    assert other_file.status_code == 422 and other_file.json()["detail"]["code"] == "IDEMPOTENCY_KEY_REUSED"
