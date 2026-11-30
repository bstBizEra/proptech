# UI-25 — Companies

> BPP-UI-001 | v1.0.0-rc.8 | As-built specification, not approved | Synthetic data only

## Screen identity
No BPP-UX-001 screen ID. UX01's workspace creation (SDD_02) maps here as CONFLICTS: an organisation is a party, not a tenant (ADR-0002). Route on main: `/organizations` (`apps/web/app/organizations/page.tsx`); each company opens `/organizations/{id}` (UX11, CONFLICTS). Access: any signed-in person; no role check. Lao label: `navOrganizations` — ບໍລິສັດ.

## Workflow
See the companies I represent → open one, or register a new company → land on its page. Link `haveCode` to `/invitations/accept`.

## Layout (as built)
Two columns from the `md` breakpoint, one below. Left: heading, `haveCode` link, list (`org-list`) of links showing the legal name (Lao, or English when the language is English and one exists) and `form_*` · `role_*` · `mandate_*`. Right: "Register a company" form.

| Field | Label | Rule (client / contract `OrganizationIn`) |
|---|---|---|
| `legal_name_lo` | Legal name (Lao) * | required / 1–300 |
| `legal_name_en` | Legal name (English) | — / ≤ 300 |
| `enterprise_form` | Enterprise form * | select of 10, default LIMITED_COMPANY |
| `registration_number` | Enterprise registration number * | required / 1–64 |
| `tax_id` | Taxpayer ID (TIN, 12 digits) | digits, spaces, `.`, `-`; length not checked on the client |
| `registration_date` | Registration date | dd/mm/yyyy (`apps/web/components/DateInput.tsx`) |
| `my_role` | My role | OWNER (default), DIRECTOR, AUTHORIZED_SIGNATORY, DELEGATE |

Empty strings are sent as null.

## API and authority
| Operation | Method / path | Trigger |
|---|---|---|
| List | `GET /api/v1/organizations` | Mount |
| Register | `POST /api/v1/organizations` | Submit; success opens `/organizations/{id}` |

## States and errors
- Empty: `noOrganizations` (`no-orgs`). Loading: empty list, no indicator.
- Signed out (401): the whole page becomes `signInRequired`.
- Register errors in `org-error`: 409 `DUPLICATE_REGISTRATION` → `errDuplicate`; 409 profile missing → `errNeedProfile` and 428 → `errNeedConsent`, both with a link to `/profile`; 403 → `errNeedVerified`; 422 → `errInvalid`; 503 → `errStorage`.

## Gaps against the package's shared contract
- A list failure other than 401 passes the error body to the list (`setOrgs(r.data)`); there is no failure state or Retry, so rendering it is likely to break.
- TIN length is not checked on the client although the label says 12 digits.

## Evidence
Mobile: `apps/mobile/app/organizations/index.tsx`. Tests: `apps/web/e2e/organizations.spec.ts`.

## Acceptance criteria for a change
- A failed list load shows `LoadFailed` with Retry, never a blank or broken page.
- Every required field is marked visually and programmatically; errors link to their field.
- Registering never implies that the company's mandate is verified.
