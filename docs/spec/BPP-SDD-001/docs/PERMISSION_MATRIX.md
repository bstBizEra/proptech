# 09 — Multi-tenant authority matrix

> BPP-SDD-001 | v0.2.0-draft | Phase 1 implementation proposal; future phases are logical contracts. Baseline: BPP-DEV-001 and Phase 1 v0.1.0-alpha.1 (preserved in baseline/).

## Seed role proposal
A = candidate baseline permission within authorized workspace/scope; S = assigned-resource grant; G = separately approved sensitive grant; P = published projection only; – = denied. A is not unrestricted access. All actions additionally require entitlement, active membership, scope and state. Surveyor edit is limited to survey fields; reviewer does not automatically receive raw originals. Owner/admin is not omnipotent. No role grants by position alone.

| Action | Owner/Admin | Manager | Surveyor | Document officer | Tax officer | Publisher | Reviewer | Data steward | Auditor | Visitor |
|---|---|---|---|---|---|---|---|---|---|---|
| `membership.manage` | A | - | - | - | - | - | - | - | - | - |
| `roles.manage` | A | - | - | - | - | - | - | - | - | - |
| `property.read` | A | A | S | S | S | S | S | S | S | P |
| `property.create` | A | A | S | - | - | - | - | - | - | - |
| `property.edit` | A | A | S | - | - | - | - | - | - | - |
| `property.archive` | A | G | - | - | - | - | - | - | - | - |
| `geometry.edit` | A | A | S | - | - | - | - | - | - | - |
| `poi.edit` | A | A | S | - | - | - | - | - | - | - |
| `document.upload` | G | G | S | S | - | - | - | - | - | - |
| `document.original.read` | G | G | - | G | - | - | G | - | G | - |
| `document.review` | G | - | - | G | - | - | G | - | - | - |
| `tax.read` | G | G | - | - | S | - | S | - | S | - |
| `tax.entry.record` | G | G | - | - | S | - | - | - | - | - |
| `tax.entry.approve` | G | - | - | - | - | - | G | - | - | - |
| `price.observe` | A | A | S | - | - | - | - | - | - | - |
| `share.draft` | A | A | - | - | - | S | - | - | - | - |
| `share.publish` | G | - | - | - | - | G | G | - | - | - |
| `share.revoke` | G | G | - | - | - | G | - | - | - | - |
| `export.pdf` | G | G | - | - | - | G | - | - | - | - |
| `policy.draft` | G | - | - | - | - | - | - | G | - | - |
| `policy.approve` | G | - | - | - | - | - | G | - | - | - |
| `contribution.request` | G | - | - | - | - | - | - | G | - | - |
| `contribution.withdraw` | G | - | - | - | - | - | - | G | - | - |
| `audit.read` | G | - | - | - | - | - | G | G | S | - |

## Segregation of duties
Restricted document review, tax acceptance, publication approval and analytics/training policy approval require actor distinct from submitter where enterprise policy applies. Personal nonsensitive publication can self-approve only from hard allowlist. Grantor cannot grant beyond delegated ceiling; platform admin is a distinct support identity. Scope examples: bank officer assigned collateral A cannot read unrelated B; freelance surveyor cannot read bank workspace; auditor sees safe metadata unless separately granted evidence access.

## Test matrix
Generate positive/negative tests per role/action/tenant/scope/state; test union with explicit deny; missing entitlement; expired grant; self-approval; foreign record; field redaction; revoked member. No implicit grants from UI navigation. Approval of this matrix and exact seed data is G1 work.
