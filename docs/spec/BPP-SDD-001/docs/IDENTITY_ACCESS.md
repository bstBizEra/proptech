# 08 — Identity and access

> BPP-SDD-001 | v0.2.0-draft | Phase 1 implementation proposal; future phases are logical contracts. Baseline: BPP-DEV-001 and Phase 1 v0.1.0-alpha.1 (preserved in baseline/).

## Identity and authentication
OIDC provider proposed; validate JWKS, issuer, audience, expiry, nonce/state for interactive login; PKCE for public clients. Map issuer+subject unique; email is not stable identity. MFA for privileged functions subject to provider integration. Service accounts separate from human identities; short-lived workload credentials. Never log tokens. Account linking requires authenticated proof and audit.

## Authorization evaluation
```text
allow only if identity active AND membership active AND tenant active
 AND entitlement enabled AND action exists AND matching grant in time window
 AND scope contains resource AND workflow permits action
 AND no applicable explicit deny AND field/purpose policy allows
```
Positions describe employment; grant association is explicit, not inferred from position. Phase 1 scope types tenant/property; future branch, district and project require reviewed scope hierarchy, not unrestricted strings. Role assignments must not exceed grantor authority. Sensitive publication, contribution approval and formal financial workflow enforce independent reviewer; self-approval only for personal nonsensitive allowlisted publication. Role revocation increments membership version and invalidates authorization cache. Platform support cannot assume tenant role silently.

## Enforcement points
Gateway authentication → membership broker → domain action evaluator → row and field projection → storage/job policy recheck. Deny overrides allow; unknown policy fails closed. List query applies scope before pagination/count. Resource existence concealed where appropriate. Audit grant change, denied sensitive action, export, publish, approval, revocation with actor/time/reason. Permission matrix defines proposed seed roles; SQL contains catalog tables but no seed data or full evaluator.

## Acceptance
Multiple roles combine permitted actions, deny overrides; expired grant denied; position alone no permission; subscription alone no permission; grant escalation rejected; role changes reflected in active jobs; same reviewer cannot approve own restricted action.
