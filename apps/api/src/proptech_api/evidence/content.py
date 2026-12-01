"""What an uploaded file really is, judged from its bytes (TF-001 §10: file-type validation,
no executable content). The client's file name and Content-Type are never trusted."""

from __future__ import annotations

import bisect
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
# Stream bodies the raw check skips (WP-0119, option a): image bytes are not PDF syntax, and names
# they spell by chance refused about 1 in 10 uploads per MiB of image data.
# Quantifiers are bounded so no pattern backtracks over long runs of digits.
_LENGTH = re.compile(rb"/Length" + _WS + rb"+(\d{1,10})(?![0-9])(?!" + _WS + rb"{1,64}\d{1,10}" + _WS + rb"{1,64}R)")
_OBJ_HEADER = re.compile(rb"(?<![0-9])\d{1,10}" + _WS + rb"{1,64}\d{1,5}" + _WS + rb"{0,64}obj(?![A-Za-z])")
_DICT_END = re.compile(rb">>" + _WS + rb"*\Z")
_REENTRY_WORD = re.compile(rb"obj|xref|trailer")           # literal words first: rare in image bytes, fast
_REENTRY = re.compile(rb"xref" + _WS + rb"{1,64}\d|trailer" + _WS + rb"{0,64}<<")  # where a reader could resume
_TOKEN = re.compile(rb"[(%]|(?<!end)stream(?:\r\n|\r|\n)")
_STRING_RUN = re.compile(rb"(?:[^()\\]+|\\.)*", re.S)
_EOL = re.compile(rb"[\r\n]")
_LEX_STEPS = 50_000             # strings, comments and streams walked; past this, check the rest raw
_REENTRY_CHECKS = 1_000         # random image bytes hold about one "obj" per 10 MiB


class Rejected(Exception):
    """The file is not acceptable; `code` is stable for clients, `detail` is for people."""

    def __init__(self, code: str, detail: str) -> None:
        super().__init__(detail)
        self.code, self.detail = code, detail


def sniff(data: bytes) -> str:
    """Media type from magic bytes, or Rejected for anything outside the allow-list."""
    if data.startswith(b"%PDF-"):
        outside = _outside_stream_bodies(data)
        if any(_PDF_ACTIVE.search(data, a, b) for a, b in outside) or any(
                _PDF_ACTIVE.search(s) for s in _object_streams(data)):
            raise Rejected("ACTIVE_CONTENT", "PDF files with scripts, actions or attachments are not accepted")
        return "application/pdf"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    raise Rejected("UNSUPPORTED_TYPE", "only PDF, JPEG and PNG files are accepted")


def _outside_stream_bodies(data: bytes) -> list[tuple[int, int]]:
    """The (start, end) spans of `data` that are not trusted stream bodies; the raw check runs on these.

    The file is walked from the start the way a reader lexes it, stepping over comments and
    strings, so a "stream" or /Length written inside either is never trusted. A body is skipped only
    when the "stream" keyword follows its object's dictionary, that dictionary (outside strings and
    comments) has exactly one direct /Length, that many bytes end exactly at the first "endstream"
    (after an optional end-of-line), and the body neither opens like an object stream nor holds an
    object header, "xref" or "trailer" a cross-reference entry could point a reader into. At the
    first stream that fails any test the walk stops and everything after it is checked: where a
    reader resumes is no longer known. Doubt costs a refusal, never a pass.
    """
    spans, start, pos, steps, text = [], 0, 0, 0, bytearray()   # text: top-level bytes since the last body
    ends = [e.start() for e in re.finditer(rb"endstream", data)]   # one pass; each stream then bisects
    while steps < _LEX_STEPS and (m := _TOKEN.search(data, pos)):
        steps += 1
        text += data[pos:m.start()]
        if data[m.start()] == 0x25:                                # % comment, to the end of the line
            eol = _EOL.search(data, m.end())
            if not eol:
                break
            pos, text = eol.end(), text + b" "
        elif data[m.start()] == 0x28:                              # ( string ), balanced, with escapes
            pos, depth = m.end(), 1
            while depth and steps < _LEX_STEPS:
                steps += 1
                pos = _STRING_RUN.match(data, pos).end()
                if pos >= len(data) or data[pos] == 0x5C:          # unterminated, or "\" as the last byte
                    return spans + [(start, len(data))]
                depth += 1 if data[pos] == 0x28 else -1
                pos += 1
            text += b"()"
        else:                                                      # a top-level "stream" keyword
            body = _trusted_body(data, m, bytes(text), ends)
            if body is None:
                break
            spans.append((start, body[0]))
            start = pos = body[1]
            text = bytearray()
    return spans + [(start, len(data))]


def _trusted_body(data: bytes, m: re.Match[bytes], text: bytes, ends: list[int]) -> tuple[int, int] | None:
    headers = list(_OBJ_HEADER.finditer(text))
    dictionary = text[headers[-1].end():] if headers else b""
    lengths = _LENGTH.findall(dictionary)
    if not _DICT_END.search(dictionary) or len(lengths) != 1:
        return None
    end = m.end() + int(lengths[0])
    i = bisect.bisect_left(ends, m.end())
    first = ends[i] if i < len(ends) else -1
    if first < end or data[end:first] not in (b"", b"\n", b"\r", b"\r\n"):
        return None
    for k, word in enumerate(_REENTRY_WORD.finditer(data, m.end(), end)):   # object, xref table or trailer inside
        if k >= _REENTRY_CHECKS:
            return None                                            # not image-like: check it rather than count on
        w = word.start()
        if (_OBJ_HEADER.search(data, max(m.end(), w - 90), word.end()) if data[w] == 0x6F
                else _REENTRY.match(data, w, end)):
            return None
    verdict, _ = _head_verdict(bytearray(data[m.end():min(end, m.end() + _STEP)]), 0)
    return (m.end(), end) if verdict is False else None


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
