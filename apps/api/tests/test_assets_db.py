"""Assets and land-title deeds (WP-0017; FR-AST-01..04, FR-TTL-01..07) on real PostgreSQL, rolled back per test."""

import os
import uuid

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

DB_URL = os.environ.get("TEST_DATABASE_URL")
if not DB_URL:
    if os.environ.get("REQUIRE_DB") == "1":
        raise RuntimeError("REQUIRE_DB=1 but TEST_DATABASE_URL is not set")
    pytest.skip("TEST_DATABASE_URL not set", allow_module_level=True)

from tests.evidence_support import PDF, PNG, scanner, store, upload  # noqa: E402,F401  (pytest fixtures)
from tests.profiles_support import (  # noqa: E402,F401  (pytest fixtures)
    User, admin, audit, client, conn, engine, idp, noy, other, unit_ids,
)

DECIDE_MANDATE = {"decision": "VERIFY", "evidence_ref": "ERC scan DOC-77", "reason": "ERC and ID match"}
LTD = "000001 01 003 0037"


def location(conn):
    ids = unit_ids(conn, "Vientiane Capital", "Xaysetha")
    return {"province_id": str(ids.p), "district_id": str(ids.d), "village_missing_reason": "NO_VILLAGE_DATA",
            "point": {"lat": 17.9757, "lon": 102.6331}, "point_source": "MAP"}


def deed(ltd=LTD, **kw):
    body = {"ltd_number": ltd, "barcode": None, "issue_number": "0123/2015", "issue_date": "2015-03-01",
            "authority_name_lo": "ກະຊວງຊັບພະຍາກອນທຳມະຊາດ ແລະ ສິ່ງແວດລ້ອມ",
            "titleholder": {"name_lo": "ນາງ ນ້ອຍ ທົດສອບ", "is_registrant": True},
            "right_type": "SOLE", "acquisition_method": "PURCHASE", "plot_no": "45", "deed_area_sqm": "600.5"}
    return {**body, **kw}


def register(user, conn, holder=None, role="OWNER", title=None, **kw):
    holder = holder or user.get("/api/v1/profile").json()["party_id"]
    return user.post("/api/v1/assets", json={"holder_party_id": holder, "my_role": role, "asset_type": "LAND",
                                             "location": location(conn), "title": title, **kw})


def onboarded(user, name="ນາງ ນ້ອຍ ທົດສອບ"):
    user.onboard(name)
    return user


def put_title(user, asset_id, body, version=None):
    """Save a deed naming the version just read (WP-0068 If-Match), unless a version is given."""
    if version is None:
        version = user.get(f"/api/v1/assets/{asset_id}").json()["record_version"]
    return user.put(f"/api/v1/assets/{asset_id}/title", json=body, headers={"If-Match": f'"{version}"'})


# --- model invariants ------------------------------------------------------------------

def test_an_asset_has_no_owner_column(conn) -> None:
    cols = set(conn.execute(text("""SELECT column_name FROM information_schema.columns
                                    WHERE table_schema = 'asset' AND table_name = 'asset'""")).scalars())
    assert cols and not cols & {"owner_id", "owner", "user_id", "party_id", "account_id", "owner_party_id"}


def test_registering_with_a_deed_keeps_parcel_title_and_asset_separate(noy, conn) -> None:
    onboarded(noy)
    r = register(noy, conn, title=deed(barcode="LA-998877", others=[{"role": "SPOUSE", "name_lo": "ທ້າວ ສາມີ"}]))
    assert r.status_code == 201, r.text
    asset = r.json()
    assert asset["onboarding_source"] == "LTD_ID" and asset["asset_code"].startswith("PT-")
    assert asset["ltd_display"] == LTD and asset["title"]["ltd_number"] == "000001010030037"
    assert asset["title"]["authority_name_lo"] == "ກະຊວງຊັບພະຍາກອນທຳມະຊາດ ແລະ ສິ່ງແວດລ້ອມ"   # printed text as entered
    assert [(p["role"], p["share_pct"], p["is_registrant"]) for p in asset["title"]["parties"]] == \
        [("TITLEHOLDER", None, True), ("SPOUSE", None, False)]
    assert set(asset["title"]["verification"].values()) == {"UNVERIFIED"}                  # FR-TTL-07
    assert len(asset["title"]["verification"]) == 9
    assert [(x["role"], x["status"]) for x in asset["my_relationships"]] == [("OWNER", "CLAIMED")]  # FR-AST-03
    counts = conn.execute(text("""SELECT (SELECT count(*) FROM registry.land_parcel), (SELECT count(*) FROM registry.land_title),
                                         (SELECT count(*) FROM asset.asset), (SELECT count(*) FROM asset.asset_parcel)""")).one()
    assert tuple(counts) == (1, 1, 1, 1)
    assert [audit(conn, a) for a in ("ASSET_CREATED", "TITLE_CAPTURED", "ASSET_RELATIONSHIP_CLAIMED")] == [1, 1, 1]


def test_titles_and_parcels_are_never_deleted(noy, conn) -> None:
    onboarded(noy)
    register(noy, conn, title=deed())
    for table in ("registry.land_title", "registry.land_parcel"):
        with pytest.raises(DBAPIError, match="append-only|DELETE rejected"):
            with conn.begin_nested():
                conn.execute(text(f"DELETE FROM {table}"))


@pytest.mark.parametrize("change,expected", [
    ({"others": [{"role": "SPOUSE", "name_lo": "ທ້າວ ສາມີ", "share_pct": "50"}]}, "spouse"),
    ({"titleholder": {"name_lo": "A", "share_pct": "70"}, "others": [{"role": "CO_OWNER", "name_lo": "B", "share_pct": "40"}]},
     "100%"),
    ({"right_type": "LEASEHOLD"}, "term end"),
    ({"issue_date": "2999-01-01"}, "future"),
    ({"deed_area_sqm": "0"}, None),
    ({"verification": {"TITLEHOLDER": "VERIFIED"}}, None),                              # cannot self-verify
])
def test_deed_rules_are_enforced_at_the_api(noy, conn, change, expected) -> None:
    onboarded(noy)
    r = register(noy, conn, title=deed(**change))
    assert r.status_code == 422
    if expected:
        assert expected in r.text


