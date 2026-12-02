"""Requests to be linked to an already-registered asset (WP-0019; FR-AST-02 CLAIM path, FR-AST-03, AB-01/AB-04)."""

import os

import pytest
from sqlalchemy import text

DB_URL = os.environ.get("TEST_DATABASE_URL")
if not DB_URL:
    if os.environ.get("REQUIRE_DB") == "1":
        raise RuntimeError("REQUIRE_DB=1 but TEST_DATABASE_URL is not set")
    pytest.skip("TEST_DATABASE_URL not set", allow_module_level=True)

from proptech_api.asset import requests as req  # noqa: E402
from tests.evidence_support import PNG, scanner, store, upload  # noqa: E402,F401  (pytest fixtures)
from tests.profiles_support import (  # noqa: E402,F401  (pytest fixtures)
    User, admin, audit, client, conn, engine, idp, noy, other,
)
from tests.test_assets_db import LTD, deed, onboarded, register  # noqa: E402


def me(user):
    return user.get("/api/v1/profile").json()["party_id"]


def ask(user, ltd=LTD, role="CO_OWNER", holder=None):
    return user.post("/api/v1/asset-claims", json={"ltd_number": ltd, "holder_party_id": holder or me(user), "my_role": role})


@pytest.fixture
def owned(noy, other, conn):
    """noy has registered an asset with a deed; `other` (somchai) is onboarded."""
    onboarded(noy)
    asset = register(noy, conn, title=deed(barcode="LA-1", others=[{"role": "CO_OWNER", "name_lo": "ທ້າວ ສົມໃຈ"}])).json()
    onboarded(other, "ທ້າວ ສົມໃຈ")
    return asset


def test_a_request_reveals_nothing_about_the_asset_or_its_owner(owned, other, noy) -> None:
    r = ask(other, ltd="000001-01-003-0037")
    assert r.status_code == 201, r.text
    body = r.json()
    assert (body["status"], body["role"], body["ltd_display"], body["asset_id"]) == ("REQUESTED", "CO_OWNER", LTD, None)
    for secret in (owned["asset_code"], owned["id"], "ນາງ ນ້ອຍ", owned["title"]["id"]):
        assert secret not in r.text
    assert other.get("/api/v1/assets").json() == []                                    # no access while REQUESTED
    assert other.get(f"/api/v1/assets/{owned['id']}").status_code == 404
    assert [x["status"] for x in other.get("/api/v1/asset-claims").json()] == ["REQUESTED"]


def test_the_owner_does_not_see_a_pending_request(owned, other, noy) -> None:
    ask(other)
    rels = noy.get(f"/api/v1/assets/{owned['id']}").json()["relationships"]
    assert [x["party_name_lo"] for x in rels] == ["ນາງ ນ້ອຍ ທົດສອບ"]


def test_unknown_or_malformed_numbers(owned, other, conn) -> None:
    r = ask(other, ltd="000099 01 003 0037")
    assert r.status_code == 404 and r.json()["detail"]["code"] == "NO_SUCH_TITLE"
    assert ask(other, ltd="12345").status_code == 422
    assert conn.execute(text("SELECT count(*) FROM asset.party_relationship WHERE status = 'REQUESTED'")).scalar() == 0
    assert audit(conn, "ASSET_LINK_REQUESTED") == 1                                   # the miss is recorded too



def test_an_archived_deed_ends_at_support_instead_of_looping(owned, other, noy, conn) -> None:
    """WP-0069 (gap G3): registering says the number is taken, so the link request must not say 'register instead'."""
    url = f"/api/v1/assets/{owned['id']}"
    v = noy.get(url).json()["record_version"]
    assert noy.post(f"{url}/archive", json={"reason": "Sold the land"}, headers={"If-Match": f'"{v}"'}).status_code == 200
    r = ask(other)
    assert (r.status_code, r.json()["detail"]["code"]) == (409, "TITLE_ARCHIVED")
    assert owned["id"] not in r.text and owned["asset_code"] not in r.text                # still reveals no record
    assert conn.execute(text("SELECT count(*) FROM asset.party_relationship WHERE status = 'REQUESTED'")).scalar() == 0
    logged = conn.execute(text("""SELECT after FROM audit.audit_event WHERE action = 'ASSET_LINK_REQUESTED'""")).scalar()
    assert (logged["matched"], logged["archived"]) == (False, True)
    r = register(other, conn, title=deed())
    assert (r.status_code, r.json()["detail"]["code"]) == (409, "TITLE_ALREADY_REGISTERED")   # the other half, unchanged

def test_every_attempt_counts_toward_the_limit(owned, other, monkeypatch) -> None:
    monkeypatch.setattr(req, "REQUESTS_PER_HOUR", 2)
    assert ask(other, ltd="000099 01 003 0037").status_code == 404                    # probing a number…
    assert ask(other, ltd="000098 01 003 0037").status_code == 404                    # …and another
    assert ask(other).status_code == 429                                              # even a real one is now refused


def test_one_live_request_per_party_and_asset(owned, other, noy) -> None:
    assert ask(other).status_code == 201
    r = ask(other, role="SPOUSE")
    assert r.status_code == 409 and r.json()["detail"]["code"] == "ALREADY_LINKED"
    assert ask(noy).status_code == 409                                                # the owner is already linked


def test_company_requests_need_a_representative_but_no_admin_review(owned, other, admin) -> None:
    org = other.create_org("7777-000001").json()
    assert ask(other, holder=org["id"], role="BORROWER").status_code == 201              # CLAIMED is enough (WP-0125)
    revoke = {"decision": "REVOKE", "evidence_ref": "Board resolution 12", "reason": "left the company"}
    assert admin.post(f"/api/v1/admin/mandates/{org['my_mandate']['id']}/decision", json=revoke).status_code == 200
    assert ask(other, holder=org["id"], role="OWNER").status_code == 404                 # revoked: no longer


