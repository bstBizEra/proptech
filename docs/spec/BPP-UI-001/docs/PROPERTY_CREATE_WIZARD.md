# UI-07 — Property Create Wizard

> BPP-UI-001 | v1.0.0-rc.8 | Proposed, not approved | Synthetic data only

## Screen identity
Original ID: `UX04`; route: `/w/{w}/properties/new`; priority: P0; access: tenant. Lao draft label: ເພີ່ມຊັບສິນ. This document is a view/subview, not a new screen ID.

## Workflow
Create draft → edit facts → optional geometry/documents → review → activate.

Controls: Name; kind; admin unit; declared area; save draft; next/back; activate.

## Responsive wireframe
| Viewport | Main region | Secondary region | Navigation |
|---|---|---|---|
| 1440×900 | Stepper and form (8 columns) | Review summary (4 columns) | Full rail if tenant |
| 1024×768 | Stepper and form | Review summary in drawer/stack | Collapsed rail |
| 390×844 | Stepper and form stacked | Review summary below or accessible sheet | Compact header |

## Component contract
- `WorkspaceShell`: Resolve verified workspace; keyed subtree; clear on switch
- `WorkspaceSwitcher`: Confirm dirty changes; cancel old requests; server verify target
- `CapabilityGate`: Deny unknown; UI hint only; never replace API auth
- `PropertyWizard`: Draft creation then independently authorized steps
- `GeometryEditor`: Explicit save; server topology validation; initial write blocked
- `ErrorBoundary`: Safe error codes; focus recovery; no sensitive details

## API and action authority
| Operation | Method / path | Permission | Disposition | Backend owner |
|---|---|---|---|---|
| SDD_05 | `POST /v1/properties` | `property.create` | candidate | M04 |
| SDD_07 | `PATCH /v1/properties/{id}` | `property.edit` | candidate | M04 |
| SDD_10 | `PUT /v1/properties/{id}/geometry` | `geometry.edit` | blocked_pending_contract | M08 |
| GAP_10 | `POST /v1/properties/{id}/activate` | `property.edit` | candidate | M04 |
| SDD_15 | `POST /v1/properties/{id}/documents` | `document.upload` | blocked_pending_contract | M06 |

## Forms and validation
Use exact rc.3 schema, not guessed fields. Required fields indicated visually and programmatically; preserve decimal text; server validation authoritative.

### SDD_05 — `#/components/schemas/SDD_05Request`
| Field | Required | Schema constraint |
|---|---|---|
| `name` | Yes | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `kind` | Yes | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `admin_unit_id` | No | `{"anyOf": [{"type": "string", "format": "uuid"}, {"type": "null"}]}` |
| `declared_area_m2` | No | `{"anyOf": [{"type": "string", "pattern": "^(0/[1-9][0-9]{0,14})(\\.[0-9]{1,3})?$"}, {"type": "null"}]}` |
| `area_exception` | No | `{"anyOf": [{"type": "string", "minLength": 1, "maxLength": 512}, {"type": "null"}]}` |

### SDD_07 — `#/components/schemas/SDD_07Request`
| Field | Required | Schema constraint |
|---|---|---|
| `name` | No | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `kind` | No | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `admin_unit_id` | No | `{"anyOf": [{"type": "string", "format": "uuid"}, {"type": "null"}]}` |
| `declared_area_m2` | No | `{"anyOf": [{"type": "string", "pattern": "^(0/[1-9][0-9]{0,14})(\\.[0-9]{1,3})?$"}, {"type": "null"}]}` |
| `area_exception` | No | `{"anyOf": [{"type": "string", "minLength": 1, "maxLength": 512}, {"type": "null"}]}` |

### SDD_10 — `#/components/schemas/SDD_10Request`
| Field | Required | Schema constraint |
|---|---|---|
| `pin` | No | `{"anyOf": [{"$ref": "#/components/schemas/Point"}, {"type": "null"}]}` |
| `boundary` | No | `{"anyOf": [{"$ref": "#/components/schemas/MultiPolygon"}, {"type": "null"}]}` |
| `source` | Yes | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `accuracy_m` | No | `{"type": "number", "exclusiveMinimum": 0}` |
| `captured_at` | Yes | `{"type": "string", "format": "date-time"}` |

### SDD_15 — `#/components/schemas/SDD_15Request`
| Field | Required | Schema constraint |
|---|---|---|
| `category` | Yes | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `mime_type` | Yes | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `size_bytes` | Yes | `{"type": "integer", "minimum": 1, "maximum": 2147483647}` |
| `sha256` | Yes | `{"type": "string", "pattern": "^[a-fA-F0-9]{64}$"}` |

## Shared interaction and security contract
- Loading: reserve layout, announce status; no stale tenant content. Empty: explain absence and authorized next action. Error: localized safe message and correlation ID; no raw stack or sensitive data. Forbidden: remove inaccessible controls and do not fetch restricted fields. Conflict: retain in-memory input, refresh authoritative version and ask before reapplying. Offline: show unsaved state; no private persistent cache. Success: announce result and refresh scoped data. Blocked: explain dependency without exposing internal secrets.
- Every action uses its own effective server capability, membership, resource scope, entitlement and state. Screen permission is not blanket permission. All runtime flags remain false. Use no-store for private responses; clear state on workspace switch and ignore late responses. Never persist credentials or share tokens.
- At 360px use a single column, 768–1199px collapsible rail, >=1200px full shell. At 200% zoom reflow except intrinsically two-dimensional map/table, which must offer a usable list/form alternative. Keyboard focus visible, logical order, dialog focus restoration, labels and errors programmatically linked, status via live region. Do not rely on color alone. Aim for 44px touch targets and WCAG 2.2 AA; verify manually and with automation.

## View-specific constraints
Blocked geometry/upload shown unavailable; draft persists on activation failure; no official status claims.

## Acceptance criteria
- Retry create with same key returns same draft; activation rejection preserves input.
- At each viewport, verify normal, empty, loading, blocked, forbidden and error states using synthetic data.
- Check direct unauthorized API call, keyboard navigation, focus restore, Lao text wrapping and screen reader error announcements.
- Evidence: commit, screenshots at three widths, API operation trace with secrets removed, test output and independent review.
- Existing baseline tests: T04,T05,T06; candidate task references: M04-01, M04-02, M04-03, M04-04, M04-05, M06-01, M06-02, M06-03, M06-04, M06-05, M08-01, M08-02, M08-03, M08-04, M08-05.

## On main (v1.0.0-rc.7)
Checked against bprop `5199fb4`. Screen `UX04` is **PARTLY** there. Routes on main: `/assets/new`. Files: `apps/web/app/assets/new/page.tsx`. Screen decisions: F-11.

| Operation | Relation | Repository operation | Decisions |
| --- | --- | --- | --- |
| `SDD_05` | RENAMED | `POST /api/v1/assets` | F-2, F-11 |
| `SDD_07` | RENAMED | `PATCH /api/v1/assets/{asset_id}` | F-2, F-11 |
| `SDD_10` | MISSING | — | U-11 |
| `GAP_10` | MISSING | — | F-11 |
| `SDD_15` | RENAMED | `POST /api/v1/documents` | F-2, D-5 |

The design above is unchanged. Relations and decisions are defined in `REPOSITORY_RECONCILIATION.md`.
