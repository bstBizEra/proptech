# PropTech by BST — Product Charter

**Stage 1 discovery artifact** · WP-0003 · 2026-08-19
**Provenance tags:** `[MANDATE]` operator-issued Master Mandate §2 · `[DESIGN-DOC]` operator-delivered design documents · `[TF-001]` ratified technology freeze · `[WORKSPACE]` observed in the operator's adjacent repositories (internal signal, not market proof) · `[UNVERIFIED]` external fact requiring resolution — never to be treated as true.

## Vision

A trusted property intelligence platform for the Lao PDR that transforms fragmented property, land-title deed, ownership, document, location, and market information into structured, traceable, secure, decision-ready digital records — with transparent, reproducible, *indicative* valuation. `[MANDATE]`

**What it is not (binding boundary, Mandate §4.2):** not a certified valuation, not proof of ownership, not a land registry replacement, not legal/credit/investment/regulatory approval.

## Problem statements

| # | Problem | Evidence |
| --- | --- | --- |
| P1 | Property information in the Lao PDR is fragmented across paper title deeds, personal documents, photos, and unstructured listings; no structured, verifiable digital asset record exists for ordinary owners | `[MANDATE]` §2; `[DESIGN-DOC]` land-title DB design exists precisely to structure the paper deed's Sections 01–08 |
| P2 | Owners and institutions lack a transparent, repeatable way to estimate property value; estimates are ad-hoc, opaque, and non-reproducible | `[DESIGN-DOC]` asset-evaluation-flow: entire §6 calculation-transparency design; `[MANDATE]` valuation-reproducibility invariant |
| P3 | Institutions (MFIs, banks) evaluating property collateral repeat manual data capture per case with no durable asset record or audit trail | `[WORKSPACE]` a prior BST pilot portal for an MFI tenant with an asset-evaluation case workflow was built and tested in the bstLDM project — internal evidence that this workflow demand was worth building for once already; current institutional demand `[UNVERIFIED]` (EF-04) |
| P4 | Title-deed data capture is error-prone and unverifiable when done ad-hoc: duplicate entry, misread identifiers, no source-image linkage | `[DESIGN-DOC]` DB design §34 duplicate detection, §19 OCR-evidence chain, §35 field-level verification exist as designed countermeasures |

## Stakeholders and users

| Who | Role | Jobs-to-be-done |
| --- | --- | --- |
| Individual property owners (Lao PDR) | Primary user | Register my asset digitally; get an indicative value; keep documents and title reference in one place; share controlled access when I need a loan |
| Organizations owning property | Primary user | Same as above at entity scale; representative-operated |
| Valuation officers / appraisers | Professional user (Release 2+) | Review, adjust, and disposition valuations with full input transparency |
| MFI / bank credit officers | Institutional user (Release 2+) | Receive a structured, auditable asset dossier instead of paper; `[UNVERIFIED]` EF-04 |
| BST (operator) | Sponsor, platform operator | Operate a governed, evidence-driven product; `[MANDATE]` |
| Government land registry | Boundary actor — never integrated without authority | System-of-record for legal title; PropTech references, never mutates `[MANDATE]` §4.2 |

## Journeys

**Current state** `[DESIGN-DOC, inferred]`: paper deed in a drawer → photos on a phone → value = asking a broker or guessing from listings → for loans: bring paper to the branch, wait for opaque manual valuation, repeat everything at the next institution.

**Target state** `[DESIGN-DOC]` (asset-evaluation-flow §1): register → verify contact → profile → create/claim asset → enter asset data → upload ownership evidence → evaluation request → validation → baseline calculation → adjustments → transparent result with range/confidence/limitations → save to portfolio; every step audited, every valuation immutable and reproducible.

## Value proposition and intended business outcomes

- For owners: one trusted digital record + a free/low-cost indicative value with visible reasoning. `[DESIGN-DOC]`
- For institutions: decision-ready, auditable asset dossiers; reduced repeat capture. `[UNVERIFIED]` until EF-04 resolves.
- For BST: the platform position in Lao property data; concrete monetization model `[UNVERIFIED]` (EF-07 — operator decision at PRD).

## Measurable product success indicators

Definitions fixed now; numeric targets are set at PRD baseline (Stage 2), not invented here:

| ID | Indicator | Definition | Target |
| --- | --- | --- | --- |
| SI-1 | Registration completion | verified accounts / started registrations | ⛔ Stage 2 |
| SI-2 | Asset registration depth | assets with linked title reference + ≥1 evidence document / all assets | ⛔ Stage 2 |
| SI-3 | Self-evaluation completion | issued evaluations / started requests | ⛔ Stage 2 |
| SI-4 | Evaluation reproducibility | re-computed historical evaluations byte-identical to issued result | 100% (fixed by mandate invariant 11) |
| SI-5 | Title-data validity | title records passing field-verification rules / all title records | ⛔ Stage 2 |
| SI-6 | Duplicate-title detection precision | confirmed duplicates among flagged / flagged | ⛔ Stage 2 |
| SI-7 | Audit completeness | security-relevant actions with audit events / all such actions | 100% (fixed by mandate §2) |

## Assumptions, constraints, exclusions

- Constraint: modular monolith on the TF-001 frozen stack; Lao–English bilingual; Lao-script-correct rendering. `[TF-001]` `[DESIGN-DOC]`
- Constraint: single-runtime autonomous team; R3/R4 decisions resolve to the operator. `[authority-matrix]`
- Exclusion: everything in Mandate §4.2; government-registry write access; certified appraisal workflows in Release 1. `[MANDATE]` `[DESIGN-DOC]` MVP R1 scope.
- Assumption A1 `[UNVERIFIED]`: owners will self-enter asset data if the flow is simple and bilingual (EF-01).
- Assumption A2 `[UNVERIFIED]`: reference price-per-m² data of usable quality can be obtained with proper rights (EF-03/EF-06).

## Open external facts (resolution register)

| ID | Fact needed | State | Resolution source |
| --- | --- | --- | --- |
| EF-01 | Real user demand for self-service asset registration/valuation in Lao PDR | UNVERIFIED | Operator; falsification experiment with real users (condition C-4, before Stage 9 acceptance) |
| EF-02 | Legal/regulatory position of *indicative* property valuation services in Lao PDR | UNVERIFIED — EXTERNAL_AUTHORITY_REQUIRED | Operator + qualified Lao legal counsel; blocks public launch, not build |
| EF-03 | Data rights to market/listing sources for reference prices | UNVERIFIED | Operator; per-source rights review (landscape doc) |
| EF-04 | Institutional partnership status (MFI/bank) for Release-2 review paths | UNVERIFIED | Operator |
| EF-05 | Prospect of any read integration with the government land registry | UNVERIFIED — EXTERNAL_AUTHORITY_REQUIRED | Operator + authority; assumed ABSENT for all planning |
| EF-06 | Availability/provenance of jurisdiction reference prices (per province/district/zone) | UNVERIFIED | Operator; may be seeded manually with documented provenance |
| EF-07 | Monetization model | UNVERIFIED | Operator decision at PRD |

None of these blocks Stage 2 PRD authoring; EF-02/EF-05 block specific later transitions and are tracked as EXTERNAL_AUTHORITY_REQUIRED.
