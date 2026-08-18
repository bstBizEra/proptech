"""Governance-contract validation (Mandate §10 Stage 0: deterministic validation).

Meta-validates the three durable-work schemas, validates every Work Package
instance in docs/governance/work-packages/, and proves the schema fails closed
on a defective Work Package.
"""

import json
from pathlib import Path

import pytest
import yaml
from jsonschema import Draft202012Validator, ValidationError, validate

ROOT = Path(__file__).resolve().parents[3]
SCHEMAS = ROOT / "contracts" / "schemas"
WORK_PACKAGES = sorted((ROOT / "docs" / "governance" / "work-packages").glob("WP-*.yaml"))


@pytest.mark.parametrize(
    "name", ["work-package.schema.json", "evidence-receipt.schema.json", "ballot.schema.json"]
)
def test_schema_meta_validates(name: str) -> None:
    schema = json.loads((SCHEMAS / name).read_text())
    Draft202012Validator.check_schema(schema)


@pytest.mark.parametrize("wp_path", WORK_PACKAGES, ids=lambda p: p.stem)
def test_work_package_instances_validate(wp_path: Path) -> None:
    schema = json.loads((SCHEMAS / "work-package.schema.json").read_text())
    validate(yaml.safe_load(wp_path.read_text()), schema)


def test_at_least_one_work_package_exists() -> None:
    assert WORK_PACKAGES, "No ticket, no material work (Invariant 2) — WP files must exist"


def test_defective_work_package_fails_closed() -> None:
    schema = json.loads((SCHEMAS / "work-package.schema.json").read_text())
    wp = yaml.safe_load(WORK_PACKAGES[0].read_text())
    del wp["rollback"]  # rollback-free work must be rejected (Mandate Phase E)
    with pytest.raises(ValidationError):
        validate(wp, schema)


def test_unknown_fields_fail_closed() -> None:
    schema = json.loads((SCHEMAS / "work-package.schema.json").read_text())
    wp = yaml.safe_load(WORK_PACKAGES[0].read_text())
    wp["smuggled_authority"] = "unlimited"
    with pytest.raises(ValidationError):
        validate(wp, schema)
