# UI-22 — Notifications

> BPP-UI-001 | v1.0.0-rc.8 | As-built specification, not approved | Synthetic data only

## Screen identity
No BPP-UX-001 screen ID. Route on main: `/notifications` (`apps/web/app/notifications/page.tsx`). Access: any signed-in person; the server decides which notifications they receive. Lao label: `notificationsTitle` — ການແຈ້ງເຕືອນ.

## Workflow
Open → read the list of decisions sent to me → open one (marks it read, then goes to its target) → or mark all read.

## Layout (as built)
Single column. Header: heading `notificationsTitle`, hint `notificationsHint`, and on the right `markAllRead` (`mark-all-read`), shown only when there are unread items. Below: a list (`notifications`) of full-width buttons; each shows `ntf_<KIND>_<OUTCOME>` (or `ntf_OTHER`) and its time. Unread items are bold with the brand border.

Targets (`packages/api-client/src/notifications.ts`): `/assets/{id}`, `/valuations/{id}`, `/organizations/{id}`, `/assets/requests`, `/organizations`, `/account`, `/admin#q-contact`; otherwise `/assets`.

## API and authority
| Operation | Method / path | Who | Trigger |
|---|---|---|---|
| Inbox | `GET /api/v1/notifications` → `{unread, items}` | Signed-in caller | Mount, Retry, after mark-all |
| Mark one | `POST /api/v1/notifications/{notification_id}/read` | Owner | Opening an unread item, before navigating |
| Mark all | `POST /api/v1/notifications/read-all` | Owner | `markAllRead` |

## States
- Loading: header only, no indicator.
- Empty: `noNotifications` (`no-notifications`).
- Load failure: `LoadFailed` (`apps/web/components/LoadFailed.tsx`), `role="alert"`, with Retry (`notifications-load-error`); never shown as an empty inbox.
- Signed out: the load failure with `signInRequired`; no sign-in link.

## Gaps against the package's shared contract
- Failures of either POST are ignored: an item can navigate while staying unread, and mark-all can silently fail.
- No loading indicator; the signed-out message is worded for the account page.
- Tests do not cover mark-all, the empty inbox or the load failure.

## Evidence
Mobile: `apps/mobile/app/notifications.tsx`. Tests: `apps/web/e2e/asset-requests.spec.ts`, `apps/web/e2e/staff-roles.spec.ts`.

## Acceptance criteria for a change
- Read and unread are distinguishable without colour (weight plus text or icon).
- A failed mark is announced; navigation still works.
- Each item is one button with an accessible name that includes the message and time.
