"""WP-0099: every accepted advisory in .github/trivyignore.yaml expires and is backed by an ACTIVE EXC record.

The sbom.yml gate ignores these ids until expired_at; without a date an exception would never end."""

import datetime as dt
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[3]
IGNORE = ROOT / ".github" / "trivyignore.yaml"
EXCEPTIONS = ROOT / "docs" / "governance" / "exceptions"


def test_every_ignored_advisory_expires_and_names_an_active_exception() -> None:
    entries = yaml.safe_load(IGNORE.read_text(encoding="utf-8"))["vulnerabilities"]
    assert entries
    for entry in entries:
        assert isinstance(entry.get("expired_at"), dt.date), entry
        record = EXCEPTIONS / f"{entry['statement']}.yaml"
        assert record.is_file(), entry
        exc = yaml.safe_load(record.read_text(encoding="utf-8"))
        assert exc["status"] == "ACTIVE", entry
        assert entry["id"] in exc["statement"], entry
