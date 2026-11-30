# 03 — Database ERD

> BPP-SDD-001 | v0.2.0-draft | Phase 1 implementation proposal; future phases are logical contracts. Baseline: BPP-DEV-001 and Phase 1 v0.1.0-alpha.1 (preserved in baseline/).

## Phase 1 physical relationships
Diagrams split by domain for readability. Lines show reference direction, not necessarily mandatory participation (nullable FKs are identified in schema). Full column detail is in DATABASE_SCHEMA.md.

### iam, ref
```mermaid
erDiagram
    iam_identities {
        uuid id PK
        timestamptz created_at
    }
    iam_tenants {
        uuid id PK
        timestamptz created_at
    }
    iam_memberships {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    iam_positions {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    iam_member_positions {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    iam_roles {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    iam_permissions {
        uuid id PK
        timestamptz created_at
    }
    iam_role_permissions {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    iam_entitlements {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    iam_invitations {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    ref_admin_units {
        uuid id PK
        timestamptz created_at
    }
    ref_offices {
        uuid id PK
        timestamptz created_at
    }
    iam_role_grants {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    property_records {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    iam_tenants ||--o{ iam_memberships : tenant
    iam_identities ||--o{ iam_memberships : reference
    iam_tenants ||--o{ iam_positions : tenant
    iam_tenants ||--o{ iam_member_positions : tenant
    iam_memberships ||--o{ iam_member_positions : reference
    iam_positions ||--o{ iam_member_positions : reference
    iam_tenants ||--o{ iam_roles : tenant
    iam_tenants ||--o{ iam_role_permissions : tenant
    iam_permissions ||--o{ iam_role_permissions : reference
    iam_roles ||--o{ iam_role_permissions : reference
    iam_tenants ||--o{ iam_entitlements : tenant
    iam_tenants ||--o{ iam_invitations : tenant
    ref_admin_units ||--o{ ref_admin_units : reference
    ref_admin_units ||--o{ ref_offices : reference
    iam_tenants ||--o{ iam_role_grants : tenant
    iam_memberships ||--o{ iam_role_grants : reference
    iam_roles ||--o{ iam_role_grants : reference
    property_records ||--o{ iam_role_grants : reference
```

### registry, property
```mermaid
erDiagram
    registry_property_identity {
        uuid id PK
        timestamptz created_at
    }
    registry_identity_lineage {
        uuid id PK
        timestamptz created_at
    }
    property_records {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    registry_identity_links {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    property_parties {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    property_interests {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    property_buildings {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    property_geometries {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    property_pois {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    property_price_observations {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    iam_identities {
        uuid id PK
        timestamptz created_at
    }
    iam_tenants {
        uuid id PK
        timestamptz created_at
    }
    ref_admin_units {
        uuid id PK
        timestamptz created_at
    }
    registry_property_identity ||--o{ registry_identity_lineage : reference
    iam_identities ||--o{ registry_identity_lineage : reference
    iam_tenants ||--o{ property_records : tenant
    ref_admin_units ||--o{ property_records : reference
    iam_tenants ||--o{ registry_identity_links : tenant
    registry_property_identity ||--o{ registry_identity_links : reference
    iam_identities ||--o{ registry_identity_links : reference
    property_records ||--o{ registry_identity_links : reference
    iam_tenants ||--o{ property_parties : tenant
    iam_tenants ||--o{ property_interests : tenant
    property_records ||--o{ property_interests : reference
    property_parties ||--o{ property_interests : reference
    iam_tenants ||--o{ property_buildings : tenant
    property_records ||--o{ property_buildings : reference
    iam_tenants ||--o{ property_geometries : tenant
    property_records ||--o{ property_geometries : reference
    iam_tenants ||--o{ property_pois : tenant
    property_records ||--o{ property_pois : reference
    iam_tenants ||--o{ property_price_observations : tenant
    property_records ||--o{ property_price_observations : reference
```

### docs, tax
```mermaid
erDiagram
    docs_documents {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    docs_versions {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    docs_extracted_fields {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    tax_obligations {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    tax_entries {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    tax_reminders {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    iam_tenants {
        uuid id PK
        timestamptz created_at
    }
    property_records {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    iam_identities {
        uuid id PK
        timestamptz created_at
    }
    iam_tenants ||--o{ docs_documents : tenant
    property_records ||--o{ docs_documents : reference
    iam_tenants ||--o{ docs_versions : tenant
    iam_identities ||--o{ docs_versions : reference
    docs_documents ||--o{ docs_versions : reference
    iam_tenants ||--o{ docs_extracted_fields : tenant
    iam_identities ||--o{ docs_extracted_fields : reference
    docs_versions ||--o{ docs_extracted_fields : reference
    iam_tenants ||--o{ tax_obligations : tenant
    property_records ||--o{ tax_obligations : reference
    iam_tenants ||--o{ tax_entries : tenant
    tax_obligations ||--o{ tax_entries : reference
    docs_versions ||--o{ tax_entries : reference
    iam_tenants ||--o{ tax_reminders : tenant
    tax_obligations ||--o{ tax_reminders : reference
```

