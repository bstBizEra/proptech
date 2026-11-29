"""Create the private evidence bucket with the provisioning identity (deploy-time, idempotent).

    python -m proptech_api.evidence.provision

Uses S3_ADMIN_ACCESS_KEY / S3_ADMIN_SECRET_KEY, not the API's credentials: the API
identity is scoped to object read/write in this one bucket and cannot create buckets.
"""

from __future__ import annotations

import os
import sys


def main() -> int:
    import boto3
    from botocore.config import Config

    endpoint, bucket = os.environ.get("S3_ENDPOINT"), os.environ.get("S3_BUCKET")
    key, secret = os.environ.get("S3_ADMIN_ACCESS_KEY"), os.environ.get("S3_ADMIN_SECRET_KEY")
    if not (endpoint and bucket and key and secret):
        print("S3_ENDPOINT, S3_BUCKET, S3_ADMIN_ACCESS_KEY and S3_ADMIN_SECRET_KEY are required", file=sys.stderr)
        return 2
    s3 = boto3.client("s3", endpoint_url=endpoint, aws_access_key_id=key, aws_secret_access_key=secret,
                      region_name=os.environ.get("S3_REGION", "us-east-1"),
                      config=Config(signature_version="s3v4", s3={"addressing_style": "path"}))
    existing = {b["Name"] for b in s3.list_buckets().get("Buckets", [])}
    if bucket not in existing:
        s3.create_bucket(Bucket=bucket)
    print(f"bucket {bucket}: {'exists' if bucket in existing else 'created'} (private: no anonymous identity)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
