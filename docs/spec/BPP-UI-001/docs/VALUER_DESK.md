# UI-27 — Valuation desk

> BPP-UI-001 | v1.0.0-rc.8 | As-built specification, not approved | Synthetic data only

## Screen identity
No BPP-UX-001 screen ID; the package calls the valuer a future persona. Route on main: `/valuer` (`apps/web/app/valuer/page.tsx`). Access: `valuation_officer` only (`isValuationOfficer`, `apps/web/components/useMe.ts`); `platform_admin` alone is refused. The API checks the same role (`apps/api/src/proptech_api/identity/access.py`). Lao label: `valuerTitle` — ໂຕະປະເມີນມູນຄ່າ.

## Workflow
Open → see valuations that need a professional → open a case (UI-28), or go to market evidence (`/valuer/market`, UX17).

## Layout (as built)
Single column: heading `valuerTitle` and `valuerNote`; section `queueValuationReview` with the count; link `queueMarket` (`market-link`); list `queue-valuations`, one row per case: number (link to `/valuer/cases/{id}`), customer name, date, `review_<reason>`.

## API and authority
| Operation | Method / path | Who | Trigger |
|---|---|---|---|
| Caller | `GET /api/v1/me` | Signed-in | Mount |
| Queue | `GET /api/v1/admin/valuations?outcome=REVIEW_REQUIRED` | `valuation_officer` | Once the role is known; Retry |

## States
- Loading: `loading`. Signed out: `signInRequired`. Wrong role: `valuerOnly` (`valuer-only`).
- Empty: `queueEmpty`. Load failure: `LoadFailed` with Retry (`valuer-load-error`); never shown as an empty queue.

## Gaps against the package's shared contract
- No paging or sorting control; the server's default (open cases only) applies.
- No mobile counterpart (none in `apps/mobile`).

## Evidence
Tests: `apps/web/e2e/valuation.spec.ts`, `apps/web/e2e/valuation-review.spec.ts`, `apps/web/e2e/staff-roles.spec.ts`.

## Acceptance criteria for a change
- The page fetches nothing restricted before the role is confirmed.
- The count in the heading matches the list.
- A row's accessible name includes the case number and the review reason.
