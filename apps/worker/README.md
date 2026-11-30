# apps/worker

Reserved by TF-001 §13 (frozen repository structure). Populated by WP-0098 (BPP-BE-001 decision B-2).

The worker is a separate process built from the API package, so it shares the API's domain code, dependencies,
tests and CI (BPP-BE-001 BE-13). Its code is in [`apps/api/src/proptech_api/worker/`](../api/src/proptech_api/worker).

```bash
cd apps/api
WORKER_ENABLED=1 DATABASE_URL=... uv run python -m proptech_api.worker
```

- **Off by default.** Without `WORKER_ENABLED=1` it exits at once and never connects. It is not started by
  compose, CI or any deployment; starting it anywhere needs its own admission.
- **Jobs** live in `workflow.job` (migration `0024`): claimed with `FOR UPDATE SKIP LOCKED` and a 5-minute lease,
  retried with exponential backoff (30 s doubling, at most 1 h), `DEAD` after `max_attempts` (default 5).
  `last_error` keeps an exception class name only.
- **Scheduled kinds** (`worker/handlers.py`): `evidence.rescan` every 5 minutes (needs `S3_*` and `CLAMD_*`;
  otherwise the job fails with `NotConfigured` and is retried), `contact.purge` daily. Each runs the same
  function as its command-line script (`proptech_api.evidence.rescan`, `proptech_api.contact.purge`).
- `WORKER_POLL_SECONDS` (default 10) is the pause after a pass with nothing to do.
- Several workers can run at once.
