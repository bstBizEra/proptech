# Agent execution and authority

> BPP-G0-001 | v1.0.0-rc.2 | Proposed admission supplement; unsigned. No runtime evidence.

Each agent must have unique identity, role, approved task ID, base SHA, worktree, writable paths, tool/command allowlist, network policy and lease expiry. Verify OS-enforced isolation with harmless synthetic out-of-scope read/write tests; prompt instructions alone are not sandbox security. No global config edits, force push, shared ref changes or access to production secrets. Native Windows/WSL capabilities must be verified per runner. Claim only after dependencies and G0 admission. Reviewer must differ from author. Coordinator owns registry transitions; expired leases freeze work until reassigned. Report unexpected changes and preserve unrelated edits. Record evidence of deny tests and operator approval. No agents provisioned.
