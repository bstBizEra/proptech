# Changelog

## v1.0.0-rc.5.1 (2026-12-01)
Reason: rc.5 was written without the repository ("No repository modification", "No ORM selected", "TypeScript modular monolith"). The repository `bstBizEra/proptech` already runs a Python/FastAPI backend, is single-tenant by ADR-0002, and has its own generated contract and error catalogue. Benefit of rc.5: a complete checklist of backend concerns (idempotency, worker, outbox, negative tests) that the repository does not cover yet. Expected outcome: a reviewer sees per area what rc.5 matches, contradicts or adds, and does not try to scaffold it as written.

- New REPOSITORY_RECONCILIATION.md: area-by-area comparison at `5199fb4` (framework, data access, migrations, structure, tenancy, identity, authorization, API, idempotency, errors, documents, workers, outbox, tests, observability, environment names) and four items useful to the repository.
- README.md: version line and a pointer. OPEN_DECISIONS.md and STATIC_VALIDATION.md: appended "rc.5.1" sections. All other rc.5 files unchanged; rc.5 is kept unchanged beside this release.
- MANIFEST.json: version and hashes refreshed for the changed and new files.

Method: mechanical comparison of both OpenAPI files, dependency pins, environment names and error codes, plus reading the named repository files. Nothing was run. No decision was closed.
