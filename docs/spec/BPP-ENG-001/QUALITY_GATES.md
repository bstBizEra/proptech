# Independent quality gates and release control

> BPP-ENG-001 | v0.5.0-draft | 2026-12-01 | Proposed operating baseline; no execution or approval implied.

| Gate | Required artifacts | Approver (distinct from author) |
|---|---|---|
| G0 | Discovery checklist, baseline tests, ADR decisions, permission boundary | Architect + authorized operator |
| G1 | Identity, role/tenant, audit, entitlement, policy foundation; RLS and revocation | Security + architect |
| G2 | Property, geometry, building and restricted matching tests | QA + GIS + security |
| G3 | Quarantine, scan, document ACL and reference provenance | Security + QA |
| G4 | Reconciled tax ledger, POI privacy and currency checks | Product/finance + QA |
| G5 | Snapshot, masking, PDF/QR expiry and revoke tests | Security + QA |
| G6 | Contribution purpose, lineage, withdrawal and replay | Data steward + security |
| G7 | P0 suite, UAT, restore drill, accessibility, legal and release approval | Product + security + legal + operator |

Review exact commit and artifact digest; stale approvals invalidated by material changes. Required evidence cannot be waived by a coding agent. Critical/high security findings block release; regulatory-dependent features disabled until owner signoff. Gate results pending, not presumed. Record dissent and scope restrictions. G1 policy foundation and G6 projection are distinct milestones; G2 core 360 can ship only as approved partial scope while later tabs remain unavailable.
