# UI-26 — Indicative valuation

> BPP-UI-001 | v1.0.0-rc.8 | As-built specification, not approved | Synthetic data only

## Screen identity
No BPP-UX-001 screen ID; the product's core output, absent from the package. Route on main: `/valuations/{id}` (`apps/web/app/valuations/[id]/page.tsx`, rendering `apps/web/components/property/ValuationView.tsx`). Access: the API decides; no role check on the page. Lao label: `valuationTitle` — ການປະເມີນມູນຄ່າແບບຊີ້ບອກ.

## Workflow
Open from an asset, a notification or a link → read the figure or the reason there is none → read how it was calculated, its limits and versions.

## Layout (as built)
Single column, top to bottom:
1. Header: `valuationNo` (`valuation-no`), link to the asset by its code, date, `superseded` when replaced, heading `valuationTitle`, `type_*`.
2. Disclaimer (`disclaimer`, `role="note"`): the API's Lao and English text, always shown.
3. Result, by outcome:
   - ISSUED: `indicativeValue`, `valueRange` (low–high) and `confidenceLabel` with `conf_*` (HIGH, MEDIUM, LOW, INSUFFICIENT).
   - REVIEW_REQUIRED or DECLINED: notice `valuation-review` with `outcome_*` and `review_*`.
4. Method (`inputsTitle`): eligible area, zone used with its level, eligible count and confidence; `referencePrice`, `landBaseline` if present; `adjustmentsTitle` per criterion with level and rate; adjusted land and building values if present. No individual comparables are listed.
5. `limitationsTitle`: `lim_*` list.
6. `versionsTitle`: `reproducibleOk` or `reproducibleFail`, then each version key and value.

No controls apart from Retry.

## API and authority
| Operation | Method / path | Trigger |
|---|---|---|
| Result | `GET /api/v1/valuations/{evaluation_id}` | Mount, Retry |

Requesting a valuation is on the asset page (`POST /api/v1/assets/{asset_id}/valuations`).

## States
- Loading: `loading`.
- 403 or 404: the same box with the literal "404" (`valuation-not-found`); it does not reveal whether the valuation exists.
- 401 or other failures: `LoadFailed` with Retry (`valuation-view-load-error`).
- No pending or queued state and no polling on this page; any outcome other than ISSUED shows the review notice.

## Gaps against the package's shared contract
- The contract does not declare the 404 the API returns (`apps/api/src/proptech_api/valuation/router.py`).
- `outcome` is a free string in the contract; the API uses ISSUED, REVIEW_REQUIRED and DECLINED (`apps/api/src/proptech_api/valuation/review.py`).
- The not-found box shows a bare number with no text.

## Evidence
Mobile: `apps/mobile/app/valuations/[id].tsx`. Tests: `apps/web/e2e/valuation.spec.ts`, `apps/web/e2e/valuation-review.spec.ts`.

## Acceptance criteria for a change
- The disclaimer is always visible and never collapsed behind a control; the figure is never labelled a certified valuation.
- Amounts use the decimal strings from the API, never floats; the range and confidence are shown with the figure.
- Superseded results say so before the figure.
