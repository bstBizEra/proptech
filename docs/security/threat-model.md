# bProp+ threat model

**Status:** advisory, first version (WP-0079). It records threats, today's controls and what is left. It authorizes nothing: every follow-up below is a candidate until the operator opens a Work Package for it. It is a threat assessment from code and tests, not penetration-test evidence.

**Scope:** the build on `main` `8f278f8` (migrations `0001`–`0022`): OIDC sign-in and the web BFF; deed capture and duplicate checks; document upload, scan and download; deed OCR; the Google Maps link reader; valuations and the valuer desk; the admin desk; the public site and contact form; push notifications; and cross-cutting controls (database roles, MFA, backups, supply chain, audit, abuse limits). The planned sharing surface (U5) is a forward section (§12).

**Inputs:** the 15 threats of [BPP-SDD-001 THREAT_MODEL.md](../spec/BPP-SDD-001/docs/THREAT_MODEL.md) and the per-threat findings in §2.10 of the [gap analysis](../backlog/BPP-SDD-001-gap-analysis.md) (WP-0077). The SDD is a proposal (AGENTS.md §3, level 11): where it assumes tenants, ADR-0002 (single-tenant pilot) governs.

**Abbreviations:** **R** = `apps/api/src/proptech_api/`, **T** = `apps/api/tests/`, **M** = `database/migrations/versions/`, **W** = `apps/web/`. Residual risk: low / medium / high / critical, after today's control.

**How each row was verified** (column "Proof"):

- **ran** — the named test was run for this document at `8f278f8` with `uv run --offline pytest` (63 passed: `test_deed_ocr`, `test_maps_link`, `test_identity_tokens`, `test_request_log`, `test_evidence_metadata` non-DB part).
- **CI** — a PostgreSQL, S3 or ClamAV test (`T/*_db.py`, `T/test_evidence_integration.py`) or a web test. No `TEST_DATABASE_URL` was set here and the local development database was not used, so these were not run locally; they run in the `db-tests`, `clients` and `web-e2e` jobs of `.github/workflows/ci.yml` on this PR's head, and the PR's CI result is the evidence.
- **code** — the control was read in the named file; no test proves it.
- **UNVERIFIED** — no evidence found.

Provenance: source — the repository at `8f278f8` and the SDD package on `claude/bprop-wp0077-sdd-import`. Timestamp — 2026-12-01. Agent — Claude (Motor Agent), WP-0079.

---

## 1. Assets, actors, trust boundaries

**Assets:** account identities (issuer + subject) and contact data; deeds (LTD numbers, titleholders, spouses, shares); parcel points; party–asset relationships and link requests; documents (deeds, IDs, company certificates, price evidence) and their presigned URLs; valuations and their inputs; staff role grants; the audit log; reference data (admin units, villages, POIs); push tokens; contact enquiries; secrets (OIDC client secret, cookie key, S3 keys, Expo credential).

**Actors:** anonymous visitor; signed-in customer acting against another customer's records (the main "malicious user" in a single-tenant pilot); company representative beyond their mandate; valuation officer; platform admin (compromised or curious insider); compromised dependency or CI step; external attacker against the public endpoints.

**Trust boundaries:** browser ↔ web BFF (Next.js, sealed cookies); BFF ↔ API (bearer token); mobile app ↔ API; API ↔ Keycloak (JWKS); API ↔ PostgreSQL; API ↔ S3-compatible store; API ↔ ClamAV; API ↔ OCR service; API ↔ Google short-link hosts (outbound); push worker ↔ Expo.

## 2. Sign-in and the web BFF

