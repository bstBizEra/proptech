# UI-16 — Mobile Field Survey

> BPP-UI-001 | v1.0.0-rc.7 | Proposed, not approved | Synthetic data only

## Screen identity
Original ID: `UX15`; route: `/w/{w}/properties/{id}/survey`; priority: P0; access: tenant. Lao draft label: ສຳຫຼວດພາກສະໜາມ. This document is a view/subview, not a new screen ID.

## Workflow
Load property → update facts → capture location/POI → attach evidence if admitted → confirm.

Controls: GPS consent; manual pin; camera/file picker; save; retry.

## Responsive wireframe
| Viewport | Main region | Secondary region | Navigation |
|---|---|---|---|
| 1440×900 | Survey steps and evidence checklist (8 columns) | Map and progress summary (4 columns) | Full rail if tenant |
| 1024×768 | Survey steps and evidence checklist | Map and progress summary in drawer/stack | Collapsed rail |
| 390×844 | Survey steps and evidence checklist stacked | Map and progress summary below or accessible sheet | Compact header |

## Component contract
- `WorkspaceShell`: Resolve verified workspace; keyed subtree; clear on switch
- `WorkspaceSwitcher`: Confirm dirty changes; cancel old requests; server verify target
- `CapabilityGate`: Deny unknown; UI hint only; never replace API auth
- `DocumentCenter`: Quarantine status; no original preview until clean and authorized
- `ParcelMap`: WGS84; keyboard alternative; private coordinates not sent to telemetry
- `GeometryEditor`: Explicit save; server topology validation; initial write blocked
- `POIEditor`: Visibility default private; scoped search
- `FieldSurvey`: Explicit geolocation consent; online only
- `ErrorBoundary`: Safe error codes; focus recovery; no sensitive details

## API and action authority
| Operation | Method / path | Permission | Disposition | Backend owner |
|---|---|---|---|---|
| SDD_06 | `GET /v1/properties/{id}` | `property.read` | candidate | M05 |
| SDD_07 | `PATCH /v1/properties/{id}` | `property.edit` | candidate | M04 |
| SDD_10 | `PUT /v1/properties/{id}/geometry` | `geometry.edit` | blocked_pending_contract | M08 |
| GAP_21 | `GET /v1/properties/{id}/geometry` | `property.read` | candidate | M08 |
| SDD_13 | `GET /v1/pois` | `property.read` | candidate | M08 |
| SDD_14 | `POST /v1/pois` | `poi.edit` | candidate | M08 |
| GAP_22 | `PATCH /v1/pois/{id}` | `poi.edit` | candidate | M08 |
| SDD_15 | `POST /v1/properties/{id}/documents` | `document.upload` | blocked_pending_contract | M06 |
| SDD_16 | `POST /v1/documents/{id}/versions` | `document.upload` | blocked_pending_contract | M06 |
| GAP_15 | `POST /v1/documents/{id}/versions/{version}/complete` | `document.upload` | blocked_pending_contract | M06 |
| GAP_17 | `GET /v1/documents/{id}/versions/{version}` | `document.upload` | candidate | M06 |

## Forms and validation
Use exact rc.3 schema, not guessed fields. Required fields indicated visually and programmatically; preserve decimal text; server validation authoritative.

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

### SDD_14 — `#/components/schemas/SDD_14Request`
| Field | Required | Schema constraint |
|---|---|---|
| `name` | Yes | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `category` | Yes | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `point` | Yes | `{"$ref": "#/components/schemas/Point"}` |
| `visibility` | No | `{"type": "string", "enum": ["private", "internal", "publication_candidate"]}` |
| `property_id` | No | `{"anyOf": [{"type": "string", "format": "uuid"}, {"type": "null"}]}` |
| `source` | Yes | `{"type": "string", "minLength": 1, "maxLength": 512}` |

### GAP_22 — `#/components/schemas/GAP_22Request`
| Field | Required | Schema constraint |
|---|---|---|
| `name` | No | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `category` | No | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `point` | No | `{"$ref": "#/components/schemas/Point"}` |
| `visibility` | No | `{"type": "string", "enum": ["private", "internal", "publication_candidate"]}` |

