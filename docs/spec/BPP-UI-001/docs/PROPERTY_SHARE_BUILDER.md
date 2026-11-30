# UI-13 — Property Share Builder

> BPP-UI-001 | v1.0.0-rc.7 | Proposed, not approved | Synthetic data only

## Screen identity
Original ID: `UX09`; route: `/w/{w}/properties/{id}/sharing`; priority: P0; access: tenant. Lao draft label: ແບ່ງປັນຊັບສິນ. This document is a view/subview, not a new screen ID.

## Workflow
Create draft → select fields/audience → server preview → publish if admitted → revoke.

Controls: Audience; allowlisted fields; precision; expiry; preview; publish; revoke.

## Responsive wireframe
| Viewport | Main region | Secondary region | Navigation |
|---|---|---|---|
| 1440×900 | Disclosure form and preview (8 columns) | Audience and risk summary (4 columns) | Full rail if tenant |
| 1024×768 | Disclosure form and preview | Audience and risk summary in drawer/stack | Collapsed rail |
| 390×844 | Disclosure form and preview stacked | Audience and risk summary below or accessible sheet | Compact header |

## Component contract
- `WorkspaceShell`: Resolve verified workspace; keyed subtree; clear on switch
- `WorkspaceSwitcher`: Confirm dirty changes; cancel old requests; server verify target
- `CapabilityGate`: Deny unknown; UI hint only; never replace API auth
- `ShareBuilder`: Allowlisted fields; server preview; disabled publication
- `ExportStatus`: Bounded polling; stop on terminal or tenant change
- `ErrorBoundary`: Safe error codes; focus recovery; no sensitive details

## API and action authority
| Operation | Method / path | Permission | Disposition | Backend owner |
|---|---|---|---|---|
| SDD_23 | `POST /v1/properties/{id}/shares` | `share.draft` | candidate | M11 |
| SDD_24 | `POST /v1/shares/{id}/publish` | `share.publish` | blocked_pending_contract | M11 |
| SDD_25 | `POST /v1/shares/{id}/revoke` | `share.revoke` | candidate | M11 |
| SDD_27 | `POST /v1/shares/{id}/exports` | `export.pdf` | blocked_pending_contract | M12 |
| SDD_28 | `GET /v1/exports/{id}` | `export.pdf` | candidate | M12 |
| GAP_29 | `POST /v1/shares/{id}/preview` | `share.draft` | candidate | M11 |
| GAP_30 | `GET /v1/properties/{id}/shares` | `share.draft` | candidate | M11 |
| GAP_31 | `PATCH /v1/shares/{id}` | `share.draft` | candidate | M11 |

## Forms and validation
Use exact rc.3 schema, not guessed fields. Required fields indicated visually and programmatically; preserve decimal text; server validation authoritative.

### SDD_23 — `#/components/schemas/SDD_23Request`
| Field | Required | Schema constraint |
|---|---|---|
| `audience` | Yes | `{"type": "string", "enum": ["public", "private", "internal"]}` |
| `fields` | Yes | `{"type": "array", "items": {"type": "string", "minLength": 1, "maxLength": 512}, "maxItems": 100}` |
| `precision` | Yes | `{"type": "string", "enum": ["none", "village", "district", "exact"]}` |
| `expires_at` | No | `{"anyOf": [{"type": "string", "format": "date-time"}, {"type": "null"}]}` |
| `recipient_ids` | Yes | `{"type": "array", "items": {"type": "string", "format": "uuid"}, "maxItems": 100}` |

### SDD_24 — `#/components/schemas/SDD_24Request`
| Field | Required | Schema constraint |
|---|---|---|
| `policy_id` | Yes | `{"type": "string", "format": "uuid"}` |
| `reason` | Yes | `{"type": "string", "minLength": 1, "maxLength": 4096}` |

### SDD_25 — `#/components/schemas/SDD_25Request`
| Field | Required | Schema constraint |
|---|---|---|
| `reason` | Yes | `{"type": "string", "minLength": 1, "maxLength": 4096}` |

### SDD_27 — `#/components/schemas/SDD_27Request`
| Field | Required | Schema constraint |
|---|---|---|
| `purpose` | Yes | `{"type": "string", "enum": ["advertisement", "property_summary"]}` |
| `locale` | Yes | `{"type": "string", "enum": ["lo", "en"]}` |

