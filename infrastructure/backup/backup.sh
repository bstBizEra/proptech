#!/bin/sh
# One backup: dump the databases, mirror the document files, check every file against the checksum
# in the database, then store all of it as one encrypted snapshot. Any failure exits non-zero.
set -eu
. /opt/bprop/env.sh

snap="$WORK/snapshot" # db/ (dumps), files/ (bucket mirror, kept so the next run copies only what changed)
mkdir -p "$snap/db" "$snap/files"
trap 'rm -rf "$snap/db"' EXIT

restic cat config > /dev/null 2>&1 || { log "new backup repository"; restic init; }

psql -X -v ON_ERROR_STOP=1 -At -d "$APP_DATABASE" -o "$snap/db/files.sha256" \
  -c "SELECT sha256 || '  ' || object_key FROM evidence.document WHERE scan_status = 'CLEAN' ORDER BY object_key"
for db in $BACKUP_DATABASES; do
  log "dump $db"
  pg_dump -Fc -d "$db" -f "$snap/db/$db.dump"
done

log "copy files"
rclone sync --checksum "s3:$S3_BUCKET" "$snap/files"
verify_files "$snap/files" "$snap/db/files.sha256"

restic backup --quiet --host bprop --tag bprop "$snap"
restic forget --quiet --prune --host bprop --tag bprop \
  --keep-daily "${KEEP_DAILY:-14}" --keep-weekly "${KEEP_WEEKLY:-8}" --keep-monthly "${KEEP_MONTHLY:-6}"
restic check --quiet
log "backup complete"
