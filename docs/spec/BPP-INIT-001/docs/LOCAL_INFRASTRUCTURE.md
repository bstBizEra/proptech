# Local Infrastructure

> INIT-06 | BPP-INIT-001 v1.0.0-rc.8 | Proposed, not admitted.

## Objective
Disposable services

## Implementation procedure
Use `scaffold/infra/compose.yaml` with distinct project names such as `bpp-m01-local`; bind ports only to loopback. Candidate db port 55488, storage 59000/59001; check conflicts first. Fill `.env` locally with unique secrets, never commit or print resolved Compose output. Review images/digests and storage license. Start DB only after authorization with `docker compose --env-file .env -p bpp-m01-local up -d db` from infra. Storage profile requires explicit approval and nonempty unique credentials. No auto-init SQL mount. Do not use `down -v` without explicit disposal approval.
Application runtime, IdP and scanner are not provisioned.

## Acceptance and evidence
Verify container health, isolation, loopback, secret handling and no existing volume reuse.

Status: pending. Source: BPP-BASE, G0, CONTRACT, FE, BE, UI, INT and OPS baseline.
