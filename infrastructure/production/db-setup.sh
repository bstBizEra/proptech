#!/bin/sh
# Roles and databases, safe to run on every deploy (and after a restore). Connects as the superuser.
#   proptech       owns the schema; only the migration step uses it
#   proptech_app   the API and worker: reads and writes rows, cannot change tables, triggers or roles, cannot truncate
#   keycloak       owns the sign-in server's own database
set -eu
role() {
  psql -X -q -v ON_ERROR_STOP=1 -v name="$1" -v pw="$2" -d postgres <<'SQL'
SELECT format('CREATE ROLE %I LOGIN', :'name') WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'name') \gexec
ALTER ROLE :"name" WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'pw';
SQL
}
database() {
  psql -X -q -v ON_ERROR_STOP=1 -v db="$1" -d postgres <<'SQL'
SELECT format('CREATE DATABASE %I', :'db') WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'db') \gexec
ALTER DATABASE :"db" OWNER TO :"db";
REVOKE ALL ON DATABASE :"db" FROM PUBLIC;
SQL
}
role proptech "$DB_OWNER_PASSWORD"
role proptech_app "$DB_APP_PASSWORD"
role keycloak "$DB_KEYCLOAK_PASSWORD"
database proptech
database keycloak
psql -X -q -v ON_ERROR_STOP=1 -d proptech <<'SQL'
CREATE EXTENSION IF NOT EXISTS postgis;          -- needs the superuser; the migration then finds it in place
GRANT CONNECT ON DATABASE proptech TO proptech_app;
GRANT CREATE ON SCHEMA public TO proptech;       -- alembic keeps its version table there
-- Everything the migrations create from now on is open to the app for rows only.
ALTER DEFAULT PRIVILEGES FOR ROLE proptech GRANT USAGE ON SCHEMAS TO proptech_app;
ALTER DEFAULT PRIVILEGES FOR ROLE proptech GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO proptech_app;
ALTER DEFAULT PRIVILEGES FOR ROLE proptech GRANT USAGE, SELECT ON SEQUENCES TO proptech_app;
SQL
echo "database roles ready"
