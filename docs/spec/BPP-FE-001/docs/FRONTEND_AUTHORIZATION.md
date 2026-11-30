# FE-06 — Frontend authority mapping

> BPP-FE-001 | v1.0.0-rc.4 | Candidate only | Phase 1 | Sources: BPP-UX-001, BPP-CONTRACT-001 rc.3, BPP-BASE-001, BPP-G0-001 and BPP-ENG/OPS-001. No runtime or stakeholder approval.

## Policy
Use server-derived capabilities and exact operation authority from rc.3, not guessed roles. Capability availability does not prove resource scope or state; every server/API command reevaluates. UI hides actions when capability unknown/denied; disabled affordance only where safe reason can be displayed. Do not request forbidden tabs or prefetch hidden components. A screen's set of actions is not an AND permission gate: read vs edit vs approval independent. Sensitive self-approval prohibited. Broker contexts require explicit service provisioning. All operations remain pending approval; restricted operations are not exposed as tenant UI.

| Operation | Primary permission | Context | Screens | Disposition |
| --- | --- | --- | --- | --- |
| SDD_01 | identity.self | identity_broker | UX01 | candidate |
| SDD_02 | workspace.create | identity_broker | UX01 | candidate |
| SDD_03 | membership.manage | tenant | UX11 | candidate |
| SDD_04 | property.read | tenant | UX03 | candidate |
| SDD_05 | property.create | tenant | UX04 | candidate |
| SDD_06 | property.read | tenant | UX05, UX15 | candidate |
| SDD_07 | property.edit | tenant | UX04, UX05, UX15 | candidate |
| SDD_08 | property.archive | tenant | UX05 | candidate |
| SDD_09 | property.edit | tenant | UX05 | candidate |
| GAP_18 | property.read | tenant | UX05 | candidate |
| SDD_10 | geometry.edit | tenant | UX04, UX07, UX15 | blocked_pending_contract |
| GAP_21 | property.read | tenant | UX05, UX07, UX15 | candidate |
| SDD_11 | reference.read | tenant | UX07, UX14 | candidate |
| SDD_12 | reference.read | tenant | UX07, UX14 | candidate |
| SDD_13 | property.read | tenant | UX07, UX15 | candidate |
| SDD_14 | poi.edit | tenant | UX07, UX15 | candidate |
| SDD_15 | document.upload | tenant | UX04, UX06, UX15 | blocked_pending_contract |
| GAP_16 | document.upload | tenant | UX06 | candidate |
| SDD_16 | document.upload | tenant | UX06, UX15 | blocked_pending_contract |
| SDD_17 | document.original.read | tenant | UX06 | blocked_pending_contract |
| SDD_18 | document.review | tenant | UX06 | candidate |
| SDD_19 | tax.read | tenant | UX08 | candidate |
| SDD_20 | tax.entry.record | tenant | UX08 | candidate |
| SDD_21 | tax.entry.record | tenant | UX08 | candidate |
| GAP_26 | tax.read | tenant | UX08 | candidate |
| SDD_22 | tax.entry.approve | tenant | UX08 | candidate |
| SDD_23 | share.draft | tenant | UX09 | candidate |
| GAP_30 | share.draft | tenant | UX09 | candidate |
| SDD_24 | share.publish | tenant | UX09 | blocked_pending_contract |
| SDD_25 | share.revoke | tenant | UX09 | candidate |
| SDD_26 | publication.resolve | public_broker | UX10 | blocked_pending_contract |
| SDD_27 | export.pdf | tenant | UX09 | blocked_pending_contract |
| SDD_28 | export.pdf | tenant | UX09, UX16 | candidate |
| SDD_29 | price.observe | tenant | UX17 | candidate |
| GAP_34 | property.read | tenant | UX17 | candidate |
| SDD_30 | policy.draft | tenant | UX12 | candidate |
| GAP_36 | policy.draft | tenant | UX12 | candidate |
| SDD_31 | policy.approve | tenant | UX12 | candidate |
| SDD_32 | contribution.request | tenant | UX12 | blocked_pending_contract |
| GAP_37 | contribution.request | tenant | UX12 | candidate |
| SDD_33 | contribution.withdraw | tenant | UX12 | blocked_pending_contract |
| SDD_34 | audit.read | tenant | UX12 | candidate |
| GAP_01 | membership.read | tenant | UX02 | candidate |
| GAP_02 | identity.invitation.accept | identity_broker | UX01 | candidate |
| GAP_03 | membership.manage | tenant | UX11 | candidate |
| GAP_04 | membership.manage | tenant | UX11 | candidate |
| GAP_05 | roles.manage | tenant | UX11 | candidate |
| GAP_06 | roles.manage | tenant | UX11 | candidate |
| GAP_07 | roles.manage | tenant | UX11 | candidate |
| GAP_08 | roles.manage | tenant | UX11 | candidate |
| GAP_09 | roles.manage | tenant | UX11 | candidate |
| GAP_10 | property.edit | tenant | UX04, UX05 | candidate |
| GAP_11 | property.read | tenant | UX05 | candidate |
| GAP_12 | property.edit | tenant | UX05 | candidate |
| GAP_13 | registry.match.review | privileged_broker | none | restricted_unmapped |
| GAP_14 | property.read | tenant | UX02 | candidate |
| GAP_15 | document.upload | tenant | UX06, UX15 | blocked_pending_contract |
| GAP_17 | document.upload | tenant | UX06, UX15 | candidate |
| GAP_19 | property.edit | tenant | UX05 | candidate |
| GAP_20 | property.edit | tenant | UX05 | candidate |
| GAP_22 | poi.edit | tenant | UX07, UX15 | candidate |
| GAP_23 | poi.edit | tenant | UX07 | candidate |
| GAP_24 | reference.manage | privileged_broker | none | restricted_unmapped |
| GAP_25 | reference.manage | privileged_broker | none | restricted_unmapped |
| GAP_27 | tax.entry.approve | tenant | UX08 | candidate |
| GAP_28 | tax.entry.record | tenant | UX08 | blocked_pending_contract |
| GAP_29 | share.draft | tenant | UX09 | candidate |
| GAP_31 | share.draft | tenant | UX09 | candidate |
| GAP_32 | export.pdf | tenant | UX16 | blocked_pending_contract |
| GAP_33 | export.pdf | tenant | UX16 | blocked_pending_contract |
| GAP_35 | price.observe | tenant | UX17 | candidate |
| GAP_38 | policy.approve | tenant | UX12 | blocked_pending_contract |
| GAP_39 | audit.read | tenant | UX12 | candidate |
| GAP_40 | platform.support | privileged_broker | none | restricted_unmapped |
| GAP_41 | platform.support.approve | privileged_broker | none | restricted_unmapped |
| GAP_42 | platform.tenant.manage | privileged_broker | none | restricted_unmapped |
| GAP_43 | membership.read | tenant | UX02, UX11 | candidate |
| GAP_44 | entitlement.manage | privileged_broker | none | restricted_unmapped |

## Acceptance FE-A06
For each mapped action test authorized user, denied capability, foreign resource, expired membership and direct BFF invocation. UI hiding alone never passes. Grouped read authority and role seeds unresolved; do not grant from this table.
