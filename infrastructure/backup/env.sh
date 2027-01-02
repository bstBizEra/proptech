# Shared settings for backup.sh and restore.sh (sourced). See README.md for each variable.
: "${PGHOST:?}" "${PGUSER:?}" "${PGPASSWORD:?}" "${S3_ENDPOINT:?}" "${S3_BUCKET:?}"
: "${S3_ADMIN_ACCESS_KEY:?}" "${S3_ADMIN_SECRET_KEY:?}" "${RESTIC_REPOSITORY:?}" "${RESTIC_PASSWORD:?}"
umask 077
APP_DATABASE="${APP_DATABASE:-proptech}"            # the database that holds evidence.document
BACKUP_DATABASES="${BACKUP_DATABASES:-$APP_DATABASE keycloak}"
WORK=/work
export RESTIC_CACHE_DIR="$WORK/cache"
# The API's own key cannot list the bucket, so the provisioner key is used here.
export RCLONE_CONFIG=/dev/null RCLONE_CONFIG_S3_TYPE=s3 RCLONE_CONFIG_S3_PROVIDER=Other \
  RCLONE_CONFIG_S3_ENDPOINT="$S3_ENDPOINT" RCLONE_CONFIG_S3_REGION="${S3_REGION:-us-east-1}" \
  RCLONE_CONFIG_S3_ACCESS_KEY_ID="$S3_ADMIN_ACCESS_KEY" RCLONE_CONFIG_S3_SECRET_ACCESS_KEY="$S3_ADMIN_SECRET_KEY" \
  RCLONE_CONFIG_S3_SERVER_SIDE_ENCRYPTION="${S3_SSE:-}"

log() { echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $*"; }

# verify_files DIR MANIFEST: every clean document must be present with the checksum the database recorded.
verify_files() {
  if [ -s "$2" ]; then (cd "$1" && sha256sum -c "$2" > "$WORK/verify.log") || { grep -v ': OK$' "$WORK/verify.log" || true; return 1; }; fi
  log "files verified: $(wc -l < "$2")"
}
