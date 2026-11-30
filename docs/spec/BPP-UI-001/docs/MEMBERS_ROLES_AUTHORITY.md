# UI-17 — Members Roles Authority

> BPP-UI-001 | v1.0.0-rc.8 | Proposed, not approved | Synthetic data only

## Screen identity
Original ID: `UX11`; route: `/w/{w}/settings/members`; priority: P0; access: tenant. Lao draft label: ສະມາຊິກ ແລະ ສິດ. This document is a view/subview, not a new screen ID.

## Workflow
List → invite → define role/grant → review scope → revoke.

Controls: Invitation; role name; permissions; resource scope; revoke.

## Responsive wireframe
| Viewport | Main region | Secondary region | Navigation |
|---|---|---|---|
| 1440×900 | Members and role grants (8 columns) | Scope and entitlement panel (4 columns) | Full rail if tenant |
| 1024×768 | Members and role grants | Scope and entitlement panel in drawer/stack | Collapsed rail |
| 390×844 | Members and role grants stacked | Scope and entitlement panel below or accessible sheet | Compact header |

## Component contract
- `WorkspaceShell`: Resolve verified workspace; keyed subtree; clear on switch
- `WorkspaceSwitcher`: Confirm dirty changes; cancel old requests; server verify target
- `CapabilityGate`: Deny unknown; UI hint only; never replace API auth
- `MemberRoleEditor`: Role ceiling and revocation; server enforced
- `ErrorBoundary`: Safe error codes; focus recovery; no sensitive details

## API and action authority
| Operation | Method / path | Permission | Disposition | Backend owner |
|---|---|---|---|---|
| SDD_03 | `POST /v1/workspaces/{id}/invitations` | `membership.manage` | candidate | M02 |
| GAP_03 | `GET /v1/workspaces/{id}/members` | `membership.manage` | candidate | M02 |
| GAP_04 | `POST /v1/memberships/{id}/revoke` | `membership.manage` | candidate | M02 |
| GAP_05 | `GET /v1/roles` | `roles.manage` | candidate | M03 |
| GAP_06 | `POST /v1/roles` | `roles.manage` | candidate | M03 |
| GAP_07 | `PUT /v1/roles/{id}/permissions` | `roles.manage` | candidate | M03 |
| GAP_08 | `POST /v1/role-grants` | `roles.manage` | candidate | M03 |
| GAP_09 | `POST /v1/role-grants/{id}/revoke` | `roles.manage` | candidate | M03 |
| GAP_43 | `GET /v1/workspaces/{id}/entitlements` | `membership.read` | candidate | M17 |

## Forms and validation
Use exact rc.3 schema, not guessed fields. Required fields indicated visually and programmatically; preserve decimal text; server validation authoritative.

### SDD_03 — `#/components/schemas/SDD_03Request`
| Field | Required | Schema constraint |
|---|---|---|
| `email` | Yes | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `role_ids` | Yes | `{"type": "array", "items": {"type": "string", "format": "uuid"}, "maxItems": 100}` |
| `expires_at` | Yes | `{"type": "string", "format": "date-time"}` |

### GAP_04 — `#/components/schemas/GAP_04Request`
| Field | Required | Schema constraint |
|---|---|---|
| `reason` | Yes | `{"type": "string", "minLength": 1, "maxLength": 4096}` |

### GAP_06 — `#/components/schemas/GAP_06Request`
| Field | Required | Schema constraint |
|---|---|---|
| `name` | Yes | `{"type": "string", "minLength": 1, "maxLength": 512}` |

### GAP_07 — `#/components/schemas/GAP_07Request`
| Field | Required | Schema constraint |
|---|---|---|
| `permissions` | Yes | `{"type": "array", "items": {"$ref": "#/components/schemas/Permission"}, "maxItems": 100}` |