| ID | Threat | Asset / actor / entry point | Control today | Proof | Residual | Disposition |
|---|---|---|---|---|---|---|
| S-1 | Forged or confused token accepted | Identity / external attacker / `Authorization` header | Issuer matched exactly, audience and expiry checked, `alg=none` and HMAC-with-public-key refused, unknown `kid` refused without a JWKS fetch storm, fail closed when unconfigured — R/identity/tokens.py | ran: T/test_identity_tokens.py (12 tests, e.g. `test_alg_none_rejected`, `test_hmac_with_public_key_confusion_rejected`, `test_unknown_kids_cannot_force_jwks_fetch_storm`, `test_missing_configuration_fails_closed`); CI: T/test_identity_db.py `test_unconfigured_identity_fails_closed` | low | — |
| S-2 | Account takeover by email reuse across issuers | Identity / attacker with a second IdP / first login | Identity is issuer + subject, never email — R/identity/accounts.py | CI: T/test_identity_db.py `test_same_subject_from_another_issuer_is_a_different_account` | low | — |
| S-3 | Suspended or closed account keeps working | Account / suspended user / any call | SUSPENDED/LOCKED/CLOSED refused, login does not reactivate — R/identity/access.py | CI: T/test_identity_db.py `test_suspended_account_is_not_reactivated_by_login_and_cannot_change_prefs` | low | — |
| S-4 | Session cookie theft or tampering | Access token / XSS or network attacker / browser cookies | Two sealed (JWE dir+A256GCM), httpOnly cookies; tampered, expired or wrong-key values read as no session. A copied access cookie still works after sign-out until the BFF refreshes it, so the realm access-token lifespan is 60 s and the replay window is at most 30 s (lifespan minus the 30 s refresh skew); parallel refreshes share one IdP call so rotation cannot sign users out, and sign-out drops any shared refresh (WP-0113 PT-02 option b) — W/lib/auth/seal.ts, W/lib/auth/session.ts, infrastructure/keycloak/realm/proptech-realm.json | CI (clients): W/lib/auth/auth.test.ts "sealed cookies" (opaque, rejects tampering/expiry); W/lib/auth/session.test.ts "access token (WP-0113 PT-02)"; T/test_login_theme.py `test_a_signed_out_access_cookie_stops_working_within_a_minute` | low (replay window ≤ 30 s, not zero) | — |
| S-5 | CSRF through the BFF | Any write / malicious site / `POST /bff/*` | Non-GET requests need our own `Origin` — `sameOrigin` in W/lib/auth/http.ts, used in W/app/bff/[...path]/route.ts | CI (web-e2e): W/e2e/auth.spec.ts:72 (foreign Origin refused) | low | — |
| S-6 | Open redirect after login | User / phishing link / `returnTo` | Relative-path guard — W/lib/auth/returnTo.ts | CI (clients): W/lib/auth/auth.test.ts "returnTo (open-redirect guard)" | low | — |
| S-7 | BFF path traversal to other API routes | API / signed-in user / `/bff/<path>` | `.`/`..`/slashes in segments refused, segments URL-encoded onto `/api/v1/` — W/app/bff/[...path]/route.ts | code | low | — |
| S-8 | Token leaks into logs | Access token / log reader / request log | Only method, path, status and timing logged, never the query — R/observability/request_log.py | ran: T/test_request_log.py `test_each_request_logs_its_start_and_its_end_with_status_but_never_the_query` | low | — |
| S-9 | Staff account taken over with a password alone | Every customer record / attacker with a staff password / Keycloak login | With `STAFF_SECOND_STEP=1` the API holds both staff roles back unless the token's `amr` holds `otp` (`identity/staff.py`, WP-0157); the realm asks for the code after the password | code, tests | low once production sets it | The first set-up trusts the password: new staff set it up on the day they get the role |
| S-10 | Spoofed correlation ID pollutes traces | Logs / any client / `X-Correlation-Id` | Accepted from the client (R/identity/access.py) | code | low | Note only; not a security boundary |
| S-11 | Clickjacking, MIME sniffing or referrer leaks on web pages | Signed-in actions / malicious site framing the app / every web response | Enforced `Content-Security-Policy: frame-ancestors 'none'; object-src 'none'; base-uri 'self'`, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, HSTS when served over https — W/lib/securityHeaders.ts via W/next.config.ts (WP-0113, pentest PT-04) | CI (clients): W/lib/securityHeaders.test.ts; CI (web-e2e): W/e2e/security-headers.spec.ts | low | Script, style and connect sources are in `Content-Security-Policy-Report-Only` only: the App Router emits inline scripts, so enforcing `script-src` needs per-request nonces — WP-0113 follow-up |

## 3. Deeds, assets and duplicate checks

