# Round 28 — Staff Role Management (2026-10-29)

**Verdict: ADVANCED** · WP-0031 · ADR-0001 amendment 1 · CI verification **BLOCKED_BY_DEPENDENCY** (no GitHub Actions runners since 09:26)

Operator request: "start the staff role management". Operator choice on the source of truth: **PropTech is the record** for `valuation_officer`. The rejected alternatives were the IdP + PropTech union and Keycloak Admin API calls.

## Delivered

| Piece | What it does |
| --- | --- |
| **Migration 0013** `identity_projection.staff_role_grant` | <ul><li>One row per grant.</li><li>Proposer, approver and the person granted are three different accounts (CHECKs).</li><li>Only `valuation_officer` is grantable.</li><li>One open grant per person.</li><li>A trigger allows only insert-as-PROPOSED, PROPOSED → ACTIVE/REJECTED and ACTIVE → REVOKED (the approval cannot be rewritten). No DELETE or TRUNCATE.</li></ul> |
| **Effective roles** | `caller()` and `/me` drop the IdP's `valuation_officer` claim and add it back only for an ACTIVE grant. `customer` and `platform_admin` still come from the IdP; administrators never create administrators |
| **API** `/api/v1/admin/staff-roles` | <ul><li>Endpoints: list, propose (by account reference), decide (a different admin), revoke (any admin, at once).</li><li>Refusals: `SELF_GRANT`, `ACCOUNT_NOT_READY`, `GRANT_OPEN`, `MAKER_CHECKER`, `ALREADY_DECIDED`, `NOT_ACTIVE`.</li><li>Every step is audited.</li></ul> |
| **Web** | <ul><li>`/admin` → "Valuation officers / ເຈົ້າໜ້າທີ່ປະເມີນມູນຄ່າ": propose form, approve or reject (hidden from the proposer, who sees "waiting for a second administrator"), remove role.</li><li>`/account` shows the person's account reference to give to an administrator. There is no search of people, for privacy.</li></ul> |
| **Dev / CI** | <ul><li>`admin2.test` (second admin) and `candidate.test` added.</li><li>`valuer.test` / `analyst.test` no longer carry the realm role. The Playwright global setup grants it to them through the real API: `admin.test` proposes, `admin2.test` approves.</li></ul> |
| **Docs** | ADR-0001 amendment 1, ERD entity, Keycloak README |

## Defect found and fixed in-round

The first full E2E run failed in setup: a consent was answered **204 but never stored**.

- **Cause:** the new role read in `caller()` ran outside its transaction block. SQLAlchemy opened a transaction implicitly, so every endpoint's own `transaction()` became a savepoint that was never committed.
- **Why the DB tests missed it:** they share one outer transaction, so they cannot see this.
- **Fix:** the read now runs inside the committed block, in `caller()` and `/me`.
- **Pin:** a regression test on a real connection. It fails on the buggy version and passes on the fix.

## Verification evidence

| Check | Result |
| --- | --- |
| Staff grant tests | **8** in `test_staff_grants_db.py` (added to CI). They cover the API flow, refusals, roles, the DB rules and the transaction regression. Valuer fixtures in every suite now get the role through a grant |
| Mutants | **12/12** grant-gate mutants killed: honour the claim, count PROPOSED, count non-rejected, the maker-checker check, the self check, the readiness check, the active and proposed state checks, two missing admin gates, approve-on-reject, missing revoke audit. **1/1** transaction mutant killed |
| API suite | **404** pass; migration 0013 round-trips; the OpenAPI change is additive only. A schema-name clash (`DecisionIn`) that would have changed another endpoint's contract was caught in the diff and renamed |
| Clients | api-client 81, i18n 3; web typecheck clean |
| Web E2E (real Keycloak, BFF, API, PostGIS, S3, ClamAV) | **58/58**, including the 4 new staff-role steps and the global-setup grants |
| CI | Not run: no runners since 09:26 (see PR comment 6492985204) |

## Reusable learning

- **Reads in a request dependency must sit inside its transaction.** Otherwise SQLAlchemy's autobegin quietly turns every later write into an uncommitted savepoint. A shared-transaction test fixture hides this; only an end-to-end or real-connection test sees it.
- **Check the OpenAPI diff, not just the drift test.** A model-name clash silently replaced an existing schema; the drift test would have passed after regeneration.

## Risks and blockers

| Class | Item | Release condition |
| --- | --- | --- |
| Operational | Production starts with no valuation officers | Two named platform admins grant them at go-live (runbook) |
| External fact | Valuer licensing criteria | Operator supplies the legal basis; licence fields can then gate the grant |
| Platform | CI runners unavailable | Account owner checks Actions billing and spending limit, then re-runs |

## Next action

1. When CI returns, verify and close WP-0027 to WP-0031.
2. Possible follow-ups:
   - notify a person when their role is granted or removed;
   - licence fields once the criteria are known.
