"""Staff roles are separate (WP-0028): a valuer works market prices and valuation review, a platform
admin works identity, claims, deeds and mandates. Neither role reaches the other's desk or documents."""

import os
from datetime import datetime

import pytest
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
from tests.test_assets_db import deed, onboarded, register  # noqa: E402
from tests.test_valuation_db import analyst, district, land, price  # noqa: E402,F401
from tests.test_valuation_review_db import ISSUE, case  # noqa: E402

ZERO = "00000000-0000-0000-0000-000000000000"
ADMIN_DESK = ["/api/v1/admin/asset-claims", "/api/v1/admin/mandates", "/api/v1/admin/organizations",
              f"/api/v1/admin/decisions?subject_id={ZERO}"]
VALUER_DESK = ["/api/v1/admin/valuations", "/api/v1/admin/price-observations"]


def deed_document(conn, asset):
    return str(conn.execute(text("""SELECT document_id FROM evidence.document_link
                                    WHERE subject_type = 'TITLE' AND subject_id = :t"""),
                            {"t": asset["title"]["id"]}).scalar())


def readable(user, document_id) -> bool:
    r = user.post(f"/api/v1/documents/{document_id}/url")
    assert r.status_code in (200, 404), r.text
    return r.status_code == 200


@pytest.mark.parametrize("path", VALUER_DESK)
def test_a_platform_admin_cannot_work_the_valuation_desk(admin, path) -> None:
    r = admin.get(path)
    assert r.status_code == 403 and r.json()["detail"] == "valuation_officer role required"


@pytest.mark.parametrize("path", ADMIN_DESK)
def test_a_valuer_cannot_work_the_administration_desk(valuer, path) -> None:
    r = valuer.get(path)
    assert r.status_code == 403 and r.json()["detail"] == "platform_admin role required"


def test_writes_follow_the_same_split(land, admin, valuer, conn) -> None:
    claim = land["my_relationships"][0]["id"]
    scan = [deed_document(conn, land)]
    assert valuer.post(f"/api/v1/admin/asset-claims/{claim}/decision", json={
        "decision": "END", "reason": "checked against the deed", "evidence_document_ids": scan}).status_code == 403
    assert valuer.post(f"/api/v1/admin/titles/{land['title']['id']}/verification", json={
        "domain": "LOCATION", "status": "VERIFIED", "expected_status": "UNVERIFIED", "reason": "checked against the deed", "evidence_document_ids": scan}).status_code == 403
    assert valuer.get(f"/api/v1/admin/titles/{land['title']['id']}").status_code == 403
    assert valuer.post(f"/api/v1/admin/mandates/{ZERO}/decision", json={"decision": "VERIFY", "reason": "checked against the deed", "evidence_ref": "ERC-1"}).status_code == 403
    assert admin.post(f"/api/v1/admin/price-observations/{ZERO}/decision", json={
        "decision": "VERIFY", "reason": "checked against the deed"}).status_code == 403
    assert admin.post(f"/api/v1/admin/valuations/{ZERO}/proposals", json={**ISSUE, "evidence_document_ids": []}).status_code == 403
    assert admin.post(f"/api/v1/admin/valuation-proposals/{ZERO}/decision", json={
        "decision": "APPROVE", "reason": "checked against the deed"}).status_code == 403
    assert admin.get(f"/api/v1/admin/valuations/{ZERO}/review").status_code == 403


def test_a_platform_admin_cannot_post_market_evidence(admin, conn) -> None:
    r = admin.post("/api/v1/admin/price-observations", json={
        "district_id": district(conn), "source_class": "APPRAISER_FIRM", "price_basis": "APPRAISED", "unit_price": "1000000",
        "currency": "LAK", "observed_on": "2026-06-01", "contributor": "Lao Valuers Co", "source_reference": "Report VR-1"})
    assert r.status_code == 403
    assert conn.execute(text("SELECT count(*) FROM valuation.price_observation")).scalar() == 0


def test_documents_are_read_by_the_role_whose_work_they_are(land, noy, admin, valuer, analyst, conn) -> None:
    deed = deed_document(conn, land)
    assert readable(admin, deed)                                  # a deed is administration work
    assert not readable(valuer, deed)                             # not yet valued: not a valuer's business
    obs = price(valuer, conn, "1000000", "Lao Valuers Co")
    market = upload(valuer, "PRICE_OBSERVATION", obs["id"], "MARKET_EVIDENCE", PDF, "report.pdf").json()["id"]
    assert readable(valuer, market) and readable(analyst, market)
    assert not readable(admin, market)                           # market evidence is a valuer's
    review = case(noy, land)                                     # the customer asks for a valuation
    assert readable(valuer, deed)                                 # now the deed is in a valuation case file
    sheet = upload(valuer, "EVALUATION", review["id"], "MARKET_EVIDENCE", PDF, "worksheet.pdf").json()["id"]
    assert readable(valuer, sheet) and not readable(admin, sheet)
    assert not readable(noy, sheet)                              # a reviewer's worksheet is not the customer's


