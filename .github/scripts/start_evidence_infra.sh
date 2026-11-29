#!/usr/bin/env bash
# Start the evidence services for a CI job (FR-DOC-01..03): SeaweedFS S3 + ClamAV, then provision
# the private bucket. Credentials are generated per run, masked, and exported via GITHUB_ENV.
# Expects S3_ENDPOINT, S3_BUCKET and CLAMD_HOST in the job env; run from the repository root.
set -euo pipefail

for v in S3_ACCESS_KEY S3_SECRET_KEY S3_ADMIN_ACCESS_KEY S3_ADMIN_SECRET_KEY; do
  s="ci$(openssl rand -hex 16)"; echo "::add-mask::$s"; echo "$v=$s" >> "$GITHUB_ENV"; export "$v=$s"
done

infrastructure/seaweedfs/s3-identities.sh > /tmp/s3.json
docker run -d --name s3 -p 8333:8333 -v /tmp/s3.json:/etc/seaweedfs/s3.json:ro \
  docker.io/chrislusf/seaweedfs:4.48@sha256:4e61d15fd35994cb1e43e1e553dff106794841fd9a99ade2fc8c8bfce4d7872d \
  server -dir=/data -s3 -s3.port=8333 -s3.config=/etc/seaweedfs/s3.json
docker run -d --name clamd -p 3310:3310 -e CLAMAV_NO_FRESHCLAMD=true \
  docker.io/clamav/clamav:1.5.3@sha256:d06c1d6a451d616e1dd79b42f44c8c8c291bba9cf4e75ebc4d0e43c1c6dd87bb

# Object store: anonymous requests must already be refused, then the bucket is created (retried while the filer starts).
for i in $(seq 1 60); do [ "$(curl -s -o /dev/null -w '%{http_code}' "$S3_ENDPOINT/")" = 403 ] && break; sleep 1; done
(cd apps/api && uv sync --frozen --group dev >/dev/null)
for i in $(seq 1 30); do (cd apps/api && uv run python -m proptech_api.evidence.provision) && break; sleep 2; done

# Scanner: loads its bundled signature database (about a minute).
python3 - <<'PY'
import socket, sys, time
for _ in range(120):
    try:
        with socket.create_connection(("localhost", 3310), timeout=5) as s:
            s.sendall(b"zPING\0")
            if s.recv(16).startswith(b"PONG"):
                print("clamd ready"); sys.exit(0)
    except OSError:
        pass
    time.sleep(2)
print("clamd did not become ready", file=sys.stderr); sys.exit(1)
PY