### SDD_15 — `#/components/schemas/SDD_15Request`
| Field | Required | Schema constraint |
|---|---|---|
| `category` | Yes | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `mime_type` | Yes | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `size_bytes` | Yes | `{"type": "integer", "minimum": 1, "maximum": 2147483647}` |
| `sha256` | Yes | `{"type": "string", "pattern": "^[a-fA-F0-9]{64}$"}` |

### SDD_16 — `#/components/schemas/SDD_16Request`
| Field | Required | Schema constraint |
|---|---|---|
| `mime_type` | Yes | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `size_bytes` | Yes | `{"type": "integer", "minimum": 1, "maximum": 2147483647}` |
| `sha256` | Yes | `{"type": "string", "pattern": "^[a-fA-F0-9]{64}$"}` |

### GAP_15 — `#/components/schemas/GAP_15Request`
| Field | Required | Schema constraint |
|---|---|---|
| `checksum` | Yes | `{"type": "string", "pattern": "^[a-fA-F0-9]{64}$"}` |
| `size_bytes` | Yes | `{"type": "integer", "minimum": 1, "maximum": 2147483647}` |

## Shared interaction and security contract
- Loading: reserve layout, announce status; no stale tenant content. Empty: explain absence and authorized next action. Error: localized safe message and correlation ID; no raw stack or sensitive data. Forbidden: remove inaccessible controls and do not fetch restricted fields. Conflict: retain in-memory input, refresh authoritative version and ask before reapplying. Offline: show unsaved state; no private persistent cache. Success: announce result and refresh scoped data. Blocked: explain dependency without exposing internal secrets.
- Every action uses its own effective server capability, membership, resource scope, entitlement and state. Screen permission is not blanket permission. All runtime flags remain false. Use no-store for private responses; clear state on workspace switch and ignore late responses. Never persist credentials or share tokens.
- At 360px use a single column, 768–1199px collapsible rail, >=1200px full shell. At 200% zoom reflow except intrinsically two-dimensional map/table, which must offer a usable list/form alternative. Keyboard focus visible, logical order, dialog focus restoration, labels and errors programmatically linked, status via live region. Do not rely on color alone. Aim for 44px touch targets and WCAG 2.2 AA; verify manually and with automation.

## View-specific constraints
No persistent offline private cache; denied GPS uses manual input; uploads blocked.

## Acceptance criteria
- Network interruption leaves clear unsaved state; workspace switch clears sensitive drafts.
- At each viewport, verify normal, empty, loading, blocked, forbidden and error states using synthetic data.
- Check direct unauthorized API call, keyboard navigation, focus restore, Lao text wrapping and screen reader error announcements.
- Evidence: commit, screenshots at three widths, API operation trace with secrets removed, test output and independent review.
- Existing baseline tests: T04,T07; candidate task references: M04-01, M04-02, M04-03, M04-04, M04-05, M05-01, M05-02, M05-03, M05-04, M05-05, M06-01, M06-02, M06-03, M06-04, M06-05, M08-01, M08-02, M08-03, M08-04, M08-05.

## On main (v1.0.0-rc.7)
Checked against bprop `5199fb4`. Screen `UX15` is **CONFLICTS** there. Routes on main: —. Files: `apps/mobile/src/property/NewAssetScreen.tsx`. Screen decisions: U-10.

| Operation | Relation | Repository operation | Decisions |
| --- | --- | --- | --- |
| `SDD_06` | RENAMED | `GET /api/v1/assets/{asset_id}` | F-2, F-11 |
| `SDD_07` | RENAMED | `PATCH /api/v1/assets/{asset_id}` | F-2, F-11 |
| `SDD_10` | MISSING | — | U-11 |
| `GAP_21` | MISSING | — | U-11 |
| `SDD_13` | PARTIAL | `GET /api/v1/reference/poi-proximity` | U-11 |
| `SDD_14` | MISSING | — | U-11 |
| `GAP_22` | MISSING | — | U-11 |
| `SDD_15` | RENAMED | `POST /api/v1/documents` | F-2, D-5 |
| `SDD_16` | MISSING | — | F-7 |
| `GAP_15` | MISSING | — | F-7 |
| `GAP_17` | MISSING | — | F-7 |

The design above is unchanged. Relations and decisions are defined in `REPOSITORY_RECONCILIATION.md`.
