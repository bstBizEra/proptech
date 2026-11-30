# UI-08 — Property 360

> BPP-UI-001 | v1.0.0-rc.8 | Proposed, not approved | Synthetic data only

## Screen identity
Original ID: `UX05`; route: `/w/{w}/properties/{id}`; priority: P0; access: tenant. Lao draft label: ລາຍລະອຽດຊັບສິນ. This document is a view/subview, not a new screen ID.

## Workflow
Load scoped detail → select authorized tab → edit with version → refresh.

Controls: Overview; buildings; interests; geometry; links to evidence/tax/sharing/history.

## Responsive wireframe
| Viewport | Main region | Secondary region | Navigation |
|---|---|---|---|
| 1440×900 | Property header and tabs (8 columns) | Contextual facts and map (4 columns) | Full rail if tenant |
| 1024×768 | Property header and tabs | Contextual facts and map in drawer/stack | Collapsed rail |
| 390×844 | Property header and tabs stacked | Contextual facts and map below or accessible sheet | Compact header |

## Component contract
- `WorkspaceShell`: Resolve verified workspace; keyed subtree; clear on switch
- `WorkspaceSwitcher`: Confirm dirty changes; cancel old requests; server verify target
- `CapabilityGate`: Deny unknown; UI hint only; never replace API auth
- `PropertyTabs`: Per-tab read capability; no hidden fetched data
- `BuildingEditor`: Versioned save/archive; preserve decimal text
- `InterestEditor`: Restricted party data; ownership claims not official
- `ErrorBoundary`: Safe error codes; focus recovery; no sensitive details

## API and action authority
| Operation | Method / path | Permission | Disposition | Backend owner |
|---|---|---|---|---|
| SDD_06 | `GET /v1/properties/{id}` | `property.read` | candidate | M05 |
| SDD_07 | `PATCH /v1/properties/{id}` | `property.edit` | candidate | M04 |
| SDD_08 | `POST /v1/properties/{id}/archive` | `property.archive` | candidate | M04 |
| GAP_10 | `POST /v1/properties/{id}/activate` | `property.edit` | candidate | M04 |
| GAP_11 | `GET /v1/properties/{id}/interests` | `property.read` | candidate | M04 |
| GAP_12 | `POST /v1/properties/{id}/interests` | `property.edit` | candidate | M04 |
| GAP_21 | `GET /v1/properties/{id}/geometry` | `property.read` | candidate | M08 |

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

### SDD_08 — `#/components/schemas/SDD_08Request`
| Field | Required | Schema constraint |
|---|---|---|
| `reason` | Yes | `{"type": "string", "minLength": 1, "maxLength": 4096}` |

### GAP_12 — `#/components/schemas/GAP_12Request`
| Field | Required | Schema constraint |
|---|---|---|
| `party_id` | Yes | `{"type": "string", "format": "uuid"}` |
| `kind` | Yes | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `valid_from` | No | `{"anyOf": [{"type": "string", "format": "date"}, {"type": "null"}]}` |
| `valid_to` | No | `{"anyOf": [{"type": "string", "format": "date"}, {"type": "null"}]}` |
| `evidence_ref` | No | `{"type": "string", "minLength": 1, "maxLength": 512}` |

## Shared interaction and security contract
- Loading: reserve layout, announce status; no stale tenant content. Empty: explain absence and authorized next action. Error: localized safe message and correlation ID; no raw stack or sensitive data. Forbidden: remove inaccessible controls and do not fetch restricted fields. Conflict: retain in-memory input, refresh authoritative version and ask before reapplying. Offline: show unsaved state; no private persistent cache. Success: announce result and refresh scoped data. Blocked: explain dependency without exposing internal secrets.
- Every action uses its own effective server capability, membership, resource scope, entitlement and state. Screen permission is not blanket permission. All runtime flags remain false. Use no-store for private responses; clear state on workspace switch and ignore late responses. Never persist credentials or share tokens.
- At 360px use a single column, 768–1199px collapsible rail, >=1200px full shell. At 200% zoom reflow except intrinsically two-dimensional map/table, which must offer a usable list/form alternative. Keyboard focus visible, logical order, dialog focus restoration, labels and errors programmatically linked, status via live region. Do not rely on color alone. Aim for 44px touch targets and WCAG 2.2 AA; verify manually and with automation.

## View-specific constraints
No hidden tab prefetch; archive confirmation warns about publication impact; history gaps shown unavailable.

## Acceptance criteria
- Unauthorized tab has no request; stale edit receives conflict and reload option.
- At each viewport, verify normal, empty, loading, blocked, forbidden and error states using synthetic data.
- Check direct unauthorized API call, keyboard navigation, focus restore, Lao text wrapping and screen reader error announcements.
- Evidence: commit, screenshots at three widths, API operation trace with secrets removed, test output and independent review.
- Existing baseline tests: T02,T05; candidate task references: M04-01, M04-02, M04-03, M04-04, M04-05, M05-01, M05-02, M05-03, M05-04, M05-05, M08-01, M08-02, M08-03, M08-04, M08-05.

## On main (v1.0.0-rc.7)
Checked against bprop `5199fb4`. Screen `UX05` is **PARTLY** there. Routes on main: `/assets/{id}`. Files: `apps/web/app/assets/[id]/page.tsx`. Screen decisions: F-11.

| Operation | Relation | Repository operation | Decisions |
| --- | --- | --- | --- |
| `SDD_06` | RENAMED | `GET /api/v1/assets/{asset_id}` | F-2, F-11 |
| `SDD_07` | RENAMED | `PATCH /api/v1/assets/{asset_id}` | F-2, F-11 |
| `SDD_08` | RENAMED | `POST /api/v1/assets/{asset_id}/archive` | F-2, F-11 |
| `GAP_10` | MISSING | — | F-11 |
| `GAP_11` | PARTIAL | `GET /api/v1/asset-claims` | F-2 |
| `GAP_12` | PARTIAL | `POST /api/v1/asset-claims` | F-2 |
| `GAP_21` | MISSING | — | U-11 |

The design above is unchanged. Relations and decisions are defined in `REPOSITORY_RECONCILIATION.md`.
