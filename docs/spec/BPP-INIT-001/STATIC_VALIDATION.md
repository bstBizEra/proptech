# Static validation — reconstructed release

- 16 recovered specification files.
- 14 baseline releases copied byte-for-byte from Library rc.7 and its embedded baseline.
- 85 original task records byte-identical to engineering archive.
- 52 validation schemas recovered; OpenAPI JSON/YAML equality passed.
- JSON parsing, Compose and CI YAML parsing, Python syntax parsing passed.
- Node static check: Static contract counts passed; no runtime services verified.
- No dependencies installed; no repository initialization, runtime verification or approval.
- Original rc.8 ZIP unavailable; reconstructed scaffold files are not certified byte-identical. See provenance.

## rc.9 validation (2026-12-01)

- Every rc.8 file present in the source folder is carried into rc.9; the only rc.8 files whose bytes changed are `README.md`, `OPEN_DECISIONS.md`, `STATIC_VALIDATION.md` (sections appended) and `MANIFEST.json`, `SHA256SUMS.txt` (regenerated).
- `SHA256SUMS.txt` keeps the rc.8 entry order. Present files are re-hashed; baseline entries for binaries this compact package excludes keep their rc.8 hash. The two new files are appended.
- Each fact in `AS_BUILT_DECISIONS.md` and `GAP_ANALYSIS.md` was read from `bstBizEra/proptech` at commit `58a0e3d` with `git show` / `git ls-tree`. No dependency was installed and no service was started.
- Not checked: port bindings, permission seeds, licences other than OSM, agent sandbox behaviour, field-by-field comparison of the 52 scaffold schemas with `contracts/`.

## v1.0.0-rc.10 checks (tools/build_rc10.py)
Passed: every evidence and source path exists at bprop 8e07bbea4202c06413e84ff8841d44440a71ddac; every variable in a rewritten env example appears in a cited source; every rewritten file replaces an rc.9 file; every gap has a disposition and every OPEN ID is defined (13 fixed, 24 open); MANIFEST.json and SHA256SUMS.txt verify for every present file. The 14 baseline zips are listed but absent, as in rc.9.

Not verified: that the examples start a working stack; anything the re-check marks UNVERIFIED.