| ID | Threat | Asset / actor / entry point | Control today | Proof | Residual | Disposition |
|---|---|---|---|---|---|---|
| D-1 | IDOR: reading or editing someone else's asset by ID | Assets, deeds / customer / `/assets/{id}…` | Per-record party scope; strangers get 404 (no existence oracle) — R/asset/router.py | CI: T/test_assets_db.py `test_knowing_an_asset_id_grants_nothing`, `test_company_assets_are_visible_only_to_verified_representatives`; T/test_valuation_db.py `test_strangers_and_unknown_assets_get_404` | low | — |
| D-2 | Cross-tenant join | — | Not applicable: one tenant | — | low | **Accepted**: ADR-0002 (single-tenant pilot); revisit with a second organisation (gap D-1) |
| D-3 | Duplicate-deed probe reveals the other owner | Ownership facts / customer / register with a known LTD | Same 15-digit LTD refused without naming the first record; near duplicates flagged for reviewers, never shown — R/asset/router.py | CI: T/test_assets_db.py `test_the_same_deed_number_twice_is_refused_without_revealing_the_first`, `test_near_duplicates_are_flagged_for_reviewers_never_merged_or_shown` | low | Timing side channel not reviewed (UNVERIFIED) |
| D-4 | Link request used as an ownership oracle or spam | Owner identity / customer / `POST` link request | Answer reveals nothing; owner does not see pending requests; 5 attempts per hour, every attempt counted — R/asset/requests.py | CI: T/test_asset_requests_db.py `test_a_request_reveals_nothing_about_the_asset_or_its_owner`, `test_every_attempt_counts_toward_the_limit` | low | — |
| D-5 | False ownership claim self-approved | Ownership link / customer or admin / claim | Ownership claim needs a cited stored document; an admin cannot decide their own asset or request — R/asset/admin.py | CI: T/test_assets_db.py `test_an_ownership_claim_needs_a_cited_stored_document`, `test_admins_cannot_review_their_own_assets`; T/test_asset_requests_db.py `test_an_admin_cannot_decide_their_own_request` | low | — |
| D-6 | Lost update or deed number stolen in a correction | Deed data / concurrent editor / PUT | `If-Match` version (412 stale, 428 missing); a correction cannot take another deed's number — R/asset/router.py, M/0019 | CI: T/test_assets_db.py `test_an_edit_based_on_an_old_version_is_refused_not_overwritten`, `test_a_correction_cannot_take_another_deeds_number` | low | — |
| D-7 | Race: request lands on an asset archived mid-request | Asset state / concurrent users | Row lock re-check (WP-0073) | CI: T/test_claim_archive_race_db.py (3 tests) | low | — |
| D-8 | Legal records deleted or silently changed | Titles, parcels / anyone with DB access via the API | Titles and parcels never deleted; field verification is an admin decision, recorded — R/asset/admin.py | CI: T/test_assets_db.py `test_titles_and_parcels_are_never_deleted`, `test_only_admins_verify_fields_and_every_change_is_a_recorded_decision` | low | — |
| D-9 | SQL injection | Database / any caller / query parameters | Bound `text()` parameters; R/asset/buildings.py formats column names into SQL only from the constant `FIELDS` tuple (lines 30, 74), never from input — this settles the gap analysis's UNVERIFIED note | code | low | — |

## 4. Documents: upload, scan, download (`R/evidence/`)

