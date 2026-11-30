# UI-03 — Login Registration

> BPP-UI-001 | v1.0.0-rc.7 | Proposed, not approved | Synthetic data only

## Screen identity
Original ID: `UX01`; route: `/onboarding`; priority: P0; access: identity. Lao draft label: ເຂົ້າລະບົບ. This document is a view/subview, not a new screen ID.

## Workflow
Start OIDC → callback → session → onboarding.

Controls: Sign-in button; locale; retry; privacy link.

## Responsive wireframe
| Viewport | Main region | Secondary region | Navigation |
|---|---|---|---|
| 1440×900 | Sign-in panel (8 columns) | Product and privacy information (4 columns) | Full rail if tenant |
| 1024×768 | Sign-in panel | Product and privacy information in drawer/stack | Collapsed rail |
| 390×844 | Sign-in panel stacked | Product and privacy information below or accessible sheet | Compact header |

## Component contract
- `WorkspaceSwitcher`: Confirm dirty changes; cancel old requests; server verify target
- `OnboardingForm`: Invitation token never persisted; validate bootstrap
- `ErrorBoundary`: Safe error codes; focus recovery; no sensitive details

## API and action authority
| Operation | Method / path | Permission | Disposition | Backend owner |
|---|---|---|---|---|

No domain API call on this view; OIDC or static navigation only.

## Forms and validation
Use exact rc.3 schema, not guessed fields. Required fields indicated visually and programmatically; preserve decimal text; server validation authoritative.

## Shared interaction and security contract
- Loading: reserve layout, announce status; no stale tenant content. Empty: explain absence and authorized next action. Error: localized safe message and correlation ID; no raw stack or sensitive data. Forbidden: remove inaccessible controls and do not fetch restricted fields. Conflict: retain in-memory input, refresh authoritative version and ask before reapplying. Offline: show unsaved state; no private persistent cache. Success: announce result and refresh scoped data. Blocked: explain dependency without exposing internal secrets.
- Every action uses its own effective server capability, membership, resource scope, entitlement and state. Screen permission is not blanket permission. All runtime flags remain false. Use no-store for private responses; clear state on workspace switch and ignore late responses. Never persist credentials or share tokens.
- At 360px use a single column, 768–1199px collapsible rail, >=1200px full shell. At 200% zoom reflow except intrinsically two-dimensional map/table, which must offer a usable list/form alternative. Keyboard focus visible, logical order, dialog focus restoration, labels and errors programmatically linked, status via live region. Do not rely on color alone. Aim for 44px touch targets and WCAG 2.2 AA; verify manually and with automation.

## View-specific constraints
No password capture; invalid callback returns generic error; invitation tokens not logged.

## Acceptance criteria
- OIDC errors never display tokens; keyboard can reach sign-in and language controls.
- At each viewport, verify normal, empty, loading, blocked, forbidden and error states using synthetic data.
- Check direct unauthorized API call, keyboard navigation, focus restore, Lao text wrapping and screen reader error announcements.
- Evidence: commit, screenshots at three widths, API operation trace with secrets removed, test output and independent review.
- Existing baseline tests: T01,T03; candidate task references: none; shared shell or marketing only.

## On main (v1.0.0-rc.7)
Checked against bprop `5199fb4`. Screen `UX01` is **PARTLY** there. Routes on main: `/auth/login`, `/profile`. Files: `apps/web/app/auth/login/route.ts`, `apps/web/app/profile/page.tsx`. Screen decisions: F-1.

This view calls no API operation.

The design above is unchanged. Relations and decisions are defined in `REPOSITORY_RECONCILIATION.md`.
