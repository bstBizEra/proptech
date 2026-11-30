# BE-05 — Repository and data access

> BPP-BE-001 | v1.0.0-rc.5 | Candidate, not approved or runtime verified.

| Table | Owner | Scope | Referenced by |
| --- | --- | --- | --- |
| iam.identities | M01 | restricted global/reference | M01 |
| iam.tenants | M02 | restricted global/reference | M16, M02 |
| iam.memberships | M02 | tenant-qualified | M16, M02 |
| iam.positions | M03 | tenant-qualified | M03 |
| iam.member_positions | M03 | tenant-qualified | M03 |
| iam.roles | M03 | tenant-qualified | M03, M02 |
| iam.permissions | M03 | restricted global/reference | M03 |
| iam.role_permissions | M03 | tenant-qualified | M03 |
| iam.entitlements | M17 | tenant-qualified | M17, M02 |
| iam.invitations | M02 | tenant-qualified | M02 |
| ref.admin_units | M09 | restricted global/reference | M09 |
| ref.offices | M09 | restricted global/reference | M09 |
| registry.property_identity | M04 | restricted global/reference | M04 |
| registry.identity_lineage | M04 | restricted global/reference | M04 |
| property.records | M04 | tenant-qualified | M05, M04 |
| iam.role_grants | M03 | tenant-qualified | M03 |
| registry.identity_links | M04 | tenant-qualified | M04 |
| property.parties | M04 | tenant-qualified | M04 |
| property.interests | M04 | tenant-qualified | M04 |
| property.buildings | M07 | tenant-qualified | M07, M05 |
| property.geometries | M08 | tenant-qualified | M08, M05 |
| property.pois | M08 | tenant-qualified | M08 |
| property.price_observations | M13 | tenant-qualified | M13, M05 |
| docs.documents | M06 | tenant-qualified | M06, M05 |
| docs.versions | M06 | tenant-qualified | M06 |
| docs.extracted_fields | M06 | tenant-qualified | M06 |
| tax.obligations | M10 | tenant-qualified | M10, M05 |
| tax.entries | M10 | tenant-qualified | M10 |
| tax.reminders | M10 | tenant-qualified | M10 |
| governance.policies | M14 | tenant-qualified | M14, M11 |
| publication.shares | M11 | tenant-qualified | M05, M11 |
| publication.share_recipients | M11 | tenant-qualified | M11 |
| publication.snapshots | M11 | tenant-qualified | M12, M11 |
| publication.exports | M12 | tenant-qualified | M12 |
| governance.contributions | M14 | tenant-qualified | M14 |
| governance.audit_events | M15 | tenant-qualified | M15, M16 |
| integration.outbox | M15 | tenant-qualified | M15, M14 |
| integration.idempotency | M15 | tenant-qualified | M15 |
| integration.consumer_receipts | M15 | tenant-qualified | M15, M14 |

Each registry entry contains original DDL for column/constraint reference. Physical SQL remains authoritative pending approved migration. Tenant repositories require verified context and composite tenant/resource key for every read/write, including parent joins. Never accept unscoped findById; parameterize all values; allowlist sort columns and bound pagination. Global tables only via reference or identity/registry brokers as approved. Append-only ledgers, lineage, audit, snapshots and observations follow dedicated commands; do not expose generic delete/update. M15 provides transaction-bound append/receipt interfaces. Store decimal values without floating point conversion. PostGIS geometry validated and spatial index used; use geography for meters. Integration tests use actual PostgreSQL/PostGIS restricted login and assert FK/RLS, constraints and query plans. No ORM selected.
