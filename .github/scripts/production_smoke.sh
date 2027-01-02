#!/usr/bin/env bash
# The production stack, whole, on this machine (WP-0158): start it as the runbook says, sign in, upload, back up, restore, and break it.
# Needs Docker, ports 80 and 443, and the three *.internal names pointing here (/etc/hosts).
# Starts from empty volumes of its own project name, and removes them at the end.
set -euo pipefail
cd "$(dirname "$0")/../../infrastructure/production"
[ ! -e .env ] || { echo "a real .env is here: this test only runs on a clean checkout"; exit 1; }
export COMPOSE_PROJECT_NAME=bprop-smoke COMPOSE_FILE=compose.yml:compose.smoke.yml
export APP_HOST=bprop.internal AUTH_HOST=auth.bprop.internal FILES_HOST=files.bprop.internal S3_BUCKET=proptech-evidence
STAFF_PASSWORD=$(openssl rand -hex 16); export STAFF_PASSWORD
tmp=$(mktemp -d); export CHECK_CACERT="$tmp/root.crt"
ping_pid=
cleanup() {
  code=$?
  [ "$code" = 0 ] || { docker compose ps -a; docker compose logs --tail 40; }
  docker compose --profile backup down -v --timeout 5 > /dev/null 2>&1 || true
  [ -z "$ping_pid" ] || kill "$ping_pid" 2> /dev/null || true
  rm -rf "$tmp" .env .last-backup
  exit "$code"
}
trap cleanup EXIT
step() { echo "== $* ($(date +%T))"; }
fails() { if "$@" > "$tmp/out" 2>&1; then echo "FAIL  expected a failure: $*"; cat "$tmp/out"; exit 1; else echo "ok    refused: $*"; fi; }

step "Settings"
./ops.sh init
sed -i -e "s|^APP_HOST=.*|APP_HOST=$APP_HOST|; s|^AUTH_HOST=.*|AUTH_HOST=$AUTH_HOST|; s|^FILES_HOST=.*|FILES_HOST=$FILES_HOST|" \
  -e 's|^SMTP_HOST=.*|SMTP_HOST=mail|; s|^SMTP_PORT=.*|SMTP_PORT=1025|; s|^SMTP_USER=.*|SMTP_USER=bprop|; s|^SMTP_PASSWORD=.*|SMTP_PASSWORD=mailsecret|; s|^SMTP_STARTTLS=.*|SMTP_STARTTLS=false|' \
  -e 's|^RESTIC_REPOSITORY=.*|RESTIC_REPOSITORY=/work/repo|; s|^ALERT_PING_URL=.*|ALERT_PING_URL=http://127.0.0.1:18099/ping|' .env
if grep -q "=GENERATE" .env; then echo "FAIL  a secret was not generated"; exit 1; fi

step "Start everything"
docker compose up -d --wait --wait-timeout 420 --quiet-pull
docker compose cp proxy:/data/caddy/pki/authorities/local/root.crt "$CHECK_CACERT"

step "First staff account, as the runbook creates it"
./ops.sh kcadm create users -r proptech -s username=staff@bprop.internal -s email=staff@bprop.internal -s emailVerified=true -s enabled=true \
  -s firstName=Staff -s lastName=One
./ops.sh kcadm set-password -r proptech --username staff@bprop.internal --new-password "$STAFF_PASSWORD"
./ops.sh kcadm add-roles -r proptech --uusername staff@bprop.internal --rolename platform_admin

step "Use it"
python3 -I ../../.github/scripts/production_smoke.py

step "The API's database account"
as() { docker compose exec -T postgres psql -X -v ON_ERROR_STOP=1 -q -U postgres -d proptech -c "SET ROLE $1" -c "$2"; }
docker compose exec -T api python -c "import os; assert '://proptech_app:' in os.environ['DATABASE_URL']"
as proptech_app "SELECT count(*) FROM evidence.document" > /dev/null
fails as proptech_app "CREATE TABLE public.x (i int)"
fails as proptech_app "ALTER TABLE evidence.document DISABLE TRIGGER ALL"
fails as proptech_app "TRUNCATE evidence.document CASCADE"
fails as proptech_app "DROP TABLE evidence.document"
fails docker compose exec -T api python -c "import os, psycopg; psycopg.connect(os.environ['DATABASE_URL'].replace('+psycopg', '').rsplit('/', 1)[0] + '/keycloak')"
grep -q "permission denied for database" "$tmp/out"

pinged() { [ "$(grep -c "GET /ping" "$tmp/pings")" = "$1" ] || { echo "FAIL  expected $1 alert call(s)"; cat "$tmp/pings"; exit 1; }; }
step "Alerts: silent until a backup exists, then well, then silent again when something breaks"
python3 -I -m http.server 18099 --bind 127.0.0.1 --directory "$tmp" > "$tmp/pings" 2>&1 &
ping_pid=$!
touch "$tmp/ping"
fails ./ops.sh check
grep -q "no good backup" "$tmp/out"
./ops.sh backup
./ops.sh check
pinged 1

step "Restore: the server goes back to the backup"
documents() { docker compose exec -T postgres psql -XAt -U postgres -d proptech -c "SELECT count(*) FROM evidence.document"; }
before=$(documents)
docker compose exec -T postgres psql -Xq -U postgres -d proptech -c "CREATE TABLE public.after_backup (i int)" -c "TRUNCATE evidence.document CASCADE"
fails ./ops.sh restore <<< "no"
./ops.sh restore <<< RESTORE
[ "$(documents)" = "$before" ]
fails docker compose exec -T postgres psql -X -v ON_ERROR_STOP=1 -U postgres -d proptech -c "SELECT * FROM public.after_backup"
as proptech_app "SELECT count(*) FROM evidence.document" > /dev/null

step "Something breaks"
docker compose stop -t 20 postgres
fails ./ops.sh check
grep -q "database does not answer" "$tmp/out"
pinged 1
docker compose up -d --wait --wait-timeout 180
for _ in $(seq 12); do ./ops.sh check && break; sleep 5; done   # sign-in needs a moment to find its database again
pinged 2

step "Memory in use"
docker stats --no-stream --format '{{.Name}} {{.MemUsage}}'
echo "== production smoke test passed"
