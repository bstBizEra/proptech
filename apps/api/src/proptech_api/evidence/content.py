"""What an uploaded file really is, judged from its bytes (TF-001 §10: file-type validation,
no executable content). The client's file name and Content-Type are never trusted."""

from __future__ import annotations

import re
import unicodedata
import zlib

MAX_BYTES = 10 * 1024 * 1024  # 10 MiB: a phone photo or a scanned multi-page PDF

EXTENSIONS = {"application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png"}

# PDF features that run code or carry other files. Scanned certificates do not need them.
# Heuristic, checked in the raw bytes and inside FlateDecode object streams (WP-0113 PT-03);
# every upload is also malware-scanned (ClamAV has PDF heuristics of its own).
# shortcut: object streams under other filters (LZW, ASCII85, filter chains) and #xx-escaped
# names are not decoded here and rely on ClamAV; add a real PDF parser if those appear.
_PDF_ACTIVE = re.compile(rb"/(JavaScript|JS|Launch|EmbeddedFiles?|RichMedia|XFA|AA)(?![A-Za-z])")
_STREAM = re.compile(rb"(?<!end)stream\r?\n")
_OBJSTM_HEAD = re.compile(rb"\s*\d+\s+\d+\s")  # an object stream opens with "object-number offset" pairs
_INFLATE_LIMIT = 2 * MAX_BYTES  # object streams hold dictionaries, not images; more than this is a bomb


class Rejected(Exception):
    """The file is not acceptable; `code` is stable for clients, `detail` is for people."""

    def __init__(self, code: str, detail: str) -> None:
        super().__init__(detail)
        self.code, self.detail = code, detail


def sniff(data: bytes) -> str:
    """Media type from magic bytes, or Rejected for anything outside the allow-list."""
    if data.startswith(b"%PDF-"):
        if _PDF_ACTIVE.search(data) or any(_PDF_ACTIVE.search(s) for s in _object_streams(data)):
            raise Rejected("ACTIVE_CONTENT", "PDF files with scripts, actions or attachments are not accepted")
        return "application/pdf"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    raise Rejected("UNSUPPORTED_TYPE", "only PDF, JPEG and PNG files are accepted")


def _object_streams(data: bytes):
    """Each FlateDecode stream that inflates to an object stream, within one shared size budget."""
    left = _INFLATE_LIMIT
    for m in _STREAM.finditer(data):
        inflated = _inflate_object_stream(data, m.end(), left)
        if inflated is not None:
            left -= len(inflated)
            yield inflated


def _inflate_object_stream(data: bytes, pos: int, limit: int) -> bytes | None:
    """Inflate the stream starting at `pos`; None if it is not zlib data or not an object stream.

    No /Length parsing: input is fed up to each "endstream" in turn, so a marker that happens to
    sit inside the compressed bytes cannot cut the inspection short.
    """
    inflater, out, view = zlib.decompressobj(), bytearray(), memoryview(data)
    try:
        while not inflater.eof and pos < len(data):
            end = data.find(b"endstream", pos)
            end = len(data) if end < 0 else end + len(b"endstream")
            chunk, pos = view[pos:end], end
            while chunk and not inflater.eof:
                out += inflater.decompress(chunk, 64 if len(out) < 64 else limit - len(out) + 1)
                chunk = inflater.unconsumed_tail
                if len(out) >= 16 and not _OBJSTM_HEAD.match(out):
                    return None
                if len(out) > limit:
                    raise Rejected("ACTIVE_CONTENT", "PDF object streams are too large to inspect")
    except zlib.error:
        pass  # not Flate data, or corrupt: inspect whatever inflated before the error
    return bytes(out) if _OBJSTM_HEAD.match(out) else None


def safe_filename(name: str | None) -> str:
    """Display name only (never a storage key or a header value): no paths, no control characters."""
    base = re.split(r"[\\/]", name or "")[-1]
    cleaned = "".join(ch for ch in unicodedata.normalize("NFC", base) if unicodedata.category(ch)[0] != "C").strip()
    return cleaned[:120] or "document"