### GAP_08 — `#/components/schemas/GAP_08Request`
| Field | Required | Schema constraint |
|---|---|---|
| `membership_id` | Yes | `{"type": "string", "format": "uuid"}` |
| `role_id` | Yes | `{"type": "string", "format": "uuid"}` |
| `scope_type` | Yes | `{"type": "string", "enum": ["tenant", "property"]}` |
| `property_id` | No | `{"anyOf": [{"type": "string", "format": "uuid"}, {"type": "null"}]}` |
| `valid_from` | Yes | `{"type": "string", "format": "date-time"}` |
| `valid_to` | No | `{"anyOf": [{"type": "string", "format": "date-time"}, {"type": "null"}]}` |

### GAP_09 — `#/components/schemas/GAP_09Request`
| Field | Required | Schema constraint |
|---|---|---|
| `reason` | Yes | `{"type": "string", "minLength": 1, "maxLength": 4096}` |

## Shared interaction and security contract
- Loading: reserve layout, announce status; no stale tenant content. Empty: explain absence and authorized next action. Error: localized safe message and correlation ID; no raw stack or sensitive data. Forbidden: remove inaccessible controls and do not fetch restricted fields. Conflict: retain in-memory input, refresh authoritative version and ask before reapplying. Offline: show unsaved state; no private persistent cache. Success: announce result and refresh scoped data. Blocked: explain dependency without exposing internal secrets.
- Every action uses its own effective server capability, membership, resource scope, entitlement and state. Screen permission is not blanket permission. All runtime flags remain false. Use no-store for private responses; clear state on workspace switch and ignore late responses. Never persist credentials or share tokens.
- At 360px use a single column, 768–1199px collapsible rail, >=1200px full shell. At 200% zoom reflow except intrinsically two-dimensional map/table, which must offer a usable list/form alternative. Keyboard focus visible, logical order, dialog focus restoration, labels and errors programmatically linked, status via live region. Do not rely on color alone. Aim for 44px touch targets and WCAG 2.2 AA; verify manually and with automation.

## View-specific constraints
No self-escalation; no last-admin lockout without approved policy; position grants no access.

## Acceptance criteria
- Revocation invalidates stale capabilities; unauthorized grant rejected server-side.
- At each viewport, verify normal, empty, loading, blocked, forbidden and error states using synthetic data.
- Check direct unauthorized API call, keyboard navigation, focus restore, Lao text wrapping and screen reader error announcements.
- Evidence: commit, screenshots at three widths, API operation trace with secrets removed, test output and independent review.
- Existing baseline tests: T01,T03,S19; candidate task references: M02-01, M02-02, M02-03, M02-04, M02-05, M03-01, M03-02, M03-03, M03-04, M03-05, M17-01, M17-02, M17-03, M17-04, M17-05.

## On main (v1.0.0-rc.7)
Checked against bprop `5199fb4`. Screen `UX11` is **CONFLICTS** there. Routes on main: `/organizations/{id}`. Files: `apps/web/app/organizations/[id]/page.tsx`, `apps/web/components/AdminStaffRoles.tsx`. Screen decisions: F-1, F-6.

| Operation | Relation | Repository operation | Decisions |
| --- | --- | --- | --- |
| `SDD_03` | RENAMED | `POST /api/v1/organizations/{org_id}/invitations` | F-1, F-2 |
| `GAP_03` | PARTIAL | `GET /api/v1/organizations/{org_id}/representatives` | F-1 |
| `GAP_04` | MISSING | — | F-1 |
| `GAP_05` | MISSING | — | F-6 |
| `GAP_06` | MISSING | — | F-6 |
| `GAP_07` | MISSING | — | F-6 |
| `GAP_08` | CONFLICTS | `POST /api/v1/admin/staff-roles` | F-6 |
| `GAP_09` | CONFLICTS | `POST /api/v1/admin/staff-roles/{grant_id}/revoke` | F-6 |
| `GAP_43` | MISSING | — | F-1 |

The design above is unchanged. Relations and decisions are defined in `REPOSITORY_RECONCILIATION.md`.
