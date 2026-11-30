# UI-23 — Requests to be linked to a registered deed

> BPP-UI-001 | v1.0.0-rc.8 | As-built specification, not approved | Synthetic data only

## Screen identity
No BPP-UX-001 screen ID; closest to UX05's "interests" (operations GAP_11 and GAP_12, PARTIAL). Route on main: `/assets/requests` (`apps/web/app/assets/requests/page.tsx`). Access: any signed-in person, who sees only their own requests; no role check on the page. Lao label: `requestsTitle` — ຄຳຂໍເຊື່ອມໂຍງກັບໃບຕາດິນທີ່ລົງທະບຽນແລ້ວ.

## Workflow
Enter a land title number → choose whom the link is for and my role → send → upload supporting documents while the request is open → withdraw, or open the asset once linked.

## Layout (as built)
Single column: heading and `requestsHint`; message notice (`request-message`); a "New request" card; then the list (`request-list`).

| Control | Label (key) | Rule |
|---|---|---|
| `req-ltd` | `ltdNumber` *, hint `ltdHint` (15 digits: XXXXXX PP DDD VVVV) | Send enabled only at 15 characters after removing spaces, `-`, `.`, `/` |
| `req-holder` | `holder` | "Myself" plus organisations where my mandate is VERIFIED (`apps/web/components/property/useHolders.ts`) |
| `req-role` | `myRoleOnAsset` | CO_OWNER (default), SPOUSE, OWNER, BENEFICIAL_OWNER, AUTHORIZED_REPRESENTATIVE, BORROWER, VALUATION_REQUESTER, PROPERTY_MANAGER |
| `sendRequest` | "Send request" | Needs a valid number and a holder |

Each request (`request-<ltd>`): title number, party and role, status `req_<STATUS>` with date; `withdraw` while REQUESTED; `openAsset` when linked; a documents panel while REQUESTED (types LAND_TITLE_DEED, PERSONAL_ID, AUTHORIZATION_LETTER, OTHER; `apps/web/components/DocumentsPanel.tsx`).

## API and authority
| Operation | Method / path | Trigger |
|---|---|---|
| My requests | `GET /api/v1/asset-claims` | Mount, after send or withdraw, Retry |
| Send | `POST /api/v1/asset-claims` body `{ltd_number, holder_party_id, my_role}` | `sendRequest` |
| Withdraw | `POST /api/v1/asset-claims/{request_id}/withdraw` | `withdraw` |
| Holders | `GET /api/v1/profile`, `GET /api/v1/organizations` | Mount |
| Documents | `GET /api/v1/documents`, `POST /api/v1/documents`, `POST /api/v1/documents/{document_id}/url` | Documents panel |

Staff decide requests on the admin page (`POST /api/v1/admin/asset-claims/{claim_id}/decision`), not here.

## States
- Statuses: `req_REQUESTED` (awaiting review), `req_VERIFIED` (linked), `req_REJECTED`, `req_ENDED` (withdrawn).
- Empty: `noRequests`. Load failure: `LoadFailed` with Retry (`requests-load-error`); 401 shows `signInRequired` there.
- Success: `saved`, and the number field clears. Errors use the shared catalog (`docs/api/error-codes.md`).
- Loading: nothing rendered.

## Gaps against the package's shared contract
- No loading indicator.
- Signed-out visitors see the form before the first call fails.

## Evidence
Mobile: `apps/mobile/app/assets/requests.tsx`. Tests: `apps/web/e2e/asset-requests.spec.ts`.

## Acceptance criteria for a change
- A request never shows another person's party data; a claim is not proof of ownership.
- Withdraw needs no confirmation today; a change that adds one must restore focus.
- The title-number rule matches `ClaimRequestIn` in `contracts/openapi/openapi.json`.
