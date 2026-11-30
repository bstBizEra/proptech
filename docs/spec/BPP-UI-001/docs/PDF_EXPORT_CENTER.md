# UI-19 — Pdf Export Center

> BPP-UI-001 | v1.0.0-rc.7 | Proposed, not approved | Synthetic data only

## Screen identity
Original ID: `UX16`; route: `/w/{w}/exports/{id}`; priority: P0; access: tenant. Lao draft label: ສົ່ງອອກ PDF. This document is a view/subview, not a new screen ID.

## Workflow
Load job → bounded polling → ready → download if admitted; cancel if admitted.

Controls: Refresh; retry status; cancel; download.

## Responsive wireframe
| Viewport | Main region | Secondary region | Navigation |
|---|---|---|---|
| 1440×900 | Export job state and metadata (8 columns) | Approved disclosure summary (4 columns) | Full rail if tenant |
| 1024×768 | Export job state and metadata | Approved disclosure summary in drawer/stack | Collapsed rail |
| 390×844 | Export job state and metadata stacked | Approved disclosure summary below or accessible sheet | Compact header |

## Component contract
- `WorkspaceShell`: Resolve verified workspace; keyed subtree; clear on switch
- `WorkspaceSwitcher`: Confirm dirty changes; cancel old requests; server verify target
- `CapabilityGate`: Deny unknown; UI hint only; never replace API auth
- `ExportStatus`: Bounded polling; stop on terminal or tenant change
- `ErrorBoundary`: Safe error codes; focus recovery; no sensitive details

## API and action authority
| Operation | Method / path | Permission | Disposition | Backend owner |
|---|---|---|---|---|
| SDD_28 | `GET /v1/exports/{id}` | `export.pdf` | candidate | M12 |
| GAP_32 | `GET /v1/exports/{id}/download` | `export.pdf` | blocked_pending_contract | M12 |
| GAP_33 | `POST /v1/exports/{id}/cancel` | `export.pdf` | blocked_pending_contract | M12 |

## Forms and validation
Use exact rc.3 schema, not guessed fields. Required fields indicated visually and programmatically; preserve decimal text; server validation authoritative.

### GAP_33 — `#/components/schemas/GAP_33Request`
| Field | Required | Schema constraint |
|---|---|---|
| `reason` | Yes | `{"type": "string", "minLength": 1, "maxLength": 4096}` |

## Shared interaction and security contract
- Loading: reserve layout, announce status; no stale tenant content. Empty: explain absence and authorized next action. Error: localized safe message and correlation ID; no raw stack or sensitive data. Forbidden: remove inaccessible controls and do not fetch restricted fields. Conflict: retain in-memory input, refresh authoritative version and ask before reapplying. Offline: show unsaved state; no private persistent cache. Success: announce result and refresh scoped data. Blocked: explain dependency without exposing internal secrets.
- Every action uses its own effective server capability, membership, resource scope, entitlement and state. Screen permission is not blanket permission. All runtime flags remain false. Use no-store for private responses; clear state on workspace switch and ignore late responses. Never persist credentials or share tokens.
- At 360px use a single column, 768–1199px collapsible rail, >=1200px full shell. At 200% zoom reflow except intrinsically two-dimensional map/table, which must offer a usable list/form alternative. Keyboard focus visible, logical order, dialog focus restoration, labels and errors programmatically linked, status via live region. Do not rely on color alone. Aim for 44px touch targets and WCAG 2.2 AA; verify manually and with automation.

## View-specific constraints
No raw title PDF; blocked download/cancel; no indefinite polling; revocation rechecked.

## Acceptance criteria
- Ready job does not imply download permission; expired or revoked job never delivers bytes.
- At each viewport, verify normal, empty, loading, blocked, forbidden and error states using synthetic data.
- Check direct unauthorized API call, keyboard navigation, focus restore, Lao text wrapping and screen reader error announcements.
- Evidence: commit, screenshots at three widths, API operation trace with secrets removed, test output and independent review.
- Existing baseline tests: T08,T10; candidate task references: M12-01, M12-02, M12-03, M12-04, M12-05.

## On main (v1.0.0-rc.7)
Checked against bprop `5199fb4`. Screen `UX16` is **MISSING** there. Routes on main: —. Files: —. Screen decisions: FE-D16, U-11.

| Operation | Relation | Repository operation | Decisions |
| --- | --- | --- | --- |
| `SDD_28` | MISSING | — | U-11, FE-D16 |
| `GAP_32` | MISSING | — | U-11, FE-D16 |
| `GAP_33` | MISSING | — | U-11, FE-D16 |

The design above is unchanged. Relations and decisions are defined in `REPOSITORY_RECONCILIATION.md`.
