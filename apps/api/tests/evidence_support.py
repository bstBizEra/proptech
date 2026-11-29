"""Evidence test doubles shared by DB test modules: an in-memory object store and a controllable scanner."""

import hashlib

import pytest

from proptech_api.evidence.scanner import ScannerUnavailable, Verdict, get_scanner
from proptech_api.evidence.storage import get_store
from proptech_api.main import app

PDF = b"%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n"
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


class FakeStore:
    encryption_status = "NONE"

    def __init__(self):
        self.objects: dict[str, bytes] = {}
        self.fail = False

    def put(self, key, data, sha256_hex, media_type):
        if self.fail:
            raise ConnectionError("storage down")
        assert hashlib.sha256(data).hexdigest() == sha256_hex
        self.objects[key] = data

    def get(self, key):
        return self.objects[key]

    def delete(self, key):
        self.objects.pop(key, None)

    def presign_get(self, key, media_type, filename, ttl=60):
        return f"https://s3.test/{key}?sig=secret-signature&ttl={ttl}"


class FakeScanner:
    def __init__(self):
        self.mode = "CLEAN"

    def scan(self, data):
        if self.mode == "DOWN":
            raise ScannerUnavailable("clamd unreachable")
        return Verdict("INFECTED", "fake 1", "Test-Signature") if self.mode == "INFECTED" else Verdict("CLEAN", "fake 1")


@pytest.fixture
def store(client):
    s = FakeStore()
    app.dependency_overrides[get_store] = lambda: s
    return s


@pytest.fixture
def scanner(client):
    sc = FakeScanner()
    app.dependency_overrides[get_scanner] = lambda: sc
    return sc


def upload(user, subject_type, subject_id, document_type, data=PDF, filename="cert.pdf"):
    return user.post("/api/v1/documents", content=data, params={
        "subject_type": subject_type, "subject_id": subject_id, "document_type": document_type, "filename": filename})
