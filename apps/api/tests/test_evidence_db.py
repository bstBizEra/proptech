"""Evidence documents (WP-0016; FR-DOC-01..03, S-E6-01/02) on real PostgreSQL, rolled back per test.

Storage and scanner are in-memory doubles here so every branch is reachable; the real
SeaweedFS + ClamAV round trip is in test_evidence_integration.py.
"""

import hashlib
import os
import zlib

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from proptech_api.evidence import content
from proptech_api.evidence import router as evidence
from proptech_api.evidence.content import Rejected, safe_filename, sniff
from proptech_api.evidence.rescan import rescan
from proptech_api.evidence.scanner import ScannerUnavailable
from tests.evidence_support import PDF, PNG, scanner, store, upload  # noqa: F401  (pytest fixtures)
from tests.profiles_support import (  # noqa: F401  (pytest fixtures)
    User,
    admin,
    audit,
    client,
    conn,
    engine,
    idp,
    noy,
    other,
)

if not os.environ.get("TEST_DATABASE_URL") and os.environ.get("REQUIRE_DB") == "1":
    raise RuntimeError("REQUIRE_DB=1 but TEST_DATABASE_URL is not set")
DB = pytest.mark.skipif(not os.environ.get("TEST_DATABASE_URL"), reason="needs TEST_DATABASE_URL (PostgreSQL + PostGIS)")

DECIDE = {"decision": "VERIFY", "evidence_ref": "ERC scan DOC-77", "reason": "ERC and ID match"}


def company(user):
    user.onboard()
    org = user.create_org().json()
    return org["id"], org["my_mandate"]["id"]


# --- content rules (no database) ---------------------------------------------------

@pytest.mark.parametrize("data,media", [(PDF, "application/pdf"), (b"\xff\xd8\xff\xe0" + b"\0" * 16, "image/jpeg"),
                                        (PNG, "image/png")])
def test_media_type_comes_from_the_bytes(data, media) -> None:
    assert sniff(data) == media


@pytest.mark.parametrize("data", [b"<html><script>alert(1)</script>", b"MZ\x90\x00 executable", b"PK\x03\x04 zip",
                                  b"GIF89a", b" %PDF-1.4 leading space"])
def test_anything_else_is_refused(data) -> None:
    with pytest.raises(Rejected) as e:
        sniff(data)
    assert e.value.code == "UNSUPPORTED_TYPE"


@pytest.mark.parametrize("token", [b"/JavaScript", b"/JS", b"/Launch", b"/EmbeddedFile", b"/RichMedia", b"/XFA", b"/AA"])
def test_pdfs_with_active_content_are_refused(token) -> None:
    with pytest.raises(Rejected) as e:
        sniff(b"%PDF-1.7\n1 0 obj << " + token + b" (x) >> endobj")
    assert e.value.code == "ACTIVE_CONTENT"


def test_benign_names_that_merely_start_like_active_ones_pass() -> None:
    assert sniff(b"%PDF-1.7\n<< /JSON 1 /AAx 2 /Launcher 3 >>") == "application/pdf"


def _pdf_with_stream(body: bytes, dictionary: bytes = b"/Type /ObjStm /N 1 /First 4") -> bytes:
    packed = zlib.compress(body)
    return (b"%PDF-1.7\n5 0 obj\n<< " + dictionary + b" /Filter /FlateDecode /Length %d >>\nstream\n" % len(packed)
            + packed + b"\nendstream\nendobj\n%%EOF")


def test_scripts_hidden_in_a_compressed_object_stream_are_refused() -> None:
    # WP-0113 PT-03: the raw bytes show no /JavaScript; only the inflated object stream does.
    pdf = _pdf_with_stream(b"6 0 << /S /JavaScript /JS (app.alert(1)) >>")
    assert b"/JavaScript" not in pdf
    with pytest.raises(Rejected) as e:
        sniff(pdf)
    assert e.value.code == "ACTIVE_CONTENT"