| ID | Threat | Asset / actor / entry point | Control today | Proof | Residual | Disposition |
|---|---|---|---|---|---|---|
| E-1 | Malware stored and served | Other users' devices / customer / `POST /documents` | Media type from the bytes, active PDF content refused in the raw bytes and inside FlateDecode object streams, with #xx-escaped names decoded and the work per upload bounded (WP-0113 PT-03 and its security review; object streams under other filters rely on ClamAV; the raw check skips a stream body only when a reader-like walk (comments and strings stepped over) reaches its stream keyword right after the object's own whole dictionary (the object starts between objects, and its body is exactly one balanced << >>), that dictionary has exactly one direct /Length ending at the first endstream, and the body is not an object stream and holds no object header, xref table or trailer; after the first stream that fails, nothing more is skipped. Image bytes no longer cause random refusals, WP-0119 and its security review), ClamAV scan, INFECTED bytes never stored, rescan job removes bytes found infected later — R/evidence/content.py, scanner.py, rescan.py | CI: T/test_evidence_db.py `test_pdfs_with_active_content_are_refused`, `test_scripts_hidden_in_a_compressed_object_stream_are_refused`, `test_clean_object_streams_and_compressed_images_pass`, `test_an_object_stream_too_large_to_inspect_is_refused`, `test_review_bypasses_of_the_compressed_check_are_refused`, `test_many_streams_are_bounded_work_not_a_denial_of_service`, `test_large_clean_images_are_not_refused_by_chance`, `test_stream_bytes_are_still_checked_when_the_length_cannot_be_trusted`, `test_an_object_hidden_between_a_short_length_and_a_later_endstream_is_refused`, `test_an_uncompressed_object_stream_is_never_skipped`, `test_review_bypasses_of_the_stream_body_skip_are_refused`, `test_long_digit_runs_before_stream_keywords_are_bounded_work`, `test_second_review_bypasses_of_the_stream_body_skip_are_refused`, `test_many_bodies_full_of_obj_words_are_bounded_work`, `test_infected_upload_keeps_metadata_but_never_the_bytes`, `test_rescan_removes_bytes_of_an_infected_document`; T/test_evidence_integration.py `test_clamd_finds_the_eicar_test_file_and_passes_a_clean_pdf`, `test_an_unreachable_scanner_is_reported_not_passed` | low | — |
| E-2 | **Fail open:** uploader opens their own PENDING file during a scanner outage | Uploader's device / uploader (or anyone holding their session) / `POST /documents/{id}/url` | Only the uploader's own PENDING file is served; everyone else gets 409 NOT_SCANNED — R/evidence/router.py:300-303 | CI: T/test_evidence_db.py `test_unscanned_documents_reach_nobody_but_their_uploader` | medium | Follow-up **FU-1** (gap D-5). Deliberate in code, but no recorded decision accepts it, so it is not "accepted" |
| E-3 | Reading someone else's document | Deeds, IDs / customer or representative / list, URL | Per-request scope check; 404 otherwise; identity documents on a mandate private to the holder — R/evidence/router.py `_readable` | CI: T/test_evidence_db.py `test_non_members_cannot_upload_list_or_open`, `test_identity_documents_on_a_mandate_stay_private_to_its_holder`; T/test_asset_requests_db.py `test_requester_evidence_is_private_to_the_requester_and_reviewers` | low | — |
| E-4 | Presigned URL leaked or reused | Document bytes / anyone who sees the URL | 60 s TTL, URL never logged or audited (only `DOCUMENT_URL_ISSUED` with the TTL), private bucket, URL cannot be retargeted — R/evidence/router.py, storage.py | CI: T/test_evidence_db.py `test_url_issuance_is_audited_without_the_url`; T/test_evidence_integration.py `test_the_bucket_is_private`, `test_presigned_urls_expire_and_cannot_be_retargeted` | low | A URL is a bearer secret for 60 s; no `Cache-Control: no-store` on API JSON responses (gap §2.6) |
| E-5 | Location leaks from phone photos | Home location / uploader / image upload | GPS/XMP removed before hashing and storage — R/evidence/metadata.py | ran: T/test_evidence_metadata.py (8 tests); CI: `test_upload_stores_and_hashes_only_the_cleaned_image_and_audits_what_went` | low | — |
| E-6 | Storage or DoS abuse through uploads | Disk, scanner / customer | Size cap (413), 429 per-account hourly budget, unverified accounts refused, failed put leaves no row — R/evidence/router.py | CI: T/test_evidence_db.py `test_size_limit`, `test_uploads_are_rate_limited`, `test_unverified_account_cannot_upload`, `test_storage_outage_is_a_clean_503_with_nothing_recorded` | low | — |
| E-7 | Path or filename injection | Object store, browser / uploader / `filename` | Key `t01/{type}/{uuid}` carries no input; filename display-only and sanitized — R/evidence/content.py `safe_filename` | CI: T/test_evidence_db.py `test_filenames_are_display_only_and_sanitized` | low | — |
| E-8 | Same forged document reused across accounts | Verification decisions / fraudster | Reused digest flagged `DOCUMENT_DIGEST_REUSED` for review | CI: T/test_evidence_db.py `test_a_reused_file_is_flagged_for_review` | low | — |
| E-9 | Stored originals altered | Evidence integrity | SHA-256 recorded; store verifies the checksum on put | CI: T/test_evidence_integration.py `test_the_store_rejects_bytes_that_do_not_match_the_declared_digest`, `test_put_carries_the_checksum_the_store_verifies` | medium | No immutability (object lock) or document versions (gap §2.8); follow-up **FU-7** |
| E-10 | Documents readable at rest | Document bytes / storage operator or stolen disk | `encryption_status` recorded per document, may be NONE | code | medium | Production encryption is open (C-9); follow-up **FU-8** |

## 5. Deed OCR (`R/ocr/`)