def test_the_database_enforces_spouse_and_share_rules_too(noy, conn) -> None:
    onboarded(noy)
    title = register(noy, conn, title=deed(titleholder={"name_lo": "A", "share_pct": "60"})).json()["title"]["id"]
    with pytest.raises(DBAPIError, match="title_party_check"):
        with conn.begin_nested():
            conn.execute(text("INSERT INTO registry.title_party (title_id, role, name_lo, share_pct) VALUES (:t, 'SPOUSE', 'S', 10)"),
                         {"t": title})
    with pytest.raises(DBAPIError, match="more than 100"):
        with conn.begin_nested():
            conn.execute(text("INSERT INTO registry.title_party (title_id, role, name_lo, share_pct) VALUES (:t, 'CO_OWNER', 'B', 50)"),
                         {"t": title})


def test_unstated_shares_stay_unknown(noy, conn) -> None:
    onboarded(noy)
    r = register(noy, conn, title=deed(others=[{"role": "CO_OWNER", "name_lo": "ທ້າວ ຮ່ວມ"}]))
    assert [p["share_pct"] for p in r.json()["title"]["parties"]] == [None, None]          # no invented 50/50


@pytest.mark.parametrize("raw", ["000001 01 003 003", "ABCDEF 01 003 0037", "000001 01 003 00377"])
def test_malformed_deed_numbers_are_refused(noy, conn, raw) -> None:
    onboarded(noy)
    r = register(noy, conn, title=deed(ltd=raw))
    assert r.status_code == 422 and (r.json()["detail"]["code"] == "INVALID_LTD" if isinstance(r.json()["detail"], dict) else True)


def test_a_number_that_disagrees_with_the_location_is_kept_but_sent_for_review(noy, conn) -> None:
    onboarded(noy)
    r = register(noy, conn, title=deed(ltd="000001 02 003 0037"))                       # province 02 ≠ Vientiane (01)
    assert r.status_code == 201
    title = r.json()["title"]
    assert title["consistency_warnings"] == ["LTD_PROVINCE_MISMATCH"]
    assert title["verification"]["TITLE_IDENTITY"] == "REVIEW_REQUIRED"


# --- who may register and see ------------------------------------------------------------

def test_registration_preconditions(client, idp, conn) -> None:
    pending = User(client, idp, "pending-user", verified=False)
    pending.onboard()
    assert register(pending, conn, title=deed()).status_code == 403                       # contact not verified
    fresh = User(client, idp, "fresh-user")
    assert fresh.post("/api/v1/assets", json={"holder_party_id": "00000000-0000-0000-0000-000000000000",
                                              "my_role": "OWNER", "asset_type": "LAND",
                                              "location": location(conn)}).status_code == 428   # no consents


def test_company_assets_need_a_representative_but_no_admin_review(noy, other, conn) -> None:
    onboarded(noy)
    org = noy.create_org().json()
    onboarded(other, "ທ້າວ ສົມໃຈ")
    assert register(other, conn, holder=org["id"], title=deed()).status_code == 404        # not a member
    r = register(noy, conn, holder=org["id"], role="OWNER", title=deed(titleholder={"name_lo": "ບໍລິສັດ ທົດສອບ ຈຳກັດ",
                                                                                     "is_registrant": True}))
    assert r.status_code == 201
    assert r.json()["my_relationships"][0]["party_name_lo"] == "ບໍລິສັດ ທົດສອບ ຈຳກັດ"


def test_knowing_an_asset_id_grants_nothing(noy, other, conn) -> None:
    onboarded(noy)
    asset = register(noy, conn, title=deed()).json()
    onboarded(other, "ທ້າວ ສົມໃຈ")
    assert other.get("/api/v1/assets").json() == []
    assert other.get(f"/api/v1/assets/{asset['id']}").status_code == 404
    assert other.put(f"/api/v1/assets/{asset['id']}/title", json=deed()).status_code == 404
    assert [x["id"] for x in noy.get("/api/v1/assets").json()] == [asset["id"]]


# --- duplicates (AB-02, FR-TTL-06) ---------------------------------------------------------

def test_the_same_deed_number_twice_is_refused_without_revealing_the_first(noy, other, conn) -> None:
    onboarded(noy)
    first = register(noy, conn, title=deed()).json()
    onboarded(other, "ທ້າວ ສົມໃຈ")
    r = register(other, conn, title=deed(ltd="000001-01-003-0037", titleholder={"name_lo": "ທ້າວ ສົມໃຈ"}))
    assert r.status_code == 409 and r.json()["detail"]["code"] == "TITLE_ALREADY_REGISTERED"
    assert first["asset_code"] not in r.text and "ນ້ອຍ" not in r.text
    assert conn.execute(text("SELECT count(*) FROM asset.asset")).scalar() == 1
    assert audit(conn, "TITLE_DUPLICATE_ATTEMPT") == 1                                   # committed despite the 409


