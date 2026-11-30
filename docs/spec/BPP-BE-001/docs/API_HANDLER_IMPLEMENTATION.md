# BE-09 — API handler implementation

> BPP-BE-001 | v1.0.0-rc.5 | Candidate, not approved or runtime verified.

| Operation | Method/path | Owner | Action | Context | FE disposition |
| --- | --- | --- | --- | --- | --- |
| SDD_01 | GET /v1/me/workspaces | M01 | identity.self | identity_broker | candidate |
| SDD_02 | POST /v1/workspaces | M02 | workspace.create | identity_broker | candidate |
| SDD_03 | POST /v1/workspaces/{id}/invitations | M02 | membership.manage | tenant | candidate |
| SDD_04 | GET /v1/properties | M05 | property.read | tenant | candidate |
| SDD_05 | POST /v1/properties | M04 | property.create | tenant | candidate |
| SDD_06 | GET /v1/properties/{id} | M05 | property.read | tenant | candidate |
| SDD_07 | PATCH /v1/properties/{id} | M04 | property.edit | tenant | candidate |
| SDD_08 | POST /v1/properties/{id}/archive | M04 | property.archive | tenant | candidate |
| SDD_09 | POST /v1/properties/{id}/buildings | M07 | property.edit | tenant | candidate |
| GAP_18 | GET /v1/properties/{id}/buildings | M07 | property.read | tenant | candidate |
| SDD_10 | PUT /v1/properties/{id}/geometry | M08 | geometry.edit | tenant | blocked_pending_contract |
| GAP_21 | GET /v1/properties/{id}/geometry | M08 | property.read | tenant | candidate |
| SDD_11 | GET /v1/admin-units | M09 | reference.read | tenant | candidate |
| SDD_12 | GET /v1/offices | M09 | reference.read | tenant | candidate |
| SDD_13 | GET /v1/pois | M08 | property.read | tenant | candidate |
| SDD_14 | POST /v1/pois | M08 | poi.edit | tenant | candidate |
| SDD_15 | POST /v1/properties/{id}/documents | M06 | document.upload | tenant | blocked_pending_contract |
| GAP_16 | GET /v1/properties/{id}/documents | M06 | document.upload | tenant | candidate |
| SDD_16 | POST /v1/documents/{id}/versions | M06 | document.upload | tenant | blocked_pending_contract |
| SDD_17 | GET /v1/documents/{id}/versions/{version}/download | M06 | document.original.read | tenant | blocked_pending_contract |
| SDD_18 | POST /v1/documents/{id}/fields/review | M06 | document.review | tenant | candidate |
| SDD_19 | GET /v1/properties/{id}/tax-obligations | M10 | tax.read | tenant | candidate |
| SDD_20 | POST /v1/properties/{id}/tax-obligations | M10 | tax.entry.record | tenant | candidate |
| SDD_21 | POST /v1/tax-obligations/{id}/entries | M10 | tax.entry.record | tenant | candidate |
| GAP_26 | GET /v1/tax-obligations/{id}/entries | M10 | tax.read | tenant | candidate |
| SDD_22 | POST /v1/tax-entries/{id}/accept | M10 | tax.entry.approve | tenant | candidate |
| SDD_23 | POST /v1/properties/{id}/shares | M11 | share.draft | tenant | candidate |
| GAP_30 | GET /v1/properties/{id}/shares | M11 | share.draft | tenant | candidate |
| SDD_24 | POST /v1/shares/{id}/publish | M11 | share.publish | tenant | blocked_pending_contract |
| SDD_25 | POST /v1/shares/{id}/revoke | M11 | share.revoke | tenant | candidate |
| SDD_26 | GET /v1/public/shares/{token} | M11 | publication.resolve | public_broker | blocked_pending_contract |
| SDD_27 | POST /v1/shares/{id}/exports | M12 | export.pdf | tenant | blocked_pending_contract |
| SDD_28 | GET /v1/exports/{id} | M12 | export.pdf | tenant | candidate |
| SDD_29 | POST /v1/properties/{id}/price-observations | M13 | price.observe | tenant | candidate |
| GAP_34 | GET /v1/properties/{id}/price-observations | M13 | property.read | tenant | candidate |
| SDD_30 | POST /v1/governance/policies | M14 | policy.draft | tenant | candidate |
| GAP_36 | GET /v1/governance/policies | M14 | policy.draft | tenant | candidate |
| SDD_31 | POST /v1/governance/policies/{id}/approve | M14 | policy.approve | tenant | candidate |
| SDD_32 | POST /v1/governance/contributions | M14 | contribution.request | tenant | blocked_pending_contract |
| GAP_37 | GET /v1/governance/contributions | M14 | contribution.request | tenant | candidate |
| SDD_33 | POST /v1/governance/contributions/{id}/withdraw | M14 | contribution.withdraw | tenant | blocked_pending_contract |
| SDD_34 | GET /v1/audit-events | M15 | audit.read | tenant | candidate |
| GAP_01 | GET /v1/me/capabilities | M03 | membership.read | tenant | candidate |
| GAP_02 | POST /v1/invitations/accept | M02 | identity.invitation.accept | identity_broker | candidate |
| GAP_03 | GET /v1/workspaces/{id}/members | M02 | membership.manage | tenant | candidate |
| GAP_04 | POST /v1/memberships/{id}/revoke | M02 | membership.manage | tenant | candidate |
| GAP_05 | GET /v1/roles | M03 | roles.manage | tenant | candidate |
| GAP_06 | POST /v1/roles | M03 | roles.manage | tenant | candidate |
| GAP_07 | PUT /v1/roles/{id}/permissions | M03 | roles.manage | tenant | candidate |
| GAP_08 | POST /v1/role-grants | M03 | roles.manage | tenant | candidate |
| GAP_09 | POST /v1/role-grants/{id}/revoke | M03 | roles.manage | tenant | candidate |
| GAP_10 | POST /v1/properties/{id}/activate | M04 | property.edit | tenant | candidate |
| GAP_11 | GET /v1/properties/{id}/interests | M04 | property.read | tenant | candidate |
| GAP_12 | POST /v1/properties/{id}/interests | M04 | property.edit | tenant | candidate |
| GAP_13 | POST /v1/registry/matches/{id}/review | M04 | registry.match.review | privileged_broker | restricted_unmapped |
| GAP_14 | GET /v1/workspace/dashboard | M05 | property.read | tenant | candidate |
| GAP_15 | POST /v1/documents/{id}/versions/{version}/complete | M06 | document.upload | tenant | blocked_pending_contract |
| GAP_17 | GET /v1/documents/{id}/versions/{version} | M06 | document.upload | tenant | candidate |
| GAP_19 | PATCH /v1/buildings/{id} | M07 | property.edit | tenant | candidate |
| GAP_20 | POST /v1/buildings/{id}/archive | M07 | property.edit | tenant | candidate |
| GAP_22 | PATCH /v1/pois/{id} | M08 | poi.edit | tenant | candidate |
| GAP_23 | POST /v1/pois/{id}/archive | M08 | poi.edit | tenant | candidate |
| GAP_24 | POST /v1/admin/reference-imports | M09 | reference.manage | privileged_broker | restricted_unmapped |
| GAP_25 | POST /v1/admin/reference-imports/{id}/approve | M09 | reference.manage | privileged_broker | restricted_unmapped |
| GAP_27 | POST /v1/tax-entries/{id}/reject | M10 | tax.entry.approve | tenant | candidate |
| GAP_28 | POST /v1/tax-obligations/{id}/reminders | M10 | tax.entry.record | tenant | blocked_pending_contract |
| GAP_29 | POST /v1/shares/{id}/preview | M11 | share.draft | tenant | candidate |
| GAP_31 | PATCH /v1/shares/{id} | M11 | share.draft | tenant | candidate |
| GAP_32 | GET /v1/exports/{id}/download | M12 | export.pdf | tenant | blocked_pending_contract |
| GAP_33 | POST /v1/exports/{id}/cancel | M12 | export.pdf | tenant | blocked_pending_contract |
| GAP_35 | POST /v1/price-observations/{id}/correct | M13 | price.observe | tenant | candidate |
| GAP_38 | POST /v1/governance/policies/{id}/withdraw | M14 | policy.approve | tenant | blocked_pending_contract |
| GAP_39 | GET /v1/audit-events/{id} | M15 | audit.read | tenant | candidate |
| GAP_40 | POST /v1/ops/support-sessions | M16 | platform.support | privileged_broker | restricted_unmapped |
| GAP_41 | POST /v1/ops/support-sessions/{id}/approve | M16 | platform.support.approve | privileged_broker | restricted_unmapped |
| GAP_42 | POST /v1/ops/tenants/{id}/suspend | M16 | platform.tenant.manage | privileged_broker | restricted_unmapped |
| GAP_43 | GET /v1/workspaces/{id}/entitlements | M17 | membership.read | tenant | candidate |
| GAP_44 | PUT /v1/ops/tenants/{id}/entitlements | M17 | entitlement.manage | privileged_broker | restricted_unmapped |

## Handler contract
Each registry record preserves request, success response, parameters, screen mappings and error statuses from FE/CT. Bind exactly one handler per operation; validate contract before authorization-dependent mutation; use fixed allowlist and explicit status mapper. Validate response schemas and field projections; never leak database error or token. If-Match and Idempotency-Key follow operation-specific requirements. No arbitrary proxy; all operations runtime_enabled=false until admitted. 401 invalid identity, 403 safe denial, 404 concealed existence, 409 conflicts, 422 invalid values, 428 missing precondition, 429 rate limit, 503 unavailable. Review operation-specific codes before release. For document/PDF stream use approved broker and no-store; not generic JSON handling. Missing physical persistence means affected handler stays disabled.
