# Round 13 — Evidence Upload Slice (2026-10-28)

**Verdict: ADVANCED** · WP-0016 · VS-4 started · S-E6-01, S-E6-02, S-E6-03 DONE

## Delivered

| Layer | What |
| --- | --- |
| DB (migration 0006) | `evidence.document` carries the TF-001 §10 field list: object key, tenant, type, media type, size, SHA-256, uploader, scan status/engine/signature, retention class, **encryption status**, classification, source. Checks: **INFECTED ⇔ no object key** (bytes never kept) and PENDING ⇔ not scanned. `evidence.document_link` attaches documents to a PARTY or MANDATE; assets and titles can be added later. `customer.verification_decision_document` stores citations and is append-only |
| API | `POST /documents`: raw body, ≤ 10 MiB, subject and type in the query; no multipart parser added. `GET /documents?subject…`. `POST /documents/{id}/url`: a 60 s signed URL. `GET /admin/documents?subject…`: the case file. Decision endpoints accept `evidence_document_ids`; a free-text reference becomes optional when documents are cited |
| Workers / ops | `python -m proptech_api.evidence.rescan`: finishes PENDING scans with SKIP LOCKED; infected bytes are deleted after commit. `python -m proptech_api.evidence.provision`: creates the bucket with a separate provisioning identity |
| Web | Company page: **Company documents** (ERC, tax certificate, other) and **Evidence for my role** (authorization letter, ID, other). Admin review: **case file** with scan status, uploader, "same file seen elsewhere" warning, Open, and **Cite** checkboxes |
| BFF | Forwards bodies as bytes. The old `request.text()` would have corrupted every binary upload. Bodies are capped while streaming |
| Infrastructure | SeaweedFS 4.48 replaces MinIO in compose and CI. Identities are rendered from the environment, never committed. ClamAV 1.5.3 added. A CI script starts both services with masked per-run credentials and provisions the bucket (16 s locally) |

## Drift found and corrected

**The MinIO image pinned in `infrastructure/compose/docker-compose.yml` no longer exists on Docker Hub** ("repository does not exist", verified 2026-10-28). `quay.io` is not reachable from this environment. The frozen requirement is "S3-compatible object storage" (TF-001), not a vendor, so SeaweedFS (Apache-2.0) satisfies the freeze. It was verified for every behaviour the API relies on before adoption:

| Behaviour | Result |
| --- | --- |
| Anonymous object read / bucket listing | 403 / 403 |
| `x-amz-checksum-sha256` on PutObject | Mismatch refused (`BadDigest`) |
| SigV4 presigned GET with response-header overrides | 200, forced `Content-Type`, `inline` disposition |
| Expired URL / retargeted URL | 403 / 403 |
| API identity: create bucket, write another bucket | Denied / denied |
| Encryption at rest | **None in dev**: recorded per object (`encryption_status = NONE`) → C-9 |

ROUND-0001's "minio healthy" line is left as written. It is historical evidence.

## Controls (and how they are proven)

**Mutation testing.** Each control was removed in turn and the suite re-run. **11/11 mutants killed**. The size-limit mutant survived at first: the test client always sends `Content-Length`, so only the header check was exercised. A chunked-upload test was added, and it now fails without the streaming cap.

| # | Control removed | Killed by |
| --- | --- | --- |
| 1 | Mandate documents limited to the holder | `test_identity_documents_on_a_mandate_stay_private_to_its_holder` |
| 2 | Scan gate on signed URLs | `test_unscanned_documents_reach_nobody_but_their_uploader` |
| 3 | Infected bytes never stored | `test_infected_upload_keeps_metadata_but_never_the_bytes` |
| 4 | Document type fits the subject | `test_document_type_must_fit_the_subject` |
| 5 | Citations must be CLEAN | `test_citations_must_be_in_scope_clean_and_present` |
| 6 | Citations must be in scope | `test_citations_must_be_in_scope_clean_and_present` |
| 7 | Upload rate limit (30/h) | `test_uploads_are_rate_limited` |
| 8 | Streaming size cap | `test_size_limit` (after the fix above) |
| 9 | PDF active-content refusal | `test_unsupported_or_active_files_are_refused_before_storage` |
| 10 | Verified contact before upload | `test_unverified_account_cannot_upload` |
| 11 | Non-admins limited to linked subjects | `test_identity_documents_on_a_mandate_stay_private_to_its_holder` |