def test_near_duplicates_are_flagged_for_reviewers_never_merged_or_shown(noy, other, admin, conn) -> None:
    onboarded(noy)
    first = register(noy, conn, title=deed(barcode="LA-998877")).json()
    onboarded(other, "ທ້າວ ສົມໃຈ")
    second = register(other, conn, title=deed(ltd="000002 01 003 0037", barcode="la 998877",
                                              titleholder={"name_lo": "ທ້າວ ສົມໃຈ"}))
    assert second.status_code == 201
    assert "EXACT" not in second.text and first["asset_code"] not in second.text         # customer sees nothing
    view = admin.get(f"/api/v1/admin/titles/{second.json()['title']['id']}").json()
    assert [(d["match_class"], d["matched_on"], d["matched_asset_codes"]) for d in view["duplicates"]] == \
        [("EXACT_MATCH", ["barcode"], [first["asset_code"]])]
    assert conn.execute(text("SELECT count(*) FROM registry.land_title")).scalar() == 2    # never merged
    claims = {c["asset_code"]: c for c in admin.get("/api/v1/admin/asset-claims").json()}
    assert claims[first["asset_code"]]["worst_duplicate"] == "EXACT_MATCH"               # both sides flagged
    assert audit(conn, "TITLE_DUPLICATE_FLAGGED") == 1


# --- corrections ----------------------------------------------------------------------------

def test_a_listing_captured_from_social_media_keeps_its_source_and_can_be_edited(noy, other, conn) -> None:
    onboarded(noy)
    post = "https://www.facebook.com/groups/vientiane.land/posts/123"
    r = register(noy, conn, source_url=post, source_note="Seen 2026-11-20; seller says road is paved")
    assert r.status_code == 201, r.text
    asset = r.json()
    assert (asset["source_url"], asset["source_note"]) == (post, "Seen 2026-11-20; seller says road is paved")
    assert register(noy, conn, source_url="javascript:alert(1)").status_code == 422      # links must be http(s)

    edit = {"asset_type": "LAND_AND_BUILDING", "nickname": "Plot by the market", "source_url": None,
            "source_note": "Owner confirmed by phone"}
    r = noy.patch(f"/api/v1/assets/{asset['id']}", json=edit, headers={"If-Match": '"1"'})
    assert r.status_code == 200, r.text
    assert {k: r.json()[k] for k in edit} == edit
    assert audit(conn, "ASSET_UPDATED") == 1
    assert noy.patch(f"/api/v1/assets/{asset['id']}", json=edit, headers={"If-Match": '"2"'}).status_code == 200
    assert audit(conn, "ASSET_UPDATED") == 1                                             # no change, no record
    onboarded(other, "ທ້າວ ອື່ນ")
    assert other.patch(f"/api/v1/assets/{asset['id']}", json=edit,
                       headers={"If-Match": '"2"'}).status_code == 404                  # unrelated people see nothing


def test_the_asking_price_is_kept_when_an_older_client_edits_the_asset(noy, conn) -> None:
    """WP-0149: the mobile app does not send the asking price yet; its edits must not clear it."""
    onboarded(noy)
    asset = register(noy, conn, source_url="https://www.tiktok.com/@land/video/1", asking_price="25000",
                     asking_currency="USD").json()
    assert register(noy, conn, asking_price="0").status_code == 422                       # a price is positive
    old = {"asset_type": "LAND", "nickname": "Old app edit", "source_url": None, "source_note": None}
    r = noy.patch(f"/api/v1/assets/{asset['id']}", json=old, headers={"If-Match": '"1"'})
    assert (r.status_code, r.json()["asking_price"], r.json()["asking_currency"]) == (200, "25000.00", "USD")
    r = noy.patch(f"/api/v1/assets/{asset['id']}", json={**old, "asking_price": None}, headers={"If-Match": '"2"'})
    assert r.json()["asking_price"] is None                                              # cleared on purpose


def test_an_edit_based_on_an_old_version_is_refused_not_overwritten(noy, conn) -> None:
    """WP-0062 slice 2 (BPP-DEV-001 section 15): If-Match carries the version the client read."""
    onboarded(noy)
    asset = register(noy, conn, nickname="First name").json()
    url = f"/api/v1/assets/{asset['id']}"
    r = noy.get(url)
    assert (r.json()["record_version"], r.headers["ETag"]) == (1, '"1"')
    edit = {"asset_type": "LAND", "nickname": "Second name", "source_url": None, "source_note": None}

    r = noy.patch(url, json=edit)                                                        # no If-Match
    assert (r.status_code, r.json()["detail"]["code"]) == (428, "ASSET_VERSION_REQUIRED")
    r = noy.patch(url, json=edit, headers={"If-Match": "not-a-version"})
    assert (r.status_code, r.json()["detail"]["code"]) == (412, "ASSET_VERSION_CONFLICT")

    r = noy.patch(url, json=edit, headers={"If-Match": 'W/"1"'})                         # weak tag form accepted
    assert r.status_code == 200, r.text
    assert (r.json()["record_version"], r.headers["ETag"]) == (2, '"2"')

    stale = {**edit, "nickname": "Third name"}
    r = noy.patch(url, json=stale, headers={"If-Match": '"1"'})                          # someone edited since
    assert r.status_code == 412
    assert r.json()["detail"] == {"code": "ASSET_VERSION_CONFLICT", "current_version": 2,
                                  "detail": "The asset changed since you read it; reload and retry."}
    assert noy.get(url).json()["nickname"] == "Second name"                              # nothing overwritten
    assert audit(conn, "ASSET_UPDATED") == 1


def test_manual_asset_gets_its_deed_later(noy, conn) -> None:
    onboarded(noy)
    asset = register(noy, conn, nickname="ດິນສວນ").json()
    assert asset["onboarding_source"] == "MANUAL" and asset["title"] is None
    r = put_title(noy, asset["id"], deed())
    assert r.status_code == 200 and r.json()["ltd_display"] == LTD and r.json()["onboarding_source"] == "MANUAL"