| ID | Threat | Asset / actor / entry point | Control today | Proof | Residual | Disposition |
|---|---|---|---|---|---|---|
| O-1 | Malware reaches the OCR engine | OCR service / customer / `POST /ocr/deed` | Scan first; INFECTED never reaches OCR — R/ocr/router.py:95-101 | ran: T/test_deed_ocr.py `test_an_infected_file_never_reaches_the_ocr` | low | — |
| O-2 | **Fail open:** OCR reads a file while the scanner is down | OCR service (Tesseract, PDF rendering) / customer / `POST /ocr/deed` | Scanner outage skips the scan; the OCR service is isolated and keeps nothing; the later upload is rescanned — R/ocr/router.py:98-99, `infrastructure/ocr/server.py` | ran: T/test_deed_ocr.py `test_a_down_scanner_does_not_block_reading` (proves the fail-open is current behaviour) | medium | Follow-up **FU-1** (gap D-5). Isolation of the OCR container is UNVERIFIED (no network-policy test) |
| O-3 | OCR text treated as truth (injection into the record) | Deed data / forged deed image | Output is suggestions with confidences; nothing is saved; the person submits the form — R/ocr/router.py, deed.py | ran: T/test_deed_ocr.py `test_the_endpoint_returns_suggestions_and_keeps_nothing`, `test_nothing_is_invented_from_unrelated_text` | low | How the web renders the text is not checked here |
| O-4 | OCR used as a free compute service | OCR capacity / customer | 413 cap, PDF/JPEG/PNG only, inactive accounts refused, hourly per-account budget — R/ocr/router.py `_allow` | ran: T/test_deed_ocr.py `test_each_account_has_an_hourly_budget`, `test_only_pdf_jpeg_png_are_read`, `test_inactive_accounts_cannot_use_it` | low | Budget is in process memory: each API worker keeps its own count (see FU-9) |

## 6. Google Maps link reader (`R/reference/maps_link.py`)

| ID | Threat | Asset / actor / entry point | Control today | Proof | Residual | Disposition |
|---|---|---|---|---|---|---|
| M-1 | SSRF to internal hosts | Internal network / signed-in user / `GET /reference/maps-link?url=` | Full links parsed without a request; only Google short-link hosts are followed; https only on every hop; every hop's host must be a Google host; Location read one hop at a time, at most `MAX_HOPS = 4`; no body read; short timeout; URL length capped; signed-in only — maps_link.py, R/reference/router.py:223-225 | ran: T/test_maps_link.py `test_full_links_are_read_without_a_request`, `test_a_short_link_may_not_lead_anywhere_else`, `test_redirect_loops_stop_after_the_hop_limit`, `test_an_unreachable_short_link_is_reported_as_unavailable` | low | DNS for allowlisted Google hosts is trusted (rebinding not tested) |
| M-2 | Reader used to flood Google from our address | Reputation / signed-in user | Signed-in only; no per-account rate limit | code | low | Follow-up **FU-9** (a general rate limit) |

## 7. Valuations and the valuer desk

| ID | Threat | Asset / actor / entry point | Control today | Proof | Residual | Disposition |
|---|---|---|---|---|---|---|
| V-1 | Valuation read by someone else | Valuation / customer | Private to the requesting party | CI: T/test_valuation_db.py `test_a_valuation_is_private_to_the_requesting_party` | low | — |
| V-2 | Issued valuation changed later or inputs tampered | Valuation record | Every input bound and reproducible; records immutable; stored-input tampering detected | CI: T/test_valuation_db.py `test_an_issued_valuation_binds_every_input_and_reproduces`, `test_valuation_records_are_immutable`, `test_tampering_with_a_stored_input_is_detected` | low | — |
| V-3 | Valuer approves own work or a related case | Review outcome / valuation officer | Maker-checker in the database; related reviewers blocked — M/0010, R/valuation/review.py | CI: T/test_valuation_review_db.py `test_the_database_enforces_maker_checker_and_append_only`, `test_reviewers_cannot_work_cases_they_are_related_to` | low | — |
| V-4 | Market evidence poisoning | Comparable prices / analyst or listing source | Prices decided once by another analyst on cited, scan-clean evidence; unconfirmed listings never count; one source one vote; listings need a URL and redacted screenshot | CI: T/test_valuation_db.py `test_prices_are_decided_once_by_another_analyst_on_cited_evidence`, `test_unconfirmed_listings_never_count_and_one_source_is_one_vote`, `test_a_price_is_verified_only_on_its_own_scan_clean_evidence` | low | — |
| V-5 | Repeated tweaking to fish for a figure | Valuation integrity / customer | 10 per account per day — R/valuation/router.py:46 | CI: T/test_valuation_db.py `test_repeated_requests_are_bounded` | low | — |
| V-6 | Customer reaches the review desk | Review desk | Role gate | CI: T/test_valuation_review_db.py `test_customers_cannot_reach_the_review_desk` | low | — |

## 8. Admin desk and staff roles

