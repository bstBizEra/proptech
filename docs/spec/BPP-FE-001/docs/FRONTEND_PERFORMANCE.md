# FE-16 — Frontend performance and delivery

> BPP-FE-001 | v1.0.0-rc.4 | Candidate only | Phase 1 | Sources: BPP-UX-001, BPP-CONTRACT-001 rc.3, BPP-BASE-001, BPP-G0-001 and BPP-ENG/OPS-001. No runtime or stakeholder approval.

## Proposed budgets, not measured
Pilot target p75 LCP ≤2.5s, INP ≤200ms, CLS ≤0.1 on agreed mobile/desktop profile; candidate initial private route JS ≤250 KiB compressed excluding lazy map bundle; validate feasibility at G0. Retain OPS API targets (read p95 ≤500ms, write ≤1s, GIS ≤1.5s) as hypotheses. Cache public static assets by immutable digest; all private/session/token responses no-store. Lazy-load map and PDF viewer, paginate lists, avoid eager hidden tabs, cancel obsolete requests, use responsive images only through authorized media broker. No third-party analytics until privacy approval. Capture synthetic metrics without URLs containing tokens or property IDs; distinguish cold/warm, device, bandwidth, dataset and build digest.

## Acceptance FE-A16
Run agreed load and browser profile; report actual p50/p75/p95, errors, bundle sizes, memory and accessibility. Verify optimizations never bypass RLS, revocation or authorization. No runtime results in this release.
