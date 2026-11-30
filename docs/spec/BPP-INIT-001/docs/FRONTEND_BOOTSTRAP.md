# Frontend Bootstrap

> INIT-08 | BPP-INIT-001 v1.0.0-rc.8 | Proposed, not admitted.

## Objective
Next.js placeholder and activation

## Implementation procedure
`apps/web/app/layout.tsx` and `page.tsx` are nonfunctional shell templates. Copy reviewed design CSS and draft Lao/English catalogs. After exact dependencies and scripts are selected, configure App Router, server-only session/BFF adapter, typed contract client and strict TypeScript. No real OIDC session or feature routes yet.
Preserve 17 UX IDs; route registry is source of truth pending approval. Cache keys include workspace and session generation, clear on switch, reject late responses. No direct database or browser refresh token access. Enable no live APIs by default.

## Acceptance and evidence
Build and lint shell after dependency approval; test accessibility and tenant-switch race before live UI.

Status: pending. Source: BPP-BASE, G0, CONTRACT, FE, BE, UI, INT and OPS baseline.
