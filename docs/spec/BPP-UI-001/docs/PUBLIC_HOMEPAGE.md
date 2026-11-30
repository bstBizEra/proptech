# UI-02 — Public Homepage

> BPP-UI-001 | v1.0.0-rc.8 | Proposed, not approved | Synthetic data only

## Screen identity
Original ID: `UX13`; route: `/`; priority: P0; access: public_static. Lao draft label: ໜ້າຫຼັກ. This document is a view/subview, not a new screen ID.

## Workflow
Read service overview → compare workspace types → sign in.

Controls: Language selector; service cards; sign-in link.

## Responsive wireframe
| Viewport | Main region | Secondary region | Navigation |
|---|---|---|---|
| 1440×900 | Hero and service cards (8 columns) | Trust and service information (4 columns) | Full rail if tenant |
| 1024×768 | Hero and service cards | Trust and service information in drawer/stack | Collapsed rail |
| 390×844 | Hero and service cards stacked | Trust and service information below or accessible sheet | Compact header |

## Component contract
- `MarketingLanding`: No private data or official claims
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
No real market statistics or government endorsement; no private API calls.

## Acceptance criteria
- Anonymous visitor sees marketing only; sign-in links preserve safe destination.
- At each viewport, verify normal, empty, loading, blocked, forbidden and error states using synthetic data.
- Check direct unauthorized API call, keyboard navigation, focus restore, Lao text wrapping and screen reader error announcements.
- Evidence: commit, screenshots at three widths, API operation trace with secrets removed, test output and independent review.
- Existing baseline tests: UX-Q03; candidate task references: none; shared shell or marketing only.

## On main (v1.0.0-rc.7)
Checked against bprop `5199fb4`. Screen `UX13` is **BUILT** there. Routes on main: `/`, `/services`, `/about`, `/projects`, `/contact`. Files: `apps/web/app/page.tsx`, `apps/web/app/services/page.tsx`, `apps/web/app/about/page.tsx`, `apps/web/app/projects/page.tsx`, `apps/web/app/contact/page.tsx`. Screen decisions: —.

This view calls no API operation.

The design above is unchanged. Relations and decisions are defined in `REPOSITORY_RECONCILIATION.md`.
