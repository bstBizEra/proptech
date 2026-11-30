"""WP-0065 guard: the three areas keep their code boundary.

Property & Asset code (asset, evidence, valuation, ocr) and the shared kernel never import the User Profile
(`profile`) or Company Profile (`company`) packages; they use `identity.access` and `shared_kernel` instead.
The old mixed `customer` package stays gone."""

import re
from pathlib import Path

PKG = Path(__file__).resolve().parents[1] / "src" / "proptech_api"
PROPERTY_AND_SHARED = ["asset", "evidence", "valuation", "valuation_engine", "ocr", "shared_kernel", "identity"]


def _imports(path: Path) -> set[str]:
    return set(re.findall(r"^\s*(?:from|import)\s+(proptech_api\.[\w.]+)", path.read_text(encoding="utf-8"), re.M))


def test_property_and_shared_code_do_not_import_profile_or_company() -> None:
    offenders = [f"{p.relative_to(PKG)} -> {m}"
                 for area in PROPERTY_AND_SHARED for p in (PKG / area).rglob("*.py")
                 for m in _imports(p) if m.startswith(("proptech_api.profile", "proptech_api.company"))]
    assert offenders == []


def test_profile_does_not_import_company() -> None:
    offenders = [str(p.relative_to(PKG)) for p in (PKG / "profile").rglob("*.py")
                 if any(m.startswith("proptech_api.company") for m in _imports(p))]
    assert offenders == []


def test_mixed_customer_package_is_gone() -> None:
    assert not (PKG / "customer").exists()
    assert not [p for p in PKG.rglob("*.py") if any(m.startswith("proptech_api.customer") for m in _imports(p))]