def test_company_documents_stay_with_platform_administration(noy, admin, valuer) -> None:
    noy.onboard()
    org = noy.create_org().json()
    cert = upload(noy, "PARTY", org["id"], "ENTERPRISE_REGISTRATION_CERTIFICATE").json()
    assert readable(admin, cert["id"]) and not readable(valuer, cert["id"])


def test_case_files_are_listed_per_role(land, noy, admin, valuer) -> None:
    review = case(noy, land)
    assert valuer.get("/api/v1/admin/documents", params={"subject_type": "EVALUATION", "subject_id": review["id"]}).status_code == 200
    assert admin.get("/api/v1/admin/documents", params={"subject_type": "EVALUATION", "subject_id": review["id"]}).status_code == 403
    assert admin.get("/api/v1/admin/documents", params={"subject_type": "PRICE_OBSERVATION", "subject_id": ZERO}).status_code == 403
    assert valuer.get("/api/v1/admin/documents", params={"subject_type": "TITLE", "subject_id": land["title"]["id"]}).status_code == 403
    assert admin.get("/api/v1/admin/documents", params={"subject_type": "TITLE", "subject_id": land["title"]["id"]}).status_code == 200


def test_holding_both_roles_is_holding_both_desks(client, idp, conn) -> None:
    both = grant_valuer(conn, User(client, idp, "staff-both", roles=("customer", "platform_admin")))
    assert all(both.get(p).status_code == 200 for p in ADMIN_DESK + VALUER_DESK)


def test_a_valuer_reads_only_the_assets_and_deeds_that_were_valued(land, noy, other, valuer, conn) -> None:
    photo = upload(noy, "ASSET", land["id"], "SITE_PHOTO", PDF, "site.pdf").json()["id"]
    onboarded(other, "ທ້າວ ສົມໃຈ")
    elsewhere = register(other, conn, title=deed(ltd="000002 01 003 0037", plot_no="46",
                                                               titleholder={"name_lo": "ທ້າວ ສົມໃຈ"}))
    elsewhere = elsewhere.json() if elsewhere.status_code == 201 else pytest.fail(elsewhere.text)
    their_deed = upload(other, "TITLE", elsewhere["title"]["id"], "LAND_TITLE_DEED", PDF, "deed.pdf").json()["id"]
    assert not readable(valuer, photo)
    case(noy, land)                                              # noy's asset is valued; the other one is not
    assert readable(valuer, photo)
    assert not readable(valuer, their_deed)


# --- staff inbox (WP-0120): true counts per admin queue, matching the list endpoints -------------------------

INBOX = "/api/v1/admin/inbox"
INBOX_LISTS = {"mandates": ("/api/v1/admin/mandates", "granted_at"),
               "organizations": ("/api/v1/admin/organizations", "created_at"),
               "asset_claims": ("/api/v1/admin/asset-claims", "created_at"),
               "link_requests": ("/api/v1/admin/asset-claims?status=REQUESTED", "created_at"),
               "posts": ("/api/v1/admin/posts", "updated_at")}


def test_inbox_counts_and_oldest_match_each_queue_list(client, admin, noy, valuer) -> None:
    assert client.get(INBOX).status_code == 401                    # signed out
    assert noy.get(INBOX).status_code == 403                       # a customer
    assert valuer.get(INBOX).status_code == 403                    # a valuer has no administration queues
    r = admin.get(INBOX)
    assert r.status_code == 200, r.text
    queues = {q["queue"]: q for q in r.json()["queues"]}
    assert set(queues) == set(INBOX_LISTS)
    for name, (path, field) in INBOX_LISTS.items():
        items = admin.get(path).json()
        assert len(items) < 200, "fixture data hit the list cap; the comparison below needs an uncapped list"
        assert queues[name]["count"] == len(items), name
        oldest = min((i[field] for i in items), default=None)
        assert (queues[name]["oldest_at"] is None) == (oldest is None), name
        if oldest is not None:
            assert datetime.fromisoformat(queues[name]["oldest_at"]) == datetime.fromisoformat(oldest), name


def test_staff_desks_wait_for_the_second_sign_in_step(client, idp, admin, valuer, noy, monkeypatch) -> None:
    def desks(user, **claims):
        h = {"Authorization": "Bearer " + idp.token(sub=user.sub, roles=user.roles, **claims)}
        me = client.get("/api/v1/me", headers=h).json()
        return (me["second_step_needed"], client.get(ADMIN_DESK[0], headers=h).status_code,
                client.get(VALUER_DESK[0], headers=h).status_code)

    assert desks(admin) == (False, 200, 403) and desks(valuer) == (False, 403, 200)   # off by default
    monkeypatch.setenv("STAFF_SECOND_STEP", "1")
    for claims in ({}, {"amr": []}, {"amr": ["pwd"]}, {"amr": "otp"}):
        assert desks(admin, **claims) == (True, 403, 403), claims
        assert desks(valuer, **claims) == (True, 403, 403), claims
    assert desks(admin, amr=["otp"]) == (False, 200, 403)
    assert desks(valuer, amr=["otp"]) == (False, 403, 200)
    assert desks(noy) == (False, 403, 403)                                            # customers are not asked