def test_requester_evidence_is_private_to_the_requester_and_reviewers(owned, other, noy, admin, store, scanner) -> None:
    request = ask(other).json()
    my_id = upload(other, "ASSET_RELATIONSHIP", request["id"], "PERSONAL_ID", PNG, "my-id.png")
    assert my_id.status_code == 201
    assert upload(other, "ASSET_RELATIONSHIP", request["id"], "SITE_PHOTO").status_code == 422     # wrong type here
    owner_deed = upload(noy, "TITLE", owned["title"]["id"], "LAND_TITLE_DEED", PNG, "owner-deed.png").json()
    assert noy.post(f"/api/v1/documents/{my_id.json()['id']}/url").status_code == 404           # owner can't see it
    assert upload(noy, "ASSET_RELATIONSHIP", request["id"], "OTHER").status_code == 404
    assert other.post(f"/api/v1/documents/{owner_deed['id']}/url").status_code == 404           # requester can't see theirs
    case = admin.get("/api/v1/admin/documents", params={"subject_type": "ASSET_RELATIONSHIP", "subject_id": request["id"]})
    assert {d["original_filename"] for d in case.json()} == {"my-id.png", "owner-deed.png"}     # reviewer compares both


def test_a_verified_request_links_the_requester(owned, other, noy, admin, store, scanner) -> None:
    request = ask(other).json()
    proof = upload(other, "ASSET_RELATIONSHIP", request["id"], "LAND_TITLE_DEED", PNG, "deed-copy.png").json()
    queue = admin.get("/api/v1/admin/asset-claims", params={"status": "REQUESTED"}).json()
    item = next(q for q in queue if q["id"] == request["id"])
    assert (item["origin"], item["role"], item["asset_code"]) == ("CLAIM_EXISTING", "CO_OWNER", owned["asset_code"])
    url = f"/api/v1/admin/asset-claims/{request['id']}/decision"
    r = admin.post(url, json={"decision": "VERIFY", "evidence_ref": "named on deed", "reason": "co-owner on deed"})
    assert r.status_code == 422                                                       # ownership needs a document
    r = admin.post(url, json={"decision": "VERIFY", "evidence_document_ids": [proof["id"]], "reason": "co-owner named on deed"})
    assert r.status_code == 200 and r.json()["status"] == "VERIFIED"
    assert [x["id"] for x in other.get("/api/v1/assets").json()] == [owned["id"]]
    assert other.get("/api/v1/asset-claims").json()[0]["asset_id"] == owned["id"]
    rels = {x["party_name_lo"]: x["status"] for x in noy.get(f"/api/v1/assets/{owned['id']}").json()["relationships"]}
    assert rels == {"ນາງ ນ້ອຍ ທົດສອບ": "CLAIMED", "ທ້າວ ສົມໃຈ": "VERIFIED"}


def test_a_rejected_request_grants_nothing(owned, other, admin) -> None:
    request = ask(other).json()
    assert admin.post(f"/api/v1/admin/asset-claims/{request['id']}/decision", json={
        "decision": "REJECT", "evidence_ref": "not named on the deed", "reason": "no right shown"}).status_code == 200
    assert other.get("/api/v1/assets").json() == []
    assert other.get("/api/v1/asset-claims").json()[0]["status"] == "REJECTED"
    assert ask(other).status_code == 201                                              # may try again with new evidence


def test_withdrawing_a_request(owned, other, noy) -> None:
    request = ask(other).json()
    assert noy.post(f"/api/v1/asset-claims/{request['id']}/withdraw").status_code == 404   # not theirs
    assert other.post(f"/api/v1/asset-claims/{request['id']}/withdraw").status_code == 204
    assert other.post(f"/api/v1/asset-claims/{request['id']}/withdraw").status_code == 404
    assert other.get("/api/v1/asset-claims").json()[0]["status"] == "ENDED"


def test_an_admin_cannot_decide_their_own_request(owned, admin, conn) -> None:
    onboarded(admin, "ທ່ານ ຜູ້ດູແລ")
    request = ask(admin, role="VALUATION_REQUESTER").json()
    r = admin.post(f"/api/v1/admin/asset-claims/{request['id']}/decision", json={
        "decision": "VERIFY", "evidence_ref": "self", "reason": "self approve"})
    assert r.status_code == 403


def test_requests_cannot_be_created_as_requested_registrations(owned, conn) -> None:
    with pytest.raises(Exception, match="party_relationship_request_starts_requested"):
        with conn.begin_nested():
            conn.execute(text("""UPDATE asset.party_relationship SET status = 'REQUESTED'
                                 WHERE origin = 'REGISTRATION'"""))


def test_a_request_is_not_approved_onto_an_archived_asset(owned, other, noy, admin) -> None:
    """WP-0062: a request made before the asset was archived can be rejected, not approved."""
    request = ask(other, role="AUTHORIZED_REPRESENTATIVE").json()
    v = noy.get(f"/api/v1/assets/{owned['id']}").json()["record_version"]
    assert noy.post(f"/api/v1/assets/{owned['id']}/archive", json={"reason": "Sold"},
                    headers={"If-Match": f'"{v}"'}).status_code == 200
    url = f"/api/v1/admin/asset-claims/{request['id']}/decision"
    r = admin.post(url, json={"decision": "VERIFY", "evidence_ref": "letter", "reason": "authorised"})
    assert (r.status_code, r.json()["detail"]["code"]) == (409, "ASSET_ARCHIVED")
    assert admin.post(url, json={"decision": "REJECT", "evidence_ref": "asset archived", "reason": "sold"}).status_code == 200
