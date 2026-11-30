# Definition of done

> BPP-ENG-001 | v0.5.0-draft | 2026-12-01 | Proposed operating baseline; no execution or approval implied.

A task is done only when its stage-specific deliverables are accepted, the immutable commit and evidence are attached, and dependencies are satisfied. Module completion requires all five task stages.

| Stage | Required evidence |
|---|---|
| 01 | Contract and rule trace, approved schema gap decisions, failing behavior test or documented docs-only exception |
| 02 | Domain and migration diff, unit/DB tests, concurrency and rollback evidence |
| 03 | API schema, authorization matrix checks, idempotency and event tests |
| 04 | Screen/ops interface integration, accessibility and error states, end-to-end evidence |
| 05 | Independent review of exact SHA, test rerun, risks, rollback and product acceptance |

Every change records actual commands, exit codes, environment, fixture versions, expected/actual results and reviewer. No skipped P0 tests; no unresolved high/critical security issues. A task may be blocked or deferred with human approval; P1 deferral never hides a P0 dependency. For module M13, owner estimates remain optional. Distinguish merged from released; a merged task has not necessarily reached pilot.
