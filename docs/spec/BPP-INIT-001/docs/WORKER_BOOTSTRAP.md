# Worker Bootstrap

> INIT-10 | BPP-INIT-001 v1.0.0-rc.8 | Proposed, not admitted.

## Objective
Background processing without side effects

## Implementation procedure
`apps/worker/src/main.ts` is an inert template. Define separate restricted worker identity, lease fencing, bounded batch, durable retry and consumer receipt before dispatch. Preserve 15 events. Revalidate purpose, membership and resource version before effects; use at-least-once delivery and deduplication.
Disable all provider adapters, uploads, public brokers and intelligence projection. For ambiguous external writes reconcile receipt rather than retry blindly. No cron or daemon starts with bootstrap.

## Acceptance and evidence
Test duplicate events, stale leases, revoked policy, crashes and replay using fakes before any worker activation.

Status: pending. Source: BPP-BASE, G0, CONTRACT, FE, BE, UI, INT and OPS baseline.
