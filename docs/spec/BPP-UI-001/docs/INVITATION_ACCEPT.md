# UI-24 — Join a company with an invitation code

> BPP-UI-001 | v1.0.0-rc.8 | As-built specification, not approved | Synthetic data only

## Screen identity
No BPP-UX-001 screen ID; the redeem step of UX11's invitations (operation GAP_02, EXACT). Route on main: `/invitations/accept` (`apps/web/app/invitations/accept/page.tsx`). Access: signed-in person; no role check. Lao label: `acceptTitle` — ເຂົ້າຮ່ວມບໍລິສັດດ້ວຍລະຫັດເຊີນ.

## Workflow
Type the code → join → land on the company page.

## Layout (as built)
Single column: heading `acceptTitle`, hint `acceptHint`, one form.

| Control | Label (key) | Rule |
|---|---|---|
| `invitation-code` | `invitationCode`, placeholder XXXX-XXXX-XXXX | Required, max 40, shown upper-case and monospace; button enabled at 12 or more letters or digits |
| submit | `acceptInvitation` ("Join company") | Disabled while sending |

The code is typed, never taken from or put in a URL (comment in the page).

## API and authority
| Operation | Method / path | Trigger |
|---|---|---|
| Caller | `GET /api/v1/me` | Mount |
| Redeem | `POST /api/v1/invitations/accept` body `{code}` | Submit; success opens `/organizations/{id}` |

## States and errors
- Signed out: notice `signInRequired`; while the caller is still loading the form already shows.
- 404 `INVALID_INVITATION` → `errInvalidCode`; 409 already a representative → `errAlreadyMember`; 429 → `errTooMany`; 401 → `signInRequired` (`packages/api-client/src/client.ts`). Shown in `accept-error`.
- Success: redirect, no message.

## Gaps against the package's shared contract
- The contract does not declare the 404 the API returns (`apps/api/src/proptech_api/company/invitations.py`).
- No loading indicator beyond the disabled button.

## Evidence
Mobile: `apps/mobile/app/invitations/accept.tsx`. Tests: `apps/web/e2e/admin-invitations.spec.ts`.

## Acceptance criteria for a change
- The code never appears in a URL, log line or analytics event.
- A wrong, reused or expired code gets one message that does not say which.
- The field keeps the typed value after an error and focus returns to it.
