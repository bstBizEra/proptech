# 10 — Data governance and intelligence

> BPP-SDD-001 | v0.2.0-draft | Phase 1 implementation proposal; future phases are logical contracts. Baseline: BPP-DEV-001 and Phase 1 v0.1.0-alpha.1 (preserved in baseline/).

## Classification and allowed purpose
| Class | Examples | Default |
|---|---|---|
| Public | Approved advert projection, licensed POI | Public only via publication policy |
| Internal | Property type, general business data | Tenant only |
| Confidential | Valuation observations, contracts | Explicit scoped access |
| Restricted | Owner PII, deeds, exact private coordinates, bank records | No shared analytics/training by default |

| Purpose | Required authorization | Output |
|---|---|---|
| Internal processing | Workspace contract and scope | Tenant record |
| Publication | Field allowlist, audience, independent review as required | Immutable snapshot |
| Shared analytics | Reviewed legal basis, source rights, purpose, retention, precision | Minimized projection |
| Model training | Separate affirmative authorization and dataset approval | Versioned training manifest |

## Contribution workflow
1. Default deny; data steward drafts policy, legal basis, evidence, fields, transformations, geographic precision, recipients, retention and withdrawal route.
2. Independent reviewer approves version; gateway validates effective dates and rights against resource and purpose. Tenant permission alone does not establish legal rights.
3. Reference-only event creates pending contribution; fetch allowed source revision, remove identifiers, generalize location, validate schema and re-identification risk. Never copy raw title, contact or loan data into shared data.
4. Persist projected fields in separate analytical storage and lineage record (source revision, policy, transform version, dataset, downstream IDs). Deduplicate by source/purpose/version. Fail closed if policy changes during job.
5. Release aggregates only after disclosure review; proposed minimum 10 independent observations per cohort, suppress sparse cells and differencing attacks. Threshold not anonymity guarantee.
6. Withdrawal blocks new use, queues derived dataset/cache review and purge where applicable, records exceptions, model impact and notification; no promise of retroactive model unlearning.

## Retention and audit
Retention schedules by data class and purpose are pending legal approval. Record access to original deed, export, policy changes, review, withdrawal and admin action. Audit metadata excludes raw evidence and secrets. Legal hold overrides ordinary deletion where legally required; privileged purge is approved, logged and backup-aware. Data residency, cross-border processing, subprocessors and incident notices require legal review before real data. Use synthetic fixtures meanwhile.

## Acceptance
No approved policy → no projection; training denied with analytics-only policy; duplicate event → one contribution; withdrawn policy during queued job → deny; sparse cohort → suppress; lineage traces every exported field; restricted source leakage tests; withdrawal impact review and evidence.