### GAP_29 — `#/components/schemas/GAP_29Request`
| Field | Required | Schema constraint |
|---|---|---|
| `audience` | Yes | `{"type": "string", "enum": ["public", "private", "internal"]}` |
| `fields` | Yes | `{"type": "array", "items": {"type": "string", "minLength": 1, "maxLength": 512}, "maxItems": 100}` |
| `precision` | Yes | `{"type": "string", "enum": ["none", "village", "district", "exact"]}` |
| `expires_at` | No | `{"anyOf": [{"type": "string", "format": "date-time"}, {"type": "null"}]}` |
| `recipient_ids` | Yes | `{"type": "array", "items": {"type": "string", "format": "uuid"}, "maxItems": 100}` |

### GAP_31 — `#/components/schemas/GAP_31Request`
| Field | Required | Schema constraint |
|---|---|---|
| `audience` | No | `{"type": "string", "enum": ["public", "private", "internal"]}` |
| `fields` | No | `{"type": "array", "items": {"type": "string", "minLength": 1, "maxLength": 512}, "maxItems": 100}` |
| `precision` | No | `{"type": "string", "enum": ["none", "village", "district", "exact"]}` |
| `expires_at` | No | `{"anyOf": [{"type": "string", "format": "date-time"}, {"type": "null"}]}` |
| `recipient_ids` | No | `{"type": "array", "items": {"type": "string", "format": "uuid"}, "maxItems": 100}` |

## Shared interaction and security contract
- Loading: reserve layout, announce status; no stale tenant content. Empty: explain absence and authorized next action. Error: localized safe message and correlation ID; no raw stack or sensitive data. Forbidden: remove inaccessible controls and do not fetch restricted fields. Conflict: retain in-memory input, refresh authoritative version and ask before reapplying. Offline: show unsaved state; no private persistent cache. Success: announce result and refresh scoped data. Blocked: explain dependency without exposing internal secrets.
- Every action uses its own effective server capability, membership, resource scope, entitlement and state. Screen permission is not blanket permission. All runtime flags remain false. Use no-store for private responses; clear state on workspace switch and ignore late responses. Never persist credentials or share tokens.
- At 360px use a single column, 768–1199px collapsible rail, >=1200px full shell. At 200% zoom reflow except intrinsically two-dimensional map/table, which must offer a usable list/form alternative. Keyboard focus visible, logical order, dialog focus restoration, labels and errors programmatically linked, status via live region. Do not rely on color alone. Aim for 44px touch targets and WCAG 2.2 AA; verify manually and with automation.

## View-specific constraints
No client-only masking; publication and export blocked; archived property fails closed.

## Acceptance criteria
- Preview contains only server projection; unauthorized publish cannot be triggered by keyboard or direct API.
- At each viewport, verify normal, empty, loading, blocked, forbidden and error states using synthetic data.
- Check direct unauthorized API call, keyboard navigation, focus restore, Lao text wrapping and screen reader error announcements.
- Evidence: commit, screenshots at three widths, API operation trace with secrets removed, test output and independent review.
- Existing baseline tests: T08,T09,T10,S24; candidate task references: M11-01, M11-02, M11-03, M11-04, M11-05, M12-01, M12-02, M12-03, M12-04, M12-05.

## On main (v1.0.0-rc.7)
Checked against bprop `5199fb4`. Screen `UX09` is **MISSING** there. Routes on main: —. Files: —. Screen decisions: U-11, FE-D06.

| Operation | Relation | Repository operation | Decisions |
| --- | --- | --- | --- |
| `SDD_23` | MISSING | — | U-11, FE-D06 |
| `SDD_24` | MISSING | — | U-11, FE-D06 |
| `SDD_25` | MISSING | — | U-11, FE-D06 |
| `SDD_27` | MISSING | — | U-11, FE-D16 |
| `SDD_28` | MISSING | — | U-11, FE-D16 |
| `GAP_29` | MISSING | — | U-11, FE-D06 |
| `GAP_30` | MISSING | — | U-11, FE-D06 |
| `GAP_31` | MISSING | — | U-11, FE-D06 |

The design above is unchanged. Relations and decisions are defined in `REPOSITORY_RECONCILIATION.md`.
