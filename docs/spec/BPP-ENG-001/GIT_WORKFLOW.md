# Git worktree and integration strategy

> BPP-ENG-001 | v0.5.0-draft | 2026-12-01 | Proposed operating baseline; no execution or approval implied.

## Discovery and isolation
Use the actual repository location supplied by operator, not guessed paths. Read `git status --short`, `git branch --show-current`, `git worktree list`, `git rev-parse HEAD` and inspect remotes without exposing credentials. Preserve dirty changes; don't stash/reset another actor's files. Fetch only with approved network policy.

## Proposed commands (not executed)
```bash
git worktree add -b feat/bpp-m04-02 ../bpp-wt-m04-02 <approved-base-sha>
git -C ../bpp-wt-m04-02 status --short
# edit and test only in assigned worktree
git -C ../bpp-wt-m04-02 diff --check
git -C ../bpp-wt-m04-02 add <explicit-paths>
git -C ../bpp-wt-m04-02 commit -m 'feat(property): M04-02 implement registry rules'
```
Use Windows-compatible shell paths when appropriate; avoid simultaneous Windows/WSL writes into same checkout. Do not stage all files indiscriminately. PR targets approved integration branch, no direct main changes. CI and independent review required. Coordinator sequences merge, retests integration and checks base drift. Do not force push or move shared branch refs. Remove worktree only after clean status, merged/retained commits and explicit owner confirmation. Release tags only after gate approval; docs version independent of application SemVer.
