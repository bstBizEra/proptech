# Round 32 — Rejected and Retired Villages Admin View (2026-11-05)

**Verdict: ADVANCED** · WP-0035 · FR-AUD-02 / S-E3-03 gap closed · CI verification **BLOCKED_BY_DEPENDENCY** (GitHub Actions still not starting workflows)

Operator directive: "start the rejected and retired villages admin view".

## Constraint

WP-0033 hid rejected and retired villages from customers. The admin console read those same public lists, so such villages were reachable only by id:
- a mistaken rejection could not be found, so it could not be undone;
- a retirement could not be reviewed.

This was the ROUND-0030 open item.

## Design decisions

| Decision | Why | Rejected alternative |
| --- | --- | --- |
| A separate **admin** list endpoint with `state` = all, current, rejected or retired | The public list keeps its customer meaning; admins get everything | Add an `include_rejected` flag to the public endpoint: one stray parameter would leak to customers |
| The console fetches `all` once and splits it into tabs with counts | One request; the counts are free | One request per tab |
| `last_changed_by_me` is computed per row in a single query (LATERAL), from CREATED/CORRECTED only | The checker sees at once whose change waits for whom, and a decision is not authorship (same rule as the verify endpoint) | Per-row lookups (N+1) |
| A rejected village is corrected through the existing PATCH, which puts it back to UNVERIFIED and into customer lists, and a second admin verifies it | No new state transition; maker-checker is unchanged | An "undo rejection" button |
| A retired village stays read-only | A retirement is final; old records keep their village. A reinstatement is a new village | Un-retire |

## Delivered

| Piece | What it does |
| --- | --- |
| API | `GET /api/v1/admin/reference/districts/{id}/villages?state=…`. Platform admins only; 404 for an unknown district; up to 1,000 rows. OpenAPI change: a new GET on an existing path |
| Web `/admin` | Reference data → villages now show **Current / Rejected / Retired** tabs with counts. <ul><li>Rejected: a note that customers do not see them, with the options to correct or verify.</li><li>Retired: the retirement date, read-only, with history.</li></ul> Lao and English |

## Verification evidence

| Check | Result |
| --- | --- |
| DB tests (`test_reference_admin_db.py` +5, 13 in total) | <ul><li>States and filter; customers still see current villages only; an invalid state returns 422; an unknown district returns 404.</li><li>The author flag, including after another admin's decision.</li><li>A rejected village is corrected (back for customers) and then verified; history reads CREATED, REJECTED, CORRECTED, VERIFIED.</li><li>Only the requested district is listed.</li><li>Admin only.</li></ul> |
| Mutants | **9/9** killed, covering each state filter, the author flag, decisions counted as authorship, the admin gate, the district check, and the district filter. Two survived the first run (decisions counted as authorship; the district filter); I added the missing tests and both are now killed |
| API suite | **521** pass |
| Clients | api-client 85, i18n 3, web unit 14, mobile typecheck |
| Web E2E (real Keycloak) | **71/71**. The new step in `reference-data.spec.ts`: <ul><li>admin.test sees Current (0), Rejected (1), Retired (1);</li><li>the retired village shows its date, offers no correction, and keeps its history;</li><li>admin.test corrects the rejected village, which moves to Current as unverified.</li></ul> |
| CI | Not run: Actions is still not starting workflows |

## Risks and open items

| Class | Item | Release condition |
| --- | --- | --- |
| Language | New Lao strings unreviewed | TCP-C3 |
| Platform | CI cannot run | Account owner clears the Actions block; then close WP-0027 to WP-0035 |
| Data / external | Official village lists | EF-12 |

## Reusable learning

- **Hiding data from customers must not hide it from its stewards.** When a filter is added to a public list, check every console that reads that list.
- **Scoping filters need a decoy.** A `WHERE district = :d` filter passes every test until another district holds data too.

## Next action

1. When Actions runs again: verify and close WP-0027 to WP-0035.
2. Next build candidates with no external dependency:
   - a mobile notice for valuation officers that the desk is web-only;
   - an admin search for a village across districts by name.
