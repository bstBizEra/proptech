"""The committed data dictionary matches the migrated database (WP-0082).

Regenerates docs/database/data-dictionary.md from the test database with .github/scripts/build_data_dictionary.py
and fails on any difference, so a migration that changes a table must update the dictionary in the same change.

Needs TEST_DATABASE_URL (a database at migration head); skipped without it.
"""

import difflib
import importlib.util
import os
from pathlib import Path

import pytest

DB_URL = os.environ.get("TEST_DATABASE_URL")
if not DB_URL:
    if os.environ.get("REQUIRE_DB") == "1":
        raise RuntimeError("REQUIRE_DB=1 but TEST_DATABASE_URL is not set")
    pytest.skip("TEST_DATABASE_URL not set", allow_module_level=True)

ROOT = Path(__file__).resolve().parents[3]
DICTIONARY = ROOT / "docs" / "database" / "data-dictionary.md"
GENERATOR = ROOT / ".github" / "scripts" / "build_data_dictionary.py"


def load_generator():
    spec = importlib.util.spec_from_file_location("build_data_dictionary", GENERATOR)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_committed_dictionary_matches_the_migrated_database():
    generated = load_generator().build(DB_URL)
    committed = DICTIONARY.read_text(encoding="utf-8")
    diff = "".join(list(difflib.unified_diff(committed.splitlines(True), generated.splitlines(True),
                                             "committed", "database"))[:60])
    assert committed == generated, (
        "docs/database/data-dictionary.md is out of date; regenerate it with "
        f".github/scripts/build_data_dictionary.py:\n{diff}")


def test_every_schema_is_mapped_to_the_sdd_target():
    generated = load_generator().build(DB_URL)
    assert "not yet mapped" not in generated, "add the new schema to SDD_GROUPS in build_data_dictionary.py"
