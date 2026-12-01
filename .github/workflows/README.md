# .github/workflows

`ci.yml` runs the TF-001 §14 gates that exist so far (API tests incl. golden
vectors; offline migration render). Actions are pinned by commit SHA (§3).
Further gates join as their surfaces are built. `sbom-scan` (WP-0099) makes CycloneDX
SBOMs with Trivy for the lockfiles and compose images and scans them; it is report-only
until the operator sets its failure threshold.
