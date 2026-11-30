"""API error-code catalog (WP-0081): docs/api/error-codes.md matches the code it is generated from.

A new refusal code, a changed status, or a changed message in errorKey or the i18n catalogs makes the committed
catalog stale, and this test fails until the builder is rerun and the result committed.
"""

import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
SCRIPT = ROOT / ".github" / "scripts" / "build_error_catalog.py"


def load():
    spec = importlib.util.spec_from_file_location("build_error_catalog", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_committed_catalog_matches_its_sources():
    assert load().main(["--check"]) == 0, "run .github/scripts/build_error_catalog.py and commit the result"


def test_coded_refusal_ignores_text_rules_and_prefers_its_code():
    build = load()
    rules, fallback = build.client_rules()
    assert build.message_key(rules, fallback, 412, "ASSET_VERSION_CONFLICT") == ("errVersionConflict", True)
    assert build.message_key(rules, fallback, 428, "CONSENT_REQUIRED") == ("errNeedConsent", False)
    assert build.message_key(rules, fallback, 418, "NO_SUCH_CODE") == (fallback, False)
