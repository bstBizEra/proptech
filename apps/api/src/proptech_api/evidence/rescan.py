"""Finish malware scans that could not run at upload time (FR-DOC-03).

    python -m proptech_api.evidence.rescan [--limit N]

Claims PENDING documents with SKIP LOCKED, so several workers can run at once. A clean
file becomes CLEAN; an infected file loses its bytes (deleted from the bucket) and
becomes INFECTED. If the scanner is unreachable the run stops and the rest stay PENDING.
Exit code: 0 done, 2 scanner/storage not configured, 3 scanner unavailable.
"""

from __future__ import annotations

import argparse
import sys

from sqlalchemy import Connection, text

from proptech_api.evidence.scanner import Scanner, ScannerUnavailable, get_scanner
from proptech_api.evidence.storage import ObjectStore, _configured
from proptech_api.identity.accounts import write_audit
from proptech_api.reference.db import engine


def rescan(conn: Connection, store: ObjectStore, scanner: Scanner, limit: int = 50) -> dict[str, int]:
    counts = {"CLEAN": 0, "INFECTED": 0}
    for _ in range(limit):
        with conn.begin_nested() if conn.in_transaction() else conn.begin():
            doc = conn.execute(text("""
                SELECT id, object_key FROM evidence.document WHERE scan_status = 'PENDING'
                ORDER BY uploaded_at LIMIT 1 FOR UPDATE SKIP LOCKED
            """)).first()
            if doc is None:
                break
            verdict = scanner.scan(store.get(doc.object_key))  # ScannerUnavailable → rollback, stop
            conn.execute(text("""
                UPDATE evidence.document
                SET scan_status = :s, scan_engine = :e, scan_signature = :sig, scanned_at = now(),
                    object_key = CASE WHEN :s = 'INFECTED' THEN NULL ELSE object_key END
                WHERE id = :id
            """), {"s": verdict.status, "e": verdict.engine, "sig": verdict.signature, "id": doc.id})
            write_audit(conn, principal=None, account_id=None, action=f"DOCUMENT_SCANNED_{verdict.status}",
                        resource_type="document", resource_id=str(doc.id),
                        after={"engine": verdict.engine, "signature": verdict.signature})
        if verdict.status == "INFECTED":
            # After the commit: the row no longer points at the bytes, so they can never be served,
            # even if this delete fails (they would then only linger in the private bucket).
            store.delete(doc.object_key)
        counts[verdict.status] += 1
    return counts


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--limit", type=int, default=50)
    args = parser.parse_args()
    store, scanner = _configured(), get_scanner()
    if store is None or scanner is None:
        print("S3_* and CLAMD_HOST must be configured", file=sys.stderr)
        return 2
    with engine().connect() as conn:
        try:
            print(rescan(conn, store, scanner, args.limit))
        except ScannerUnavailable as e:
            print(f"scanner unavailable: {e}", file=sys.stderr)
            return 3
    return 0


if __name__ == "__main__":
    sys.exit(main())
