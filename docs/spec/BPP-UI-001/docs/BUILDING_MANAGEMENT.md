# UI-11 — Building Management

> BPP-UI-001 | v1.0.0-rc.8 | Proposed, not approved | Synthetic data only

## Screen identity
Original ID: `UX05`; route: `/w/{w}/properties/{id}`; priority: P0; access: tenant. Lao draft label: ອາຄານ. This document is a view/subview, not a new screen ID.

## Workflow
List → add/edit → save version → archive.

Controls: Name/type; dimensions; area; year; condition; archive confirmation.

## Responsive wireframe
| Viewport | Main region | Secondary region | Navigation |
|---|---|---|---|
| 1440×900 | Building list and editor (8 columns) | Property facts and condition summary (4 columns) | Full rail if tenant |
| 1024×768 | Building list and editor | Property facts and condition summary in drawer/stack | Collapsed rail |
| 390×844 | Building list and editor stacked | Property facts and condition summary below or accessible sheet | Compact header |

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
| SDD_09 | `POST /v1/properties/{id}/buildings` | `property.edit` | candidate | M07 |
| GAP_18 | `GET /v1/properties/{id}/buildings` | `property.read` | candidate | M07 |
| GAP_19 | `PATCH /v1/buildings/{id}` | `property.edit` | candidate | M07 |
| GAP_20 | `POST /v1/buildings/{id}/archive` | `property.edit` | candidate | M07 |

## Forms and validation
Use exact rc.3 schema, not guessed fields. Required fields indicated visually and programmatically; preserve decimal text; server validation authoritative.

### SDD_09 — `#/components/schemas/SDD_09Request`
| Field | Required | Schema constraint |
|---|---|---|
| `kind` | Yes | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `construction_year` | No | `{"type": "integer", "minimum": 1, "maximum": 2147483647}` |
| `floor_area_m2` | No | `{"type": "string", "pattern": "^(0/[1-9][0-9]{0,14})(\\.[0-9]{1,3})?$"}` |
| `width_m` | No | `{"type": "string", "pattern": "^(0/[1-9][0-9]{0,14})(\\.[0-9]{1,3})?$"}` |
| `length_m` | No | `{"type": "string", "pattern": "^(0/[1-9][0-9]{0,14})(\\.[0-9]{1,3})?$"}` |
| `floors` | No | `{"type": "integer", "minimum": 1, "maximum": 2147483647}` |
| `condition` | No | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `structure` | No | `{"type": "string", "minLength": 1, "maxLength": 512}` |

### GAP_19 — `#/components/schemas/GAP_19Request`
| Field | Required | Schema constraint |
|---|---|---|
| `kind` | No | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `construction_year` | No | `{"type": "integer", "minimum": 1, "maximum": 2147483647}` |
| `floor_area_m2` | No | `{"type": "string", "pattern": "^(0/[1-9][0-9]{0,14})(\\.[0-9]{1,3})?$"}` |
| `width_m` | No | `{"type": "string", "pattern": "^(0/[1-9][0-9]{0,14})(\\.[0-9]{1,3})?$"}` |
| `length_m` | No | `{"type": "string", "pattern": "^(0/[1-9][0-9]{0,14})(\\.[0-9]{1,3})?$"}` |
| `floors` | No | `{"type": "integer", "minimum": 1, "maximum": 2147483647}` |
| `condition` | No | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `structure` | No | `{"type": "string", "minLength": 1, "maxLength": 512}` |

### GAP_20 — `#/components/schemas/GAP_20Request`
| Field | Required | Schema constraint |
|---|---|---|
| `reason` | Yes | `{"type": "string", "minLength": 1, "maxLength": 4096}` |

## Shared interaction and security contract
- Loading: reserve layout, announce status; no stale tenant content. Empty: explain absence and authorized next action. Error: localized safe message and correlation ID; no raw stack or sensitive data. Forbidden: remove inaccessible controls and do not fetch restricted fields. Conflict: retain in-memory input, refresh authoritative version and ask before reapplying. Offline: show unsaved state; no private persistent cache. Success: announce result and refresh scoped data. Blocked: explain dependency without exposing internal secrets.
- Every action uses its own effective server capability, membership, resource scope, entitlement and state. Screen permission is not blanket permission. All runtime flags remain false. Use no-store for private responses; clear state on workspace switch and ignore late responses. Never persist credentials or share tokens.
- At 360px use a single column, 768–1199px collapsible rail, >=1200px full shell. At 200% zoom reflow except intrinsically two-dimensional map/table, which must offer a usable list/form alternative. Keyboard focus visible, logical order, dialog focus restoration, labels and errors programmatically linked, status via live region. Do not rely on color alone. Aim for 44px touch targets and WCAG 2.2 AA; verify manually and with automation.

## View-specific constraints
Unknown is null not zero; no formal valuation; conflicting version refresh.

## Acceptance criteria
- Archived building retained in history; stale edit does not overwrite newer version.
- At each viewport, verify normal, empty, loading, blocked, forbidden and error states using synthetic data.
- Check direct unauthorized API call, keyboard navigation, focus restore, Lao text wrapping and screen reader error announcements.
- Evidence: commit, screenshots at three widths, API operation trace with secrets removed, test output and independent review.
- Existing baseline tests: T02,T05; candidate task references: M07-01, M07-02, M07-03, M07-04, M07-05.

## On main (v1.0.0-rc.7)
Checked against bprop `5199fb4`. Screen `UX05` is **PARTLY** there. Routes on main: `/assets/{id}`. Files: `apps/web/app/assets/[id]/page.tsx`. Screen decisions: F-11.

| Operation | Relation | Repository operation | Decisions |
| --- | --- | --- | --- |
| `SDD_09` | RENAMED | `POST /api/v1/assets/{asset_id}/buildings` | F-2, F-11 |
| `GAP_18` | RENAMED | `GET /api/v1/assets/{asset_id}/buildings` | F-2, F-11 |
| `GAP_19` | RENAMED | `PUT /api/v1/assets/{asset_id}/buildings/{building_id}` | F-2 |
| `GAP_20` | RENAMED | `POST /api/v1/assets/{asset_id}/buildings/{building_id}/remove` | F-2 |

The design above is unchanged. Relations and decisions are defined in `REPOSITORY_RECONCILIATION.md`.
