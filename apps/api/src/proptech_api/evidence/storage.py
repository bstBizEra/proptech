"""Private S3-compatible object storage (TF-001 §10; FR-DOC-01/02).

The API is the only writer. Readers get short-lived presigned URLs; the bucket itself
answers 403 to everyone else. Integrity is checked by the store on write
(x-amz-checksum-sha256), so a corrupted upload never lands.
"""

from __future__ import annotations

import base64
import os
from functools import lru_cache
from typing import Protocol

from fastapi import HTTPException

URL_TTL_SECONDS = 60  # long enough to open, short enough that a shared link dies quickly (AB-06)


class ObjectStore(Protocol):
    encryption_status: str  # NONE | SSE_S3 | SSE_KMS, recorded on every document

    def put(self, key: str, data: bytes, sha256_hex: str, media_type: str) -> None: ...
    def get(self, key: str) -> bytes: ...
    def delete(self, key: str) -> None: ...
    def presign_get(self, key: str, media_type: str, filename: str, ttl: int = URL_TTL_SECONDS) -> str: ...


class S3Store:
    def __init__(self, *, endpoint: str, public_endpoint: str, bucket: str, access_key: str, secret_key: str,
                 region: str, sse: str | None) -> None:
        import boto3
        from botocore.config import Config

        config = Config(signature_version="s3v4", s3={"addressing_style": "path"},
                        retries={"max_attempts": 3, "mode": "standard"}, connect_timeout=5, read_timeout=30)
        creds = {"aws_access_key_id": access_key, "aws_secret_access_key": secret_key, "region_name": region}
        self._client = boto3.client("s3", endpoint_url=endpoint, config=config, **creds)
        # Presigned URLs must name the host the *browser* reaches; signing is offline.
        self._signer = boto3.client("s3", endpoint_url=public_endpoint, config=config, **creds)
        self._bucket = bucket
        self._sse = sse
        self.encryption_status = {"AES256": "SSE_S3", "aws:kms": "SSE_KMS"}.get(sse or "", "NONE")

    def put(self, key: str, data: bytes, sha256_hex: str, media_type: str) -> None:
        extra = {"ServerSideEncryption": self._sse} if self._sse else {}
        self._client.put_object(Bucket=self._bucket, Key=key, Body=data, ContentType=media_type,
                                ChecksumSHA256=base64.b64encode(bytes.fromhex(sha256_hex)).decode(), **extra)

    def get(self, key: str) -> bytes:
        return self._client.get_object(Bucket=self._bucket, Key=key)["Body"].read()

    def delete(self, key: str) -> None:
        self._client.delete_object(Bucket=self._bucket, Key=key)

    def presign_get(self, key: str, media_type: str, filename: str, ttl: int = URL_TTL_SECONDS) -> str:
        return self._signer.generate_presigned_url("get_object", ExpiresIn=ttl, Params={
            "Bucket": self._bucket, "Key": key, "ResponseContentType": media_type,
            "ResponseContentDisposition": f'inline; filename="{filename}"', "ResponseCacheControl": "no-store"})


@lru_cache(maxsize=1)
def _configured() -> S3Store | None:
    endpoint, bucket = os.environ.get("S3_ENDPOINT"), os.environ.get("S3_BUCKET")
    key, secret = os.environ.get("S3_ACCESS_KEY"), os.environ.get("S3_SECRET_KEY")
    if not (endpoint and bucket and key and secret):
        return None
    return S3Store(endpoint=endpoint, public_endpoint=os.environ.get("S3_PUBLIC_ENDPOINT") or endpoint, bucket=bucket,
                   access_key=key, secret_key=secret, region=os.environ.get("S3_REGION", "us-east-1"),
                   sse=os.environ.get("S3_SSE") or None)


def get_store() -> ObjectStore:
    """FastAPI dependency. No storage configured → 503 (fail closed, never a local fallback)."""
    store = _configured()
    if store is None:
        raise HTTPException(status_code=503, detail="document storage is not configured")
    return store
