# UI-04 — Workspace Onboarding

> BPP-UI-001 | v1.0.0-rc.7 | Proposed, not approved | Synthetic data only

## Screen identity
Original ID: `UX01`; route: `/onboarding`; priority: P0; access: identity. Lao draft label: ສ້າງພື້ນທີ່ເຮັດວຽກ. This document is a view/subview, not a new screen ID.

## Workflow
List memberships → choose existing or create → confirm → enter workspace.

Controls: Workspace name; type; invitation acceptance; confirmation.

## Responsive wireframe
| Viewport | Main region | Secondary region | Navigation |
|---|---|---|---|
| 1440×900 | Workspace selection and creation (8 columns) | Membership and invitation summary (4 columns) | Full rail if tenant |
| 1024×768 | Workspace selection and creation | Membership and invitation summary in drawer/stack | Collapsed rail |
| 390×844 | Workspace selection and creation stacked | Membership and invitation summary below or accessible sheet | Compact header |

## Component contract
- `WorkspaceSwitcher`: Confirm dirty changes; cancel old requests; server verify target
- `OnboardingForm`: Invitation token never persisted; validate bootstrap
- `ErrorBoundary`: Safe error codes; focus recovery; no sensitive details

## API and action authority
| Operation | Method / path | Permission | Disposition | Backend owner |
|---|---|---|---|---|
| SDD_01 | `GET /v1/me/workspaces` | `identity.self` | candidate | M01 |
| SDD_02 | `POST /v1/workspaces` | `workspace.create` | candidate | M02 |
| GAP_02 | `POST /v1/invitations/accept` | `identity.invitation.accept` | candidate | M02 |

## Forms and validation
Use exact rc.3 schema, not guessed fields. Required fields indicated visually and programmatically; preserve decimal text; server validation authoritative.

### SDD_02 — `#/components/schemas/SDD_02Request`
| Field | Required | Schema constraint |
|---|---|---|
| `name` | Yes | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `kind` | Yes | `{"type": "string", "enum": ["personal", "professional", "enterprise"]}` |
| `locale` | Yes | `{"type": "string", "minLength": 1, "maxLength": 512}` |

### GAP_02 — `#/components/schemas/GAP_02Request`
| Field | Required | Schema constraint |
|---|---|---|
| `token` | Yes | `{"type": "string", "minLength": 32, "maxLength": 512}` |

## Shared interaction and security contract
- Loading: reserve layout, announce status; no stale tenant content. Empty: explain absence and authorized next action. Error: localized safe message and correlation ID; no raw stack or sensitive data. Forbidden: remove inaccessible controls and do not fetch restricted fields. Conflict: retain in-memory input, refresh authoritative version and ask before reapplying. Offline: show unsaved state; no private persistent cache. Success: announce result and refresh scoped data. Blocked: explain dependency without exposing internal secrets.
- Every action uses its own effective server capability, membership, resource scope, entitlement and state. Screen permission is not blanket permission. All runtime flags remain false. Use no-store for private responses; clear state on workspace switch and ignore late responses. Never persist credentials or share tokens.
- At 360px use a single column, 768–1199px collapsible rail, >=1200px full shell. At 200% zoom reflow except intrinsically two-dimensional map/table, which must offer a usable list/form alternative. Keyboard focus visible, logical order, dialog focus restoration, labels and errors programmatically linked, status via live region. Do not rely on color alone. Aim for 44px touch targets and WCAG 2.2 AA; verify manually and with automation.

## View-specific constraints
Reject expired invitation; duplicate submit uses same idempotency key; no implicit role assignment.

## Acceptance criteria
- Successful create refreshes membership before navigation; rejected invite reveals no tenant details.
- At each viewport, verify normal, empty, loading, blocked, forbidden and error states using synthetic data.
- Check direct unauthorized API call, keyboard navigation, focus restore, Lao text wrapping and screen reader error announcements.
- Evidence: commit, screenshots at three widths, API operation trace with secrets removed, test output and independent review.
- Existing baseline tests: T01,T03; candidate task references: M01-01, M01-02, M01-03, M01-04, M01-05, M02-01, M02-02, M02-03, M02-04, M02-05.

## On main (v1.0.0-rc.7)
Checked against bprop `5199fb4`. Screen `UX01` is **PARTLY** there. Routes on main: `/auth/login`, `/profile`. Files: `apps/web/app/auth/login/route.ts`, `apps/web/app/profile/page.tsx`. Screen decisions: F-1.

| Operation | Relation | Repository operation | Decisions |
| --- | --- | --- | --- |
| `SDD_01` | PARTIAL | `GET /api/v1/me` | F-1 |
| `SDD_02` | CONFLICTS | `POST /api/v1/organizations` | F-1 |
| `GAP_02` | EXACT | `POST /api/v1/invitations/accept` | F-2 |

The design above is unchanged. Relations and decisions are defined in `REPOSITORY_RECONCILIATION.md`.
