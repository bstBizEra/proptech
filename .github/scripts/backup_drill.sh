#!/usr/bin/env bash
# Backup and restore drill (WP-0156): back up a real database and bucket, lose both, restore, compare.
# Needs Docker and uv. Starts its own database and object store, and removes them at the end.
set -euo pipefail
cd "$(dirname "$0")/../.."

PG_IMAGE=$(grep -oE 'docker\.io/postgis/postgis:[^ ]+' infrastructure/compose/docker-compose.yml)
S3_IMAGE=$(grep -oE 'docker\.io/chrislusf/seaweedfs:[^ ]+' infrastructure/compose/docker-compose.yml)
secret() { openssl rand -hex 16; }
export PGPASSWORD; PGPASSWORD=$(secret)
export S3_BUCKET=proptech-evidence S3_ENDPOINT=http://localhost:18333 S3_ACCESS_KEY S3_SECRET_KEY S3_ADMIN_ACCESS_KEY S3_ADMIN_SECRET_KEY
S3_ACCESS_KEY=$(secret) S3_SECRET_KEY=$(secret) S3_ADMIN_ACCESS_KEY=$(secret) S3_ADMIN_SECRET_KEY=$(secret)
RESTIC_PASSWORD=$(secret)
tmp=$(mktemp -d)
cleanup() { docker rm -fv drill-pg drill-s3 >/dev/null 2>&1 || true; docker volume rm drill-work drill-repo >/dev/null 2>&1 || true; rm -rf "$tmp"; }
trap cleanup EXIT
step() { echo "== $*"; }

