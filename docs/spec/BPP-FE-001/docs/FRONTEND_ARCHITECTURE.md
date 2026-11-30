# FE-01 — Frontend architecture

> BPP-FE-001 | v1.0.0-rc.4 | Candidate only | Phase 1 | Sources: BPP-UX-001, BPP-CONTRACT-001 rc.3, BPP-BASE-001, BPP-G0-001 and BPP-ENG/OPS-001. No runtime or stakeholder approval.

## Boundaries
Next.js App Router + TypeScript proposed; server-render private entry points through a trusted server adapter, client components only for interactivity. Public static marketing is separate from public token projections and tenant shell. Backend owns business rules, permissions, transitions and RLS. Never expose service credentials or database access to browser. Default all live capabilities disabled until G0/G1 and relevant gate.

```mermaid
flowchart TD
  Browser --> Public[Static marketing]
  Browser --> Shell[Server workspace shell]
  Browser --> Broker[Token projection - disabled]
  Shell --> BFF[Server API adapter]
  BFF --> API[Domain API /v1]
  API --> DB[PostgreSQL/PostGIS]
  API --> Storage[Private object storage]
```

## Decisions
Prefer server components for initial authorized data; interactive forms and maps use client islands. BFF is proposed, not a new domain API: exact allowlist by operation ID, no arbitrary URL forwarding. Sessions and tokens server-held. No service worker, offline sync, external map or analytics integration enabled. Do not implement phases 2–5 navigation until entitlement and contract approval. No new application code provided.

## Acceptance FE-A01
Given anonymous, revoked and valid identities, private pages render only after server authorization; network inspection proves no foreign fields in HTML/RSC payloads. Given disabled feature, direct URL and command are denied. Map to UX-Q04, T01–T03; M01–M05.
