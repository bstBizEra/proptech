# Company documents

A person who claims a company uploads the company's and their role's evidence. Each file is scanned for malware, and unsafe files are refused. Only the company's own side and the platform admins can open the documents. An admin decides the claim by citing stored documents, and the owner sees the outcome.

## Sub-features

- `docs-upload`: uploads under `org-docs` show `scan-status`. An unsafe file (EICAR) is refused.
- `docs-privacy`: someone outside the company cannot open its documents.
- `docs-decide`: the admin opens the case from `queue-organizations` / `queue-mandates`, cites the documents and decides (`admin-message`).
- `docs-outcome`: the owner sees `org-level` and `org-mandate` after the decision.

## How to get to it (user POV)

- The claimant: `/organizations`, then their company, then the documents section `org-docs`.
- The admin: `/admin`, then the organization and mandate queues.

## Driving it with verify.ps1

Preconditions:

- Doctor is READY, and the `malware-scanner` container is up.

- **Whole feature.** Run `verify.ps1 drive -Spec documents`. Pass: 4 tests pass, and the upload screenshot shows the clean scan status.

## Gotchas

- The spec refuses an EICAR test file. That proves ClamAV is wired up, not mocked. With ClamAV down, uploads stay unscanned and the spec fails.
- Documents go to SeaweedFS (S3). If `local-windows.ps1 setup` never ran `evidence.provision`, uploads fail with a storage error.
