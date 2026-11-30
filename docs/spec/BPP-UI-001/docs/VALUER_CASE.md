# UI-28 — Valuation case review

> BPP-UI-001 | v1.0.0-rc.8 | As-built specification, not approved | Synthetic data only

## Screen identity
No BPP-UX-001 screen ID. Route on main: `/valuer/cases/{id}` (`apps/web/app/valuer/cases/[id]/page.tsx`): the customer's view of the valuation (UI-26) followed by the review desk (`apps/web/components/property/ReviewDesk.tsx`). Access: no check on the page; every call needs `valuation_officer` (`apps/api/src/proptech_api/valuation/router.py`, `apps/api/src/proptech_api/valuation/review.py`). Lao label: `reviewDesk` — ການກວດໂດຍຜູ້ຊ່ຽວຊານ.

## Workflow (maker-checker)
Reviewer A cites clean case documents and proposes ISSUE (with range, unit price, confidence and criteria) or DECLINE (with a reason) → reviewer B approves and issues, or returns it → an issued proposal creates a new valuation, opened from `openResult`.

## Layout (as built)
1. UI-26 content (header, disclaimer, result or review notice, method, limitations, versions).
2. Review desk (`review-desk`): heading `reviewDesk`, hint, message (`review-message`).
3. Proposals: kind, date, "you" marker, cited count, preview figures, `guardBandOverride` warning, decision `decision_*`, `openResult`.
4. Decide block (when a proposal is pending and was not mine): `decisionReason` *, `approve` ("Approve and issue"), `returnProposal`. When it is mine: `waitingOtherReviewer` (`waiting-other`).
5. Proposal form (case open, nothing pending): `kind_ISSUE` / `kind_DECLINE`; criteria `crit_*`; `rangeLow` *, `unitPrice` *, `rangeHigh` *; `reviewerConfidence` (HIGH, MEDIUM, LOW); `buildingValueInput` * unless the asset is land; or `declineReason`; `caseFile` checklist (only CLEAN documents can be ticked and viewed); `decisionReason` *; `propose`.
6. Worksheets: documents panel `reviewWorksheets` (MARKET_EVIDENCE, SITE_PHOTO, OTHER) while the case is open. `caseClosed` when it is not.

## API and authority
| Operation | Method / path | Trigger |
|---|---|---|
| Case | `GET /api/v1/admin/valuations/{evaluation_id}` | Mount |
| Review state | `GET /api/v1/admin/valuations/{evaluation_id}/review` | Mount, after upload |
| Case documents | `GET /api/v1/admin/documents?subject_type=EVALUATION&subject_id=…` | Mount |
| Propose | `POST /api/v1/admin/valuations/{evaluation_id}/proposals` | `propose` |
| Decide | `POST /api/v1/admin/valuation-proposals/{proposal_id}/decision` | `approve`, `returnProposal` |
| View document | `POST /api/v1/documents/{document_id}/url` | `view` |
| Upload worksheet | `POST /api/v1/documents` | Documents panel |

## Validation
- Client: reason at least 3 characters; for ISSUE also at least one cited document, low > 0 and low ≤ unit price ≤ high, building value > 0 when the asset has buildings, every criterion chosen. Amounts are sent as strings (`inputMode="decimal"`); land sends building value "0".
- Server: reason 3–2000; at most 10 cited documents; prices > 0, ≤ 1e12, up to 4 decimals; building value 0–1e14.
- Refusals with their own message: `MAKER_CHECKER`, `PROPOSAL_PENDING`, `REVIEW_NEEDS_DOCUMENT`, `BUILDING_VALUE_MISMATCH`, `CASE_CLOSED`, `ALREADY_DECIDED` (as `errStale`), `RELATED_TO_ASSET`, `DOCUMENT_NOT_CITABLE`, `NOT_SCANNED` (`docs/api/error-codes.md`).

## Authority rules
- Four eyes: the proposer cannot decide; the client hides the decide block and the API refuses with 403 `MAKER_CHECKER`.
- Independence: a reviewer related to the asset or customer, directly or through their company, is refused with 403 `RELATED_TO_ASSET`, on both propose and decide.

## States
Loading: `loading`. Forbidden or missing: "404" (`valuation-not-found`). Failures: `LoadFailed` (`valuation-view-load-error`, `review-load-error`). Success: `saved` after proposing, `decided` after deciding.

## Gaps against the package's shared contract
- No mobile counterpart.
- No confirmation step before "Approve and issue", which publishes a new valuation to the customer.

## Evidence
Tests: `apps/web/e2e/valuation-review.spec.ts`.

## Acceptance criteria for a change
- The decide block is never shown to the proposer, and the API still refuses if it is forced.
- Only CLEAN documents can be cited or viewed; the reason is kept in the audit trail.
- Decimal inputs keep the typed text; no float rounding before sending.
