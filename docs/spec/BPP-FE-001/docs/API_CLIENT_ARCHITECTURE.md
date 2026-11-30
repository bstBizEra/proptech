# FE-09 — Typed API client

> BPP-FE-001 | v1.0.0-rc.4 | Candidate only | Phase 1 | Sources: BPP-UX-001, BPP-CONTRACT-001 rc.3, BPP-BASE-001, BPP-G0-001 and BPP-ENG/OPS-001. No runtime or stakeholder approval.

## Adapter
Use operationId allowlist derived from approved OpenAPI; server resolves base URL configured by operator, never user input. Bind and encode path segments; validate query/body and exact response content type/schema. For tenant operations attach X-Workspace-ID only after trusted context; identity/platform/public contexts use their own guard and no tenant header unless contract explicitly says so. Forward bearer server-side; never return it to browser. If-Match comes from current resource version per operation; idempotency key stable per logical command, not per retry. Do not retry mutations unless replay contract approved; 409/428 reload authoritative version and offer explicit reapply. GET retry bounded for transient failures; 429 respect Retry-After; 401 one controlled reauth path; 403/404 generic unavailable. No raw API error string to user. Never blindly proxy cookies, headers, redirects or arbitrary URL. Binary/stream routes require separate approved broker.

## Operation inventory
| ID | Method and path | Screens | Request | Success | Disposition |
| --- | --- | --- | --- | --- | --- |
| SDD_01 | GET /v1/me/workspaces | UX01 | none | 200 | candidate |
| SDD_02 | POST /v1/workspaces | UX01 | body | 201 | candidate |
| SDD_03 | POST /v1/workspaces/{id}/invitations | UX11 | body | 201 | candidate |
| SDD_04 | GET /v1/properties | UX03 | none | 200 | candidate |
| SDD_05 | POST /v1/properties | UX04 | body | 201 | candidate |
| SDD_06 | GET /v1/properties/{id} | UX05, UX15 | none | 200 | candidate |
| SDD_07 | PATCH /v1/properties/{id} | UX04, UX05, UX15 | body | 200 | candidate |
| SDD_08 | POST /v1/properties/{id}/archive | UX05 | body | 200 | candidate |
| SDD_09 | POST /v1/properties/{id}/buildings | UX05 | body | 201 | candidate |
| GAP_18 | GET /v1/properties/{id}/buildings | UX05 | none | 200 | candidate |
| SDD_10 | PUT /v1/properties/{id}/geometry | UX04, UX07, UX15 | body | 200 | blocked_pending_contract |
| GAP_21 | GET /v1/properties/{id}/geometry | UX05, UX07, UX15 | none | 200 | candidate |
| SDD_11 | GET /v1/admin-units | UX07, UX14 | none | 200 | candidate |
| SDD_12 | GET /v1/offices | UX07, UX14 | none | 200 | candidate |
| SDD_13 | GET /v1/pois | UX07, UX15 | none | 200 | candidate |
| SDD_14 | POST /v1/pois | UX07, UX15 | body | 201 | candidate |
| SDD_15 | POST /v1/properties/{id}/documents | UX04, UX06, UX15 | body | 201 | blocked_pending_contract |
| GAP_16 | GET /v1/properties/{id}/documents | UX06 | none | 200 | candidate |
| SDD_16 | POST /v1/documents/{id}/versions | UX06, UX15 | body | 201 | blocked_pending_contract |
| SDD_17 | GET /v1/documents/{id}/versions/{version}/download | UX06 | none | 200 | blocked_pending_contract |
| SDD_18 | POST /v1/documents/{id}/fields/review | UX06 | body | 200 | candidate |
| SDD_19 | GET /v1/properties/{id}/tax-obligations | UX08 | none | 200 | candidate |
| SDD_20 | POST /v1/properties/{id}/tax-obligations | UX08 | body | 201 | candidate |
| SDD_21 | POST /v1/tax-obligations/{id}/entries | UX08 | body | 201 | candidate |
| GAP_26 | GET /v1/tax-obligations/{id}/entries | UX08 | none | 200 | candidate |
| SDD_22 | POST /v1/tax-entries/{id}/accept | UX08 | body | 200 | candidate |
| SDD_23 | POST /v1/properties/{id}/shares | UX09 | body | 201 | candidate |
| GAP_30 | GET /v1/properties/{id}/shares | UX09 | none | 200 | candidate |
| SDD_24 | POST /v1/shares/{id}/publish | UX09 | body | 200 | blocked_pending_contract |
| SDD_25 | POST /v1/shares/{id}/revoke | UX09 | body | 200 | candidate |
| SDD_26 | GET /v1/public/shares/{token} | UX10 | none | 200 | blocked_pending_contract |
| SDD_27 | POST /v1/shares/{id}/exports | UX09 | body | 202 | blocked_pending_contract |
| SDD_28 | GET /v1/exports/{id} | UX09, UX16 | none | 200 | candidate |
| SDD_29 | POST /v1/properties/{id}/price-observations | UX17 | body | 201 | candidate |
| GAP_34 | GET /v1/properties/{id}/price-observations | UX17 | none | 200 | candidate |
| SDD_30 | POST /v1/governance/policies | UX12 | body | 201 | candidate |
| GAP_36 | GET /v1/governance/policies | UX12 | none | 200 | candidate |
| SDD_31 | POST /v1/governance/policies/{id}/approve | UX12 | body | 200 | candidate |
| SDD_32 | POST /v1/governance/contributions | UX12 | body | 202 | blocked_pending_contract |
| GAP_37 | GET /v1/governance/contributions | UX12 | none | 200 | candidate |
| SDD_33 | POST /v1/governance/contributions/{id}/withdraw | UX12 | body | 202 | blocked_pending_contract |
| SDD_34 | GET /v1/audit-events | UX12 | none | 200 | candidate |
| GAP_01 | GET /v1/me/capabilities | UX02 | none | 200 | candidate |
| GAP_02 | POST /v1/invitations/accept | UX01 | body | 200 | candidate |
| GAP_03 | GET /v1/workspaces/{id}/members | UX11 | none | 200 | candidate |
| GAP_04 | POST /v1/memberships/{id}/revoke | UX11 | body | 200 | candidate |
| GAP_05 | GET /v1/roles | UX11 | none | 200 | candidate |
| GAP_06 | POST /v1/roles | UX11 | body | 201 | candidate |
| GAP_07 | PUT /v1/roles/{id}/permissions | UX11 | body | 200 | candidate |
| GAP_08 | POST /v1/role-grants | UX11 | body | 201 | candidate |
| GAP_09 | POST /v1/role-grants/{id}/revoke | UX11 | body | 200 | candidate |
| GAP_10 | POST /v1/properties/{id}/activate | UX04, UX05 | none | 200 | candidate |
| GAP_11 | GET /v1/properties/{id}/interests | UX05 | none | 200 | candidate |
| GAP_12 | POST /v1/properties/{id}/interests | UX05 | body | 201 | candidate |
| GAP_13 | POST /v1/registry/matches/{id}/review | restricted | body | 200 | restricted_unmapped |
| GAP_14 | GET /v1/workspace/dashboard | UX02 | none | 200 | candidate |
| GAP_15 | POST /v1/documents/{id}/versions/{version}/complete | UX06, UX15 | body | 202 | blocked_pending_contract |
| GAP_17 | GET /v1/documents/{id}/versions/{version} | UX06, UX15 | none | 200 | candidate |
| GAP_19 | PATCH /v1/buildings/{id} | UX05 | body | 200 | candidate |
| GAP_20 | POST /v1/buildings/{id}/archive | UX05 | body | 200 | candidate |
| GAP_22 | PATCH /v1/pois/{id} | UX07, UX15 | body | 200 | candidate |
| GAP_23 | POST /v1/pois/{id}/archive | UX07 | body | 200 | candidate |
| GAP_24 | POST /v1/admin/reference-imports | restricted | body | 201 | restricted_unmapped |
| GAP_25 | POST /v1/admin/reference-imports/{id}/approve | restricted | body | 200 | restricted_unmapped |
| GAP_27 | POST /v1/tax-entries/{id}/reject | UX08 | body | 200 | candidate |
| GAP_28 | POST /v1/tax-obligations/{id}/reminders | UX08 | body | 201 | blocked_pending_contract |
| GAP_29 | POST /v1/shares/{id}/preview | UX09 | body | 200 | candidate |
| GAP_31 | PATCH /v1/shares/{id} | UX09 | body | 200 | candidate |
| GAP_32 | GET /v1/exports/{id}/download | UX16 | none | 200 | blocked_pending_contract |
| GAP_33 | POST /v1/exports/{id}/cancel | UX16 | body | 200 | blocked_pending_contract |
| GAP_35 | POST /v1/price-observations/{id}/correct | UX17 | body | 201 | candidate |
| GAP_38 | POST /v1/governance/policies/{id}/withdraw | UX12 | body | 202 | blocked_pending_contract |
| GAP_39 | GET /v1/audit-events/{id} | UX12 | none | 200 | candidate |
| GAP_40 | POST /v1/ops/support-sessions | restricted | body | 201 | restricted_unmapped |
| GAP_41 | POST /v1/ops/support-sessions/{id}/approve | restricted | body | 200 | restricted_unmapped |
| GAP_42 | POST /v1/ops/tenants/{id}/suspend | restricted | body | 200 | restricted_unmapped |
| GAP_43 | GET /v1/workspaces/{id}/entitlements | UX02, UX11 | none | 200 | candidate |
| GAP_44 | PUT /v1/ops/tenants/{id}/entitlements | restricted | body | 200 | restricted_unmapped |

Machine-readable mapping retains exact parameters, request body and success responses from rc.3, with references resolving against copied OpenAPI. Generic schema limitations and unresolved contracts carry forward. Do not generate production client yet.

## Acceptance FE-A09
Contract test each operation's path, context headers, schema, status, scope denial, version and idempotency requirements. Validate failure payloads; reject unexpected shape. Ensure 78 mappings and zero invented endpoints.
