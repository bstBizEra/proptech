# Round 25 — Valuation Officer Role Separate from Platform Administration (2026-10-29)

**Verdict: ADVANCED** · WP-0028 · S-E8-04 complete · valuer licensing **BLOCKED_BY_EXTERNAL_AUTHORITY**

Operator request: "start the valuer role separate from platform admin". Round 24 is reserved for WP-0027 (Android emulator leg in CI), which is still iterating in CI.

## Starting state and constraint

| Item | Finding |
| --- | --- |
| Gate | One role, `platform_admin`, gated **both** desks: identity, claims, deeds, mandates and companies, **and** market prices and valuation review |
| Consequence | One person could verify that someone owns a plot, then set the market price and approve the valuation of the same plot. Maker-checker held only between two admins |
| Authority already in place | PRD §2 persona "Valuation officer (R2+)"; ADR-0001 §6 role catalogue (`customer`, `valuation_officer`, `platform_admin`); the Keycloak realm defined `valuation_officer`, but no endpoint used it |
| Decision | Use the ADR role **`valuation_officer`**. My first draft named it `valuer`; ADR-0001 ranks above in-flight code, so it was renamed before commit to avoid a second role for the same job |

## Delivered

| Piece | What it does |
| --- | --- |
| **API gates** | <ul><li>`_require_valuer` (role `valuation_officer`) on price observations (record, list, decide), market zone, review case, proposals, proposal decisions and admin valuations.</li><li>`platform_admin` no longer passes them. Claims, deeds, mandates, companies and decisions stay `platform_admin` only.</li><li>Maker-checker and conflict-of-interest rules are unchanged; they now run between valuation officers.</li></ul> |
| **Documents** | <ul><li>Upload and listing of `PRICE_OBSERVATION` / `EVALUATION` evidence need `valuation_officer`.</li><li>A **platform admin** reads every document except valuation-only ones (market reports, review worksheets).</li><li>A **valuation officer** reads valuation evidence and the deed and site documents of **assets that were valued** (the review case file). Company certificates, personal IDs, mandate letters and unvalued assets stay out of reach.</li><li>`admin/documents` is gated per subject type.</li></ul> |
| **Identity (dev/CI)** | `admin.test` = `platform_admin`; `valuer.test` and `analyst.test` = `valuation_officer` (two, so maker-checker runs). Realm role description updated. README updated |
| **Web** | <ul><li>The admin link shows for either staff role.</li><li>`/admin` loads and shows each desk only for its role.</li><li>`/admin/market` needs `valuation_officer` and tells an admin "ໜ້ານີ້ສຳລັບເຈົ້າໜ້າທີ່ປະເມີນມູນຄ່າເທົ່ານັ້ນ." / "This page is for valuation officers."</li><li>The general staff notice now reads "This page is for PropTech staff."</li></ul> |

No migration, no new dependency, no OpenAPI change (the contract test passes unchanged).

## Verification evidence

| Check | Result |
| --- | --- |
| Role tests | **13** in new `test_staff_roles_db.py` (added to CI db-tests): each role is refused the other's desk (read and write), market evidence cannot be posted by an admin (nothing written), documents readable by the right role only, case files listed per role, a person holding both roles reaches both desks |
| Mutants | **12/12 killed.** The first run had 2 survivors: "officer reads every asset document" and "officer reads every deed once anything is valued". Both led to a new test (site photo before/after valuation; another owner's unvalued deed) |
| Existing suites | Valuation and review suites now run as valuation officers. Two tests were rewritten to match the new split: <ul><li>the self-decision check now uses the officer who recorded the price;</li><li>the conflict test uses an officer who owns the asset, verified by an admin.</li></ul> |
| API suite | **392** pass (379 before this round + 13 role tests) |
| Web E2E (real Keycloak, BFF, API, PostGIS, S3, ClamAV) | **32/32** on the affected specs: `valuation`, `valuation-review`, `admin-assets`, `documents`, `admin-invitations`, `asset-requests`. New assertions: an admin has no valuation desk and gets "not found" on a case; a valuer has no mandates desk; an admin on `/admin/market` sees the officer-only notice |
| Clients | web typecheck and 14 unit tests pass; i18n tests pass (the web package has no lint script) |

## Reusable learning

- **Check the authority catalogue before naming a role.** The role already existed in the ADR and the realm; a new name would have split one job across two claims.
- **Document access is part of a role split.** Gating endpoints alone would have left valuation officers reading company certificates through the shared document URL.

## Risks and blockers

| Class | Item | Release condition |
| --- | --- | --- |
| External fact | **Who may sign a valuation in Lao PDR** (licensing criteria, register). `valuation_officer` is a system permission, not a professional licence | Operator supplies the legal basis; then add licence fields and a check on the role grant |
| Operational | Production must grant `valuation_officer` to named staff before go-live; until then nobody can work the market or review desks | Stage 11 runbook: staff role grants |
| Implementation (found, not caused, in this round) | Two simultaneous first-time `PUT /profile` calls for the same account return **500** (duplicate person row). Seen when parallel E2E specs onboarded the same user on a fresh database | Follow-up WP: serialize first-time onboarding per account, plus a concurrency test |

## Next action

1. **WP-0027 Android emulator leg:** act on its CI result and close ROUND-0024.
2. **Profile onboarding race** (above).
3. Unchanged: FR-NTF-01 PRD amendment, push activation (EAS credentials), C-6 to C-9, EF-11, EF-13 to EF-16, TCP-C1, TCP-C3; valuer licensing.
