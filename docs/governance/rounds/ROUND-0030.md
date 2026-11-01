# Round 30 — Reference-Data Administration (2026-11-01)

**Verdict: ADVANCED** · WP-0033 · S-E3-03 complete · FR-AUD-02 → IMPLEMENTED-LOCAL · CI verification **BLOCKED_BY_DEPENDENCY** (GitHub Actions has not started any workflow since 29 Oct)

Operator directive: "start the reference-data admin endpoints".

## Constraint

The NGD seed has English district names only and no villages. Lao users read English fall-backs, and the village list (used by addresses, deeds and price evidence) is empty. The schema was effective-dated, but no governed write path existed: correcting a name meant raw SQL with no history and no second check.

## Design decisions

| Decision | Why | Rejected alternative |
| --- | --- | --- |
| A correction **keeps the unit id** | Assets, addresses and market price evidence reference `village_id`; the market zone keys on it | Close the row and insert a new version: every reference would point at a retired unit |
| History is written **by the database trigger** from `proptech.actor` / `proptech.reason` set per transaction | No code path, loader or psql session can change a governed field silently | History written by the API only: bypassable by any direct UPDATE |
| `record_version` must go up by exactly one | Detects lost updates and keeps revision numbers unique per unit | Timestamps only |
| **Maker-checker**: the author of the latest CREATED/CORRECTED cannot verify or reject | One administrator should not be the only source of names customers rely on | Self-verification with an audit note |
| Units are **retired** (`valid_to`), never deleted; DELETE and TRUNCATE refused | Old deeds and valuations must still resolve their village | Soft-delete flag |
| Rejected villages leave the public lists and map pick | Customers should not pick a village a checker said does not exist | Show with a warning |
| Boundary-only updates pass without a reason | The official loaders refresh geometry; names are what people rely on | Govern geometry too (would block re-imports) |

## Delivered

| Piece | What it does |
| --- | --- |
| Migration **0014** | <ul><li>`reference.admin_unit_revision`: append-only (trigger), no truncate, unique (level, unit, version), reason ≥ 3 characters, author FK.</li><li>A trigger on the province, district and village tables refuses governed changes without actor and reason or without a version bump, refuses DELETE and TRUNCATE, and writes the revision (before/after of the governed fields, village point as WKT).</li><li>Round-trips (upgrade → downgrade → upgrade) on all three databases.</li></ul> |
| API `/api/v1/admin/reference` | Read a unit, read its history, correct it (names, code, village point), add a village, retire a village, verify or reject. Platform administrators only. Every action is audited (`REFERENCE_*`). Refusals: `MAKER_CHECKER`, `UNIT_RETIRED`, `ALREADY_DECIDED`, `VILLAGE_EXISTS`, `RETIRE_BEFORE_START`, `LOCATION_VILLAGES_ONLY` |
| Public API | Rejected villages are excluded from the village list and from `locate` |
| Web `/admin` | New Reference data section: <ul><li>choose a province and district;</li><li>correct the Lao/English name with a reason;</li><li>verify or reject, hidden from the author, who sees "waiting for another administrator";</li><li>village list with add, retire (date) and verify/reject;</li><li>history per unit.</li></ul>Lao and English strings |
| Contract | OpenAPI additive only (no path or schema removed or changed); client types and error keys regenerated |

## Verification evidence

| Check | Result |
| --- | --- |
| DB tests `test_reference_admin_db.py` | **8** (with `test_reference_geo.py`: 27/27). They cover: <ul><li>a district Lao name plus second-admin verification;</li><li>re-verification after a correction;</li><li>input checks;</li><li>add, then reject (public list and map pick);</li><li>retire;</li><li>location in Lao PDR;</li><li>only admins (customer and valuer get 403, anonymous gets 401);</li><li>the database refuses a silent edit, a missing version bump, DELETE, TRUNCATE, and revision UPDATE/DELETE.</li></ul> |
| Mutants | **9/9** killed: maker-checker removed, retired check removed, already-decided check removed, admin gate removed, rejected filter removed from the village list, rejected filter removed from `locate`, silent-edit guard removed, DELETE guard removed, TRUNCATE guard weakened. The first `locate` mutant survived: the test added its village outside the point's district. The test was fixed to use the covering district |
| API suite | **510** pass |
| Web E2E (real Keycloak, BFF, API, PostGIS, S3, ClamAV) | **70/70**, including the new `reference-data.spec.ts` (4, desktop): <ul><li>admin.test names Sangthong ສັງທອງ and adds two villages; it cannot verify its own change; a duplicate is refused in Lao;</li><li>admin2.test verifies the district (history 2 entries), rejects one village and retires the other;</li><li>customers see ສັງທອງ in the location picker;</li><li>a customer gets admin-only and 403.</li></ul> |
| Client packages | api-client typecheck + unit tests (4 new error-key cases); i18n completeness test extended |
| Lint | ruff/mypy are not CI gates; repository-wide counts unchanged by this round |
| CI | Not run: Actions is still not starting workflows |

## Risks and open items

| Class | Item | Release condition |
| --- | --- | --- |
| Data / external | Official Lao names and village lists | MoHA / NGD gazetteer access (EF-12); until then names are admin-entered and shown with their verification status |
| Language | New Lao UI strings unreviewed | TCP-C3 native-speaker review |
| Platform | CI cannot run | Account owner clears the Actions block; then close WP-0027 to WP-0033 |

## Reusable learning

- **Put the history guard in the database, not only the API.** A trigger that demands actor, reason and a version bump makes "no silent edit" true for loaders and psql too, and is cheap to mutation-test.
- **A geographic negative test needs a positive twin in the same place.** The `locate` check passed even with the filter removed until the test first showed the village *was* found at that point.

## Next action

1. When Actions runs again: verify and close WP-0027 to WP-0033.
2. Next build candidates with no external dependency:
   - notify people when a staff role is granted or removed;
   - an admin view of rejected and retired villages, which today are reachable only by id.
