"""Evidence storage and scanning against the real services (FR-DOC-01..03).

Runs when S3_ENDPOINT/S3_* and CLAMD_HOST point at a private SeaweedFS (or any S3-compatible
store) and a clamd, as in the CI db-tests job; skipped otherwise.
"""

import base64
import hashlib
import os
import time
import uuid

import httpx
import pytest

from proptech_api.evidence.scanner import ClamdScanner, ScannerUnavailable
from proptech_api.evidence.storage import S3Store

if os.environ.get("REQUIRE_EVIDENCE_INFRA") == "1" and not (os.environ.get("S3_ENDPOINT") and os.environ.get("CLAMD_HOST")):
    raise RuntimeError("REQUIRE_EVIDENCE_INFRA=1 but S3_ENDPOINT/CLAMD_HOST are not set")

pytestmark = pytest.mark.skipif(not (os.environ.get("S3_ENDPOINT") and os.environ.get("CLAMD_HOST")),
                                reason="needs S3_* and CLAMD_HOST (real object store + clamd)")

# Built at runtime so the repository never contains the EICAR test string verbatim.
EICAR = b"X5O!P%@AP[4\\PZX54(P^)7CC)7}$" + b"EICAR-STANDARD-ANTIVIRUS-" + b"TEST-FILE!$H+H*"
PDF = b"%PDF-1.4\n% integration test\n%%EOF\n"


@pytest.fixture(scope="module")
def store():
    return S3Store(endpoint=os.environ["S3_ENDPOINT"], public_endpoint=os.environ.get("S3_PUBLIC_ENDPOINT")
                   or os.environ["S3_ENDPOINT"], bucket=os.environ["S3_BUCKET"],
                   access_key=os.environ["S3_ACCESS_KEY"], secret_key=os.environ["S3_SECRET_KEY"],
                   region=os.environ.get("S3_REGION", "us-east-1"), sse=None)


@pytest.fixture
def key(store):
    k = f"t01/test/{uuid.uuid4()}"
    yield k
    store.delete(k)


def test_round_trip_through_a_presigned_url_preserves_the_digest(store, key) -> None:
    digest = hashlib.sha256(PDF).hexdigest()
    store.put(key, PDF, digest, "application/pdf")
    r = httpx.get(store.presign_get(key, "application/pdf", "erc.pdf"))
    assert r.status_code == 200 and hashlib.sha256(r.content).hexdigest() == digest
    assert r.headers["content-type"] == "application/pdf"
    assert r.headers["content-disposition"] == 'inline; filename="erc.pdf"'


def test_the_store_rejects_bytes_that_do_not_match_the_declared_digest(store, key) -> None:
    with pytest.raises(Exception, match="BadDigest|checksum|Checksum"):
        store.put(key, PDF, hashlib.sha256(b"something else").hexdigest(), "application/pdf")


def test_the_bucket_is_private(store, key) -> None:
    store.put(key, PDF, hashlib.sha256(PDF).hexdigest(), "application/pdf")
    base = os.environ.get("S3_PUBLIC_ENDPOINT") or os.environ["S3_ENDPOINT"]
    assert httpx.get(f"{base}/{os.environ['S3_BUCKET']}/{key}").status_code == 403       # anonymous
    assert httpx.get(f"{base}/{os.environ['S3_BUCKET']}?list-type=2").status_code == 403  # listing


def test_presigned_urls_expire_and_cannot_be_retargeted(store, key) -> None:
    store.put(key, PDF, hashlib.sha256(PDF).hexdigest(), "application/pdf")
    url = store.presign_get(key, "application/pdf", "x.pdf", ttl=1)
    assert httpx.get(url.replace(key, key + "-other")).status_code == 403
    time.sleep(2.5)
    assert httpx.get(url).status_code == 403


def test_the_api_identity_cannot_create_buckets(store) -> None:
    with pytest.raises(Exception, match="AccessDenied"):
        store._client.create_bucket(Bucket=f"not-allowed-{uuid.uuid4().hex[:8]}")


def test_clamd_finds_the_eicar_test_file_and_passes_a_clean_pdf() -> None:
    scanner = ClamdScanner(os.environ["CLAMD_HOST"], int(os.environ.get("CLAMD_PORT", "3310")))
    clean = scanner.scan(PDF)
    assert clean.status == "CLEAN" and clean.engine.startswith("clamd ClamAV")
    bad = scanner.scan(EICAR)
    assert bad.status == "INFECTED" and "Eicar" in (bad.signature or "")
    in_pdf = scanner.scan(b"%PDF-1.4\n1 0 obj << /Length 68 >>\nstream\n" + EICAR + b"\nendstream\nendobj\n%%EOF\n")
    assert in_pdf.status == "INFECTED"                                       # found inside a PDF stream too
    big = scanner.scan(b"%PDF-1.4\n" + b"0" * (3 * 64 * 1024 + 17))          # several INSTREAM chunks
    assert big.status == "CLEAN"


def test_an_unreachable_scanner_is_reported_not_passed() -> None:
    with pytest.raises(ScannerUnavailable):
        ClamdScanner("127.0.0.1", 1, timeout=1).scan(PDF)


def test_put_carries_the_checksum_the_store_verifies(store, key) -> None:
    digest = hashlib.sha256(PDF).hexdigest()
    store.put(key, PDF, digest, "application/pdf")
    head = store._client.head_object(Bucket=os.environ["S3_BUCKET"], Key=key, ChecksumMode="ENABLED")
    assert head["ChecksumSHA256"] == base64.b64encode(bytes.fromhex(digest)).decode()
