"""BizProp+ OCR service (WP-0051): Tesseract with the Lao and English models, behind a tiny HTTP API.

POST /ocr   body = the file (image/jpeg, image/png or application/pdf), Content-Type set accordingly
            → {"engine": "...", "pages": ["text of page 1", ...]}
GET  /health → {"status": "ok", "engine": "..."}

Only the API calls this service, on the local network. Files are written to a private temporary
directory for Tesseract and Poppler and deleted when the request ends; nothing is logged but the
status line (no file names, no text). Standard library only.
"""

from __future__ import annotations

import json
import os
import subprocess
import tempfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

MAX_BYTES = 10 * 1024 * 1024
MAX_PAGES = int(os.environ.get("OCR_MAX_PAGES", "3"))
LANGS = os.environ.get("OCR_LANGS", "lao+eng")
PAGE_TIMEOUT_S = 60
SUFFIX = {"image/jpeg": ".jpg", "image/png": ".png", "application/pdf": ".pdf"}


def engine() -> str:
    out = subprocess.run(["tesseract", "--version"], capture_output=True, text=True, timeout=10)
    first = (out.stdout or out.stderr).splitlines()[0] if (out.stdout or out.stderr) else "tesseract"
    return f"{first.strip()} {LANGS}"


ENGINE = engine()


# WP-0147: --psm 6 (one uniform block) reads the label-and-dotted-line rows of a deed photo that the
# default --psm 3 drops; 3 still reads clean scans best. Both texts go to the extractor, 6 first.
PAGE_MODES = ("6", "3")


def ocr_image(path: Path) -> str:
    texts = []
    for psm in PAGE_MODES:
        out = subprocess.run(["tesseract", str(path), "stdout", "-l", LANGS, "--psm", psm],
                             capture_output=True, text=True, timeout=PAGE_TIMEOUT_S)
        if out.returncode != 0:
            raise RuntimeError("tesseract failed")
        texts.append(out.stdout)
    return "\n".join(texts)


def read(data: bytes, media_type: str) -> list[str]:
    with tempfile.TemporaryDirectory(prefix="ocr-") as tmp:
        src = Path(tmp) / f"in{SUFFIX[media_type]}"
        src.write_bytes(data)
        if media_type != "application/pdf":
            return [ocr_image(src)]
        subprocess.run(["pdftoppm", "-r", "300", "-png", "-f", "1", "-l", str(MAX_PAGES), str(src), str(Path(tmp) / "p")],
                       check=True, capture_output=True, timeout=PAGE_TIMEOUT_S * MAX_PAGES)
        return [ocr_image(p) for p in sorted(Path(tmp).glob("p*.png"))[:MAX_PAGES]]


class Handler(BaseHTTPRequestHandler):
    server_version = "bst-ocr"

    def _json(self, code: int, body: dict) -> None:
        raw = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self) -> None:  # noqa: N802
        if self.path == "/health":
            self._json(200, {"status": "ok", "engine": ENGINE})
        else:
            self._json(404, {"error": "not found"})

    def do_POST(self) -> None:  # noqa: N802
        if self.path != "/ocr":
            return self._json(404, {"error": "not found"})
        media_type = (self.headers.get("Content-Type") or "").split(";")[0].strip()
        length = int(self.headers.get("Content-Length") or 0)
        if media_type not in SUFFIX:
            return self._json(415, {"error": "unsupported media type"})
        if not 0 < length <= MAX_BYTES:
            return self._json(413, {"error": "empty or too large"})
        data = self.rfile.read(length)
        try:
            pages = read(data, media_type)
        except (subprocess.SubprocessError, RuntimeError, OSError):
            return self._json(422, {"error": "the file could not be read"})
        self._json(200, {"engine": ENGINE, "pages": pages})

    def log_message(self, fmt: str, *args) -> None:  # status line only, never content
        if args and isinstance(args[0], str):
            print(f"{self.command} {self.path} {args[1] if len(args) > 1 else ''}", flush=True)


if __name__ == "__main__":
    port = int(os.environ.get("OCR_PORT", "8884"))
    print(f"bst-ocr on :{port} ({ENGINE})", flush=True)
    ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()  # noqa: S104 - container network only
