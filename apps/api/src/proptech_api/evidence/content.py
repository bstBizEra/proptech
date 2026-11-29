"""What an uploaded file really is, judged from its bytes (TF-001 §10: file-type validation,
no executable content). The client's file name and Content-Type are never trusted."""

from __future__ import annotations

import re
import unicodedata

MAX_BYTES = 10 * 1024 * 1024  # 10 MiB: a phone photo or a scanned multi-page PDF

EXTENSIONS = {"application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png"}

# PDF features that run code or carry other files. Scanned certificates do not need them.
# Heuristic only: names inside compressed object streams are not visible here, which is why
# every upload is also malware-scanned (ClamAV has PDF heuristics of its own).
_PDF_ACTIVE = re.compile(rb"/(JavaScript|JS|Launch|EmbeddedFiles?|RichMedia|XFA|AA)(?![A-Za-z])")


class Rejected(Exception):
    """The file is not acceptable; `code` is stable for clients, `detail` is for people."""

    def __init__(self, code: str, detail: str) -> None:
        super().__init__(detail)
        self.code, self.detail = code, detail


def sniff(data: bytes) -> str:
    """Media type from magic bytes, or Rejected for anything outside the allow-list."""
    if data.startswith(b"%PDF-"):
        if _PDF_ACTIVE.search(data):
            raise Rejected("ACTIVE_CONTENT", "PDF files with scripts, actions or attachments are not accepted")
        return "application/pdf"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    raise Rejected("UNSUPPORTED_TYPE", "only PDF, JPEG and PNG files are accepted")


def safe_filename(name: str | None) -> str:
    """Display name only (never a storage key or a header value): no paths, no control characters."""
    base = re.split(r"[\\/]", name or "")[-1]
    cleaned = "".join(ch for ch in unicodedata.normalize("NFC", base) if unicodedata.category(ch)[0] != "C").strip()
    return cleaned[:120] or "document"
