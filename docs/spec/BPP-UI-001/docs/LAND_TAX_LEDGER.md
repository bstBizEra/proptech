# UI-12 — Land Tax Ledger

> BPP-UI-001 | v1.0.0-rc.7 | Proposed, not approved | Synthetic data only

## Screen identity
Original ID: `UX08`; route: `/w/{w}/properties/{id}/tax`; priority: P0; access: tenant. Lao draft label: ອາກອນທີ່ດິນ. This document is a view/subview, not a new screen ID.

## Workflow
List → create obligation → record entry → independent accept/reject → refresh.

Controls: Tax year; amount; currency; receipt reference; approval reason.

## Responsive wireframe
| Viewport | Main region | Secondary region | Navigation |
|---|---|---|---|
| 1440×900 | Obligations and payment ledger (8 columns) | Balance and approval summary (4 columns) | Full rail if tenant |
| 1024×768 | Obligations and payment ledger | Balance and approval summary in drawer/stack | Collapsed rail |
| 390×844 | Obligations and payment ledger stacked | Balance and approval summary below or accessible sheet | Compact header |

## Component contract
- `WorkspaceShell`: Resolve verified workspace; keyed subtree; clear on switch
- `WorkspaceSwitcher`: Confirm dirty changes; cancel old requests; server verify target
- `CapabilityGate`: Deny unknown; UI hint only; never replace API auth
- `TaxLedger`: Separate recorder/approver; accepted ledger only
- `ErrorBoundary`: Safe error codes; focus recovery; no sensitive details

## API and action authority
| Operation | Method / path | Permission | Disposition | Backend owner |
|---|---|---|---|---|
| SDD_19 | `GET /v1/properties/{id}/tax-obligations` | `tax.read` | candidate | M10 |
| SDD_20 | `POST /v1/properties/{id}/tax-obligations` | `tax.entry.record` | candidate | M10 |
| SDD_21 | `POST /v1/tax-obligations/{id}/entries` | `tax.entry.record` | candidate | M10 |
| SDD_22 | `POST /v1/tax-entries/{id}/accept` | `tax.entry.approve` | candidate | M10 |
| GAP_26 | `GET /v1/tax-obligations/{id}/entries` | `tax.read` | candidate | M10 |
| GAP_27 | `POST /v1/tax-entries/{id}/reject` | `tax.entry.approve` | candidate | M10 |
| GAP_28 | `POST /v1/tax-obligations/{id}/reminders` | `tax.entry.record` | blocked_pending_contract | M10 |

## Forms and validation
Use exact rc.3 schema, not guessed fields. Required fields indicated visually and programmatically; preserve decimal text; server validation authoritative.

### SDD_20 — `#/components/schemas/SDD_20Request`
| Field | Required | Schema constraint |
|---|---|---|
| `tax_year` | Yes | `{"type": "integer", "minimum": 1900, "maximum": 9999}` |
| `kind` | Yes | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `amount` | Yes | `{"type": "string", "pattern": "^(0/[1-9][0-9]{0,15})(\\.[0-9]{1,4})?$"}` |
| `currency` | Yes | `{"type": "string", "pattern": "^[A-Z]{3}$"}` |
| `due_at` | No | `{"anyOf": [{"type": "string", "format": "date"}, {"type": "null"}]}` |
| `source` | Yes | `{"type": "string", "minLength": 1, "maxLength": 512}` |

### SDD_21 — `#/components/schemas/SDD_21Request`
| Field | Required | Schema constraint |
|---|---|---|
| `kind` | Yes | `{"type": "string", "enum": ["charge", "payment", "reverse_charge", "reverse_payment"]}` |
| `amount` | Yes | `{"type": "string", "pattern": "^(0/[1-9][0-9]{0,15})(\\.[0-9]{1,4})?$"}` |
| `currency` | Yes | `{"type": "string", "pattern": "^[A-Z]{3}$"}` |
| `reversal_of` | No | `{"anyOf": [{"type": "string", "format": "uuid"}, {"type": "null"}]}` |
| `external_ref` | No | `{"type": "string", "minLength": 1, "maxLength": 512}` |
| `receipt_version_id` | No | `{"type": "string", "format": "uuid"}` |

### SDD_22 — `#/components/schemas/SDD_22Request`
| Field | Required | Schema constraint |
|---|---|---|
| `reason` | Yes | `{"type": "string", "minLength": 1, "maxLength": 4096}` |

### GAP_27 — `#/components/schemas/GAP_27Request`
| Field | Required | Schema constraint |
|---|---|---|
| `reason` | Yes | `{"type": "string", "minLength": 1, "maxLength": 4096}` |

### GAP_28 — `#/components/schemas/GAP_28Request`
| Field | Required | Schema constraint |
|---|---|---|
| `scheduled_at` | Yes | `{"type": "string", "format": "date-time"}` |

## Shared interaction and security contract
- Loading: reserve layout, announce status; no stale tenant content. Empty: explain absence and authorized next action. Error: localized safe message and correlation ID; no raw stack or sensitive data. Forbidden: remove inaccessible controls and do not fetch restricted fields. Conflict: retain in-memory input, refresh authoritative version and ask before reapplying. Offline: show unsaved state; no private persistent cache. Success: announce result and refresh scoped data. Blocked: explain dependency without exposing internal secrets.
- Every action uses its own effective server capability, membership, resource scope, entitlement and state. Screen permission is not blanket permission. All runtime flags remain false. Use no-store for private responses; clear state on workspace switch and ignore late responses. Never persist credentials or share tokens.
- At 360px use a single column, 768–1199px collapsible rail, >=1200px full shell. At 200% zoom reflow except intrinsically two-dimensional map/table, which must offer a usable list/form alternative. Keyboard focus visible, logical order, dialog focus restoration, labels and errors programmatically linked, status via live region. Do not rely on color alone. Aim for 44px touch targets and WCAG 2.2 AA; verify manually and with automation.

## View-specific constraints
Manual assessment only; no mixed currency totals; no self-approval; reminders blocked.

## Acceptance criteria
- Pending entry does not reduce balance; duplicate submission not counted twice.
- At each viewport, verify normal, empty, loading, blocked, forbidden and error states using synthetic data.
- Check direct unauthorized API call, keyboard navigation, focus restore, Lao text wrapping and screen reader error announcements.
- Evidence: commit, screenshots at three widths, API operation trace with secrets removed, test output and independent review.
- Existing baseline tests: T11,T12,S23; candidate task references: M10-01, M10-02, M10-03, M10-04, M10-05.

## On main (v1.0.0-rc.7)
Checked against bprop `5199fb4`. Screen `UX08` is **MISSING** there. Routes on main: —. Files: —. Screen decisions: U-11.

| Operation | Relation | Repository operation | Decisions |
| --- | --- | --- | --- |
| `SDD_19` | MISSING | — | U-11 |
| `SDD_20` | MISSING | — | U-11 |
| `SDD_21` | MISSING | — | U-11 |
| `SDD_22` | MISSING | — | U-11 |
| `GAP_26` | MISSING | — | U-11 |
| `GAP_27` | MISSING | — | U-11 |
| `GAP_28` | MISSING | — | U-11 |

The design above is unchanged. Relations and decisions are defined in `REPOSITORY_RECONCILIATION.md`.
