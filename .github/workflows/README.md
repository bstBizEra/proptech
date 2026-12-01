# .github/workflows

`ci.yml` runs the TF-001 §14 gates that exist so far (API tests incl. golden
vectors; offline migration render). Actions are pinned by commit SHA (§3).
Further gates join as their surfaces are built.

`sbom.yml` (WP-0099) makes CycloneDX SBOMs with Trivy for the three lockfiles and the
compose images and scans them, on pull requests, on `main`, weekly and on demand. The
lockfiles fail on CRITICAL and HIGH advisories that have a fix; images are report-only.
Accepted findings go in `../trivyignore.yaml`, each with an expiry date and an EXC record.