### publication, governance, integration
```mermaid
erDiagram
    governance_policies {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    publication_shares {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    publication_share_recipients {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    publication_snapshots {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    publication_exports {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    governance_contributions {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    governance_audit_events {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    integration_outbox {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    integration_idempotency {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    integration_consumer_receipts {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    iam_tenants {
        uuid id PK
        timestamptz created_at
    }
    iam_identities {
        uuid id PK
        timestamptz created_at
    }
    property_records {
        uuid id PK
        uuid tenant_id PK,FK
        timestamptz created_at
    }
    iam_tenants ||--o{ governance_policies : tenant
    iam_identities ||--o{ governance_policies : reference
    iam_tenants ||--o{ publication_shares : tenant
    iam_identities ||--o{ publication_shares : reference
    property_records ||--o{ publication_shares : reference
    iam_tenants ||--o{ publication_share_recipients : tenant
    iam_identities ||--o{ publication_share_recipients : reference
    publication_shares ||--o{ publication_share_recipients : reference
    iam_tenants ||--o{ publication_snapshots : tenant
    iam_identities ||--o{ publication_snapshots : reference
    publication_shares ||--o{ publication_snapshots : reference
    governance_policies ||--o{ publication_snapshots : reference
    iam_tenants ||--o{ publication_exports : tenant
    iam_identities ||--o{ publication_exports : reference
    publication_snapshots ||--o{ publication_exports : reference
    iam_tenants ||--o{ governance_contributions : tenant
    property_records ||--o{ governance_contributions : reference
    governance_policies ||--o{ governance_contributions : reference
    iam_tenants ||--o{ governance_audit_events : tenant
    iam_identities ||--o{ governance_audit_events : reference
    iam_tenants ||--o{ integration_outbox : tenant
    iam_identities ||--o{ integration_outbox : reference
    iam_tenants ||--o{ integration_idempotency : tenant
    iam_identities ||--o{ integration_idempotency : reference
    iam_tenants ||--o{ integration_consumer_receipts : tenant
```

## Phases 2–5 logical ERD (not migrations)
```mermaid
erDiagram
    property_records ||--o{ valuation_cases : subject
    valuation_cases ||--o{ valuation_versions : revisions
    valuation_versions ||--o{ valuation_adjustments : adjustments
    valuation_versions ||--o{ valuation_comparable_links : evidence
    valuation_versions ||--o{ valuation_approvals : reviews
    property_records ||--o{ finance_pledges : collateral
    valuation_versions ||--o{ finance_pledges : approved_value
    finance_pledges ||--o{ finance_pledge_exposures : allocation
    finance_exposures ||--o{ finance_pledge_exposures : exposure
    finance_pledges ||--o{ finance_recovery_cases : recovery
    development_projects ||--o{ development_inventory : contains
    property_records ||--o{ development_inventory : parcel
    market_sources ||--o{ market_observations : provenance
    market_observations ||--o{ market_listing_matches : deduplication
    market_listings ||--o{ market_listing_matches : listing
    market_observations ||--o{ market_transaction_evidence : supports
    market_index_series ||--o{ market_index_points : history
    market_observations ||--o{ valuation_comparable_links : evidence
    governance_contributions ||--o{ intelligence_dataset_members : authorized_input
    intelligence_datasets ||--o{ intelligence_dataset_members : membership
    intelligence_datasets ||--o{ intelligence_features : derived
    intelligence_datasets ||--o{ intelligence_model_runs : training_input
    intelligence_model_versions ||--o{ intelligence_model_runs : version
    intelligence_model_versions ||--o{ intelligence_predictions : outputs
    property_records ||--o{ intelligence_predictions : authorized_subject
    registry_property_identity ||--o{ intelligence_graph_nodes : controlled_identity
    intelligence_graph_nodes ||--o{ intelligence_graph_edges : source
    intelligence_graph_nodes ||--o{ intelligence_graph_edges : target
```
| Future entity | Key attributes beyond ID / tenant where applicable |
|---|---|
| valuation.cases | property_id, requested_by, purpose, status |
| valuation.versions | case_id, effective_date, method_version, value_type, amount, currency, confidence, status |
| valuation.adjustments | version_id, factor, input, adjustment, rationale |
| valuation.comparable_links | version_id, authorized observation reference, weight, distance |
| valuation.approvals | version_id, reviewer, decision, timestamp |
| finance.pledges | property_id, approved valuation version, priority, status, external ref |
| finance.exposures | institution loan reference, outstanding amount, currency, as_of |
| finance.pledge_exposures | pledge_id, exposure_id, allocated amount, priority |
| finance.recovery_cases | pledge_id, stage, evidence, disposition |
| development.projects | name, status, owner scope, budget |
| development.inventory | project_id, property_id, stage, lineage |
| market.sources | rights evidence, source type, retention, license |
| market.observations | source_id, price type, amount, currency, area, coarse geography, observed date |
| market.listings / listing_matches | deduplication identity, observation link, confidence |
| market.transaction_evidence | observation_id, verified amount, date, evidence rights |
| market.index_series / index_points | geography, segment, methodology, period, value, sample count |
| intelligence.datasets / dataset_members | purpose, policy manifest, contribution_id, version |
| intelligence.features | dataset_id, feature definition version, time, quality |
| intelligence.model_versions / model_runs | algorithm, dataset version, evaluation, approval, status |
| intelligence.predictions | model_version_id, authorized property reference, estimate, interval, timestamp |
| intelligence.graph_nodes / graph_edges | permitted entity reference, relationship, evidence, policy version |
All future tenant-private relationships use composite tenant-qualified references. Shared market and intelligence records are purpose-scoped projections, not unrestricted cross-tenant joins. Cross-domain analytical references are broker-mediated; diagram describes logical relationships, not literal FKs across trust boundaries.