def test_deed_corrections_are_allowed_until_a_reviewer_verifies_part_of_it(noy, admin, conn) -> None:
    onboarded(noy)
    asset = register(noy, conn, title=deed()).json()
    r = put_title(noy, asset["id"], deed(deed_area_sqm="620"))
    assert r.status_code == 200 and r.json()["title"]["deed_area_sqm"] == "620.0000"
    assert audit(conn, "TITLE_CORRECTED") == 1
    before = conn.execute(text("SELECT before FROM audit.audit_event WHERE action = 'TITLE_CORRECTED'")).scalar()
    assert before["deed_area_sqm"] == "600.5000"                                          # history kept in the audit log
    admin.post(f"/api/v1/admin/titles/{asset['title']['id']}/verification", json={
        "domain": "PARCEL_REGISTRY", "status": "VERIFIED", "expected_status": "UNVERIFIED", "evidence_ref": "Deed seen at counter", "reason": "matches"})
    r = put_title(noy, asset["id"], deed(deed_area_sqm="999"))
    assert r.status_code == 409 and r.json()["detail"]["code"] == "TITLE_LOCKED"


def test_a_deed_save_names_the_version_it_read(noy, conn) -> None:
    """WP-0068 (gap G2): two editors cannot silently overwrite each other's deed."""
    onboarded(noy)
    asset = register(noy, conn, title=deed()).json()
    url = f"/api/v1/assets/{asset['id']}/title"
    r = noy.put(url, json=deed(deed_area_sqm="620"))
    assert (r.status_code, r.json()["detail"]["code"]) == (428, "ASSET_VERSION_REQUIRED")
    r = put_title(noy, asset["id"], deed(deed_area_sqm="620"), version=asset["record_version"])
    assert r.status_code == 200 and r.headers["ETag"] == f'"{asset["record_version"] + 1}"'
    r = put_title(noy, asset["id"], deed(deed_area_sqm="999"), version=asset["record_version"])  # read before the save
    assert (r.status_code, r.json()["detail"]["code"]) == (412, "ASSET_VERSION_CONFLICT")
    assert noy.get(f"/api/v1/assets/{asset['id']}").json()["title"]["deed_area_sqm"] == "620.0000"


def test_a_correction_keeps_the_review_state_of_parts_it_did_not_change(noy, admin, conn) -> None:
    """WP-0068 (gap G2): a reviewer's REJECTED stays until the customer changes that part of the deed."""
    onboarded(noy)
    asset = register(noy, conn, title=deed()).json()
    title = asset["title"]["id"]
    assert admin.post(f"/api/v1/admin/titles/{title}/verification", json={
        "domain": "SURVEY", "status": "REJECTED", "expected_status": "UNVERIFIED", "evidence_ref": "Deed seen at counter",
        "reason": "survey area misread"}).status_code == 204
    r = put_title(noy, asset["id"], deed(deed_area_sqm="620"))                            # PARCEL_REGISTRY only
    assert r.status_code == 200
    states = r.json()["title"]["verification"]
    assert states["SURVEY"] == "REJECTED" and states["PARCEL_REGISTRY"] == "UNVERIFIED"
    r = put_title(noy, asset["id"], deed(deed_area_sqm="620", survey_area_sqm="615"))     # now the rejected part
    assert r.json()["title"]["verification"]["SURVEY"] == "UNVERIFIED"
    decided = conn.execute(text("""SELECT decided_by_account FROM registry.title_field_verification
                                   WHERE title_id = :t AND domain = 'SURVEY'"""), {"t": title}).scalar()
    assert decided is None


def test_a_correction_cannot_take_another_deeds_number(noy, other, conn) -> None:
    onboarded(noy)
    register(noy, conn, title=deed())
    onboarded(other, "ທ້າວ ສົມໃຈ")
    mine = register(other, conn, title=deed(ltd="000009 01 003 0037")).json()
    assert put_title(other, mine["id"], deed()).status_code == 409


# --- review --------------------------------------------------------------------------------

def test_only_admins_verify_fields_and_every_change_is_a_recorded_decision(noy, admin, conn) -> None:
    onboarded(noy)
    title = register(noy, conn, title=deed()).json()["title"]["id"]
    body = {"domain": "TITLEHOLDER", "status": "VERIFIED", "expected_status": "UNVERIFIED", "evidence_ref": "ID card checked", "reason": "name matches"}
    assert noy.post(f"/api/v1/admin/titles/{title}/verification", json=body).status_code == 403
    assert admin.post(f"/api/v1/admin/titles/{title}/verification",
                      json={**body, "evidence_ref": None}).status_code == 422
    assert admin.post(f"/api/v1/admin/titles/{title}/verification", json=body).status_code == 204
    history = admin.get("/api/v1/admin/decisions", params={"subject_id": title}).json()
    assert [(d["from_value"], d["to_value"]) for d in history] == [("TITLEHOLDER:UNVERIFIED", "TITLEHOLDER:VERIFIED")]
    assert noy.get("/api/v1/assets").json()[0]["ltd_display"] == LTD
    detail = noy.get(f"/api/v1/assets/{noy.get('/api/v1/assets').json()[0]['id']}").json()
    assert detail["title"]["verification"]["TITLEHOLDER"] == "VERIFIED"


def test_a_stale_field_decision_is_refused_not_overwritten(noy, admin, conn) -> None:
    """WP-0121 (API audit BA-04): a reviewer acting on a screen another reviewer has changed gets 409, not a silent
    overwrite of the other decision."""
    onboarded(noy)
    title = register(noy, conn, title=deed()).json()["title"]["id"]
    url = f"/api/v1/admin/titles/{title}/verification"
    first = {"domain": "LOCATION", "status": "VERIFIED", "expected_status": "UNVERIFIED",
             "evidence_ref": "Deed seen at counter", "reason": "village matches"}
    assert admin.post(url, json=first).status_code == 204
    stale = {**first, "status": "REJECTED", "reason": "opened before the first decision"}
    r = admin.post(url, json=stale)                                     # still believes the field is UNVERIFIED
    assert (r.status_code, r.json()["detail"]["code"]) == (409, "DECISION_STALE")
    assert admin.post(url, json=first).status_code == 204               # the same outcome again is a no-op, not a conflict
    history = admin.get("/api/v1/admin/decisions", params={"subject_id": title}).json()
    assert [d["to_value"] for d in history] == ["LOCATION:VERIFIED"]   # one decision recorded, none overwritten
    assert admin.post(url, json={**stale, "expected_status": "VERIFIED"}).status_code == 204   # fresh view: allowed


