# Cross-agent handoff protocol

> BPP-ENG-001 | v0.5.0-draft | 2026-12-01 | Proposed operating baseline; no execution or approval implied.

## Claim and lease
Coordinator is sole writer of canonical task state. A claim includes task, actor, base SHA, worktree, allowed paths, lease expiry and dependencies. Proposed 4-hour renewable lease; expiry triggers reconciliation, not automatic takeover. Check working tree and unpushed commits before reassigning. No parallel writers to a migration or shared contract.

## Handoff packet
Use templates/HANDOFF.md. Sender records commit SHA, changed files, contract changes, test commands/results, remaining risks, next action and explicit acceptance request. Receiver verifies checkout and dependency evidence; acknowledge or reject with reason. No secret values in packet. An interface handoff may unblock dependent design only after architect approval; full task dependencies remain as registry until amended.

## Conflict protocol
Freeze contested changes; compare baseline, ADR and both diffs. Coordinator appoints owner to reconcile with minimal patch; re-run affected contract tests. No force-push, checkout reset, deleting worktrees or taking over another agent's changes. Escalate security, legal and irreversible actions to authorized humans. Log decision and affected task IDs.
