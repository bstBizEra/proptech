#!/usr/bin/env bash
# Day-to-day commands on the server (README.md):
#   ./ops.sh init      make .env with fresh secrets
#   ./ops.sh backup    one backup now (daily from cron)
#   ./ops.sh restore   replace everything with the latest backup, or with the snapshot you name
#   ./ops.sh check     is everything well? prints each problem; calls ALERT_PING_URL only when there is none (every 5 minutes from cron)
#   ./ops.sh kcadm ..  the sign-in server's admin command, signed in
set -euo pipefail
cd "$(dirname "$0")"
STAMP=.last-backup

get() { sed -n "s/^$1=//p" .env | tail -n 1; }

init() {
  [ ! -e .env ] || { echo ".env exists; not touched"; exit 1; }
  umask 077
  while IFS= read -r line; do
    case "$line" in
      *=GENERATE) echo "${line%GENERATE}$(openssl rand -hex 24)" ;;
      *=GENERATE_BASE64) echo "${line%GENERATE_BASE64}$(openssl rand -base64 32)" ;;
      *) echo "$line" ;;
    esac
  done < .env.example > .env
  echo ".env written: now fill in the first part"
}

backup() {
  docker compose run --rm -T backup
  touch "$STAMP"
}

restore() {
  echo "This replaces every record, file and sign-in account on this server with the backup (${1:-latest})."
  read -r -p "Type RESTORE to go on: " answer
  [ "$answer" = RESTORE ] || { echo "nothing changed"; exit 1; }
  docker compose stop proxy web api worker keycloak
  docker compose up -d --wait postgres storage
  docker compose run --rm -T db-setup # the dump's permissions name these roles
  docker compose run --rm -T setup python -m proptech_api.evidence.provision # a new server has no bucket yet
  docker compose run --rm -T -e RESTORE_REPLACE=yes backup /opt/bprop/restore.sh "$@"
  docker compose up -d --wait      # gives the databases back to their roles and runs any newer migration
}

check() {
  local bad=0 app auth running s used
  fail() { echo "$(date -u +%FT%TZ) PROBLEM $*"; bad=1; }
  app=$(get APP_HOST) auth=$(get AUTH_HOST)
  running=$(docker compose ps --format '{{.Service}} {{.State}} {{.Health}}')
  for s in proxy web api worker postgres storage keycloak clamav ocr; do
    grep -Eq "^$s running (healthy)?$" <<< "$running" || fail "$s is not running and healthy"
  done
  get_url() { curl -fsS -o /dev/null --max-time 15 ${CHECK_CACERT:+--cacert "$CHECK_CACERT"} "$1" 2>&1; }
  get_url "https://$app/ready" || fail "the API or its database does not answer"
  get_url "https://$app/" || fail "the web app does not answer"
  get_url "https://$auth/realms/proptech/.well-known/openid-configuration" || fail "sign-in does not answer"
  used=$(df --output=pcent "$(docker info --format '{{.DockerRootDir}}')" | tail -n 1 | tr -dc 0-9)
  [ "$used" -lt 85 ] || fail "the disk is $used% full"
  [ -n "$(find "$STAMP" -mmin -1560 2> /dev/null)" ] || fail "no good backup in the last 26 hours"
  [ "$bad" = 0 ] || exit 1
  if [ -n "$(get ALERT_PING_URL)" ]; then curl -fsS -o /dev/null --max-time 15 --retry 2 "$(get ALERT_PING_URL)"; fi
  echo "all well"
}

kcadm() {
  docker compose exec -T keycloak /opt/keycloak/bin/kcadm.sh config credentials --config /tmp/kcadm.config \
    --server http://localhost:8080 --realm master --user bootstrap --password "$(get KC_BOOTSTRAP_ADMIN_PASSWORD)" > /dev/null 2>&1
  docker compose exec -T keycloak /opt/keycloak/bin/kcadm.sh "$@" --config /tmp/kcadm.config
}

case "${1:-}" in
  init | backup | restore | check | kcadm) "$@" ;;
  *) sed -n '2,7p' "$0"; exit 2 ;;
esac