def test_clean_object_streams_and_compressed_images_pass() -> None:
    assert sniff(_pdf_with_stream(b"6 0 << /Type /Page /Parent 2 0 R >>")) == "application/pdf"
    # A compressed bitmap is not an object stream, so bytes that happen to read "/JS " are not names.
    assert sniff(_pdf_with_stream(b"\x00\xff/JS \x10" * 50, b"/Subtype /Image /Width 10")) == "application/pdf"


@pytest.mark.parametrize("pdf", [
    b"%PDF-1.5\n1 0 obj <</S/Java#53cript/#4AS(app.alert(1))>> endobj",   # names spelled with #xx escapes
    _pdf_with_stream(b"6 0 <</S/J#61vaScript/#4a#53(x)>>"),               # ... inside an object stream
    _pdf_with_stream(b"6 0 <</S/JavaScript/JS(x)>>").replace(b"stream\n", b"stream\r", 1),  # lone CR
    _pdf_with_stream(b"%c\n6 0 <</S/JavaScript/JS(x)>>"),                 # a comment before the header
    _pdf_with_stream(b"\x00" * 70_000 + b"6 0 <</S/JavaScript/JS(x)>>"),   # NUL padding past the head
])
def test_review_bypasses_of_the_compressed_check_are_refused(pdf) -> None:
    # Independent security review of WP-0113 round 2, findings 2-4.
    with pytest.raises(Rejected) as e:
        sniff(pdf)
    assert e.value.code == "ACTIVE_CONTENT"


def test_escaped_benign_names_and_names_that_continue_pass() -> None:
    assert sniff(b"%PDF-1.5\n<< /J#53ON 1 /JS#20x 2 /#41Ax 3 >>") == "application/pdf"


