# BE-03 — Domain service architecture

> BPP-BE-001 | v1.0.0-rc.5 | Candidate, not approved or runtime verified.

| Module | Service | Owned tables | Operations | Dependencies (source) |
| --- | --- | --- | --- | --- |
| M01 | Identity Management | iam.identities | SDD_01 | G0 |
| M02 | Workspace Management | iam.tenants, iam.memberships, iam.invitations | SDD_02, SDD_03, GAP_02, GAP_03, GAP_04 | M01 |
| M03 | Role Authority Management | iam.positions, iam.member_positions, iam.roles, iam.permissions, iam.role_permissions, iam.role_grants | GAP_01, GAP_05, GAP_06, GAP_07, GAP_08, GAP_09 | M01,M02 |
| M04 | Property Registry | registry.property_identity, registry.identity_lineage, registry.identity_links, property.records, property.parties, property.interests | SDD_05, SDD_07, SDD_08, GAP_10, GAP_11, GAP_12, GAP_13 | M02,M03 |
| M05 | Property 360 | None (read composition) | SDD_04, SDD_06, GAP_14 | M04 |
| M06 | Land Title Management | docs.documents, docs.versions, docs.extracted_fields | SDD_15, SDD_16, SDD_17, SDD_18, GAP_15, GAP_16, GAP_17 | M04 |
| M07 | Building Management | property.buildings | SDD_09, GAP_18, GAP_19, GAP_20 | M04 |
| M08 | Gis Poi Management | property.geometries, property.pois | SDD_10, SDD_13, SDD_14, GAP_21, GAP_22, GAP_23 | M04,M09 (POI only) |
| M09 | Administrative Directory | ref.admin_units, ref.offices | SDD_11, SDD_12, GAP_24, GAP_25 | G0,M03 |
| M10 | Land Tax Management | tax.obligations, tax.entries, tax.reminders | SDD_19, SDD_20, SDD_21, SDD_22, GAP_26, GAP_27, GAP_28 | M04,M06,M09 |
| M11 | Property Sharing | publication.shares, publication.share_recipients, publication.snapshots | SDD_23, SDD_24, SDD_25, SDD_26, GAP_29, GAP_30, GAP_31 | M04,M06,M08,M14 |
| M12 | Pdf Qr Generation | publication.exports | SDD_27, SDD_28, GAP_32, GAP_33 | M11,M06 |
| M13 | Price Observation | property.price_observations | SDD_29, GAP_34, GAP_35 | M04 |
| M14 | Intelligence Gateway | governance.policies, governance.contributions | SDD_30, SDD_31, SDD_32, SDD_33, GAP_36, GAP_37, GAP_38 | M03,M15 (foundation); M04 (projection) |
| M15 | Audit Management | governance.audit_events, integration.outbox, integration.idempotency, integration.consumer_receipts | SDD_34, GAP_39 | M01 (foundation) |
| M16 | Platform Administration | None (read composition) | GAP_40, GAP_41, GAP_42 | M03,M15 |
| M17 | Subscription Entitlements | iam.entitlements | GAP_43, GAP_44 | M02,M03,M15 |

## Cross-module coordination
M02 owns workspace lifecycle; calls M03/M17 bootstrap ports within a single unit of work. M04 owns property writes, M05 composes authorized read projections; no privileged aggregate. M06/M07/M08/M10/M11/M13 resolve parent via M04 public port. M12 consumes immutable M11 snapshots and rechecks revocation. M14 owns policies/contributions; M15 owns audit/outbox/idempotency infrastructure. M16 commands privileged tenant actions through M02; no direct writes. Bootstrap interfaces M14/M15/M03 precede dependent implementations; source dependency cycles/checkpoints must be approved at G0, not silently removed. M09 global reference modifications use restricted import broker. For each port define input, authorization, transaction ownership and test doubles at module task 01; no service-to-service HTTP within monolith.
