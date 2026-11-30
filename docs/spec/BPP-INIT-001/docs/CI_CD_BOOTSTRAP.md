# Ci Cd Bootstrap

> INIT-14 | BPP-INIT-001 v1.0.0-rc.8 | Proposed, not admitted.

## Objective
Nonactivated workflow proposal

## Implementation procedure
`ci/verify-proposal.yml` lives outside `.github/workflows` and only checks contract counts. After G0, pin action SHA, Node runtime and lockfile, add lint/typecheck/unit/integration/contract/security/E2E jobs. Use restricted PR permissions, no secrets on untrusted forks, isolated disposable database, immutable artifacts and SBOM. Separate protected staging and pilot promotion with human approval.
Fail closed when required test adapters or evidence are missing. Do not treat static check as application release gate. No deployment job included.

## Acceptance and evidence
Reviewed CI config and actual execution logs; no automatic production deploy.

Status: pending. Source: BPP-BASE, G0, CONTRACT, FE, BE, UI, INT and OPS baseline.