def test_an_ownership_claim_needs_a_cited_stored_document(noy, admin, store, scanner, conn) -> None:
    onboarded(noy)
    asset = register(noy, conn, title=deed()).json()
    claim = asset["my_relationships"][0]["id"]
    url = f"/api/v1/admin/asset-claims/{claim}/decision"
    r = admin.post(url, json={"decision": "VERIFY", "evidence_ref": "saw the deed", "reason": "looks right"})
    assert r.status_code == 422 and r.json()["detail"]["code"] == "OWNERSHIP_NEEDS_DOCUMENTS"
    scan = upload(noy, "TITLE", asset["title"]["id"], "LAND_TITLE_DEED", PNG, "deed-front.png").json()
    case = admin.get("/api/v1/admin/documents", params={"subject_type": "ASSET_RELATIONSHIP", "subject_id": claim}).json()
    assert [d["id"] for d in case] == [scan["id"]]
    r = admin.post(url, json={"decision": "VERIFY", "evidence_document_ids": [scan["id"]], "reason": "deed matches ID"})
    assert r.status_code == 200 and r.json()["status"] == "VERIFIED"
    assert noy.get(f"/api/v1/assets/{asset['id']}").json()["my_relationships"][0]["status"] == "VERIFIED"
    assert all(c["id"] != claim for c in admin.get("/api/v1/admin/asset-claims").json())
    assert admin.post(url, json={"decision": "VERIFY", "evidence_ref": "x" * 3, "reason": "again",
                                 "evidence_document_ids": [scan["id"]]}).status_code == 409


def test_a_non_ownership_role_can_be_verified_on_a_reference(noy, admin, conn) -> None:
    onboarded(noy)
    claim = register(noy, conn, role="VALUATION_REQUESTER", title=deed()).json()["my_relationships"][0]["id"]
    r = admin.post(f"/api/v1/admin/asset-claims/{claim}/decision",
                   json={"decision": "VERIFY", "evidence_ref": "bank referral 77", "reason": "requested by lender"})
    assert r.status_code == 200


def test_a_rejected_claim_removes_access(noy, admin, conn) -> None:
    onboarded(noy)
    asset = register(noy, conn, title=deed()).json()
    claim = asset["my_relationships"][0]["id"]
    assert admin.post(f"/api/v1/admin/asset-claims/{claim}/decision",
                      json={"decision": "REJECT", "evidence_ref": "deed belongs to someone else",
                            "reason": "titleholder differs"}).status_code == 200
    assert noy.get(f"/api/v1/assets/{asset['id']}").status_code == 404
    assert noy.get("/api/v1/assets").json() == []


def test_admins_cannot_review_their_own_assets(admin, conn) -> None:
    onboarded(admin, "ທ່ານ ຜູ້ດູແລ")
    asset = register(admin, conn, title=deed()).json()
    claim = asset["my_relationships"][0]["id"]
    assert admin.post(f"/api/v1/admin/asset-claims/{claim}/decision",
                      json={"decision": "VERIFY", "evidence_ref": "self", "reason": "self approve"}).status_code == 403
    assert admin.post(f"/api/v1/admin/titles/{asset['title']['id']}/verification", json={
        "domain": "TITLEHOLDER", "status": "VERIFIED", "expected_status": "UNVERIFIED", "evidence_ref": "self", "reason": "self"}).status_code == 403


def test_deed_documents_follow_the_asset(noy, other, store, scanner, conn) -> None:
    onboarded(noy)
    asset = register(noy, conn, title=deed()).json()
    title = asset["title"]["id"]
    doc = upload(noy, "TITLE", title, "LAND_TITLE_DEED", PDF, "deed.pdf")
    assert doc.status_code == 201
    assert upload(noy, "TITLE", title, "PERSONAL_ID").status_code == 422                 # wrong type for a deed
    assert upload(noy, "ASSET", asset["id"], "SITE_PHOTO", PNG, "front.png").status_code == 201
    onboarded(other, "ທ້າວ ສົມໃຈ")
    assert upload(other, "TITLE", title, "LAND_TITLE_DEED").status_code == 404
    assert other.post(f"/api/v1/documents/{doc.json()['id']}/url").status_code == 404
    assert noy.post(f"/api/v1/documents/{doc.json()['id']}/url").status_code == 200


def test_company_assets_are_visible_to_every_representative(noy, other, admin, conn) -> None:
    onboarded(noy)
    org = noy.create_org().json()
    asset = register(noy, conn, holder=org["id"], title=deed(titleholder={"name_lo": "ບໍລິສັດ ທົດສອບ ຈຳກັດ"})).json()
    code = noy.post(f"/api/v1/organizations/{org['id']}/invitations", json={"role": "DIRECTOR"}).json()["code"]
    onboarded(other, "ທ້າວ ສົມໃຈ")
    som_mandate = other.post("/api/v1/invitations/accept", json={"code": code}).json()["my_mandate"]["id"]
    assert [x["id"] for x in other.get("/api/v1/assets").json()] == [asset["id"]]          # CLAIMED is enough (WP-0125)
    revoke = {"decision": "REVOKE", "evidence_ref": "Board resolution 12", "reason": "left the company"}
    assert admin.post(f"/api/v1/admin/mandates/{som_mandate}/decision", json=revoke).status_code == 200
    assert other.get(f"/api/v1/assets/{asset['id']}").status_code == 404                  # revoked: no longer


# --- lifecycle (WP-0062 slice 3) ---------------------------------------------------------------

