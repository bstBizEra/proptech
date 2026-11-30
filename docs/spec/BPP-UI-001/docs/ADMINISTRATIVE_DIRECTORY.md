# UI-15 — Administrative Directory

> BPP-UI-001 | v1.0.0-rc.7 | Proposed, not approved | Synthetic data only

## Screen identity
Original ID: `UX14`; route: `/w/{w}/directory`; priority: P0; access: tenant. Lao draft label: ລາຍຊື່ສຳນັກງານ. This document is a view/subview, not a new screen ID.

## Workflow
Choose province → district → village → inspect office.

Controls: Hierarchy selectors; search; source date; office location.

## Responsive wireframe
| Viewport | Main region | Secondary region | Navigation |
|---|---|---|---|
| 1440×900 | Administrative hierarchy and office list (8 columns) | Map and source provenance (4 columns) | Full rail if tenant |
| 1024×768 | Administrative hierarchy and office list | Map and source provenance in drawer/stack | Collapsed rail |
| 390×844 | Administrative hierarchy and office list stacked | Map and source provenance below or accessible sheet | Compact header |

## Component contract
- `WorkspaceShell`: Resolve verified workspace; keyed subtree; clear on switch
- `WorkspaceSwitcher`: Confirm dirty changes; cancel old requests; server verify target
- `CapabilityGate`: Deny unknown; UI hint only; never replace API auth
- `DirectoryLookup`: Versioned sourced locations; no official claims
- `ErrorBoundary`: Safe error codes; focus recovery; no sensitive details

## API and action authority
| Operation | Method / path | Permission | Disposition | Backend owner |
|---|---|---|---|---|
| SDD_11 | `GET /v1/admin-units` | `reference.read` | candidate | M09 |
| SDD_12 | `GET /v1/offices` | `reference.read` | candidate | M09 |

## Forms and validation
Use exact rc.3 schema, not guessed fields. Required fields indicated visually and programmatically; preserve decimal text; server validation authoritative.

## Shared interaction and security contract
- Loading: reserve layout, announce status; no stale tenant content. Empty: explain absence and authorized next action. Error: localized safe message and correlation ID; no raw stack or sensitive data. Forbidden: remove inaccessible controls and do not fetch restricted fields. Conflict: retain in-memory input, refresh authoritative version and ask before reapplying. Offline: show unsaved state; no private persistent cache. Success: announce result and refresh scoped data. Blocked: explain dependency without exposing internal secrets.
- Every action uses its own effective server capability, membership, resource scope, entitlement and state. Screen permission is not blanket permission. All runtime flags remain false. Use no-store for private responses; clear state on workspace switch and ignore late responses. Never persist credentials or share tokens.
- At 360px use a single column, 768–1199px collapsible rail, >=1200px full shell. At 200% zoom reflow except intrinsically two-dimensional map/table, which must offer a usable list/form alternative. Keyboard focus visible, logical order, dialog focus restoration, labels and errors programmatically linked, status via live region. Do not rely on color alone. Aim for 44px touch targets and WCAG 2.2 AA; verify manually and with automation.

## View-specific constraints
Unknown or stale office marked unverified; no official boundary claims.

## Acceptance criteria
- Changing parent clears child selections; no unauthorized reference import controls.
- At each viewport, verify normal, empty, loading, blocked, forbidden and error states using synthetic data.
- Check direct unauthorized API call, keyboard navigation, focus restore, Lao text wrapping and screen reader error announcements.
- Evidence: commit, screenshots at three widths, API operation trace with secrets removed, test output and independent review.
- Existing baseline tests: UX-Q07; candidate task references: M09-01, M09-02, M09-03, M09-04, M09-05.

## On main (v1.0.0-rc.7)
Checked against bprop `5199fb4`. Screen `UX14` is **PANEL** there. Routes on main: `/admin`. Files: `apps/web/app/admin/page.tsx`, `apps/web/components/AdminReferenceData.tsx`. Screen decisions: U-11.

| Operation | Relation | Repository operation | Decisions |
| --- | --- | --- | --- |
| `SDD_11` | RENAMED | `GET /api/v1/reference/provinces`; `GET /api/v1/reference/provinces/{province_id}/districts`; `GET /api/v1/reference/districts/{district_id}/villages` | F-2 |
| `SDD_12` | MISSING | — | U-11 |

The design above is unchanged. Relations and decisions are defined in `REPOSITORY_RECONCILIATION.md`.