| ID | Threat | Asset / actor / entry point | Control today | Proof | Residual | Disposition |
|---|---|---|---|---|---|---|
| A-1 | Token claim alone makes someone staff | Staff power / IdP misconfiguration | Roles come from approved grants, not the claim — R/staff/router.py, M/0013 | CI: T/test_staff_grants_db.py `test_a_token_claim_alone_grants_nothing` | low | — |
| A-2 | Self-granted or self-approved staff role | Staff power / platform admin | One admin proposes, another approves; grantee cannot approve; enforced in the database too | CI: T/test_staff_grants_db.py `test_the_person_granted_cannot_approve_their_own_grant`, `test_the_database_enforces_the_grant_rules` | low | — |
| A-3 | Stale role after revocation | Staff power | Roles re-read every request; any admin revokes | CI: T/test_staff_grants_db.py `test_one_admin_proposes_another_approves_and_any_admin_revokes`, `test_reading_staff_roles_leaves_no_open_transaction` | low | No grant expiry (time-bound access) |
| A-4 | One staff role doing the other's work | Separation of duties | Admin and valuer desks split, reads and writes | CI: T/test_staff_roles_db.py `test_a_platform_admin_cannot_work_the_valuation_desk`, `test_a_valuer_cannot_work_the_administration_desk`, `test_writes_follow_the_same_split` | low | — |
| A-5 | Insider reads documents with no case | Every non-valuation document / platform admin | Platform admin may read any document outside valuation; each URL issue is audited — R/evidence/router.py:286 | CI: T/test_staff_roles_db.py `test_documents_are_read_by_the_role_whose_work_they_are`; T/test_evidence_db.py `test_url_issuance_is_audited_without_the_url` | medium | No alert on unusual reads, no break-glass, no time-bound access; follow-up **FU-6** |
| A-6 | Reference data changed silently | Admin units, villages / platform admin | Maker-checker; database refuses silent edits and lost history | CI: T/test_reference_admin_db.py `test_a_district_gets_its_lao_name_and_a_second_admin_verifies_it`, `test_the_database_refuses_silent_edits_and_lost_history` | low | — |
| A-7 | Audit log altered | Audit trail / anyone with API DB access | Append-only triggers — M/0003 | CI: T/test_identity_db.py `test_audit_log_is_append_only` | medium | The API connects as the schema owner (§10, X-1), which can drop triggers; no external copy of the log. Follow-ups **FU-2**, **FU-5** |

## 9. Public site, contact form, invitations, push

| ID | Threat | Asset / actor / entry point | Control today | Proof | Residual | Disposition |
|---|---|---|---|---|---|---|
| P-1 | Contact form spam or flood | Admin inbox / anonymous / `POST /contact` | Consent required, strict fields, honeypot answers like success, 3 per sender per day, 5 per source per hour, 300 per site per hour, 12-month retention — R/contact/router.py, purge.py. Source = socket peer; `X-Forwarded-For` is read only past proxies listed in `TRUSTED_PROXIES` (WP-0113, pentest PT-01) | CI: T/test_contact_db.py `test_one_sender_is_limited_per_day_and_the_site_per_hour`, `test_one_network_source_cannot_use_up_the_channel`, `test_a_client_cannot_rotate_its_own_forwarded_header`, `test_the_spam_trap_answers_like_success_and_keeps_nothing`, `test_messages_expire_after_twelve_months` | low | A rotated client header no longer dodges the per-source budget. Production must list the edge proxy and the web server in `TRUSTED_PROXIES` (README); with none listed, all traffic through the web proxy shares one budget. Budgets are still in process memory: follow-up **FU-9** (shared limits) |
| P-2 | New-enquiry notice leaks sender data | Sender PII | Notifies active admins only and names no sender | CI: T/test_contact_db.py `test_each_new_message_notifies_active_admins_only_and_names_no_sender` | low | — |
| P-3 | Invitation code guessing | Company mandates / attacker | Crockford base32, shown once, only hash stored, single use, capped, same answer for expired/revoked/wrong, attempts throttled — R/company/invitations.py | CI: T/test_invitations_db.py `test_code_is_shown_once_and_only_its_hash_is_stored`, `test_codes_are_single_use`, `test_expired_revoked_and_wrong_codes_get_the_same_answer`, `test_failed_attempts_are_throttled` | low | — |
| P-4 | Push token stolen or notice content leaks | Push tokens, notice text / log reader, lost phone | Token never audited; Expo tokens only; a phone that changes hands stops receiving for the old account; at most five phones; generic text in the account language; signed-out phones not pushed — R/notifications/ | CI: T/test_push_db.py `test_a_phone_registers_once_and_the_token_is_never_audited`, `test_a_phone_that_changes_hands_stops_receiving_for_the_old_account`, `test_a_notice_is_pushed_once_generically_in_the_account_language`, `test_a_signed_out_phone_is_not_pushed` | low | — |
| P-5 | Notice reveals someone else's asset | Asset existence | Refused link requests announced without naming the asset; ended links not told who joined | CI: T/test_notifications_db.py `test_a_refused_link_request_is_announced_without_naming_the_asset`, `test_a_party_whose_link_ended_is_not_told_who_joined` | low | — |
| P-6 | Double push from two workers | User annoyance | SKIP LOCKED claim | CI: T/test_push_db.py `test_two_workers_never_claim_the_same_notice` | low | — |