def test_many_streams_are_bounded_work_not_a_denial_of_service() -> None:
    # Review finding 1: a 10 MiB upload of bare "stream" keywords took hours of CPU.
    import time
    started = time.perf_counter()
    with pytest.raises(Rejected):
        sniff(b"%PDF-1.5\n" + b"stream\n" * (content.MAX_BYTES // 7))
    assert sniff(b"%PDF-1.5\n" + b"stream\n" * 5000) == "application/pdf"
    assert time.perf_counter() - started < 5


def _pdf_with_image(body: bytes, length: bytes | None = None, extra: bytes = b"") -> bytes:
    """A PDF with one image stream; `length` overrides the declared /Length value."""
    length = str(len(body)).encode() if length is None else length
    return (b"%PDF-1.7\n7 0 obj\n<< /Type /XObject /Subtype /Image /Filter /DCTDecode /Length " + length + extra
            + b" >>\nstream\n" + body + b"\nendstream\nendobj\n%%EOF")


def _noise_with_names(size: int) -> bytes:
    """Random image bytes that are certain to contain names the active-content check looks for."""
    return os.urandom(size // 2) + b"/JS (x) /AA 1 " + os.urandom(size // 2)


@pytest.mark.parametrize("mib", [1, 3, 10])
def test_large_clean_images_are_not_refused_by_chance(mib) -> None:
    # WP-0119: image bytes are not PDF syntax, so names that random bytes happen to spell are ignored.
    body = _noise_with_names(mib << 20)
    assert sniff(_pdf_with_image(body)) == "application/pdf"


@pytest.mark.parametrize("pdf", [
    _pdf_with_image(_noise_with_names(2000), length=b"1000"),               # /Length does not reach "endstream"
    _pdf_with_image(_noise_with_names(2000), length=b"9 0 R"),              # indirect /Length: not trusted
    _pdf_with_image(_noise_with_names(2000), extra=b" /Length 12"),         # two /Length values: not trusted
])
def test_stream_bytes_are_still_checked_when_the_length_cannot_be_trusted(pdf) -> None:
    with pytest.raises(Rejected) as e:
        sniff(pdf)
    assert e.value.code == "ACTIVE_CONTENT"


def test_an_object_hidden_between_a_short_length_and_a_later_endstream_is_refused() -> None:
    # WP-0119 masking-bypass risk: a reader ends the stream at /Length and parses object 8; so must we.
    pdf = (b"%PDF-1.7\n7 0 obj\n<< /Subtype /Image /Length 10 >>\nstream\n" + b"\xff" * 10
           + b"\nendstream\nendobj\n8 0 obj << /JS (app.alert(1)) >> endobj\n9 0 obj\n<< /Length 999 >>\nstream\n"
           + b"\xff" * 30 + b"\nendstream\nendobj\n%%EOF")
    with pytest.raises(Rejected) as e:
        sniff(pdf)
    assert e.value.code == "ACTIVE_CONTENT"


_HIDDEN = b"endobj\n6 0 obj\n<</S/JavaScript/JS(app.alert(1))>>\nendobj\n"
_CATALOG = b"%PDF-1.7\n1 0 obj<</Type/Catalog/OpenAction 6 0 R>>endobj\n"
_N = str(len(_HIDDEN)).encode()


@pytest.mark.parametrize("pdf", [
    # Security review of WP-0119, finding 1: "stream" and /Length that a reader sees inside a comment
    # or a string must not hide the live object that follows.
    _CATALOG + b"% decoy /Length " + _N + b" stream\n" + _HIDDEN + b"endstream\ntrailer<</Root 1 0 R>>\n",
    _CATALOG + b"2 0 obj (/Length " + _N + b" >>stream\n) endobj\n% stream\n" + _HIDDEN + b"endstream\n",
    _CATALOG + b"2 0 obj (x\n3 0 obj << /Length " + _N + b" >>stream\n" + _HIDDEN + b") endstream\n",
    # A reader can be sent into a body by a cross-reference entry, so a body holding an object is checked.
    _CATALOG + b"7 0 obj\n<< /Subtype /Image /Length " + str(len(b"\xff\xd8" + _HIDDEN)).encode()
    + b" >>\nstream\n\xff\xd8" + _HIDDEN + b"\nendstream\nendobj\n",
])
def test_review_bypasses_of_the_stream_body_skip_are_refused(pdf) -> None:
    with pytest.raises(Rejected) as e:
        sniff(pdf)
    assert e.value.code == "ACTIVE_CONTENT"


def _image_object(body: bytes, prefix: bytes = b"3 0 obj<<") -> bytes:
    return (b"%PDF-1.7\n1 0 obj<</Type/Catalog/OpenAction 7 0 R>>endobj\n" + prefix + b"/Length "
            + str(len(body)).encode() + b">>stream\n" + body + b"\nendstream\nendobj\n")


_ACTION = b"obj\n<</S/JavaScript/JS(app.alert(1))>>\nendobj\n"
_KEYS = b"/S /JavaScript /JS (app.alert(1)) "


@pytest.mark.parametrize("pdf", [
    # Second security review of WP-0119: object headers a reader accepts but a bounded pattern missed.
    _image_object(b"\xff\xd8\xff\xe0" + b"7" + b" " * 70 + b"0 " + _ACTION),
    _image_object(b"\xff\xd8\xff\xe0" + b"00000000007 0 " + _ACTION),
    _image_object(b"\xff\xd8\xff\xe0" + b"7 %c\r0 " + _ACTION),
    # ... and a "stream" keyword that is not the end of the object's own, whole dictionary.
    b"%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Length " + str(len(_KEYS)).encode()
    + b" /OpenAction << /Foo << >> stream\n" + _KEYS + b"\nendstream\n",
    b"%PDF-1.7\n1 0 obj\n[ << /Length " + str(len(_KEYS)).encode() + b" >> stream\n" + _KEYS + b"\nendstream\n",
    b"%PDF-1.7\n1 0 obj\n<< /OpenAction 2 0 obj << /Length " + str(len(_KEYS)).encode() + b" >> stream\n"
    + _KEYS + b"\nendstream\n",
])
def test_second_review_bypasses_of_the_stream_body_skip_are_refused(pdf) -> None:
    with pytest.raises(Rejected) as e:
        sniff(pdf)
    assert e.value.code == "ACTIVE_CONTENT"


def test_many_bodies_full_of_obj_words_are_bounded_work() -> None:
    import time
    body = b"\xff\xd8" + b"obj " * 997
    one = b"9 0 obj<</Length " + str(len(body)).encode() + b">>stream\n" + body + b"\nendstream\nendobj\n"
    started = time.perf_counter()
    sniff(b"%PDF-1.5\n" + one * ((10 << 20) // len(one)))
    assert time.perf_counter() - started < 2


def test_long_digit_runs_before_stream_keywords_are_bounded_work() -> None:
    # Security review of WP-0119, finding 2: 1 MiB of digit runs took 17 s.
    import time
    started = time.perf_counter()
    sniff(b"%PDF-1.5\n" + (b"1" * 2040 + b"stream\n") * 5000)
    assert time.perf_counter() - started < 2


def test_an_uncompressed_object_stream_is_never_skipped() -> None:
    # An object stream needs no filter; its objects are PDF syntax even though it sits in a stream body.
    body = b"8 0 << /S /JavaScript /JS (app.alert(1)) >>"
    with pytest.raises(Rejected) as e:
        sniff(b"%PDF-1.7\n7 0 obj\n<< /Type /ObjStm /N 1 /First 4 /Length " + str(len(body)).encode()
              + b" >>\nstream\n" + body + b"\nendstream\nendobj\n%%EOF")
    assert e.value.code == "ACTIVE_CONTENT"


def test_an_object_stream_too_large_to_inspect_is_refused(monkeypatch) -> None:
    monkeypatch.setattr(content, "_INFLATE_LIMIT", 1000)
    with pytest.raises(Rejected) as e:
        sniff(_pdf_with_stream(b"6 0 " + b" " * 5000))
    assert e.value.code == "ACTIVE_CONTENT"


@pytest.mark.parametrize("raw,clean", [("../../etc/passwd", "passwd"), ("C:\\Users\\a\\ໃບທະບຽນ.pdf", "ໃບທະບຽນ.pdf"),
                                       ("a\x00b\r\nc.pdf", "abc.pdf"), ("", "document"), ("x" * 300, "x" * 120)])
def test_filenames_are_display_only_and_sanitized(raw, clean) -> None:
    assert safe_filename(raw) == clean


# --- upload ------------------------------------------------------------------------

@DB
def test_member_uploads_company_certificate(noy, store, scanner, conn) -> None:
    org, _ = company(noy)                                            # a CLAIMED member may upload evidence
    r = upload(noy, "PARTY", org, "ENTERPRISE_REGISTRATION_CERTIFICATE", filename="ERC scan.jpg")
    assert r.status_code == 201, r.text
    doc = r.json()
    assert doc["media_type"] == "application/pdf"                    # the bytes win over the file name
    assert doc["sha256"] == hashlib.sha256(PDF).hexdigest() and doc["scan_status"] == "CLEAN"
    row = conn.execute(text("SELECT object_key, encryption_status, classification, tenant_id FROM evidence.document "
                            "WHERE id = :i"), {"i": doc["id"]}).one()
    assert row.object_key == f"t01/enterprise_registration_certificate/{doc['id']}"   # no personal data in keys
    assert store.objects[row.object_key] == PDF
    assert (row.encryption_status, row.classification, row.tenant_id) == ("NONE", "CONFIDENTIAL", "T01")
    assert [d["id"] for d in noy.get("/api/v1/documents", params={"subject_type": "PARTY", "subject_id": org}).json()] \
        == [doc["id"]]
    assert audit(conn, "DOCUMENT_UPLOADED") == 1


@DB
def test_non_members_cannot_upload_list_or_open(noy, other, store, scanner) -> None:
    org, mandate = company(noy)
    doc = upload(noy, "PARTY", org, "ENTERPRISE_REGISTRATION_CERTIFICATE").json()
    other.onboard()
    assert upload(other, "PARTY", org, "OTHER").status_code == 404
    assert upload(other, "MANDATE", mandate, "OTHER").status_code == 404
    assert other.get("/api/v1/documents", params={"subject_type": "PARTY", "subject_id": org}).status_code == 404
    assert other.post(f"/api/v1/documents/{doc['id']}/url").status_code == 404
    assert other.post("/api/v1/documents/00000000-0000-0000-0000-000000000000/url").status_code == 404
    assert store.objects and len(store.objects) == 1


@DB
@pytest.mark.parametrize("subject,doc_type", [("org", "PERSONAL_ID"), ("org", "AUTHORIZATION_LETTER"),
                                              ("mandate", "ENTERPRISE_REGISTRATION_CERTIFICATE")])
def test_document_type_must_fit_the_subject(noy, store, scanner, subject, doc_type) -> None:
    org, mandate = company(noy)
    r = upload(noy, "PARTY" if subject == "org" else "MANDATE", org if subject == "org" else mandate, doc_type)
    assert r.status_code == 422 and r.json()["detail"]["code"] == "TYPE_NOT_ALLOWED"


@DB
def test_unsupported_or_active_files_are_refused_before_storage(noy, store, scanner, conn) -> None:
    org, _ = company(noy)
    assert upload(noy, "PARTY", org, "OTHER", b"<svg onload=alert(1)>", "x.pdf").status_code == 415
    r = upload(noy, "PARTY", org, "OTHER", b"%PDF-1.4 /OpenAction << /JS (app.alert(1)) >>")
    assert r.status_code == 415 and r.json()["detail"]["code"] == "ACTIVE_CONTENT"
    assert upload(noy, "PARTY", org, "OTHER", b"").status_code == 422
    assert store.objects == {} and conn.execute(text("SELECT count(*) FROM evidence.document")).scalar() == 0


@DB
def test_size_limit(noy, store, scanner, monkeypatch) -> None:
    org, _ = company(noy)
    monkeypatch.setattr(evidence, "MAX_BYTES", 100)
    assert upload(noy, "PARTY", org, "OTHER", PDF + b"\0" * 200).status_code == 413
    assert upload(noy, "PARTY", org, "OTHER", PDF).status_code == 201
    # Chunked upload without Content-Length: the cap must hold while streaming, not just on the header.
    chunks = (PDF if i == 0 else b"\0" * 64 for i in range(4))
    assert upload(noy, "PARTY", org, "OTHER", chunks).status_code == 413


@DB
def test_unverified_account_cannot_upload(client, idp, store, scanner) -> None:
    pending = User(client, idp, "pending-user", verified=False)
    pending.onboard()
    me = pending.get("/api/v1/profile").json()["party_id"]
    assert upload(pending, "PARTY", me, "PERSONAL_ID").status_code == 403


@DB
def test_uploads_are_rate_limited(noy, store, scanner, monkeypatch) -> None:
    org, _ = company(noy)
    monkeypatch.setattr(evidence, "UPLOADS_PER_HOUR", 2)
    assert [upload(noy, "PARTY", org, "OTHER").status_code for _ in range(3)] == [201, 201, 429]


@DB
def test_storage_outage_is_a_clean_503_with_nothing_recorded(noy, store, scanner, conn) -> None:
    org, _ = company(noy)
    store.fail = True
    assert upload(noy, "PARTY", org, "OTHER").status_code == 503
    assert conn.execute(text("SELECT count(*) FROM evidence.document")).scalar() == 0
    assert audit(conn, "DOCUMENT_UPLOADED") == 0


# --- malware scanning --------------------------------------------------------------

@DB
def test_infected_upload_keeps_metadata_but_never_the_bytes(noy, store, scanner, conn) -> None:
    org, _ = company(noy)
    scanner.mode = "INFECTED"
    r = upload(noy, "PARTY", org, "OTHER")
    assert r.status_code == 422 and r.json()["detail"]["code"] == "MALWARE_DETECTED"
    row = conn.execute(text("SELECT id, object_key, scan_status, scan_signature FROM evidence.document")).one()
    assert (row.object_key, row.scan_status, row.scan_signature) == (None, "INFECTED", "Test-Signature")
    assert store.objects == {}
    assert audit(conn, "DOCUMENT_REJECTED_MALWARE") == 1
    assert noy.post(f"/api/v1/documents/{row.id}/url").status_code == 404


@DB
def test_unscanned_documents_reach_nobody_but_their_uploader(noy, admin, store, scanner, conn) -> None:
    org, _ = company(noy)
    scanner.mode = "DOWN"                                            # scanner unreachable at upload time
    doc = upload(noy, "PARTY", org, "ENTERPRISE_REGISTRATION_CERTIFICATE").json()
    assert doc["scan_status"] == "PENDING"
    assert noy.post(f"/api/v1/documents/{doc['id']}/url").status_code == 200       # own file
    r = admin.post(f"/api/v1/documents/{doc['id']}/url")
    assert r.status_code == 409 and r.json()["detail"]["code"] == "NOT_SCANNED"
    scanner.mode = "CLEAN"
    assert rescan(conn, store, scanner) == {"CLEAN": 1, "INFECTED": 0}
    assert admin.post(f"/api/v1/documents/{doc['id']}/url").status_code == 200
    assert audit(conn, "DOCUMENT_SCANNED_CLEAN") == 1


@DB
def test_rescan_removes_bytes_of_an_infected_document(noy, store, scanner, conn) -> None:
    org, _ = company(noy)
    scanner.mode = "DOWN"
    doc = upload(noy, "PARTY", org, "OTHER").json()
    scanner.mode = "INFECTED"
    assert rescan(conn, store, scanner) == {"CLEAN": 0, "INFECTED": 1}
    assert store.objects == {}
    assert conn.execute(text("SELECT object_key, scan_status FROM evidence.document WHERE id = :i"),
                        {"i": doc["id"]}).one() == (None, "INFECTED")
    assert noy.post(f"/api/v1/documents/{doc['id']}/url").status_code == 404


@DB
def test_rescan_stops_when_the_scanner_is_down(noy, store, scanner, conn) -> None:
    org, _ = company(noy)
    scanner.mode = "DOWN"
    upload(noy, "PARTY", org, "OTHER")
    with pytest.raises(ScannerUnavailable):
        rescan(conn, store, scanner)
    assert conn.execute(text("SELECT scan_status FROM evidence.document")).scalar() == "PENDING"


# --- who sees what -----------------------------------------------------------------

def _second_member(noy, other, admin, org):
    """Verify noy, invite `other` (somchai) as a director; returns other's CLAIMED mandate id."""
    mandate = noy.get(f"/api/v1/organizations/{org}").json()["my_mandate"]["id"]
    admin.post(f"/api/v1/admin/mandates/{mandate}/decision", json=DECIDE)
    code = noy.post(f"/api/v1/organizations/{org}/invitations", json={"role": "DIRECTOR"}).json()["code"]
    other.onboard("ທ້າວ ສົມໃຈ ທົດສອບ")
    return other.post("/api/v1/invitations/accept", json={"code": code}).json()["my_mandate"]["id"]


@DB
def test_identity_documents_on_a_mandate_stay_private_to_its_holder(noy, other, admin, store, scanner) -> None:
    org, noy_mandate = company(noy)
    som_mandate = _second_member(noy, other, admin, org)
    id_card = upload(other, "MANDATE", som_mandate, "PERSONAL_ID", PNG, "id.png").json()
    org_doc = upload(other, "PARTY", org, "ENTERPRISE_REGISTRATION_CERTIFICATE").json()
    # Fellow representative: company documents yes, someone else's ID card no.
    assert noy.post(f"/api/v1/documents/{org_doc['id']}/url").status_code == 200
    assert noy.post(f"/api/v1/documents/{id_card['id']}/url").status_code == 404
    assert noy.get("/api/v1/documents", params={"subject_type": "MANDATE", "subject_id": som_mandate}).status_code == 404
    assert other.post(f"/api/v1/documents/{id_card['id']}/url").status_code == 200
    assert admin.post(f"/api/v1/documents/{id_card['id']}/url").status_code == 200


@DB
def test_url_issuance_is_audited_without_the_url(noy, store, scanner, conn) -> None:
    org, _ = company(noy)
    doc = upload(noy, "PARTY", org, "OTHER").json()
    r = noy.post(f"/api/v1/documents/{doc['id']}/url")
    assert r.json()["expires_in"] == 60 and "secret-signature" in r.json()["url"]
    assert audit(conn, "DOCUMENT_URL_ISSUED") == 1
    leaked = conn.execute(text("SELECT count(*) FROM audit.audit_event WHERE after::text LIKE '%secret-signature%'"))
    assert leaked.scalar() == 0


@DB
def test_a_reused_file_is_flagged_for_review(noy, other, admin, store, scanner, conn) -> None:
    org, _ = company(noy)
    upload(noy, "PARTY", org, "ENTERPRISE_REGISTRATION_CERTIFICATE")
    other.onboard()
    other_org = other.create_org("9999-000001").json()["id"]
    upload(other, "PARTY", other_org, "ENTERPRISE_REGISTRATION_CERTIFICATE")       # same bytes, another company
    assert audit(conn, "DOCUMENT_DIGEST_REUSED") == 1
    docs = admin.get("/api/v1/admin/documents", params={"subject_type": "PARTY", "subject_id": other_org}).json()
    assert [d["digest_seen_elsewhere"] for d in docs] == [True]


# --- admin review with citations -----------------------------------------------------

@DB
def test_admin_sees_the_case_file_and_cites_stored_documents(noy, admin, store, scanner, conn) -> None:
    org, mandate = company(noy)
    erc = upload(noy, "PARTY", org, "ENTERPRISE_REGISTRATION_CERTIFICATE").json()
    letter = upload(noy, "MANDATE", mandate, "AUTHORIZATION_LETTER", PNG, "letter.png").json()
    assert noy.get("/api/v1/admin/documents", params={"subject_type": "MANDATE", "subject_id": mandate}).status_code == 403
    case = admin.get("/api/v1/admin/documents", params={"subject_type": "MANDATE", "subject_id": mandate}).json()
    assert {d["id"] for d in case} == {erc["id"], letter["id"]}
    assert all(d["uploaded_by_name_lo"] == "ນາງ ນ້ອຍ ທົດສອບ" for d in case)

    r = admin.post(f"/api/v1/admin/mandates/{mandate}/decision", json={
        "decision": "VERIFY", "reason": "letter signed by the ERC director", "evidence_document_ids": [letter["id"], erc["id"]]})
    assert r.status_code == 200, r.text
    history = admin.get("/api/v1/admin/decisions", params={"subject_id": mandate}).json()
    assert sorted(history[0]["document_ids"]) == sorted([letter["id"], erc["id"]])
    assert history[0]["evidence_ref"].startswith("DOC:")
    with pytest.raises(DBAPIError, match="append-only"):
        with conn.begin_nested():
            conn.execute(text("DELETE FROM customer.verification_decision_document"))


@DB
def test_citations_must_be_in_scope_clean_and_present(noy, other, admin, store, scanner) -> None:
    org, mandate = company(noy)
    other.onboard()
    other_org = other.create_org("9999-000002").json()["id"]
    foreign = upload(other, "PARTY", other_org, "OTHER", PNG).json()
    scanner.mode = "DOWN"
    pending = upload(noy, "PARTY", org, "OTHER").json()
    url = f"/api/v1/admin/mandates/{mandate}/decision"
    for doc in (foreign, pending):
        r = admin.post(url, json={"decision": "VERIFY", "reason": "checked", "evidence_document_ids": [doc["id"]]})
        assert r.status_code == 422 and r.json()["detail"]["code"] == "DOCUMENT_NOT_CITABLE"
    assert admin.post(url, json={"decision": "VERIFY", "reason": "checked"}).status_code == 422     # no evidence at all
    assert admin.post(url, json={"decision": "VERIFY", "reason": "checked",
                                 "evidence_document_ids": [pending["id"], pending["id"]]}).status_code == 422
    assert noy.get(f"/api/v1/organizations/{org}").json()["my_mandate"]["status"] == "CLAIMED"   # nothing applied


@DB
def test_company_level_decision_can_cite_company_documents(noy, admin, store, scanner) -> None:
    org, _ = company(noy)
    erc = upload(noy, "PARTY", org, "ENTERPRISE_REGISTRATION_CERTIFICATE").json()
    r = admin.post(f"/api/v1/admin/parties/{org}/verification-level", json={
        "level": "IDENTITY_VERIFIED", "expected_level": "BASIC", "reason": "ERC matches registry", "evidence_document_ids": [erc["id"]]})
    assert r.status_code == 204
    assert admin.get("/api/v1/admin/decisions", params={"subject_id": org}).json()[0]["document_ids"] == [erc["id"]]
