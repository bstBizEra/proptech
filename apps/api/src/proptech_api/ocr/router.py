"""Deed OCR endpoint (WP-0051): read a land title deed image or PDF and suggest form values.

Stateless and suggestion-only:
- the file gets the same checks as a document upload (size, type from the bytes, no active PDF
  content, malware scan when the scanner is configured) and is then discarded; the client attaches
  the same file as a LAND_TITLE_DEED document once the asset exists;
- the OCR runs in the self-hosted Tesseract service (OCR_URL); nothing goes to a third party;
- the answer is a set of suggestions the person must confirm in the form; nothing is written.
"""

from __future__ import annotations

import threading
import time
import uuid
from collections import defaultdict, deque
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel

from proptech_api.identity.access import Caller, caller
from proptech_api.evidence.content import MAX_BYTES, Rejected, sniff
from proptech_api.evidence.scanner import Scanner, ScannerUnavailable, get_scanner
from proptech_api.ocr.client import Ocr, OcrUnavailable, get_ocr
from proptech_api.ocr.deed import extract

router = APIRouter(prefix="/api/v1/ocr", tags=["ocr"])

READS_PER_HOUR = 20
_recent: dict[uuid.UUID, deque[float]] = defaultdict(deque)
_lock = threading.Lock()


class FieldSuggestion(BaseModel):
    value: str
    confidence: Literal["HIGH", "LOW"]


class DeedOcrResult(BaseModel):
    fields: dict[str, FieldSuggestion]
    people: list[str]
    text: str
    engine: str


def _allow(account_id: uuid.UUID) -> bool:
    """Per-account budget (Mandate Invariant 18): OCR is the heaviest call in the API."""
    now = time.monotonic()
    with _lock:
        q = _recent[account_id]
        while q and now - q[0] > 3600:
            q.popleft()
        if len(q) >= READS_PER_HOUR:
            return False
        q.append(now)
        return True


@router.post("/deed", response_model=DeedOcrResult,
             responses={429: {"description": "Too many requests: deed readings per account; try again later"},
                        503: {"description": "OCR_UNAVAILABLE: reading deeds is not available right now"}},
             openapi_extra={"requestBody": {"required": True, "content": {
                 "application/octet-stream": {"schema": {"type": "string", "format": "binary"}}}}})
async def read_deed(
    request: Request,
    c: Caller = Depends(caller),
    scanner: Scanner | None = Depends(get_scanner),
    ocr: Ocr | None = Depends(get_ocr),
) -> DeedOcrResult:
    declared = request.headers.get("content-length")
    if declared and declared.isdigit() and int(declared) > MAX_BYTES:
        raise HTTPException(status_code=413, detail=f"files are limited to {MAX_BYTES // (1024 * 1024)} MB")
    body = bytearray()
    async for chunk in request.stream():
        body += chunk
        if len(body) > MAX_BYTES:
            raise HTTPException(status_code=413, detail=f"files are limited to {MAX_BYTES // (1024 * 1024)} MB")
    return await run_in_threadpool(_read, bytes(body), c, scanner, ocr)


def _read(data: bytes, c: Caller, scanner: Scanner | None, ocr: Ocr | None) -> DeedOcrResult:
    if c.account.status != "ACTIVE":
        raise HTTPException(status_code=403, detail="verify your email or phone before uploading documents")
    if not data:
        raise HTTPException(status_code=422, detail={"code": "EMPTY", "detail": "the file is empty"})
    try:
        media_type = sniff(data)
    except Rejected as r:
        raise HTTPException(status_code=415, detail={"code": r.code, "detail": r.detail}) from None
    if ocr is None:
        raise HTTPException(status_code=503, detail={"code": "OCR_UNAVAILABLE",
                                                     "detail": "reading deeds is not available right now"})
    if not _allow(c.account.id):
        raise HTTPException(status_code=429, detail="too many deed readings; try again later")
    if scanner is not None:
        try:
            verdict = scanner.scan(data)
        except ScannerUnavailable:
            verdict = None  # the OCR service is isolated and keeps nothing; the later upload is rescanned
        if verdict is not None and verdict.status == "INFECTED":
            raise HTTPException(status_code=422, detail={"code": "MALWARE_DETECTED", "detail": "the file failed the malware scan"})
    try:
        text = ocr.read(data, media_type)
    except OcrUnavailable:
        raise HTTPException(status_code=503, detail={"code": "OCR_UNAVAILABLE",
                                                     "detail": "reading deeds is not available right now"}) from None
    found = extract(text)
    return DeedOcrResult(
        fields={k: FieldSuggestion(value=s.value, confidence=s.confidence) for k, s in found.fields.items()},
        people=found.people, text=text[:20000], engine=ocr.engine)
