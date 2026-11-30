# 13 — Document and storage architecture

> BPP-SDD-001 | v0.2.0-draft | Phase 1 implementation proposal; future phases are logical contracts. Baseline: BPP-DEV-001 and Phase 1 v0.1.0-alpha.1 (preserved in baseline/).

## Object lifecycle
Use S3-compatible private storage; separate quarantine, clean originals, derivatives and exports. Keys opaque and tenant-prefixed (not original filenames, deed numbers or names). Upload URL scoped to exact key, max size/type and short expiry; verify actual MIME, checksum and size after upload; reject archive bombs and active content. Scan before clean promotion; fail closed on timeout or scanner outage. Original bytes immutable; correction is a new version. Database stores metadata and digest, not binary contents. Encrypt in transit/at rest, key rotation and scoped worker credentials. OCR output restricted and encrypted; human verifies extracted fields, never official verification by OCR alone.

## Retrieval and publication
Authorize membership, property scope, original-read grant and clean state on each request. For revocable shares and exports use broker/proxy rather than long-lived signed URLs; if short signed URLs are selected, document bounded revocation lag and test it. Public profile uses approved snapshot only. PDF renderer receives allowlisted projection and approved sanitized media; never overlays black rectangles on original deed. Render flattened redaction from safe fields, strip metadata and attachments, verify text extraction and visual pixels. QR contains broker URL, no owner or title identifiers. Warn that downloaded files cannot be recalled. Revoke online access and purge derived cache; no indexable private pages.

## Operations
Reconcile orphan uploads and DB rows, quarantine expiration, lifecycle retention/legal hold, backup encryption, restore test with checksums, audit access and deletion. Malware scan provider, file limit, OCR licensing, residency, retention and token TTL pending approval. Acceptance T07/T08/T10/T17 plus malicious MIME, wrong checksum, oversized upload, cross-tenant key guessing and expired grant.
