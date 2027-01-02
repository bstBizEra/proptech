# API module boundaries (baseline)

**WP:** WP-0101 · **Recorded from:** `origin/main` at `8f83198` (2026-12-01) · **Checked by:**
`apps/api/tests/test_module_boundaries.py` · **Answers:** gap I-3 of
`docs/backlog/BPP-INIT-001-gap-analysis.md`.

This page records how the modules under `apps/api/src/proptech_api/` depend on each other
**as found**. It is a baseline, not a design: the cycles and private imports below are known
debt (ids D-1 to D-7), and recording them does not approve them. The test fails when a pull
request adds an edge, a private import or a table write that is not listed here, and also when
a listed one disappears, so the lists can only shrink unless someone edits this page and the
test together, on purpose, in a reviewed pull request.

The narrower WP-0065 guard (`apps/api/tests/test_area_boundaries.py`) still applies: Property &
Asset code and the shared kernel never import `profile` or `company`.

## How the test reads the code

- **Modules** are the 17 packages under `proptech_api/`. `main.py`, `export_openapi.py` and
  `openapi_responses.py` are the composition root and may import any module.
- **Imports** are read with `ast`, including late imports inside functions. Imports under
  `if TYPE_CHECKING:` are type-only and do not count as runtime edges; today there is one,
  `shared_kernel` → `identity` (in `shared_kernel/addresses.py`).
- **Writes** are found in string literals by `INSERT INTO`, `UPDATE` and `DELETE FROM` followed
  by `schema.`. `DO UPDATE SET` and `FOR UPDATE` are not writes. All writes in the API today are
  raw SQL through `text()`; no SQLAlchemy `insert()`/`update()`/`delete()` is used.
- **Limit:** a statement whose schema is not a literal (for example `f"UPDATE {schema}.t"`)
  cannot be attributed, so the test fails on it rather than skipping it. SQL built outside
  string literals, or run by the database itself (triggers, functions), is not seen.

## Allowed module imports

50 runtime edges between 14 importing modules. `observability` and `shared_kernel` import no
other module at runtime.

| Module | Imports |
|---|---|
| `analytics` | `identity`, `reference`, `shared_kernel` |
| `asset` | `evidence`, `identity`, `notifications`, `reference`, `shared_kernel` |
| `company` | `evidence`, `identity`, `notifications`, `reference`, `shared_kernel` |
| `contact` | `identity`, `notifications`, `reference`, `shared_kernel` |
| `evidence` | `asset`, `identity`, `reference`, `shared_kernel` |
| `identity` | `reference` |
| `notifications` | `identity`, `reference` |
| `ocr` | `evidence`, `identity` |
| `posts` | `identity`, `notifications`, `reference`, `shared_kernel`, `subscriptions` |
| `profile` | `identity`, `reference`, `shared_kernel` |
| `reference` | `identity`, `shared_kernel`, `valuation_engine` |
| `staff` | `identity`, `notifications`, `reference`, `shared_kernel` |
| `subscriptions` | `identity`, `notifications`, `reference`, `shared_kernel` |
| `valuation` | `asset`, `evidence`, `identity`, `notifications`, `posts`, `reference`, `shared_kernel`, `subscriptions`, `valuation_engine` |
| `valuation_engine` | `shared_kernel` |
| `worker` | `contact`, `evidence`, `identity`, `reference`, `staff` |

WP-0101 counted 42 edges at `f7499f2` when it was opened. Running this scan on `f7499f2`
gives 41 runtime edges plus the one type-only edge, so that count included the type-only
edge. The 4 edges added since are the new `worker` module's (WP-0098); no other edge changed.

**Added 2026-12-01: `worker` → `staff`.** WP-0106 (PR #67, merged as `07095cc`) schedules
`staff.reminders.remind_expiring` from `worker/handlers.py`, the same pattern as the worker's
existing `contact` and `evidence` jobs. #67 merged to `main` just before this test (PR #72), so
the edge was not in the baseline and `main` at `f85b2d0` failed the test. Recorded here as an
allowed edge, not as debt: the worker is the dispatcher for scheduled module jobs.

**Added 2027-01-02: `posts` (WP-0159, plots of land projects in WP-0161).** The property posts module follows `contact`: the same four imports, its own
schema, and the caller and admin checks of `identity.access`.

**Added 2027-01-02: `subscriptions` (WP-0163, ADR-0005).** The same four imports and its own schema. `posts` and `valuation`
ask it one question before they start paid work: `subscriptions.access.require_service`.

## Known debt

| Id | Debt | Where |
|---|---|---|
| D-1 | Cycle `asset` ↔ `evidence` | `asset/admin.py` imports `evidence.citations`; `evidence/router.py` imports `asset.router` late, inside functions |
| D-2 | Cycle `identity` ↔ `reference` | `identity/access.py` and `identity/router.py` import `reference.db`; `reference/admin.py` and `reference/router.py` import `identity` |
| D-3 | The database engine lives in `reference.db` | `reference.db` is imported by 10 other modules and `openapi_responses.py`, so most `reference` edges are really "uses the database" |
| D-4 | Private access helpers of `identity.access` used across modules | see the private-import list |
| D-5 | Private address helpers of `shared_kernel.addresses` used by `company` and `profile` | see the private-import list |
| D-6 | `valuation` uses private helpers of `asset.admin`; `worker` uses a private helper of `evidence.storage` | see the private-import list |
| D-7 | Table schemas written by more than one module: `customer` (5 modules), `identity_projection` (2), `workflow` (2) | see the write table |

Breaking a cycle, moving the engine out of `reference` or making a helper public are refactors
with their own Work Packages; this baseline only stops new debt.

### Private imports across modules

28 (importing module, private name) pairs:

- `identity.access._require_admin` — `asset`, `company`, `contact`, `evidence`, `posts`, `reference`, `staff`, `subscriptions`
- `identity.access._require_consents` — `asset`, `company`, `posts`, `profile`, `subscriptions`, `valuation`
- `identity.access._person_party_id` — `asset`, `company`, `evidence`, `profile`
- `identity.access._require_valuer` — `evidence`, `valuation`
- `identity.access._missing_consents` — `profile`
- `shared_kernel.addresses._load_address` — `company`, `profile`
- `shared_kernel.addresses._set_address` — `company`, `profile`
- `asset.admin._admin_parties` — `valuation`
- `asset.admin._conflicted_assets` — `valuation`
- `evidence.storage._configured` — `worker`

## Table-schema writes

Which module writes which table schema (`INSERT`, `UPDATE` or `DELETE`). Reads are not
restricted.

| Schema | Written by |
|---|---|
| `analytics` | `analytics` |
| `asset` | `asset` |
| `audit` | `identity` |
| `contact` | `contact` |
| `customer` | `asset`, `company`, `evidence`, `profile`, `shared_kernel` |
| `evidence` | `evidence` |
| `identity_projection` | `identity`, `staff` |
| `outbox` | `notifications` |
| `posts` | `posts` |
| `reference` | `reference` |
| `registry` | `asset` |
| `subscriptions` | `subscriptions` |
| `valuation` | `valuation` |
| `workflow` | `shared_kernel`, `worker` |

## Changing the baseline

- **Removing** an edge, private import or write: delete it from the test's baseline and from
  this page in the same pull request.
- **Adding** one: only with a reason in the pull request, reviewed by the operator; update the
  test and this page together. The `test_document_matches_baseline` test fails if they differ.
