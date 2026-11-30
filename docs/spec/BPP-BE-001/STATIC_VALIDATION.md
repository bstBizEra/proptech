# Static validation report

> BPP-BE-001 | v1.0.0-rc.5 | Candidate, not approved or runtime verified.

Executed assertions: 18 core documents; 17 modules; exact 78 unique operation IDs matched to FE and OpenAPI path/method; 39 SQL declarations and explicit owner entries; 82 rule records with task references; 15 event mappings; 85 unique task IDs and byte equality to ENG registry; eleven previous binary releases equal to source; all handler flags false. Mapping ownership and consumer choices are candidate design decisions, not source-approved. Rule candidates are module-level, not verified call graphs. No framework compilation, SQL execution, API tests, worker tests, security tests, stakeholder approval or repository modification. Full OpenAPI validation remains pending. No new migration or runnable service code supplied.

## rc.5.1 (appended 2026-12-01)

Executed against `bstBizEra/proptech` `5199fb4`: method+path and operationId sets of `assets/openapi.json` (78) and `contracts/openapi/openapi.json` (90) compared, 0 shared on either; dependency pins, Alembic migration count (23), environment names read by `apps/api/src`, and the 55 codes in `docs/api/error-codes.md` read. ADR-0001 and ADR-0002 read. rc.5 files other than README, OPEN_DECISIONS and STATIC_VALIDATION are byte-identical to rc.5. Still not done: field-level comparison, SQL execution, running either side, mapping the 82 rules or 85 tasks to repository code.