def test_an_archived_asset_leaves_the_list_refuses_changes_and_can_be_restored(noy, other, conn, store, scanner) -> None:
    onboarded(noy)
    asset = register(noy, conn, nickname="Old plot").json()
    url = f"/api/v1/assets/{asset['id']}"
    why = {"reason": "Sold in 2026"}

    assert noy.post(f"{url}/archive", json=why).status_code == 428                     # version-checked like every write
    assert noy.post(f"{url}/archive", json={"reason": ""}, headers={"If-Match": '"1"'}).status_code == 422
    r = noy.post(f"{url}/archive", json=why, headers={"If-Match": '"1"'})
    assert r.status_code == 200, r.text
    assert (r.json()["status"], r.json()["record_version"]) == ("ARCHIVED", 2)
    assert audit(conn, "ASSET_ARCHIVED") == 1

    assert [x["id"] for x in noy.get("/api/v1/assets").json()] == []                    # gone from the default list
    archived = noy.get("/api/v1/assets", params={"status": "ARCHIVED"}).json()
    assert [(x["id"], x["status"]) for x in archived] == [(asset["id"], "ARCHIVED")]
    assert noy.get(url).status_code == 200                                              # still readable

    edit = {"asset_type": "LAND", "nickname": "New name", "source_url": None, "source_note": None}
    r = noy.patch(url, json=edit, headers={"If-Match": '"2"'})
    assert (r.status_code, r.json()["detail"]["code"]) == (409, "ASSET_ARCHIVED")
    r = put_title(noy, asset["id"], deed(), version=2)
    assert (r.status_code, r.json()["detail"]["code"]) == (409, "ASSET_ARCHIVED")
    r = upload(noy, "ASSET", asset["id"], "SITE_PHOTO", PNG, "site.png")
    assert (r.status_code, r.json()["detail"]["code"]) == (409, "ASSET_ARCHIVED")
    r = noy.post(f"{url}/archive", json=why, headers={"If-Match": '"2"'})
    assert (r.status_code, r.json()["detail"]["code"]) == (409, "ASSET_ARCHIVED")

    onboarded(other, "ທ້າວ ອື່ນ")
    assert other.post(f"{url}/restore", json=why, headers={"If-Match": '"2"'}).status_code == 404
    r = noy.post(f"{url}/restore", json={"reason": "Sale fell through"}, headers={"If-Match": '"2"'})
    assert r.status_code == 200, r.text
    assert (r.json()["status"], r.json()["record_version"]) == ("ACTIVE", 3)
    assert audit(conn, "ASSET_RESTORED") == 1
    r = noy.post(f"{url}/restore", json=why, headers={"If-Match": '"3"'})
    assert (r.status_code, r.json()["detail"]["code"]) == (409, "ASSET_NOT_ARCHIVED")
    assert noy.patch(url, json=edit, headers={"If-Match": '"3"'}).status_code == 200    # editable again


# --- site facts (WP-0062 slice 4) --------------------------------------------------------------

def test_site_facts_are_recorded_with_unknown_kept_apart_from_zero(noy, other, conn) -> None:
    onboarded(noy)
    asset = register(noy, conn).json()
    url = f"/api/v1/assets/{asset['id']}"
    assert asset["site_facts"] == {k: None for k in asset["site_facts"]}               # all unknown at first
    facts = {"frontage_m": 20.5, "depth_m": 30, "road_access": "PAVED_SECONDARY", "road_width_m": 6,
             "utility_electricity": "YES", "utility_water": "NO", "utility_drainage": None,
             "utility_internet": None, "land_use": "RESIDENTIAL"}

    assert noy.put(f"{url}/site-facts", json=facts).status_code == 428                 # version-checked
    for bad in ({"frontage_m": 0}, {"road_access": "HIGHWAY"}, {"utility_water": "MAYBE"}, {"colour": "red"}):
        r = noy.put(f"{url}/site-facts", json={**facts, **bad}, headers={"If-Match": '"1"'})
        assert r.status_code == 422, bad                                                # zero is not a length; lists are closed
    r = noy.put(f"{url}/site-facts", json=facts, headers={"If-Match": '"1"'})
    assert r.status_code == 200, r.text
    got = r.json()["site_facts"]
    assert (float(got["frontage_m"]), float(got["depth_m"]), got["road_access"], got["utility_water"],
            got["utility_drainage"], got["land_use"]) == (20.5, 30.0, "PAVED_SECONDARY", "NO", None, "RESIDENTIAL")
    assert r.json()["record_version"] == 2 and audit(conn, "ASSET_SITE_FACTS_UPDATED") == 1
    assert noy.put(f"{url}/site-facts", json=facts, headers={"If-Match": '"2"'}).json()["record_version"] == 2
    assert audit(conn, "ASSET_SITE_FACTS_UPDATED") == 1                                 # no change, no record

    cleared = {**facts, "utility_water": None}                                          # back to unknown, not "no"
    assert noy.put(f"{url}/site-facts", json=cleared, headers={"If-Match": '"2"'}).json()["site_facts"]["utility_water"] is None
    r = noy.put(f"{url}/site-facts", json=facts, headers={"If-Match": '"2"'})
    assert (r.status_code, r.json()["detail"]["code"]) == (412, "ASSET_VERSION_CONFLICT")
    onboarded(other, "ທ້າວ ອື່ນ")
    assert other.put(f"{url}/site-facts", json=facts, headers={"If-Match": '"3"'}).status_code == 404

    assert noy.post(f"{url}/archive", json={"reason": "Sold"}, headers={"If-Match": '"3"'}).status_code == 200
    r = noy.put(f"{url}/site-facts", json=facts, headers={"If-Match": '"4"'})
    assert (r.status_code, r.json()["detail"]["code"]) == (409, "ASSET_ARCHIVED")


