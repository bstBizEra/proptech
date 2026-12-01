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
# shortcut: object streams under other filters (LZW, ASCII85, filter chains) are not decoded
# here and rely on ClamAV; add a real PDF parser if those appear.
_ACTIVE_NAMES = ("JavaScript", "JS", "Launch", "EmbeddedFiles", "EmbeddedFile", "RichMedia", "XFA", "AA")


def _escapable(word: str) -> bytes:
    """A regex for a PDF name in which any character may be written as #xx (ISO 32000-1 7.3.5)."""
    hex_digit = lambda d: f"[{d}{d.upper()}]" if d.isalpha() else d  # noqa: E731
    return "".join(f"(?:{c}|#{''.join(hex_digit(d) for d in f'{ord(c):02x}')})" for c in word).encode()


_PDF_ACTIVE = re.compile(rb"/(?:" + b"|".join(map(_escapable, _ACTIVE_NAMES)) + rb")(?![A-Za-z#])")
_STREAM = re.compile(rb"(?<!end)stream(?:\r\n|\r|\n)")
_WS = rb"[\x00\t\n\x0c\r ]"                                   # PDF white space includes NUL
_LEAD = re.compile(rb"(?:" + _WS + rb"+|%[^\r\n]*[\r\n])*")  # white space and comments
_PAIR = re.compile(rb"\d+" + _WS + rb"+\d+" + _WS)            # an object stream opens with "number offset"
_PAIR_PREFIX = re.compile(rb"\d+(?:" + _WS + rb"+\d*)?")
_INFLATE_LIMIT = 2 * MAX_BYTES  # bytes fed plus bytes inflated across object streams; more is a bomb
_MAX_STREAMS = 10_000           # far above a scanned document; caps the per-stream work
_STEP = 4096                    # inflate in small steps until the stream is known to be an object stream
_SLICE = 64 * 1024
_UNDECIDED_MAX = 64 * 1024      # white space or comments longer than this: inspect, do not skip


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
    """Each FlateDecode stream that inflates to an object stream, within one shared work budget."""
    left, view = _INFLATE_LIMIT, memoryview(data)
    for n, m in enumerate(_STREAM.finditer(data)):
        if n >= _MAX_STREAMS:
            raise Rejected("ACTIVE_CONTENT", "PDF files with this many streams cannot be inspected")
        inflated, used = _inflate_object_stream(view, m.end(), left)
        left -= used
        if inflated is not None:
            yield inflated


def _head_verdict(head: bytearray, lead: int) -> tuple[bool | None, int]:
    """(True for an object stream, False for anything else, None while only white space or comments;
    where the white space and comments end, so the next call resumes there instead of rescanning)."""
    lead = _LEAD.match(head, lead).end()
    rest = head[lead:lead + 64]
    if _PAIR.match(rest):
        return True, lead
    if not rest or rest[:1] == b"%" or _PAIR_PREFIX.fullmatch(rest):
        return (True if len(head) > _UNDECIDED_MAX else None), lead  # padding this long: fail closed, inspect
    return False, lead


def _inflate_object_stream(view: memoryview, pos: int, limit: int) -> tuple[bytes | None, int]:
    """Inflate the zlib stream at `pos` if it is an object stream; returns (bytes or None, budget used).

    No /Length or "endstream" parsing: input goes in bounded slices until zlib reports the end, so
    neither a marker inside the compressed bytes nor a missing one changes what is inspected, and
    the work per stream stays proportional to that stream.
    """
    inflater, out, fed, verdict, pending, lead = zlib.decompressobj(), bytearray(), 0, None, b"", 0
    try:
        while not inflater.eof and (pending or pos < len(view)):
            if not pending:
                step = _STEP if fed == 0 else _SLICE
                pending, pos = view[pos:pos + step], pos + step
                fed += len(pending)
            # A small first step tells most streams apart; an undecided one then jumps past the padding
            # limit at once. max_length 0 means unlimited to zlib, so the budget never reaches it.
            size = max(1, limit - fed - len(out) + 1) if verdict else (_STEP if not out else _UNDECIDED_MAX + 1)
            out += inflater.decompress(pending, size)
            pending = inflater.unconsumed_tail
            if verdict is None:
                verdict, lead = _head_verdict(out, lead)
                if verdict is False:
                    return None, 0 if fed <= _STEP else fed + len(out)
            if fed + len(out) > limit:
                raise Rejected("ACTIVE_CONTENT", "PDF object streams are too large to inspect")
    except zlib.error:
        pass  # not Flate data, or corrupt from here on: judge whatever inflated before the error
    return (bytes(out) if verdict else None), fed + len(out)


def safe_filename(name: str | None) -> str:
    """Display name only (never a storage key or a header value): no paths, no control characters."""
    base = re.split(r"[\\/]", name or "")[-1]
    cleaned = "".join(ch for ch in unicodedata.normalize("NFC", base) if unicodedata.category(ch)[0] != "C").strip()
    return cleaned[:120] or "document"
