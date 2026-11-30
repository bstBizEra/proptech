# UI-09 — Land Title Document Center

> BPP-UI-001 | v1.0.0-rc.8 | Proposed, not approved | Synthetic data only

## Screen identity
Original ID: `UX06`; route: `/w/{w}/properties/{id}/documents`; priority: P0; access: tenant. Lao draft label: ເອກະສານທີ່ດິນ. This document is a view/subview, not a new screen ID.

## Workflow
List → request slot → upload → confirm → quarantine → scan → review.

Controls: File picker; version list; checksum status; field review; download.

## Responsive wireframe
| Viewport | Main region | Secondary region | Navigation |
|---|---|---|---|
| 1440×900 | Document versions and review (8 columns) | Metadata and preview (4 columns) | Full rail if tenant |
| 1024×768 | Document versions and review | Metadata and preview in drawer/stack | Collapsed rail |
| 390×844 | Document versions and review stacked | Metadata and preview below or accessible sheet | Compact header |

## Component contract
- `WorkspaceShell`: Resolve verified workspace; keyed subtree; clear on switch
- `WorkspaceSwitcher`: Confirm dirty changes; cancel old requests; server verify target
- `CapabilityGate`: Deny unknown; UI hint only; never replace API auth
- `DocumentCenter`: Quarantine status; no original preview until clean and authorized
- `ErrorBoundary`: Safe error codes; focus recovery; no sensitive details

## API and action authority
| Operation | Method / path | Permission | Disposition | Backend owner |
|---|---|---|---|---|
| SDD_15 | `POST /v1/properties/{id}/documents` | `document.upload` | blocked_pending_contract | M06 |
| SDD_16 | `POST /v1/documents/{id}/versions` | `document.upload` | blocked_pending_contract | M06 |
| SDD_17 | `GET /v1/documents/{id}/versions/{version}/download` | `document.original.read` | blocked_pending_contract | M06 |
| SDD_18 | `POST /v1/documents/{id}/fields/review` | `document.review` | candidate | M06 |
| GAP_15 | `POST /v1/documents/{id}/versions/{version}/complete` | `document.upload` | blocked_pending_contract | M06 |
| GAP_16 | `GET /v1/properties/{id}/documents` | `document.upload` | candidate | M06 |
| GAP_17 | `GET /v1/documents/{id}/versions/{version}` | `document.upload` | candidate | M06 |

## Forms and validation
Use exact rc.3 schema, not guessed fields. Required fields indicated visually and programmatically; preserve decimal text; server validation authoritative.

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

### SDD_18 — `#/components/schemas/SDD_18Request`
| Field | Required | Schema constraint |
|---|---|---|
| `version_id` | Yes | `{"type": "string", "format": "uuid"}` |
| `field_code` | Yes | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `decision` | Yes | `{"type": "string", "enum": ["reviewed", "rejected"]}` |
| `corrected_value` | No | `{"type": "string", "minLength": 1, "maxLength": 4096}` |
| `reason` | Yes | `{"type": "string", "minLength": 1, "maxLength": 4096}` |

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
Upload/download disabled pending broker; never preview quarantined bytes; do not claim official verification.

## Acceptance criteria
- Infected or failed file has no preview/download; masking never exposes original bytes.
- At each viewport, verify normal, empty, loading, blocked, forbidden and error states using synthetic data.
- Check direct unauthorized API call, keyboard navigation, focus restore, Lao text wrapping and screen reader error announcements.
- Evidence: commit, screenshots at three widths, API operation trace with secrets removed, test output and independent review.
- Existing baseline tests: T07; candidate task references: M06-01, M06-02, M06-03, M06-04, M06-05.

## On main (v1.0.0-rc.7)
Checked against bprop `5199fb4`. Screen `UX06` is **PANEL** there. Routes on main: `/assets/{id}`. Files: `apps/web/app/assets/[id]/page.tsx`, `apps/web/components/DocumentsPanel.tsx`. Screen decisions: D-5.

| Operation | Relation | Repository operation | Decisions |
| --- | --- | --- | --- |
| `SDD_15` | RENAMED | `POST /api/v1/documents` | F-2, D-5 |
| `SDD_16` | MISSING | — | F-7 |
| `SDD_17` | RENAMED | `POST /api/v1/documents/{document_id}/url` | F-2, D-5 |
| `SDD_18` | CONFLICTS | `POST /api/v1/admin/titles/{title_id}/verification` | F-6 |
| `GAP_15` | MISSING | — | F-7 |
| `GAP_16` | RENAMED | `GET /api/v1/documents` | F-2, D-5 |
| `GAP_17` | MISSING | — | F-7 |

The design above is unchanged. Relations and decisions are defined in `REPOSITORY_RECONCILIATION.md`.