## 10. Cross-cutting

| ID | Threat | Control today | Proof | Residual | Disposition |
|---|---|---|---|---|---|
| X-1 | **Missing database roles:** a bug or injection in the API runs with owner rights (drop triggers, rewrite audit, read everything) | None: no `CREATE ROLE` or `GRANT` in M/; the API and workers use one connection identity | code (absence: `git grep "CREATE ROLE\|GRANT "` in M/ is empty) | **high** | Follow-up **FU-2** (gap D-3) |
| X-2 | **No backups:** ransomware, operator error or disk loss destroys deeds, documents and audit | None: no backup job or restore drill anywhere in the repository (`git grep -il "pg_dump|pg_basebackup|restore drill"` outside `docs/spec/` finds only the BPP-DEV-001 gap analysis) | code (absence) | **critical** for production; not yet in production | Follow-up **FU-4**. Must be closed before PRODUCTION_ACTIVATED |
| X-3 | MFA for staff (built in WP-0157, off unless `STAFF_SECOND_STEP=1`) | see S-9 | code, tests | low once production sets it | Production setup must set it |
| X-4 | Supply-chain compromise | Frozen lockfiles (`uv sync --frozen`, pnpm), SHA-pinned actions in `.github/workflows/ci.yml`, seed `SHA256SUMS` | code | medium | No dependency scan, SBOM or provenance; follow-up **FU-10** |
| X-5 | Secrets in source or logs | Tokens and URLs not logged (S-8, E-4); config fails closed without secrets (S-1, W/lib/auth/auth.test.ts "config fails closed") | ran / CI | low | No secret scanner in CI (UNVERIFIED); part of FU-10 |
| X-6 | DoS on general endpoints | 429s on uploads, OCR, link requests, valuations, contact, invitations; BFF deadlines (W/lib/bff/upstream.ts, `upstream.test.ts`) | CI (clients) | medium | No general per-account or per-IP limit; in-memory budgets reset on restart and are per process; follow-up **FU-9** |
| X-7 | Load beyond the pilot | `T/test_load_baseline.py` (harness self-tests only) | ran in CI api-tests | low | Capacity numbers are Stage 11 work |

## 11. The SDD's 15 threats, mapped

| SDD threat (SDD risk) | Rows here | Today |
|---|---|---|
| IDOR / cross-tenant join (critical) | D-1, D-2, E-3, V-1 | IDOR controlled per record; tenancy accepted under ADR-0002 |
| Privilege escalation / stale roles (critical) | A-1–A-4, S-9 | Maker-checker built; MFA and grant expiry missing |
| Arbitrary SQL / GUC spoof (critical) | D-9, X-1 | Bound parameters; DB roles missing |
| Global matching inference (high) | D-3, D-4 | Built; timing not reviewed |
| Malware or OCR injection (high) | E-1, E-2, O-1–O-3 | Built, with two fail-open cases |
| PDF/QR leakage (high) | §12 | Not built (U5) |
| Token guessing/replay (high) | P-3, E-4, §12 | Invitations built; share tokens not built |
| Ledger fraud / duplicate writes (high) | — | No tax ledger; not applicable yet |
| GIS private inference (high) | M-1 | Only public reference POIs; parcel geometry not built |
| Analytics purpose creep (critical) | — | No analytics; not applicable yet |
| Audit tampering (high) | A-7 | Append-only triggers; owner role and no external copy |
| Backup leakage / ransomware (high) | X-2 | Missing |
| Insider misuse (high) | A-5 | Audited; no alerts or break-glass |
| Supply chain (high) | X-4 | Partly |
| DoS / runaway jobs (medium) | X-6, O-4, E-6, P-1 | Partly |

Threats only the build has: Maps-link SSRF (M-1), phone-photo location leak (E-5), contact-form flood (P-1), push token handling (P-4), BFF CSRF and open redirect (S-5, S-6).

## 12. Forward: sharing (U5), not built

Nothing below exists; it is the bar a sharing Work Package must meet before it starts (gap D-12). The SDD's PDF/QR leakage and token threats apply.

