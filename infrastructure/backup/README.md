# Backup and restore (WP-0156)

One image, two commands. Targets (PRD): lose at most 24 hours of data (run daily), be back within 4 hours.

| Command | What it does |
|---|---|
| `backup.sh` (default) | Dumps each database, mirrors the document files, checks every clean file against the checksum in `evidence.document`, stores one encrypted restic snapshot, drops old snapshots, checks the repository. Exits non-zero on any failure. |
| `restore.sh [SNAPSHOT]` | Verifies the snapshot first, then recreates the databases and copies the files back. Refuses to touch an existing database unless `RESTORE_REPLACE=yes`. |

## Settings

| Variable | Meaning |
|---|---|
| `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD` | The database owner (it must be able to create databases and PostGIS) |
| `APP_DATABASE`, `BACKUP_DATABASES` | `proptech`, and `proptech keycloak` by default |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_SSE`, `S3_ADMIN_ACCESS_KEY`, `S3_ADMIN_SECRET_KEY` | The document store; the app's own key cannot list files, so this uses the provisioner key |
| `RESTIC_REPOSITORY`, `RESTIC_PASSWORD` | Where snapshots go and the key that encrypts them. Any restic back end works; an S3 address also needs `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` |
| `KEEP_DAILY`, `KEEP_WEEKLY`, `KEEP_MONTHLY` | 14, 8 and 6 |

- Keep `RESTIC_REPOSITORY` on a different machine from the server. A backup on the same disk is lost with it.
- Keep a copy of `RESTIC_PASSWORD` off the server. Without it no snapshot can be opened.
- `/work` holds an unencrypted mirror of the document files between runs, so treat that volume like the document store itself.

## Restore

1. Stop the web, API and worker.
2. Start an empty database server and object store with the same settings as before.
3. Run `restore.sh`. To go back over a live system, add `RESTORE_REPLACE=yes`; this drops the current databases.
4. Files uploaded after the snapshot stay in the bucket with no record pointing at them; they are harmless.
5. Start the app and open one document to confirm.

`.github/scripts/backup_drill.sh` does all of this against throwaway services on every pull request.