# --- buildings (WP-0062 slice 5) ---------------------------------------------------------------

def test_a_location_correction_is_audited_moves_the_deed_and_is_rechecked(noy, other, admin, conn) -> None:
    """WP-0128: the owner can correct where the asset is; the deed's parcel follows and its number is re-checked."""
    onboarded(noy)
    asset = register(noy, conn, title=deed()).json()
    url = f"/api/v1/assets/{asset['id']}/location"
    pakse = unit_ids(conn, "Champasak", "Pakse")
    moved = {"province_id": str(pakse.p), "district_id": str(pakse.d), "village_missing_reason": "NO_VILLAGE_DATA",
             "point": None, "point_source": None}

    assert noy.put(url, json=moved).status_code == 428                                  # version-checked
    onboarded(other, "ທ້າວ ອື່ນ")
    assert other.put(url, json=moved, headers={"If-Match": '"1"'}).status_code == 404   # not theirs
    vte = location(conn)
    assert noy.put(url, json={**vte, "district_id": str(pakse.d)}, headers={"If-Match": '"1"'}).status_code == 422
    r = noy.put(url, json=moved, headers={"If-Match": '"1"'})
    assert r.status_code == 200, r.text
    got = r.json()
    assert (got["province"]["id"], got["point"], got["location_source"], got["record_version"]) ==         (str(pakse.p), None, "DROPDOWN", 2)
    # The deed number says Vientiane (01): kept, flagged and sent for review; the deed's LOCATION starts over.
    assert got["title"]["consistency_warnings"] == ["LTD_PROVINCE_MISMATCH"]
    assert got["title"]["verification"]["TITLE_IDENTITY"] == "REVIEW_REQUIRED"
    assert got["title"]["verification"]["LOCATION"] == "UNVERIFIED"
    parcel = conn.execute(text("""SELECT p.district_id FROM registry.land_parcel p
                                  JOIN registry.land_title t ON t.parcel_id = p.id WHERE t.id = :t"""),
                          {"t": asset["title"]["id"]}).scalar()
    assert str(parcel) == str(pakse.d)
    event = conn.execute(text("""SELECT before, after FROM audit.audit_event
                                 WHERE action = 'ASSET_LOCATION_UPDATED' AND resource_id = :a"""),
                         {"a": asset["id"]}).one()
    assert event.before["province_id"] != event.after["province_id"] and event.before["point"] is not None

    assert noy.put(url, json=moved, headers={"If-Match": '"2"'}).json()["record_version"] == 2
    assert audit(conn, "ASSET_LOCATION_UPDATED") == 1                                    # no change, no record
    r = noy.put(url, json=vte, headers={"If-Match": '"1"'})
    assert (r.status_code, r.json()["detail"]["code"]) == (412, "ASSET_VERSION_CONFLICT")

    # Once a reviewer verified the deed's location, the place is theirs to change.
    admin.post(f"/api/v1/admin/titles/{asset['title']['id']}/verification", json={
        "domain": "LOCATION", "status": "VERIFIED", "expected_status": "UNVERIFIED", "evidence_ref": "Site visit 3",
        "reason": "matches"})
    r = noy.put(url, json=vte, headers={"If-Match": '"2"'})
    assert (r.status_code, r.json()["detail"]["code"]) == (409, "LOCATION_LOCKED")


def test_buildings_are_added_edited_and_removed_with_history_kept(noy, other, conn) -> None:
    onboarded(noy)
    land = register(noy, conn).json()                                                   # asset_type LAND
    house = {"building_type": "HOUSE", "name": "Main house", "construction_year": 2010, "floor_count": 2,
             "gross_floor_area_sqm": 180, "usable_area_sqm": 150, "condition": "GOOD"}
    r = noy.post(f"/api/v1/assets/{land['id']}/buildings", json=house)
    assert (r.status_code, r.json()["detail"]["code"]) == (422, "ASSET_TYPE_HAS_NO_BUILDINGS")

    asset = register(noy, conn, asset_type="LAND_AND_BUILDING").json()
    url = f"/api/v1/assets/{asset['id']}/buildings"
    for bad in ({"floor_count": 0}, {"gross_floor_area_sqm": 0}, {"usable_area_sqm": 200},
                {"renovation_year": 2005}, {"building_type": "CASTLE"}, {"completion_percent": 101}):
        assert noy.post(url, json={**house, **bad}).status_code == 422, bad
    r = noy.post(url, json=house)
    assert r.status_code == 201, r.text
    first = r.json()
    assert (first["record_version"], first["footprint_area_sqm"], first["renovation_year"]) == (1, None, None)  # unknown, not 0
    shed = noy.post(url, json={"building_type": "OUTBUILDING"}).json()                   # only the type is known
    assert [b["id"] for b in noy.get(url).json()] == [first["id"], shed["id"]]
    assert audit(conn, "BUILDING_ADDED") == 2

    one = f"{url}/{first['id']}"
    assert noy.put(one, json={**house, "condition": "FAIR"}).status_code == 428
    r = noy.put(one, json={**house, "condition": "FAIR"}, headers={"If-Match": '"1"'})
    assert (r.status_code, r.json()["condition"], r.json()["record_version"]) == (200, "FAIR", 2)
    r = noy.put(one, json=house, headers={"If-Match": '"1"'})
    assert (r.status_code, r.json()["detail"]["code"]) == (412, "ASSET_VERSION_CONFLICT")
    assert r.json()["detail"]["detail"].startswith("The building changed")             # names what changed
    assert audit(conn, "BUILDING_UPDATED") == 1
    v = noy.get(f"/api/v1/assets/{asset['id']}").json()["record_version"]
    r = noy.patch(f"/api/v1/assets/{asset['id']}", json={"asset_type": "LAND", "nickname": None, "source_url": None,
                  "source_note": None}, headers={"If-Match": f'"{v}"'})
    assert (r.status_code, r.json()["detail"]["code"]) == (409, "ASSET_HAS_BUILDINGS")   # buildings would be hidden
    r = noy.put(one, json={**house, "condition": "FAIR"}, headers={"If-Match": '"2"'})   # same values (180 vs stored 180.00)
    assert (r.status_code, r.json()["record_version"]) == (200, 2)
    assert audit(conn, "BUILDING_UPDATED") == 1                                         # no change, no record

    onboarded(other, "ທ້າວ ອື່ນ")
    assert other.get(url).status_code == 404
    assert other.post(url, json=house).status_code == 404

    r = noy.post(f"{url}/{shed['id']}/remove", json={"reason": "Demolished in 2025"}, headers={"If-Match": '"1"'})
    assert (r.status_code, r.json()["status"]) == (200, "REMOVED")
    assert [b["id"] for b in noy.get(url).json()] == [first["id"]]                        # gone from the list
    assert len(noy.get(url, params={"include_removed": True}).json()) == 2                # but kept in history
    assert noy.put(f"{url}/{shed['id']}", json=house, headers={"If-Match": '"2"'}).status_code == 404
    assert audit(conn, "BUILDING_REMOVED") == 1

    v = noy.get(f"/api/v1/assets/{asset['id']}").json()["record_version"]
    assert noy.post(f"/api/v1/assets/{asset['id']}/archive", json={"reason": "Sold"},
                    headers={"If-Match": f'"{v}"'}).status_code == 200
    r = noy.post(url, json=house)
    assert (r.status_code, r.json()["detail"]["code"]) == (409, "ASSET_ARCHIVED")
    r = noy.put(one, json=house, headers={"If-Match": '"2"'})
    assert (r.status_code, r.json()["detail"]["code"]) == (409, "ASSET_ARCHIVED")


