# Windows Wsl2 Setup

> INIT-04 | BPP-INIT-001 v1.0.0-rc.8 | Proposed, not admitted.

## Objective
Windows/WSL2 operating model

## Implementation procedure
Inspect `wsl --status` and `wsl -l -v` in PowerShell. If using Docker Desktop, verify approved WSL integration rather than starting a second daemon. Choose one canonical Git/Node toolchain per worktree; use Linux filesystem for Linux-heavy builds where practical. Windows-mounted paths require tested permissions, file watching, case sensitivity and line endings. For a Windows project root use its actual mapped `/mnt/d/...` equivalent only after confirmation. Avoid shared node_modules between OSes.
Test loopback port access from the intended host, avoid exposing Docker socket to agents, verify sandbox denial via harmless out-of-scope synthetic operations. Do not assume native Windows or WSL sandbox support.

## Acceptance and evidence
Record OS-enforced deny tests, path mapping, port checks and toolchain compatibility.

Status: pending. Source: BPP-BASE, G0, CONTRACT, FE, BE, UI, INT and OPS baseline.