Other rules:

| Rule | Proof |
| --- | --- |
| Media type from bytes; HTML/EXE/ZIP/GIF/leading-space PDFs refused; file name is display-only and sanitized | 21 unit tests |
| Object keys carry no personal data (`t01/<type>/<uuid>`) | DB test |
| Storage outage → 503 with no row and no audit; a failed commit deletes the stored object | DB test (outage); code path for commit |
| Signed URL never written to the audit log | DB test searches the audit table |
| Same bytes uploaded by another account → `DOCUMENT_DIGEST_REUSED` audit and an admin warning | DB test |
| Non-members get 404 everywhere (no existence oracle) | DB + E2E |

## Verification evidence

| Check | Result |
| --- | --- |
| API pytest with PostgreSQL + SeaweedFS + ClamAV | **208 passed**: +41 evidence DB, +8 real-service integration |
| API pytest, no infrastructure | 108 passed, 47 skipped. With `REQUIRE_DB` / `REQUIRE_EVIDENCE_INFRA` set (as in CI), missing services fail instead of skipping |
| Real services | Digest round-trip through a signed URL; anonymous 403; expiry and retarget 403; API cannot create buckets; EICAR found, **also inside a PDF stream**; multi-chunk INSTREAM |
| Migration 0006 | Upgrade, downgrade to 0005, re-upgrade; offline SQL render |
| Playwright (real Keycloak + API + PostGIS + SeaweedFS + ClamAV) | **28/28**, including 4 new document tests: upload, scan "clean", a disguised HTML refused, an EICAR-in-PDF refused and listed as rejected, the owner opens a 60 s URL (bytes equal, unsigned URL 403), a non-member gets 404, the admin opens and **cites** both documents with no free-text reference, the company level is raised with a citation, and the owner sees the outcome |
| Client tests | api-client 42 (+6 error mappings), mobile 21, web 14, i18n 2 |
| CI infrastructure script | Dry run locally: services and bucket ready in 16 s; integration suite green on the per-run credentials |

### Defects found in-round

1. **BFF corrupted binary bodies** (`request.text()`). It now forwards bytes, capped while streaming.
2. **`conn.commit()` in the upload path** would have committed the caller's outer transaction (and broken test isolation). It was replaced with the existing `transaction()` helper before any test ran.
3. **The rescan job deleted infected bytes before its commit.** A failed commit would have left a PENDING row pointing at nothing. The delete now runs after the commit.
4. **Test design:** a plain EICAR file is correctly refused as an unsupported type before scanning. The E2E now wraps it in a PDF stream so the scanner path is exercised.
5. **A new section label made an older E2E locator ambiguous.** It is now exact.

## Decisions

- **Raw-body upload through the API**, not presigned PUT: every byte is type-checked, scanned and digested before it lands, and no unvalidated object ever exists. Downloads use presigned GET (FR-DOC-02).
- **Scan inline at upload, then a rescan worker.** The outbox pattern (TF-001 §11) is not needed for a single idempotent step. An unreachable scanner yields PENDING, never CLEAN.
- **Citations instead of free text.** When documents are cited, the decision's evidence reference is the canonical `DOC:<ids>` and the join rows carry the foreign keys.
- **Infected uploads keep metadata** (digest, signature, uploader) as a fraud signal; the bytes are discarded.

## Open items (new)

- **C-9 (operator, R3):** production object-storage provider (managed S3-compatible vs self-hosted SeaweedFS), **server-side encryption with KMS**, data residency, and ClamAV signature updates (freshclam egress).
- **EF-15 (legal fact):** retention period and deletion rule for KYC evidence. Until then documents are kept and cannot be withdrawn.

## Next action

1. **E4 assets with land-title deed capture** (Sections 01–08), reusing this document layer for deed images.
2. **Mobile document upload** (S-E6-04).
3. Close C-9 with the operator before any production data is stored.
