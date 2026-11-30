# Backend implementation architecture package

> BPP-BE-001 | v1.0.0-rc.5.1 | Candidate, not approved or runtime verified.

rc.5.1 = rc.5 plus REPOSITORY_RECONCILIATION.md (comparison with `bstBizEra/proptech` at `5199fb4`) and CHANGELOG.md. Read REPOSITORY_RECONCILIATION first: the repository already runs a Python/FastAPI, single-tenant backend (ADR-0002), and none of the 78 operations below matches a repository route. Docs below still carry their rc.5 header line.

Read docs/ in BE-01–BE-18 order (IDs in headings). assets/ contains proposed mappings, preserved rc.3 contracts, original task registry and SQL. config/ contains inactive examples. baseline/ contains eleven original binary releases, unchanged. Start with G0 from rc.2, resolve affected decisions, then task 01 and TDD. No runtime admission or production activation.

| ID | File |
| --- | --- |
| BE-01 | BACKEND_ARCHITECTURE.md |
| BE-02 | BACKEND_PROJECT_STRUCTURE.md |
| BE-03 | DOMAIN_SERVICE_ARCHITECTURE.md |
| BE-04 | COMMAND_QUERY_ARCHITECTURE.md |
| BE-05 | REPOSITORY_DATA_ACCESS.md |
| BE-06 | TRANSACTION_MANAGEMENT.md |
| BE-07 | IDENTITY_TENANT_MIDDLEWARE.md |
| BE-08 | AUTHORIZATION_ENGINE.md |
| BE-09 | API_HANDLER_IMPLEMENTATION.md |
| BE-10 | BUSINESS_RULE_ENGINE.md |
| BE-11 | GIS_DOMAIN_SERVICES.md |
| BE-12 | DOCUMENT_PROCESSING.md |
| BE-13 | BACKGROUND_JOB_ARCHITECTURE.md |
| BE-14 | EVENT_OUTBOX_IMPLEMENTATION.md |
| BE-15 | INTELLIGENCE_DATA_PIPELINE.md |
| BE-16 | BACKEND_TEST_STRATEGY.md |
| BE-17 | BACKEND_PERFORMANCE.md |
| BE-18 | SERVICE_OBSERVABILITY.md |
