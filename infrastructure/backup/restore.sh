#!/bin/sh
# restore.sh [SNAPSHOT]: put a snapshot (default: the latest) back into an empty database server and bucket.
# An existing database is refused unless RESTORE_REPLACE=yes, which drops it first. Stop the app before running.
set -eu
. /opt/bprop/env.sh

src="$WORK/restore"
rm -rf "$src"; mkdir -p "$src"
trap 'rm -rf "$src"' EXIT

exists() { [ "$(psql -X -At -d postgres -v db="$1" <<'SQL'
SELECT count(*) FROM pg_database WHERE datname = :'db'
SQL
)" = 1 ]; }

if [ "${RESTORE_REPLACE:-}" != yes ]; then
  for db in $BACKUP_DATABASES; do
    if exists "$db"; then log "database $db exists; set RESTORE_REPLACE=yes to drop and replace it"; exit 1; fi
  done
fi

restic restore --quiet --host bprop --tag bprop "${1:-latest}:$WORK/snapshot" --target "$src"
verify_files "$src/files" "$src/db/files.sha256" # before anything is dropped

for db in $BACKUP_DATABASES; do
  log "restore $db"
  dropdb --if-exists --force "$db"
  createdb -T template0 "$db"
  pg_restore --exit-on-error -d "$db" "$src/db/$db.dump"
done

log "restore files"
rclone copy --checksum "$src/files" "s3:$S3_BUCKET"
rclone check --one-way "$src/files" "s3:$S3_BUCKET" 2> "$WORK/verify.log" || { cat "$WORK/verify.log"; exit 1; }
log "restore complete"
