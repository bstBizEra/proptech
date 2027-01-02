"""Strangers and former members on owner-only record routes (WP-0093; BPP-BE-001 decision B-4, M*-NEG, T02, T03).

test_permission_matrix.py checks anonymous 401 and staff 403 for every route without a database. This file checks
the owner cells with one: for every non-admin route that takes a record id and whose permission-matrix row is
`customer: deny`, an unrelated customer gets the same answer for the owner's real record as for a random id (no
existence oracle), the answer is a refusal, and nothing outside identity_projection changes. The owner, once their
relationship has ENDED and their mandate is REVOKED, is answered the same way on asset and organization routes.
"""

import os
import uuid
from pathlib import Path

import pytest
import yaml
from sqlalchemy import text

DB_URL = os.environ.get("TEST_DATABASE_URL")
if not DB_URL:
    if os.environ.get("REQUIRE_DB") == "1":
        raise RuntimeError("REQUIRE_DB=1 but TEST_DATABASE_URL is not set")
    pytest.skip("TEST_DATABASE_URL not set", allow_module_level=True)

from tests.evidence_support import PDF, scanner, store, upload  # noqa: E402,F401  (pytest fixtures)
from tests.profiles_support import (  # noqa: E402,F401  (pytest fixtures)
    User, admin, audit, client, conn, engine, grant_valuer, idp, noy, other, unit_ids, valuer,
)
from tests.test_assets_db import deed, location, onboarded, register  # noqa: E402
from tests.test_valuation_db import NEUTRAL, land, me, value  # noqa: E402,F401  (land is a fixture)

ROOT = Path(__file__).resolve().parents[3]
MATRIX = yaml.safe_load((ROOT / "docs" / "security" / "permission-matrix.yaml").read_text(encoding="utf-8"))
OWNER_ONLY = {(r["method"], r["path"]) for r in MATRIX["routes"]
              if "{" in r["path"] and "/admin/" not in r["path"] and r["customer"] == "deny"
              and r["owner"] in ("allow", "scoped")}
VERSION = {"If-Match": '"1"'}
REASON = {"reason": "test"}

# Body and headers per route. A body must pass validation, or FastAPI answers 422 before the access check runs.
CASES = {
    ("GET", "/api/v1/organizations/{org_id}"): {},
    ("PATCH", "/api/v1/organizations/{org_id}"): {"json": {"legal_name_en": "Changed Co."}},
    ("PUT", "/api/v1/organizations/{org_id}/registered-address"): {"json": "ADDRESS"},
    ("GET", "/api/v1/organizations/{org_id}/representatives"): {},
    ("POST", "/api/v1/organizations/{org_id}/invitations"): {"json": {"role": "DELEGATE"}},
    ("GET", "/api/v1/organizations/{org_id}/invitations"): {},
    ("POST", "/api/v1/organizations/{org_id}/invitations/{invitation_id}/revoke"): {},
    ("POST", "/api/v1/documents/{document_id}/url"): {},
    ("GET", "/api/v1/assets/{asset_id}"): {},
    ("PATCH", "/api/v1/assets/{asset_id}"): {"json": {"asset_type": "LAND", "nickname": "x"}, "headers": VERSION},
    ("POST", "/api/v1/assets/{asset_id}/archive"): {"json": REASON, "headers": VERSION},
    ("POST", "/api/v1/assets/{asset_id}/restore"): {"json": REASON, "headers": VERSION},
    ("PUT", "/api/v1/assets/{asset_id}/site-facts"): {"json": {"frontage_m": "20"}, "headers": VERSION},
    ("PUT", "/api/v1/assets/{asset_id}/location"): {"json": "ADDRESS", "headers": VERSION},
    ("PUT", "/api/v1/assets/{asset_id}/title"): {"json": "DEED", "headers": VERSION},
    ("GET", "/api/v1/assets/{asset_id}/buildings"): {"ids": {"asset_id": "building_asset_id"}},
    ("POST", "/api/v1/assets/{asset_id}/buildings"): {"json": {"building_type": "HOUSE"},
                                                      "ids": {"asset_id": "building_asset_id"}},
    ("PUT", "/api/v1/assets/{asset_id}/buildings/{building_id}"): {
        "json": {"building_type": "SHOPHOUSE"}, "headers": VERSION, "ids": {"asset_id": "building_asset_id"}},
    ("POST", "/api/v1/assets/{asset_id}/buildings/{building_id}/remove"): {
        "json": REASON, "headers": VERSION, "ids": {"asset_id": "building_asset_id"}},
    ("GET", "/api/v1/assets/{asset_id}/pledges"): {},
    ("POST", "/api/v1/assets/{asset_id}/pledges"): {"json": {"lender": "Bank B", "pledged_on": "2026-01-05"}},
    ("DELETE", "/api/v1/assets/{asset_id}/pledges/{pledge_id}"): {},
    ("POST", "/api/v1/asset-claims/{request_id}/withdraw"): {},
    ("GET", "/api/v1/assets/{asset_id}/valuation-eligibility"): {},
    ("POST", "/api/v1/assets/{asset_id}/valuations"): {"json": "VALUATION"},
    ("GET", "/api/v1/assets/{asset_id}/valuations"): {},
    ("GET", "/api/v1/valuations/{evaluation_id}"): {},
    ("POST", "/api/v1/valuations/{evaluation_id}/shares"): {"json": {}},
    ("GET", "/api/v1/valuations/{evaluation_id}/shares"): {},
    ("POST", "/api/v1/valuations/{evaluation_id}/shares/{share_id}/revoke"): {},
    ("POST", "/api/v1/notifications/{notification_id}/read"): {},
    ("PUT", "/api/v1/my/posts/{post_id}"): {"json": "POST"},
    ("DELETE", "/api/v1/my/posts/{post_id}"): {},
    ("GET", "/api/v1/my/posts/{post_id}/plots"): {},
    ("POST", "/api/v1/my/posts/{post_id}/plots"): {"json": {"plots": [{"number": "B-1", "area_sqm": "400"}]}},
    ("PUT", "/api/v1/my/plots/{plot_id}"): {"json": {"number": "A-1", "area_sqm": "400"}},
    ("DELETE", "/api/v1/my/plots/{plot_id}"): {},
    ("POST", "/api/v1/my/plot-requests/{request_id}/decision"): {"json": {"decision": "ACCEPT"}, "ids": {"request_id": "plot_request_id"}},
    ("DELETE", "/api/v1/my/plot-requests/{request_id}"): {"ids": {"request_id": "plot_request_id"}},
    ("DELETE", "/api/v1/my/subscriptions/{subscription_id}"): {},
}
# Routes answered by membership of an asset or organization; a former member must lose them.
MEMBERSHIP_PREFIXES = ("/api/v1/assets/", "/api/v1/organizations/", "/api/v1/valuations/")


