"""C-1 admission control (Mandate Invariant 2: no ticket, no material work).

Every commit under review must carry a [WP-NNNN] reference in its message, and
the referenced Work Package file must exist, validate against the schema, and be
in an executable status - all read from that commit's own tree (Invariant 5,
exact-revision binding). A commit is judged by the WP as it stood when the work was
committed: work done while a WP was IN_PROGRESS stays admitted after the WP is
later blocked, and a new commit on a blocked WP is refused (its tree carries the
blocked status). Fails closed: unparseable input, a WP file or schema missing
from the commit's tree, or a schema violation exits non-zero.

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
SCHEMA_PATH = "contracts/schemas/work-package.schema.json"
WP_DIR = "docs/governance/work-packages"
WP_REF = re.compile(r"\[(WP-[0-9]{4})\]")
EXECUTABLE_STATUSES = {"READY", "IN_PROGRESS", "DONE"}
# Bootstrap floor: commits before governance existed are exempt (immutable history).
ADMISSION_FLOOR = "dc4e1bc"


def commits_in(range_spec: str, root: Path = ROOT) -> list[str]:
    out = subprocess.run(
        ["git", "rev-list", "--no-merges", range_spec],
        capture_output=True, text=True, check=True, cwd=root,
    )
    return [line for line in out.stdout.splitlines() if line]


def message_of(sha: str, root: Path = ROOT) -> str:
    return subprocess.run(
        ["git", "log", "-1", "--format=%B", sha],
        capture_output=True, text=True, check=True, cwd=root,
    ).stdout


def file_at(sha: str, path: str, root: Path = ROOT) -> str | None:
    """A file's content in the commit's own tree, or None if the commit does not contain it."""
    shown = subprocess.run(["git", "show", f"{sha}:{path}"], capture_output=True, text=True, cwd=root)
    return shown.stdout if shown.returncode == 0 else None


def is_exempt(sha: str, root: Path = ROOT, floor: str = ADMISSION_FLOOR) -> bool:
    probe = subprocess.run(
        ["git", "merge-base", "--is-ancestor", sha, floor], cwd=root, capture_output=True
    )
    return probe.returncode == 0


def check_commit(sha: str, root: Path = ROOT) -> list[str]:
    errors: list[str] = []
    message = message_of(sha, root)
    refs = WP_REF.findall(message)
    if not refs:
        return [f"{sha[:7]}: no [WP-NNNN] reference in commit message"]
    schema_text = file_at(sha, SCHEMA_PATH, root)
    if schema_text is None:
        return [f"{sha[:7]}: no Work Package schema at {SCHEMA_PATH} in this commit"]
    schema = json.loads(schema_text)
    for ref in sorted(set(refs)):
        wp_path = f"{WP_DIR}/{ref}.yaml"
        wp_text = file_at(sha, wp_path, root)
        if wp_text is None:
            errors.append(f"{sha[:7]}: {ref} has no file at {wp_path} in this commit")
            continue
        wp = yaml.safe_load(wp_text)
        violations = list(Draft202012Validator(schema).iter_errors(wp))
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
