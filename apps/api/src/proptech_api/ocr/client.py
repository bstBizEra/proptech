"""Client for the self-hosted OCR service (WP-0051; infrastructure/ocr).

The service is Tesseract with its Lao and English models in its own container, reachable only on
the local network (OCR_URL, e.g. http://localhost:8884). Deed images and their text never leave
BizProp+'s own infrastructure; nothing is stored by the service or by this client.
"""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from typing import Protocol

TIMEOUT_S = 120.0  # a three-page 300 dpi scan takes tens of seconds on a small machine


class OcrUnavailable(Exception):
    pass


class Ocr(Protocol):
    engine: str

    def read(self, data: bytes, media_type: str) -> str: ...


class HttpOcr:
    def __init__(self, url: str) -> None:
        self.url = url.rstrip("/")
        self.engine = "tesseract lao+eng"

    def read(self, data: bytes, media_type: str) -> str:
        request = urllib.request.Request(f"{self.url}/ocr", data=data, method="POST",
                                         headers={"Content-Type": media_type})
        try:
            with urllib.request.urlopen(request, timeout=TIMEOUT_S) as response:  # noqa: S310 - configured local URL
                body = json.loads(response.read(2 * 1024 * 1024).decode("utf-8"))
        except (urllib.error.URLError, TimeoutError, OSError, ValueError) as e:
            raise OcrUnavailable("the OCR service did not answer") from e
        self.engine = str(body.get("engine") or self.engine)
        return "\n".join(str(page) for page in body.get("pages", []))


def get_ocr() -> Ocr | None:
    """FastAPI dependency: None when OCR_URL is unset (the endpoint answers 503 OCR_UNAVAILABLE)."""
    url = os.environ.get("OCR_URL")
    return HttpOcr(url) if url else None