def test_every_owner_only_record_route_has_a_case() -> None:
    assert set(CASES) == OWNER_ONLY, (
        f"add a case to CASES for: {sorted(OWNER_ONLY - set(CASES))}; stale cases: {sorted(set(CASES) - OWNER_ONLY)}")


@pytest.fixture
def records(land, noy, conn, store, scanner):
    """noy's records: verified LAND asset (claim, notification), a valuation, a building asset, an org, a document, a post with a plot."""
    party = me(noy)
    evaluation = value(noy, land)
    assert evaluation.status_code == 201, evaluation.text
    building_asset = register(noy, conn, asset_type="LAND_AND_BUILDING").json()
    building = noy.post(f"/api/v1/assets/{building_asset['id']}/buildings", json={"building_type": "HOUSE"})
    assert building.status_code == 201, building.text
    pledge = noy.post(f"/api/v1/assets/{land['id']}/pledges", json={"lender": "Bank A", "pledged_on": "2026-01-05"})
    assert pledge.status_code == 201, pledge.text
    org = noy.create_org()
    assert org.status_code == 201, org.text
    doc = upload(noy, "PARTY", party, "PERSONAL_ID", PDF, "id.pdf")
    assert doc.status_code == 201, doc.text
    notes = noy.get("/api/v1/notifications").json()
    items = notes["items"] if isinstance(notes, dict) else notes
    assert items, "the claim decision should have notified noy"
    post = noy.post("/api/v1/my/posts", json=_post_body(conn))
    assert post.status_code == 201, post.text
    plots = noy.post(f"/api/v1/my/posts/{post.json()['id']}/plots", json={"plots": [{"number": "A-1", "area_sqm": "400"}]})
    assert plots.status_code == 201, plots.text
    plot_request = conn.execute(text("""
        INSERT INTO posts.plot_request (plot_id, customer_account, contact_name, contact_phone)
        SELECT l.id, o.author_account, 'Noy', '020 5555 1234' FROM posts.plot l JOIN posts.post o ON o.id = l.post_id RETURNING id""")).scalar()
    subscription = conn.execute(text("""
        WITH p AS (INSERT INTO subscriptions.plan (name_lo, name_en, services, price, currency, months, how_to_pay, created_by, closed_at)
                   SELECT 'P', 'P', '{POSTS}', 1, 'LAK', 1, 'Pay at the office', author_account, now() FROM posts.post RETURNING id, created_by)
        INSERT INTO subscriptions.subscription (plan_id, account_id, code) SELECT id, created_by, 'TESTCODE' FROM p RETURNING id""")).scalar()
    return {
        "subscription_id": str(subscription),
        "post_id": post.json()["id"], "plot_id": plots.json()[0]["id"], "plot_request_id": str(plot_request),
        "asset_id": land["id"], "building_asset_id": building_asset["id"], "building_id": building.json()["id"],
        "pledge_id": pledge.json()["id"],
        "org_id": org.json()["id"], "invitation_id": str(uuid.uuid4()), "document_id": doc.json()["id"],
        "request_id": land["my_relationships"][0]["id"], "evaluation_id": evaluation.json()["id"],
        "notification_id": items[0]["id"], "share_id": str(uuid.uuid4()),
    }


