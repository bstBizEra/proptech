# Lao Land-Title and Property Domain Glossary

**Stage 1 discovery artifact** · WP-0003 · Terms distilled from the operator-delivered
land-title database design `[DESIGN-DOC]`; binding for PRD and schema naming.
Extend-only: meanings are never silently redefined.

| Term | Meaning | Key rule |
| --- | --- | --- |
| Land parcel | The physical cadastral unit of land | Persists across title replacements; **Parcel ≠ Title ≠ Asset** |
| Land title (deed) | The legal document evidencing rights over a parcel | One parcel may have multiple historical titles; titles are superseded, never overwritten |
| Land title ID (LTD) | `XXXXXX PP DDD VVVV` — 6-digit record, 2-digit province, 3-digit district, 4-digit village | Business identifier, never the database primary key; stored canonical (15 chars), displayed spaced |
| Asset | The PropTech business object used across valuation, portfolio, and evidence workflows | May reference one or more parcels; customer-facing |
| Party | Reusable person/household/company/state-entity record | A party is not an owner merely by existing — ownership requires an active rights/title relationship |
| Titleholder / primary holder | Party named on the deed as principal rights holder | Named-on-deed is evidence, not the whole rights picture |
| Spouse (on deed) | Party recorded in the deed's spouse section | **SPOUSE ≠ CO_OWNER** — spousal record does not itself establish legal ownership share |
| Ownership share | Percentage of rights held by a party | Totals ≤ 100%; unknown shares stay NULL — never an invented equal split |
| Acquisition method | How rights were obtained (purchase, inheritance, gift, state allocation, …) | Controlled reference vocabulary |
| Encumbrance | Mortgage, pledge, lease, easement, court order, dispute, restriction, seizure | Central to collateral use; effective-dated |
| Cadastral reference / plot no / map no | Registry coordinates of the parcel in official books | Snapshot on the title; source-preserved |
| Parcel geometry | Spatial boundary (PostGIS MultiPolygon, EPSG:4326) | Versioned, never overwritten; deed vs survey vs GIS areas kept as three values with variances computed |
| Boundary (ຂອບເຂດ) | Ordered parcel-edge segments with adjacent features | Direction-coded; adjacency may reference parcels or free text |
| Issuing authority | Government organization that issued the title, resolved via effective-dated authority periods | Historical authority is derived from issue date + authority period, never hard-coded |
| Verification status | Per-field/domain state: UNVERIFIED → EXTRACTED → REVIEW_REQUIRED → VERIFIED / REJECTED / SUPERSEDED | Field-level, never one global boolean; OCR output never silently becomes authoritative |
| Evaluation request | A customer's ask for an indicative value of an asset | Freezes an immutable asset snapshot |
| Indicative valuation | Deterministic estimate: baseline (area × reference price) × ∏(1+adjustments) + building value | Immutable once issued; reproducible from snapshot + versions + digests; **never** a certified appraisal |
| Adjustment criterion | Versioned, configuration-driven price factor (frontage, zone, flood, utilities, …) | Rules immutable after activation; corrections create new versions |
| Comparable | Observed market transaction/listing used as valuation evidence (R2+) | Carries source, rights status, and provenance |
| Golden vectors | Frozen test cases pinning the exact calculation contract | A change is a valuation-methodology decision, not a refactor |
| Duplicate fingerprint | Composite of barcode/cadastral-ref/issue/plot/area/holder used to flag re-entered deeds | Flags EXACT/PROBABLE/POSSIBLE; legal records are never auto-merged |
