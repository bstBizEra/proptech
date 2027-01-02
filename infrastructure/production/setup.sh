#!/bin/sh
# Runs to completion before the API starts, on every deploy: migrations, the document bucket, province and district data.
# It uses the schema owner; the API and worker only ever get the limited account (see db-setup.sh).
set -eu
export DATABASE_URL="$OWNER_DATABASE_URL"
cd /srv/database && .venv/bin/alembic -c migrations/alembic.ini upgrade head
cd /srv
python -m proptech_api.evidence.provision
python -m proptech_api.reference.load admin database/seed/geo/lao-provinces.json database/seed/geo/lao-districts-ngd-2019.geojson