def test_only_an_owner_archives_or_restores(noy, conn) -> None:
    """WP-0062 review: a borrower or representative cannot take the asset out of everyone's list."""
    onboarded(noy)
    asset = register(noy, conn, role="BORROWER").json()
    r = noy.post(f"/api/v1/assets/{asset['id']}/archive", json={"reason": "x"}, headers={"If-Match": '"1"'})
    assert (r.status_code, r.json()["detail"]["code"]) == (403, "OWNERS_ONLY")
    assert noy.get(f"/api/v1/assets/{asset['id']}").json()["status"] == "ACTIVE"


# --- staff asset register (WP-0122) ------------------------------------------------------------------------

REGISTER = "/api/v1/admin/assets"


def test_the_register_lists_assets_without_names_and_pages_by_cursor(noy, other, admin, conn) -> None:
    onboarded(noy)
    mine = register(noy, conn, title=deed()).json()
    onboarded(other, "ທ້າວ ສົມໃຈ")
    theirs = register(other, conn, title=deed(ltd="000009 01 003 0037")).json()
    assert noy.get(REGISTER).status_code == 403                        # valuers: test_permission_matrix.py

    page = admin.get(REGISTER).json()
    rows = {r["asset_code"]: r for r in page["items"]}
    row = rows[mine["asset_code"]]
    assert row["title_verification"] == "PENDING" and row["status"] == "ACTIVE" and row["conflicted"] is False
    assert row["province"]["name_en"] and row["district"]["name_en"]
    assert not {"party_name_lo", "ltd_number", "ltd_display", "location"} & set(row)   # BA-06: no names or deed numbers
    assert theirs["asset_code"] in rows
    keys = [(r["created_at"], r["id"]) for r in page["items"]]
    assert keys == sorted(keys, reverse=True)                          # newest first, ties by id (keyset order)

    first = admin.get(REGISTER, params={"limit": 1}).json()
    assert len(first["items"]) == 1 and first["next_cursor"]
    second = admin.get(REGISTER, params={"limit": 1, "cursor": first["next_cursor"]}).json()
    assert second["items"][0]["id"] != first["items"][0]["id"]
    r = admin.get(REGISTER, params={"cursor": first["next_cursor"], "sort": "asset_code"})
    assert (r.status_code, r.json()["detail"]["code"]) == (422, "BAD_CURSOR")          # a cursor belongs to its sort
    assert admin.get(REGISTER, params={"cursor": "not-a-cursor"}).status_code == 422

    assert all(r["asset_type"] == "LAND" for r in admin.get(REGISTER, params={"asset_type": "LAND"}).json()["items"])
    verified = admin.get(REGISTER, params={"title_verification": "VERIFIED"}).json()["items"]
    assert mine["asset_code"] not in {r["asset_code"] for r in verified}


def test_the_record_view_names_the_parties_and_every_read_is_audited(noy, admin, conn) -> None:
    onboarded(noy)
    asset = register(noy, conn, title=deed()).json()
    before = audit(conn, "ASSET_RECORD_VIEWED")
    record = admin.get(f"{REGISTER}/{asset['id']}").json()
    assert record["asset_code"] == asset["asset_code"] and record["ltd_display"] == LTD
    assert record["title_fields"]["TITLEHOLDER"] == "UNVERIFIED"
    assert [p["status"] for p in record["parties"]] == ["CLAIMED"] and record["parties"][0]["party_name_lo"]
    assert audit(conn, "ASSET_RECORD_VIEWED") == before + 1                              # BA-06: reads are on the record
    assert admin.get(f"{REGISTER}/{uuid.uuid4()}").status_code == 404
    assert noy.get(f"{REGISTER}/{asset['id']}").status_code == 403


def test_an_admins_own_asset_is_flagged_not_hidden(admin, conn) -> None:
    onboarded(admin, "ທ່ານ ຜູ້ດູແລ")
    asset = register(admin, conn, title=deed()).json()
    rows = {r["id"]: r for r in admin.get(REGISTER).json()["items"]}
    assert rows[asset["id"]]["conflicted"] is True
