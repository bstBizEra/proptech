# FE-13 — Document upload and export UI

> BPP-FE-001 | v1.0.0-rc.4 | Candidate only | Phase 1 | Sources: BPP-UX-001, BPP-CONTRACT-001 rc.3, BPP-BASE-001, BPP-G0-001 and BPP-ENG/OPS-001. No runtime or stakeholder approval.

## Upload sequence
Create document SDD_15, or new version SDD_16; receive UploadSlot (document_id, version_id, upload_url, expires_at, quarantine). Do not use URL until storage origin, method, signed headers, limits and CORS contract approved. Candidate direct upload uses only server-issued short-lived slot to allowlisted HTTPS origin, never bearer/session cookies; alternatively authorized server streaming. Compute SHA-256 when feasible; server validates bytes and generation. Complete GAP_15, poll GAP_17; quarantine cannot preview/download; only clean plus original-read grant enables SDD_17. Review extracted fields via SDD_18; never label OCR official verification. Abort on switch/logout; revoke object URLs and clear file buffers; no local persistence. Pending upload expiry, cleanup and retry are server concerns.

## PDF and sharing
Use server-generated approved disclosure snapshot, preview GAP_29; publish SDD_24 disabled until broker verified. Export SDD_27 and status SDD_28, download GAP_32 only after approved broker; GAP_33 cancellation persistence pending. Never generate authoritative PDF from client DOM. Online revoke does not recall saved PDF. No raw deed or token in logs, filenames or analytics.

## Acceptance FE-A13
Reject wrong MIME/size/checksum, expired slot, unauthorized original download, infected/quarantine files, tenant switch mid-upload, cancellation and revoked export. Verify masked PDFs by text extraction and visual inspection separately at G5.
