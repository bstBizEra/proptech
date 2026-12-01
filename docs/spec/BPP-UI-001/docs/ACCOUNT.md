# UI-21 — My account

> BPP-UI-001 | v1.0.0-rc.8 | As-built specification, not approved | Synthetic data only

## Screen identity
No BPP-UX-001 screen ID; built page with no design until this release. Route on main: `/account` (`apps/web/app/account/page.tsx`). Access: any signed-in account. Lao label: `account` — ບັນຊີຂອງຂ້ອຍ (`packages/i18n/src/index.ts`).

## Workflow
Open → read account status, reference and roles → switch preferred language → page reflects the saved value.

## Layout (as built)
Single column. Heading `account` ("My account"), then a definition list (`data-testid="account"`) with four rows, then a status note when verification is pending. No side rail. Widths at 1024 and 1440 were not measured.

| Row | Content | Control |
|---|---|---|
| `accountStatus` | ACTIVE → `statusActive`; PENDING_VERIFICATION → `statusPending`; any other value → `statusSuspended` | — |
| `accountRef` | `account_id` in selectable code (`account-ref`) | — |
| `roles` | `customer`, `valuation_officer`, `platform_admin` as `accountRole_<role>`; other roles are not shown | — |
| `preferredLanguage` | Two toggle buttons, "ລາວ" and "English" (hard-coded labels), `aria-pressed`, disabled while saving | Toggle |

## API and authority
| Operation | Method / path | Who | Trigger |
|---|---|---|---|
| Read caller | `GET /api/v1/me` | Signed-in caller | Mount (`apps/web/components/useMe.ts`) |
| Save language | `PATCH /api/v1/me` body `{preferred_language: "lo" \| "en"}` | Signed-in caller | Language button |

## States
- Loading: `loading` while the caller is unknown.
- Signed out: `signInRequired` with a `signIn` link to `/auth/login?returnTo=/account&lang=<lang>` (`signed-out`). No redirect.
- Pending verification: `role="status"` note `pendingHelp`.
- Load failure: shown as signed out; there is no separate failure state.

## Gaps against the package's shared contract
- A failed language save shows nothing: the button re-enables and the old value stays (no error, no announcement).
- A load failure that is not a 401 reads as "signed out".
- The language labels are not in the catalog.

## Evidence
Mobile: `apps/mobile/app/account.tsx`. Tests: `apps/web/e2e/auth.spec.ts`, `apps/web/e2e/login-language.spec.ts`, `apps/web/e2e/staff-roles.spec.ts`.

## Acceptance criteria for a change
- Status, reference and roles match `GET /api/v1/me`; unknown roles are not invented.
- A failed save is announced and the previous value stays selected.
- Keyboard: both toggles reachable, state exposed by `aria-pressed`; Lao text wraps without clipping.