def _post_body(conn):
    province, district, *_ = unit_ids(conn, "Vientiane Capital", "Chanthabuly")
    return {"purpose": "SALE", "property_type": "LAND", "title": "Land near the river", "body": "Flat land with road access.",
            "province_id": str(province), "district_id": str(district), "contact_name": "Noy",
            "contact_phone": "+856 20 5555 1234", "contact_public": True}


def _call(user, conn, method, path, ids, case):
    names = {k: ids[v] for k, v in case.get("ids", {}).items()}
    url = path.format(**{**ids, **names})
    body = case.get("json")
    body = {"ADDRESS": location(conn), "DEED": deed(), "POST": _post_body(conn),
            "VALUATION": {"party_id": me(user), "criteria": NEUTRAL}}.get(body, body) if isinstance(body, str) else body
    kw = {"headers": case.get("headers")} if case.get("headers") else {}
    if body is not None:
        kw["json"] = body
    if method == "DELETE":
        return user.client.delete(url, headers=user.h())
    return {"GET": user.get, "POST": user.post, "PUT": user.put, "PATCH": user.patch}[method](url, **kw)


def _random(ids):
    return {k: str(uuid.uuid4()) for k in ids}


def _snapshot(conn) -> dict[str, str]:
    """A digest of every table a customer request could change; identity_projection (last seen) and reference data excluded."""
    tables = conn.execute(text("""
        SELECT table_schema, table_name FROM information_schema.tables
        WHERE table_type = 'BASE TABLE' AND table_schema NOT IN
              ('identity_projection', 'bopen_reference', 'public', 'pg_catalog', 'information_schema', 'tiger', 'topology')
        ORDER BY 1, 2""")).all()
    return {f"{s}.{t}": conn.execute(text(
        f'SELECT md5(coalesce(string_agg(x::text, \'|\' ORDER BY x::text), \'\')) FROM "{s}"."{t}" x')).scalar()
        for s, t in tables}


def _assert_like_unknown(user, conn, ids, routes):
    failures = []
    for method, path in sorted(routes):
        case = CASES[(method, path)]
        real = _call(user, conn, method, path, ids, case).status_code
        fake = _call(user, conn, method, path, _random(ids), case).status_code
        if real != fake or real not in (403, 404):
            failures.append(f"{method} {path}: real record {real}, random id {fake}")
    assert not failures, "existence oracle or missing refusal:\n" + "\n".join(failures)


def test_a_stranger_is_refused_like_an_unknown_id_and_changes_nothing(records, other, conn) -> None:
    onboarded(other, "ທ້າວ ອື່ນ ທົດສອບ")
    before = _snapshot(conn)
    _assert_like_unknown(other, conn, records, OWNER_ONLY)
    after = _snapshot(conn)
    assert [t for t in before if before[t] != after[t]] == []


def test_a_former_member_loses_asset_and_organization_routes(records, noy, conn) -> None:
    party = me(noy)
    conn.execute(text("UPDATE asset.party_relationship SET status = 'ENDED' WHERE party_id = :p"), {"p": party})
    conn.execute(text("""UPDATE customer.representative_mandate SET status = 'REVOKED'
                         WHERE person_party_id = :p"""), {"p": party})
    before = _snapshot(conn)
    _assert_like_unknown(noy, conn, records, {r for r in OWNER_ONLY if r[1].startswith(MEMBERSHIP_PREFIXES)})
    assert [t for t, d in _snapshot(conn).items() if before[t] != d] == []
