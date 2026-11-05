"""Governance-contract validation (Mandate §10 Stage 0: deterministic validation).

Meta-validates all eight durable-work schema kinds, validates every governance
instance file (work packages, exceptions), and proves both the schemas and the
C-1 admission control fail closed.
"""

import importlib.util
import json
from pathlib import Path

import pytest
import yaml
from jsonschema import Draft202012Validator, ValidationError, validate

ROOT = Path(__file__).resolve().parents[3]
SCHEMAS = ROOT / "contracts" / "schemas"
GOVERNANCE = ROOT / "docs" / "governance"
WORK_PACKAGES = sorted((GOVERNANCE / "work-packages").glob("WP-*.yaml"))
EXCEPTIONS = sorted((GOVERNANCE / "exceptions").glob("EXC-*.yaml"))

ALL_SCHEMA_KINDS = [
    "work-package.schema.json",
    "evidence-receipt.schema.json",
    "ballot.schema.json",
    "context-receipt.schema.json",
    "handoff.schema.json",
    "risk.schema.json",
    "exception.schema.json",
    "disposition.schema.json",
]


def _schema(name: str) -> dict:
    return json.loads((SCHEMAS / name).read_text())


@pytest.mark.parametrize("name", ALL_SCHEMA_KINDS)
def test_schema_meta_validates(name: str) -> None:
    Draft202012Validator.check_schema(_schema(name))


def test_all_eight_mandated_schema_kinds_exist() -> None:
    assert len(ALL_SCHEMA_KINDS) == 8
    for name in ALL_SCHEMA_KINDS:
        assert (SCHEMAS / name).exists(), name


@pytest.mark.parametrize("wp_path", WORK_PACKAGES, ids=lambda p: p.stem)
def test_work_package_instances_validate(wp_path: Path) -> None:
    validate(yaml.safe_load(wp_path.read_text()), _schema("work-package.schema.json"))


@pytest.mark.parametrize("exc_path", EXCEPTIONS, ids=lambda p: p.stem)
def test_exception_instances_validate(exc_path: Path) -> None:
    validate(yaml.safe_load(exc_path.read_text()), _schema("exception.schema.json"))


def test_at_least_one_work_package_exists() -> None:
    assert WORK_PACKAGES, "No ticket, no material work (Invariant 2) — WP files must exist"


def test_defective_work_package_fails_closed() -> None:
    wp = yaml.safe_load(WORK_PACKAGES[0].read_text())
    del wp["rollback"]  # rollback-free work must be rejected (Mandate Phase E)
    with pytest.raises(ValidationError):
        validate(wp, _schema("work-package.schema.json"))


def test_unknown_fields_fail_closed() -> None:
    wp = yaml.safe_load(WORK_PACKAGES[0].read_text())
    wp["smuggled_authority"] = "unlimited"
    with pytest.raises(ValidationError):
        validate(wp, _schema("work-package.schema.json"))


def test_open_ended_exception_fails_closed() -> None:
    exc = yaml.safe_load(EXCEPTIONS[0].read_text())
    del exc["expiry"]  # Invariant 15: exceptions must expire
    with pytest.raises(ValidationError):
        validate(exc, _schema("exception.schema.json"))


# --- C-1 admission-control logic -------------------------------------------

def _admission_module():
    path = ROOT / ".github" / "scripts" / "check_wp_admission.py"
    spec = importlib.util.spec_from_file_location("check_wp_admission", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _tree(module, monkeypatch, files: dict[str, str]) -> None:
    """Stand in for the commit's own tree (the check reads files with `git show <sha>:<path>`)."""
    schema = (ROOT / module.SCHEMA_PATH).read_text()
    monkeypatch.setattr(module, "file_at", lambda sha, path, root=None: {module.SCHEMA_PATH: schema, **files}.get(path))


def test_admission_rejects_commit_without_wp_reference(monkeypatch) -> None:
    module = _admission_module()
    monkeypatch.setattr(module, "message_of", lambda sha, root=None: "feat: sneaky unticketed change")
    errors = module.check_commit("0" * 40)
    assert errors and "no [WP-NNNN] reference" in errors[0]


def test_admission_rejects_draft_work_package(monkeypatch) -> None:
    module = _admission_module()
    wp = yaml.safe_load(WORK_PACKAGES[0].read_text())
    wp["id"] = "WP-9999"
    wp["status"] = "DRAFT"
    _tree(module, monkeypatch, {f"{module.WP_DIR}/WP-9999.yaml": yaml.safe_dump(wp)})
    monkeypatch.setattr(module, "message_of", lambda sha, root=None: "feat: premature [WP-9999]")
    errors = module.check_commit("0" * 40)
    assert errors and "not executable" in errors[0]


def test_admission_rejects_missing_wp_file(monkeypatch) -> None:
    module = _admission_module()
    _tree(module, monkeypatch, {})
    monkeypatch.setattr(module, "message_of", lambda sha, root=None: "feat: ghost ticket [WP-4242]")
    errors = module.check_commit("0" * 40)
    assert errors and "no file" in errors[0]
