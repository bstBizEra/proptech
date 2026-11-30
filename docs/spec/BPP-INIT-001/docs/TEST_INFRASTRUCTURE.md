# Test Infrastructure

> INIT-13 | BPP-INIT-001 v1.0.0-rc.8 | Proposed, not admitted.

## Objective
Test pyramid and evidence

## Implementation procedure
Discover actual runner and commands. RED: create failing behavioral test with expected failure; GREEN: minimal implementation; REFACTOR: rerun focused and full suites. Use unit tests for rules, real disposable DB integration for RLS and constraints, contract validation for 78 operations, browser E2E for authorized journeys. Preserve 37 acceptance and security matrices and 60 provider scenarios.
Test two-tenant isolation, role revocation, concurrent idempotency, document quarantine, publication masking, worker replay and governance withdrawal. Use synthetic fixtures, provider fakes and no real secrets. Record command, exit code, commit SHA, environment, expected and actual output. No skipped tests to obtain green result.

## Acceptance and evidence
Independent QA confirms exact commit, negative tests, no false pass and rollback readiness.

Status: pending. Source: BPP-BASE, G0, CONTRACT, FE, BE, UI, INT and OPS baseline.
