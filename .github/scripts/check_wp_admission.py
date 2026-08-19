"""C-1 admission control (Mandate Invariant 2: no ticket, no material work).

Every commit under review must carry a [WP-NNNN] reference in its message, and
the referenced Work Package file must exist, validate against the schema, and be
in an executable status. Fails closed: unparseable input, missing WP file, or
schema violation exits non-zero.

Usage:
  python check_wp_admission.py --range <base>..<head>   # CI push/PR
  python check_wp_admission.py --head                   # local pre-push check
"""

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

import yaml
from jsonschema import Draft202012Validator

ROOT = Path(__file__).resolve().parents[2]
SCHEMA = json.loads((ROOT / "contracts" / "schemas" / "work-package.schema.json").read_text())
WP_DIR = ROOT / "docs" / "governance" / "work-packages"
WP_REF = re.compile(r"\[(WP-[0-9]{4})\]")
EXECUTABLE_STATUSES = {"READY", "IN_PROGRESS", "DONE"}
# Bootstrap floor: commits before governance existed are exempt (immutable history).
ADMISSION_FLOOR = "dc4e1bc"


def commits_in(range_spec: str) -> list[str]:
    out = subprocess.run(
        ["git", "rev-list", "--no-merges", range_spec],
        capture_output=True, text=True, check=True, cwd=ROOT,
    )
    return [line for line in out.stdout.splitlines() if line]


def message_of(sha: str) -> str:
    return subprocess.run(
        ["git", "log", "-1", "--format=%B", sha],
        capture_output=True, text=True, check=True, cwd=ROOT,
    ).stdout


def is_exempt(sha: str) -> bool:
    probe = subprocess.run(
        ["git", "merge-base", "--is-ancestor", sha, ADMISSION_FLOOR], cwd=ROOT
    )
    return probe.returncode == 0


def check_commit(sha: str) -> list[str]:
    errors: list[str] = []
    message = message_of(sha)
    refs = WP_REF.findall(message)
    if not refs:
        return [f"{sha[:7]}: no [WP-NNNN] reference in commit message"]
    for ref in set(refs):
        wp_path = WP_DIR / f"{ref}.yaml"
        if not wp_path.exists():
            errors.append(f"{sha[:7]}: {ref} has no file at {wp_path}")
            continue
        wp = yaml.safe_load(wp_path.read_text())
        violations = list(Draft202012Validator(SCHEMA).iter_errors(wp))
        if violations:
            errors.append(f"{sha[:7]}: {ref} fails schema: {violations[0].message}")
        elif wp.get("status") not in EXECUTABLE_STATUSES:
            errors.append(f"{sha[:7]}: {ref} status {wp.get('status')!r} is not executable")
    return errors


def main() -> int:
    parser = argparse.ArgumentParser()
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--range")
    group.add_argument("--head", action="store_true")
    args = parser.parse_args()

    shas = ["HEAD"] if args.head else commits_in(args.range)
    if args.head:
        shas = [subprocess.run(["git", "rev-parse", "HEAD"], capture_output=True,
                               text=True, check=True, cwd=ROOT).stdout.strip()]
    all_errors: list[str] = []
    checked = 0
    for sha in shas:
        if is_exempt(sha):
            continue
        checked += 1
        all_errors.extend(check_commit(sha))

    if all_errors:
        print("WP ADMISSION: FAIL")
        for error in all_errors:
            print(f"  - {error}")
        return 1
    print(f"WP ADMISSION: PASS ({checked} commit(s) checked, exempt-floor {ADMISSION_FLOOR})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
