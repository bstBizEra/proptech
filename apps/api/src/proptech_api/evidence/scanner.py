"""Malware scanning through clamd's INSTREAM protocol (FR-DOC-03).

A scanner that is not configured or not reachable never yields CLEAN: the document
stays PENDING, is served to nobody but its uploader, and the rescan job picks it up.
"""

from __future__ import annotations

import os
import socket
import struct
from dataclasses import dataclass
from typing import Protocol

CHUNK = 64 * 1024


@dataclass(frozen=True)
class Verdict:
    status: str  # CLEAN | INFECTED
    engine: str
    signature: str | None = None


class ScannerUnavailable(Exception):
    pass


class Scanner(Protocol):
    def scan(self, data: bytes) -> Verdict: ...


class ClamdScanner:
    def __init__(self, host: str, port: int = 3310, timeout: float = 30.0) -> None:
        self.host, self.port, self.timeout = host, port, timeout

    def _call(self, payload: bytes) -> str:
        try:
            with socket.create_connection((self.host, self.port), timeout=self.timeout) as s:
                s.sendall(payload)
                reply = b""
                while not reply.endswith(b"\0"):
                    chunk = s.recv(4096)
                    if not chunk:
                        break
                    reply += chunk
        except OSError as e:
            raise ScannerUnavailable(str(e)) from e
        return reply.rstrip(b"\0").decode("utf-8", "replace")

    def engine(self) -> str:
        return "clamd " + self._call(b"zVERSION\0").split("/")[0].strip()

    def scan(self, data: bytes) -> Verdict:
        frames = b"".join(struct.pack(">I", len(data[i:i + CHUNK])) + data[i:i + CHUNK]
                          for i in range(0, len(data), CHUNK))
        reply = self._call(b"zINSTREAM\0" + frames + struct.pack(">I", 0))
        engine = self.engine()
        if reply.endswith(" OK"):
            return Verdict("CLEAN", engine)
        if reply.endswith(" FOUND"):
            return Verdict("INFECTED", engine, reply.removeprefix("stream: ").removesuffix(" FOUND"))
        raise ScannerUnavailable(f"unexpected clamd reply: {reply[:200]}")  # e.g. size limit exceeded


def get_scanner() -> Scanner | None:
    """FastAPI dependency: None when CLAMD_HOST is unset (documents stay PENDING)."""
    host = os.environ.get("CLAMD_HOST")
    return ClamdScanner(host, int(os.environ.get("CLAMD_PORT", "3310"))) if host else None
