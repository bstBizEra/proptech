# UI-14 — Public Property Profile

> BPP-UI-001 | v1.0.0-rc.7 | Proposed, not approved | Synthetic data only

## Screen identity
Original ID: `UX10`; route: `/p/{token}`; priority: P0; access: public_broker_disabled. Lao draft label: ຂໍ້ມູນຊັບສິນທີ່ແບ່ງປັນ. This document is a view/subview, not a new screen ID.

## Workflow
Resolve token through broker → render allowlisted projection → generic unavailable on denial.

Controls: Locale; permitted map link; accessible property facts.

## Responsive wireframe
| Viewport | Main region | Secondary region | Navigation |
|---|---|---|---|
| 1440×900 | Approved public projection (8 columns) | Location and permitted contact details (4 columns) | Full rail if tenant |
| 1024×768 | Approved public projection | Location and permitted contact details in drawer/stack | Collapsed rail |
| 390×844 | Approved public projection stacked | Location and permitted contact details below or accessible sheet | Compact header |

## Component contract
- `PublicProjection`: No private shell; no-store; disabled until broker
- `ErrorBoundary`: Safe error codes; focus recovery; no sensitive details

## API and action authority
| Operation | Method / path | Permission | Disposition | Backend owner |
|---|---|---|---|---|
| SDD_26 | `GET /v1/public/shares/{token}` | `publication.resolve` | blocked_pending_contract | M11 |

## Forms and validation
Use exact rc.3 schema, not guessed fields. Required fields indicated visually and programmatically; preserve decimal text; server validation authoritative.

## Shared interaction and security contract
- Loading: reserve layout, announce status; no stale tenant content. Empty: explain absence and authorized next action. Error: localized safe message and correlation ID; no raw stack or sensitive data. Forbidden: remove inaccessible controls and do not fetch restricted fields. Conflict: retain in-memory input, refresh authoritative version and ask before reapplying. Offline: show unsaved state; no private persistent cache. Success: announce result and refresh scoped data. Blocked: explain dependency without exposing internal secrets.
- Every action uses its own effective server capability, membership, resource scope, entitlement and state. Screen permission is not blanket permission. All runtime flags remain false. Use no-store for private responses; clear state on workspace switch and ignore late responses. Never persist credentials or share tokens.
- At 360px use a single column, 768–1199px collapsible rail, >=1200px full shell. At 200% zoom reflow except intrinsically two-dimensional map/table, which must offer a usable list/form alternative. Keyboard focus visible, logical order, dialog focus restoration, labels and errors programmatically linked, status via live region. Do not rely on color alone. Aim for 44px touch targets and WCAG 2.2 AA; verify manually and with automation.

## View-specific constraints
Broker disabled; no token in analytics or referrer; no tenant detail fallback.

## Acceptance criteria
- Revoked/expired/unknown token has generic unavailable page; no private fields in HTML.
- At each viewport, verify normal, empty, loading, blocked, forbidden and error states using synthetic data.
- Check direct unauthorized API call, keyboard navigation, focus restore, Lao text wrapping and screen reader error announcements.
- Evidence: commit, screenshots at three widths, API operation trace with secrets removed, test output and independent review.
- Existing baseline tests: T10,S20; candidate task references: M11-01, M11-02, M11-03, M11-04, M11-05.

## On main (v1.0.0-rc.7)
Checked against bprop `5199fb4`. Screen `UX10` is **MISSING** there. Routes on main: —. Files: —. Screen decisions: FE-D06.

| Operation | Relation | Repository operation | Decisions |
| --- | --- | --- | --- |
| `SDD_26` | MISSING | — | U-11, FE-D06 |

The design above is unchanged. Relations and decisions are defined in `REPOSITORY_RECONCILIATION.md`.
