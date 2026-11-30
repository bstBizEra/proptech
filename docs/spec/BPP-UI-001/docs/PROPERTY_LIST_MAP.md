# UI-06 — Property List Map

> BPP-UI-001 | v1.0.0-rc.7 | Proposed, not approved | Synthetic data only

## Screen identity
Original ID: `UX03`; route: `/w/{w}/properties`; priority: P0; access: tenant. Lao draft label: ລາຍການຊັບສິນ. This document is a view/subview, not a new screen ID.

## Workflow
Fetch authorized page → filter supported fields → select row or pin → detail.

Controls: Search; kind/status filters if supported; cursor navigation; map/list toggle.

## Responsive wireframe
| Viewport | Main region | Secondary region | Navigation |
|---|---|---|---|
| 1440×900 | Property table and map (8 columns) | Filter panel (4 columns) | Full rail if tenant |
| 1024×768 | Property table and map | Filter panel in drawer/stack | Collapsed rail |
| 390×844 | Property table and map stacked | Filter panel below or accessible sheet | Compact header |

## Component contract
- `WorkspaceShell`: Resolve verified workspace; keyed subtree; clear on switch
- `WorkspaceSwitcher`: Confirm dirty changes; cancel old requests; server verify target
- `CapabilityGate`: Deny unknown; UI hint only; never replace API auth
- `PropertyTable`: Cursor paging; safe columns; no foreign totals
- `ParcelMap`: WGS84; keyboard alternative; private coordinates not sent to telemetry
- `ErrorBoundary`: Safe error codes; focus recovery; no sensitive details

## API and action authority
| Operation | Method / path | Permission | Disposition | Backend owner |
|---|---|---|---|---|
| SDD_04 | `GET /v1/properties` | `property.read` | candidate | M05 |

## Forms and validation
Use exact rc.3 schema, not guessed fields. Required fields indicated visually and programmatically; preserve decimal text; server validation authoritative.

## Shared interaction and security contract
- Loading: reserve layout, announce status; no stale tenant content. Empty: explain absence and authorized next action. Error: localized safe message and correlation ID; no raw stack or sensitive data. Forbidden: remove inaccessible controls and do not fetch restricted fields. Conflict: retain in-memory input, refresh authoritative version and ask before reapplying. Offline: show unsaved state; no private persistent cache. Success: announce result and refresh scoped data. Blocked: explain dependency without exposing internal secrets.
- Every action uses its own effective server capability, membership, resource scope, entitlement and state. Screen permission is not blanket permission. All runtime flags remain false. Use no-store for private responses; clear state on workspace switch and ignore late responses. Never persist credentials or share tokens.
- At 360px use a single column, 768–1199px collapsible rail, >=1200px full shell. At 200% zoom reflow except intrinsically two-dimensional map/table, which must offer a usable list/form alternative. Keyboard focus visible, logical order, dialog focus restoration, labels and errors programmatically linked, status via live region. Do not rely on color alone. Aim for 44px touch targets and WCAG 2.2 AA; verify manually and with automation.

## View-specific constraints
No foreign totals; map not populated from unapproved coordinates; preserve filters in current workspace only.

## Acceptance criteria
- Keyboard list supports all pin selections; no foreign property appears in results.
- At each viewport, verify normal, empty, loading, blocked, forbidden and error states using synthetic data.
- Check direct unauthorized API call, keyboard navigation, focus restore, Lao text wrapping and screen reader error announcements.
- Evidence: commit, screenshots at three widths, API operation trace with secrets removed, test output and independent review.
- Existing baseline tests: T02; candidate task references: M05-01, M05-02, M05-03, M05-04, M05-05.

## On main (v1.0.0-rc.7)
Checked against bprop `5199fb4`. Screen `UX03` is **PARTLY** there. Routes on main: `/assets`. Files: `apps/web/app/assets/page.tsx`. Screen decisions: F-11.

| Operation | Relation | Repository operation | Decisions |
| --- | --- | --- | --- |
| `SDD_04` | RENAMED | `GET /api/v1/assets` | F-2, F-11 |

The design above is unchanged. Relations and decisions are defined in `REPOSITORY_RECONCILIATION.md`.
