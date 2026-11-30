# UI-05 — Workspace Dashboard

> BPP-UI-001 | v1.0.0-rc.7 | Proposed, not approved | Synthetic data only

## Screen identity
Original ID: `UX02`; route: `/w/{w}/`; priority: P0; access: tenant. Lao draft label: ໜ້າສະຫຼຸບ. This document is a view/subview, not a new screen ID.

## Workflow
Resolve capabilities → fetch scoped aggregates → drill into allowed lists.

Controls: Workspace switcher; date filter only if contract supports it; refresh.

## Responsive wireframe
| Viewport | Main region | Secondary region | Navigation |
|---|---|---|---|
| 1440×900 | KPI cards and authorized property activity (8 columns) | Tasks and alerts (4 columns) | Full rail if tenant |
| 1024×768 | KPI cards and authorized property activity | Tasks and alerts in drawer/stack | Collapsed rail |
| 390×844 | KPI cards and authorized property activity stacked | Tasks and alerts below or accessible sheet | Compact header |

## Component contract
- `WorkspaceShell`: Resolve verified workspace; keyed subtree; clear on switch
- `WorkspaceSwitcher`: Confirm dirty changes; cancel old requests; server verify target
- `CapabilityGate`: Deny unknown; UI hint only; never replace API auth
- `DashboardMetrics`: Only authorized aggregates; no fabricated zero
- `ErrorBoundary`: Safe error codes; focus recovery; no sensitive details

## API and action authority
| Operation | Method / path | Permission | Disposition | Backend owner |
|---|---|---|---|---|
| GAP_14 | `GET /v1/workspace/dashboard` | `property.read` | candidate | M05 |
| GAP_01 | `GET /v1/me/capabilities` | `membership.read` | candidate | M03 |
| GAP_43 | `GET /v1/workspaces/{id}/entitlements` | `membership.read` | candidate | M17 |

## Forms and validation
Use exact rc.3 schema, not guessed fields. Required fields indicated visually and programmatically; preserve decimal text; server validation authoritative.

## Shared interaction and security contract
- Loading: reserve layout, announce status; no stale tenant content. Empty: explain absence and authorized next action. Error: localized safe message and correlation ID; no raw stack or sensitive data. Forbidden: remove inaccessible controls and do not fetch restricted fields. Conflict: retain in-memory input, refresh authoritative version and ask before reapplying. Offline: show unsaved state; no private persistent cache. Success: announce result and refresh scoped data. Blocked: explain dependency without exposing internal secrets.
- Every action uses its own effective server capability, membership, resource scope, entitlement and state. Screen permission is not blanket permission. All runtime flags remain false. Use no-store for private responses; clear state on workspace switch and ignore late responses. Never persist credentials or share tokens.
- At 360px use a single column, 768–1199px collapsible rail, >=1200px full shell. At 200% zoom reflow except intrinsically two-dimensional map/table, which must offer a usable list/form alternative. Keyboard focus visible, logical order, dialog focus restoration, labels and errors programmatically linked, status via live region. Do not rely on color alone. Aim for 44px touch targets and WCAG 2.2 AA; verify manually and with automation.

## View-specific constraints
Unknown counts displayed unavailable, never zero; stale responses discarded.

## Acceptance criteria
- Switch A to B during fetch; A metrics never appear in B.
- At each viewport, verify normal, empty, loading, blocked, forbidden and error states using synthetic data.
- Check direct unauthorized API call, keyboard navigation, focus restore, Lao text wrapping and screen reader error announcements.
- Evidence: commit, screenshots at three widths, API operation trace with secrets removed, test output and independent review.
- Existing baseline tests: T01,T02; candidate task references: M03-01, M03-02, M03-03, M03-04, M03-05, M05-01, M05-02, M05-03, M05-04, M05-05, M17-01, M17-02, M17-03, M17-04, M17-05.

## On main (v1.0.0-rc.7)
Checked against bprop `5199fb4`. Screen `UX02` is **MISSING** there. Routes on main: —. Files: —. Screen decisions: U-11.

| Operation | Relation | Repository operation | Decisions |
| --- | --- | --- | --- |
| `GAP_14` | MISSING | — | U-11 |
| `GAP_01` | PARTIAL | `GET /api/v1/me` | F-6 |
| `GAP_43` | MISSING | — | F-1 |

The design above is unchanged. Relations and decisions are defined in `REPOSITORY_RECONCILIATION.md`.
