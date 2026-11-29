#!/bin/sh
# Render the SeaweedFS S3 identities file (TF-001 §10 controls) from the environment.
# Credentials come from .env / CI masked secrets and are never committed.
#
#   proptech-provisioner  Admin: creates the bucket at deploy time (python -m proptech_api.evidence.provision)
#   proptech-api          Read + Write on the evidence bucket only: cannot create, list or touch other buckets
#
# No "anonymous" identity is defined, so every unsigned request is refused (private bucket).
set -eu
: "${S3_BUCKET:?}" "${S3_ACCESS_KEY:?}" "${S3_SECRET_KEY:?}" "${S3_ADMIN_ACCESS_KEY:?}" "${S3_ADMIN_SECRET_KEY:?}"
cat <<JSON
{"identities": [
  {"name": "proptech-provisioner",
   "credentials": [{"accessKey": "${S3_ADMIN_ACCESS_KEY}", "secretKey": "${S3_ADMIN_SECRET_KEY}"}],
   "actions": ["Admin"]},
  {"name": "proptech-api",
   "credentials": [{"accessKey": "${S3_ACCESS_KEY}", "secretKey": "${S3_SECRET_KEY}"}],
   "actions": ["Read:${S3_BUCKET}", "Write:${S3_BUCKET}"]}
]}
JSON