| ID | Threat | Required control (candidate) |
|---|---|---|
| U-1 | Share link guessed or enumerated | 256-bit random token, only its hash stored, expiry, single scope, rate-limited lookup with the same answer for wrong, expired and revoked |
| U-2 | Shared view reveals more than chosen | A safe projection built server-side from an allowlist of fields; no LTD number, titleholder ID data or precise point unless chosen; tests per field |
| U-3 | Exported PDF or QR keeps hidden data | Render from the safe projection only; no hidden layers or metadata; leakage test on the produced bytes |
| U-4 | Revoked share still works | Every view re-checks the share row; cached copies `Cache-Control: no-store`; revocation test |
| U-5 | Owner cannot see who viewed | View events audited per share, visible to the owner |
| U-6 | Shared documents bypass the scan | Only CLEAN documents, never the uploader-PENDING exception (E-2) |

**Status note (2026-12-03, WP-0130, extend-only):** a first sharing slice is built: a read-only link to one current issued valuation, nothing else. U-1: `secrets.token_urlsafe(32)`; only the SHA-256 is stored; 1-30 day expiry; one valuation per link; the lookup is `POST /api/v1/shared-valuation` (token in the body, never in a URL path or request log; the web page keeps it in the URL fragment); wrong, expired and revoked tokens give one 404; 60 lookups per source per hour in process memory (same limitation as P-1, FU-9). U-2: `SharedValuation` is an allowlist built server-side (no owner name, deed, asset code, asset id or point); the test asserts the exact key set and that the LTD number, name, asset code and id are absent. U-4: every view re-checks the row in the same statement that counts it; `Cache-Control: no-store`; revocation test. U-5: each view is an audit event (`VALUATION_SHARE_VIEWED`) and a counter the owner sees. U-6: no documents are shared. U-3: no PDF or QR yet. Code: R/valuation/share.py; tests: T/test_valuation_db.py (share section), W/e2e/valuation-review.spec.ts.

**Status note (2027-01-02, WP-0162, extend-only):** U-2: the allowlist gains one field, `pledged`: whether the owner recorded a loan on the property at the moment of viewing. The link never carries the lender's name, and the owner reads this beside the button that makes the link. Code: R/asset/pledges.py, R/valuation/share.py; test: T/test_valuation_db.py (share section).

## 13. Follow-up candidates

Each is a candidate for the operator; none is opened by this document.

| ID | Candidate | Closes | Risk now | Note |
|---|---|---|---|---|
| FU-1 | Decide the two fail-open cases: record them as an accepted deviation, or fail closed (uploader sees "waiting for scan"; OCR answers 503 while the scanner is down) | E-2, O-2 | medium | Gap D-5; the tests `test_unscanned_documents_reach_nobody_but_their_uploader` and `test_a_down_scanner_does_not_block_reading` would change |
| FU-2 | Database roles: a non-owner runtime role for the API, scoped roles for workers and migrations, audit tables writable by INSERT only | X-1, A-7 | high | Gap D-3; independent of tenancy |
| FU-3 | DONE (WP-0157): authenticator code for `platform_admin` and `valuation_officer`, checked by the API | S-9, X-3 | - | Gap D-6 |
| FU-4 | Backups and a restore drill for PostgreSQL and the object store, encrypted and access-restricted, with a dated drill record | X-2 | critical (production) | Stage 11 exit gate |
| FU-5 | External, append-only copy of the audit log | A-7 | medium | |
| FU-6 | Insider controls: alert on bulk or unusual staff document reads; time-bound grants; break-glass procedure | A-3, A-5 | medium | |
| FU-7 | Immutable originals (object lock) and document versions | E-9 | medium | Gap §2.8 |
| FU-8 | Encryption at rest required in production | E-10 | medium | C-9 |
| FU-9 | Shared rate limiting (Redis is already in the stack) for OCR, contact, Maps link and a general per-account limit; confirm the proxy topology so `X-Forwarded-For` is trustworthy | O-4, M-2, P-1, X-6 | medium | |
| FU-10 | Dependency scan, secret scan and SBOM in CI | X-4, X-5 | medium | |
| FU-11 | Sharing threat model controls U-1–U-6 written into the U5 Work Package | §12 | — | Before U5 starts |

> **Status note (2026-12-03, WP-0132, extend-only):** the "Analytics purpose creep" row above is now applicable.
> The first analytics surface counts two pre-account funnel steps (`LANDING_VIEW`, `REGISTER_START`) as daily totals
> in `analytics.funnel_daily` (day, step, count): no account, address, device, cookie or body is stored, the
> browser skips the count under Global Privacy Control or Do Not Track, and a per-source hourly budget (memory
> only, FU-9) limits inflation. Later steps are counted from records already kept. Only platform admins read
> totals (`GET /api/v1/admin/funnel`), and the purpose is limited to the ratified KPIs SI-1 and SI-3. Adding a
> step, an identifier or a third-party service is a new purpose and needs its own Work Package and review.
