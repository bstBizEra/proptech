# Evidence and verification record

> BPP-G0-001 | v1.0.0-rc.2 | Proposed admission supplement; unsigned. No runtime evidence.

Use separate immutable records per check: evidence ID, UTC timestamp, repository SHA, environment ID, tool versions, command, expected outcome, actual outcome, exit code, sanitized log/artifact digest, author, reviewer and status. Allowed statuses: not_run, pass, fail, blocked, not_applicable (approved rationale). Capture RED/GREEN and full regression results for behavioral changes. Never include secrets, title deeds, customer data or bearer URLs. A failed or missing mandatory check blocks the relevant gate. Re-review when code/configuration or material assumptions change. Static package verification is separate from runtime testing. Evidence template: ID ___; task/RC ___; expected ___; actual ___; artifact SHA ___; reviewer ___; disposition ___.