start_stores() {
  docker rm -fv drill-pg drill-s3 >/dev/null 2>&1 || true
  docker run -d --name drill-pg -p 15432:5432 -e POSTGRES_USER=bprop -e POSTGRES_DB=postgres -e POSTGRES_PASSWORD="$PGPASSWORD" "$PG_IMAGE" >/dev/null
  infrastructure/seaweedfs/s3-identities.sh > "$tmp/s3.json"
  docker run -d --name drill-s3 -p 18333:8333 -v "$tmp/s3.json:/etc/seaweedfs/s3.json:ro" "$S3_IMAGE" \
    server -dir=/data -s3 -s3.port=8333 -s3.config=/etc/seaweedfs/s3.json >/dev/null
  # The image restarts the server once after its first-run setup, so ask over TCP, which only the final server answers.
  for _ in $(seq 1 60); do docker exec drill-pg pg_isready -q -h 127.0.0.1 -U bprop && break; sleep 1; done
  for _ in $(seq 1 60); do [ "$(curl -s -o /dev/null -w '%{http_code}' "$S3_ENDPOINT/" || true)" = 403 ] && break; sleep 1; done
}
sql() { docker exec -i drill-pg psql -X -v ON_ERROR_STOP=1 -At -U bprop "$@"; }
tool() { # run a backup image script; extra -e options go before the script
  docker run --rm --network host -v drill-work:/work -v drill-repo:/repo \
    -e PGHOST=localhost -e PGPORT=15432 -e PGUSER=bprop -e PGPASSWORD -e S3_ENDPOINT -e S3_BUCKET \
    -e S3_ADMIN_ACCESS_KEY -e S3_ADMIN_SECRET_KEY -e RESTIC_REPOSITORY=/repo/bprop -e RESTIC_PASSWORD="$RESTIC_PASSWORD" "$@"
}
s3() { # s3 put KEY FILE | s3 get KEY FILE, with the app's own limited key
  (cd apps/api && uv run --frozen python - "$@") <<'PY'
import os, sys
import boto3
op, key, path = sys.argv[1:]
c = boto3.client("s3", endpoint_url=os.environ["S3_ENDPOINT"], region_name="us-east-1",
                 aws_access_key_id=os.environ["S3_ACCESS_KEY"], aws_secret_access_key=os.environ["S3_SECRET_KEY"])
if op == "put":
    c.put_object(Bucket=os.environ["S3_BUCKET"], Key=key, Body=open(path, "rb").read())
else:
    open(path, "wb").write(c.get_object(Bucket=os.environ["S3_BUCKET"], Key=key)["Body"].read())
PY
}
# One line per table with its row count: the same before the loss and after the restore.
counts() {
  sql -d proptech <<'SQL'
SELECT format('%I.%I', table_schema, table_name), (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM %I.%I', table_schema, table_name), false, true, '')))[1]::text
FROM information_schema.tables WHERE table_type = 'BASE TABLE' AND table_schema NOT IN ('pg_catalog', 'information_schema') ORDER BY 1;
SELECT md5(string_agg(t::text, '' ORDER BY id)) FROM evidence.document t;
SELECT count(*) || ' triggers' FROM pg_trigger WHERE NOT tgisinternal;
SQL
}

step "Build the backup image and start an empty database and object store"
docker build -q -t localhost/bprop-backup:drill infrastructure/backup
docker volume create drill-repo >/dev/null
docker run --rm -u 0 -v drill-repo:/repo localhost/bprop-backup:drill chown postgres /repo
start_stores

step "Migrate, then store one document row and its file"
sql -d postgres -c 'CREATE DATABASE proptech' -c 'CREATE DATABASE keycloak'
sql -d keycloak -c 'CREATE TABLE realm_marker AS SELECT 1 AS id'
(cd database && uv sync --frozen -q && DATABASE_URL="postgresql+psycopg://bprop:$PGPASSWORD@localhost:15432/proptech" uv run alembic -c migrations/alembic.ini upgrade head)
(cd apps/api && uv sync --frozen -q --group dev && for _ in $(seq 1 30); do uv run python -m proptech_api.evidence.provision && break; sleep 2; done)
head -c 300000 /dev/urandom > "$tmp/deed"
sum=$(sha256sum "$tmp/deed" | cut -d' ' -f1)
key=t01/other/$(cat /proc/sys/kernel/random/uuid)
s3 put "$key" "$tmp/deed"
sql -d proptech -v key="$key" -v sum="$sum" <<'SQL'
WITH a AS (INSERT INTO identity_projection.account (issuer, subject) VALUES ('https://drill', 'drill') RETURNING id)
INSERT INTO evidence.document (object_key, document_type, media_type, size_bytes, sha256, original_filename,
    uploaded_by_account, scan_status, scanned_at, encryption_status, classification)
SELECT :'key', 'OTHER', 'application/pdf', 300000, :'sum', 'deed.pdf', a.id, 'CLEAN', now(), 'NONE', 'RESTRICTED' FROM a;
SQL
counts > "$tmp/before"

step "Back up"
tool localhost/bprop-backup:drill

step "A damaged file makes the backup fail"
echo damaged > "$tmp/bad"; s3 put "$key" "$tmp/bad"
if tool localhost/bprop-backup:drill; then echo "backup accepted a damaged file"; exit 1; fi

step "Restoring over a live database is refused"
if tool localhost/bprop-backup:drill /opt/bprop/restore.sh; then echo "restore replaced a live database without being told to"; exit 1; fi

step "Lose the database, the files and the local working copy, then restore"
docker volume rm drill-work >/dev/null
start_stores
tool localhost/bprop-backup:drill /opt/bprop/restore.sh

step "Compare"
counts > "$tmp/after"
diff "$tmp/before" "$tmp/after"
[ "$(sql -d keycloak -c 'SELECT id FROM realm_marker')" = 1 ]
s3 get "$key" "$tmp/back"; cmp "$tmp/deed" "$tmp/back"

step "Replace a live database when told to"
tool -e RESTORE_REPLACE=yes localhost/bprop-backup:drill /opt/bprop/restore.sh
counts | diff "$tmp/before" -
echo "Drill passed: $(wc -l < "$tmp/before") lines of state and the file match."
