# UI-18 — Governance Audit

> BPP-UI-001 | v1.0.0-rc.8 | Proposed, not approved | Synthetic data only

## Screen identity
Original ID: `UX12`; route: `/w/{w}/settings/governance`; priority: P0; access: tenant. Lao draft label: ການຄຸ້ມຄອງຂໍ້ມູນ. This document is a view/subview, not a new screen ID.

## Workflow
Draft policy → independent approval → contribution if admitted → withdrawal review.

Controls: Purpose; classification; allowed fields; approve; withdraw; audit filters.

## Responsive wireframe
| Viewport | Main region | Secondary region | Navigation |
|---|---|---|---|
| 1440×900 | Policies, contributions and audit tabs (8 columns) | Purpose and provenance panel (4 columns) | Full rail if tenant |
| 1024×768 | Policies, contributions and audit tabs | Purpose and provenance panel in drawer/stack | Collapsed rail |
| 390×844 | Policies, contributions and audit tabs stacked | Purpose and provenance panel below or accessible sheet | Compact header |

## Component contract
- `WorkspaceShell`: Resolve verified workspace; keyed subtree; clear on switch
- `WorkspaceSwitcher`: Confirm dirty changes; cancel old requests; server verify target
- `CapabilityGate`: Deny unknown; UI hint only; never replace API auth
- `GovernancePanel`: Separate purposes; default deny; withdrawal status
- `AuditTable`: Safe events only; no raw sensitive metadata
- `ErrorBoundary`: Safe error codes; focus recovery; no sensitive details

## API and action authority
| Operation | Method / path | Permission | Disposition | Backend owner |
|---|---|---|---|---|
| SDD_30 | `POST /v1/governance/policies` | `policy.draft` | candidate | M14 |
| SDD_31 | `POST /v1/governance/policies/{id}/approve` | `policy.approve` | candidate | M14 |
| SDD_32 | `POST /v1/governance/contributions` | `contribution.request` | blocked_pending_contract | M14 |
| SDD_33 | `POST /v1/governance/contributions/{id}/withdraw` | `contribution.withdraw` | blocked_pending_contract | M14 |
| SDD_34 | `GET /v1/audit-events` | `audit.read` | candidate | M15 |
| GAP_36 | `GET /v1/governance/policies` | `policy.draft` | candidate | M14 |
| GAP_37 | `GET /v1/governance/contributions` | `contribution.request` | candidate | M14 |
| GAP_38 | `POST /v1/governance/policies/{id}/withdraw` | `policy.approve` | blocked_pending_contract | M14 |
| GAP_39 | `GET /v1/audit-events/{id}` | `audit.read` | candidate | M15 |

## Forms and validation
Use exact rc.3 schema, not guessed fields. Required fields indicated visually and programmatically; preserve decimal text; server validation authoritative.

### SDD_30 — `#/components/schemas/SDD_30Request`
| Field | Required | Schema constraint |
|---|---|---|
| `purpose` | Yes | `{"type": "string", "enum": ["publication", "analytics", "training", "internal"]}` |
| `field_rules` | Yes | `{"type": "array", "items": {"$ref": "#/components/schemas/FieldRule"}, "maxItems": 100}` |
| `legal_basis` | No | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `rights_evidence` | No | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `retention_days` | No | `{"type": "integer", "minimum": 1, "maximum": 2147483647}` |
| `effective_from` | No | `{"type": "string", "format": "date-time"}` |

### SDD_31 — `#/components/schemas/SDD_31Request`
| Field | Required | Schema constraint |
|---|---|---|
| `reason` | Yes | `{"type": "string", "minLength": 1, "maxLength": 4096}` |

### SDD_32 — `#/components/schemas/SDD_32Request`
| Field | Required | Schema constraint |
|---|---|---|
| `property_id` | Yes | `{"type": "string", "format": "uuid"}` |
| `policy_id` | Yes | `{"type": "string", "format": "uuid"}` |
| `purpose` | Yes | `{"type": "string", "enum": ["analytics", "training"]}` |
| `source_version` | Yes | `{"type": "integer", "minimum": 1, "maximum": 9007199254740991}` |

### SDD_33 — `#/components/schemas/SDD_33Request`
| Field | Required | Schema constraint |
|---|---|---|
| `reason` | Yes | `{"type": "string", "minLength": 1, "maxLength": 4096}` |

### GAP_38 — `#/components/schemas/GAP_38Request`
| Field | Required | Schema constraint |
|---|---|---|
| `reason` | Yes | `{"type": "string", "minLength": 1, "maxLength": 4096}` |

## Shared interaction and security contract
- Loading: reserve layout, announce status; no stale tenant content. Empty: explain absence and authorized next action. Error: localized safe message and correlation ID; no raw stack or sensitive data. Forbidden: remove inaccessible controls and do not fetch restricted fields. Conflict: retain in-memory input, refresh authoritative version and ask before reapplying. Offline: show unsaved state; no private persistent cache. Success: announce result and refresh scoped data. Blocked: explain dependency without exposing internal secrets.
- Every action uses its own effective server capability, membership, resource scope, entitlement and state. Screen permission is not blanket permission. All runtime flags remain false. Use no-store for private responses; clear state on workspace switch and ignore late responses. Never persist credentials or share tokens.
- At 360px use a single column, 768–1199px collapsible rail, >=1200px full shell. At 200% zoom reflow except intrinsically two-dimensional map/table, which must offer a usable list/form alternative. Keyboard focus visible, logical order, dialog focus restoration, labels and errors programmatically linked, status via live region. Do not rely on color alone. Aim for 44px touch targets and WCAG 2.2 AA; verify manually and with automation.

## View-specific constraints
Analytics is not training consent; no raw private values in audit; contribution/withdrawal blocked.

## Acceptance criteria
- Unapproved purpose cannot contribute; audit read scope applied independently.
- At each viewport, verify normal, empty, loading, blocked, forbidden and error states using synthetic data.
- Check direct unauthorized API call, keyboard navigation, focus restore, Lao text wrapping and screen reader error announcements.
- Evidence: commit, screenshots at three widths, API operation trace with secrets removed, test output and independent review.
- Existing baseline tests: T14–T16,S21,S24; candidate task references: M14-01, M14-02, M14-03, M14-04, M14-05, M15-01, M15-02, M15-03, M15-04, M15-05.

## On main (v1.0.0-rc.7)
Checked against bprop `5199fb4`. Screen `UX12` is **MISSING** there. Routes on main: —. Files: —. Screen decisions: U-11.

| Operation | Relation | Repository operation | Decisions |
| --- | --- | --- | --- |
| `SDD_30` | MISSING | — | U-11 |
| `SDD_31` | MISSING | — | U-11 |
| `SDD_32` | MISSING | — | U-11 |
| `SDD_33` | MISSING | — | U-11 |
| `SDD_34` | PARTIAL | `GET /api/v1/admin/decisions` | U-11 |
| `GAP_36` | MISSING | — | U-11 |
| `GAP_37` | MISSING | — | U-11 |
| `GAP_38` | MISSING | — | U-11 |
| `GAP_39` | MISSING | — | U-11 |

The design above is unchanged. Relations and decisions are defined in `REPOSITORY_RECONCILIATION.md`.
