# 06 — Property identity

> BPP-SDD-001 | v0.2.0-draft | Phase 1 implementation proposal; future phases are logical contracts. Baseline: BPP-DEV-001 and Phase 1 v0.1.0-alpha.1 (preserved in baseline/).

## Identity protocol
BPID is an opaque UUID assigned by restricted registry, not official cadastral number. Tenant property UUID is the public-facing operational reference where authorized; canonical BPID must not be disclosed by default. Deed numbers may be keyed hashes within jurisdiction for matching; raw deeds stay tenant-private. Hash keys are managed by restricted broker, not application logs.

| Signal | Treatment |
|---|---|
| Jurisdiction + normalized deed identifier | Strong candidate evidence, not proof |
| Polygon intersection/union | Compare overlap using suitable projected/geography calculations |
| Pin distance and accuracy | Candidate radius bounded by uncertainty |
| Declared area, village, frontage | Supporting signals, conflicting data flagged |
| Ownership names | Restricted; not used in public search |

Candidate score and thresholds are uncalibrated; no auto merge. Record source, quality, candidate reason and reviewer. Confirm only with evidence and independent review for conflicts. Registry broker returns own tenant link state only, never candidate tenant count, identity or source record. Equalize response semantics and rate limit. Split/merge adds lineage edges; old ID retained, cycle checks and reviewer reason mandatory. Disputed records can be unlinked; no destructive rewrite of facts. Candidate matching algorithms and scoring thresholds require real evidence and legal approval before production.

## Acceptance
Two tenants register same parcel: both retain independent records, neither can infer other tenant; broker can review candidate. Contradictory deed or polygon requires review. Concurrent confirmation allows at most one confirmed link per tenant record. Split/merge maintains acyclic lineage. Invalid or withdrawn evidence triggers re-review, not deletion. Test generic error and timing differences.
