# Dependency Registry

> INIT-05 | BPP-INIT-001 v1.0.0-rc.8 | Proposed, not admitted.

## Objective
Selection and lock policy

## Implementation procedure
See `assets/dependency-registry.json`. Framework and adapter candidates are not approved versions. Validate license, security advisories, runtime compatibility, build reproducibility and transitive dependency risk. Choose package manager and backend framework in ADR. Replace sentinel version strings only after approval and create a lockfile with the selected manager. Never install from `package.proposed.json` directly.
PostGIS functions and RLS must remain accessible irrespective of ORM selection. Pin CI actions by reviewed commit SHA before activation.

## Acceptance and evidence
No placeholder versions in admitted manifests; approved lockfile, SBOM and dependency scan recorded.

Status: pending. Source: BPP-BASE, G0, CONTRACT, FE, BE, UI, INT and OPS baseline.
