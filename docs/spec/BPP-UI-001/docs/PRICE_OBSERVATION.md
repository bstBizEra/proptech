# UI-20 — Price Observation

> BPP-UI-001 | v1.0.0-rc.8 | Proposed, not approved | Synthetic data only

## Screen identity
Original ID: `UX17`; route: `/w/{w}/properties/{id}/prices`; priority: P1; access: tenant. Lao draft label: ຂໍ້ມູນລາຄາ. This document is a view/subview, not a new screen ID.

## Workflow
List → record observation → append correction → refresh.

Controls: Amount; currency; date; source; area; correction reason.

## Responsive wireframe
| Viewport | Main region | Secondary region | Navigation |
|---|---|---|---|
| 1440×900 | Observation list and correction form (8 columns) | Source and unit price summary (4 columns) | Full rail if tenant |
| 1024×768 | Observation list and correction form | Source and unit price summary in drawer/stack | Collapsed rail |
| 390×844 | Observation list and correction form stacked | Source and unit price summary below or accessible sheet | Compact header |

## Component contract
- `WorkspaceShell`: Resolve verified workspace; keyed subtree; clear on switch
- `WorkspaceSwitcher`: Confirm dirty changes; cancel old requests; server verify target
- `CapabilityGate`: Deny unknown; UI hint only; never replace API auth
- `PriceObservationForm`: P1; declared price not appraisal
- `ErrorBoundary`: Safe error codes; focus recovery; no sensitive details

## API and action authority
| Operation | Method / path | Permission | Disposition | Backend owner |
|---|---|---|---|---|
| SDD_29 | `POST /v1/properties/{id}/price-observations` | `price.observe` | candidate | M13 |
| GAP_34 | `GET /v1/properties/{id}/price-observations` | `property.read` | candidate | M13 |
| GAP_35 | `POST /v1/price-observations/{id}/correct` | `price.observe` | candidate | M13 |

## Forms and validation
Use exact rc.3 schema, not guessed fields. Required fields indicated visually and programmatically; preserve decimal text; server validation authoritative.

### SDD_29 — `#/components/schemas/SDD_29Request`
| Field | Required | Schema constraint |
|---|---|---|
| `kind` | Yes | `{"type": "string", "enum": ["owner_estimate", "acquisition", "asking"]}` |
| `amount` | Yes | `{"type": "string", "pattern": "^(0/[1-9][0-9]{0,15})(\\.[0-9]{1,4})?$"}` |
| `currency` | Yes | `{"type": "string", "pattern": "^[A-Z]{3}$"}` |
| `observed_on` | Yes | `{"type": "string", "format": "date"}` |
| `source` | Yes | `{"type": "string", "minLength": 1, "maxLength": 512}` |

### GAP_35 — `#/components/schemas/GAP_35Request`
| Field | Required | Schema constraint |
|---|---|---|
| `amount` | Yes | `{"type": "string", "pattern": "^(0/[1-9][0-9]{0,15})(\\.[0-9]{1,4})?$"}` |
| `currency` | Yes | `{"type": "string", "pattern": "^[A-Z]{3}$"}` |
| `observed_on` | Yes | `{"type": "string", "format": "date"}` |
| `source` | Yes | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `reason` | Yes | `{"type": "string", "minLength": 1, "maxLength": 4096}` |

## Shared interaction and security contract
- Loading: reserve layout, announce status; no stale tenant content. Empty: explain absence and authorized next action. Error: localized safe message and correlation ID; no raw stack or sensitive data. Forbidden: remove inaccessible controls and do not fetch restricted fields. Conflict: retain in-memory input, refresh authoritative version and ask before reapplying. Offline: show unsaved state; no private persistent cache. Success: announce result and refresh scoped data. Blocked: explain dependency without exposing internal secrets.
- Every action uses its own effective server capability, membership, resource scope, entitlement and state. Screen permission is not blanket permission. All runtime flags remain false. Use no-store for private responses; clear state on workspace switch and ignore late responses. Never persist credentials or share tokens.
- At 360px use a single column, 768–1199px collapsible rail, >=1200px full shell. At 200% zoom reflow except intrinsically two-dimensional map/table, which must offer a usable list/form alternative. Keyboard focus visible, logical order, dialog focus restoration, labels and errors programmatically linked, status via live region. Do not rely on color alone. Aim for 44px touch targets and WCAG 2.2 AA; verify manually and with automation.

## View-specific constraints
P1; asking price not transaction or appraisal; decimals not floats; unknown unit price unavailable.

## Acceptance criteria
- Correction preserves prior record; source and currency visible; no formal valuation label.
- At each viewport, verify normal, empty, loading, blocked, forbidden and error states using synthetic data.
- Check direct unauthorized API call, keyboard navigation, focus restore, Lao text wrapping and screen reader error announcements.
- Evidence: commit, screenshots at three widths, API operation trace with secrets removed, test output and independent review.
- Existing baseline tests: UX-Q08; candidate task references: M13-01, M13-02, M13-03, M13-04, M13-05.

## On main (v1.0.0-rc.7)
Checked against bprop `5199fb4`. Screen `UX17` is **CONFLICTS** there. Routes on main: `/valuer/market`. Files: `apps/web/app/valuer/market/page.tsx`. Screen decisions: F-18.

| Operation | Relation | Repository operation | Decisions |
| --- | --- | --- | --- |
| `SDD_29` | CONFLICTS | `POST /api/v1/admin/price-observations` | F-18 |
| `GAP_34` | CONFLICTS | `GET /api/v1/admin/price-observations` | F-18 |
| `GAP_35` | CONFLICTS | `POST /api/v1/admin/price-observations/{observation_id}/decision` | F-18 |

The design above is unchanged. Relations and decisions are defined in `REPOSITORY_RECONCILIATION.md`.
