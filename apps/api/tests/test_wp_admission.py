"""C-1 admission control judges each commit at its own revision (Invariant 5).

CI run 42068281583 refused six earlier [WP-0027] commits once WP-0027 was later set to
BLOCKED_BY_EXTERNAL_AUTHORITY: the check read today's WP file, not the one each commit was made
under. Work done while a WP was IN_PROGRESS must stay admitted; new work on a blocked WP must not."""

import importlib.util
import re
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[3]
SCRIPT = ROOT / ".github" / "scripts" / "check_wp_admission.py"
SCHEMA = ROOT / "contracts" / "schemas" / "work-package.schema.json"
TEMPLATE = ROOT / "docs" / "governance" / "work-packages" / "WP-0038.yaml"


def _load():
    spec = importlib.util.spec_from_file_location("check_wp_admission", SCRIPT)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


admission = _load()


@pytest.fixture
def repo(tmp_path):
    def git(*args):
        return subprocess.run(["git", *args], cwd=tmp_path, check=True, capture_output=True, text=True).stdout.strip()
    git("init", "-q")
    git("config", "user.email", "ci@example.invalid")
    git("config", "user.name", "ci")
    (tmp_path / "contracts" / "schemas").mkdir(parents=True)
    shutil.copy(SCHEMA, tmp_path / "contracts" / "schemas" / "work-package.schema.json")
    (tmp_path / "docs" / "governance" / "work-packages").mkdir(parents=True)

    def commit(message, wp_status=None, wp_id="WP-0900"):
        if wp_status is not None:
            text = TEMPLATE.read_text(encoding="utf-8").replace("id: WP-0038", f"id: {wp_id}")
            # Whatever the template's own status is today (it was IN_PROGRESS, now DONE): set the one under test.
            text, n = re.subn(r"(?m)^status: \S+$", f"status: {wp_status}", text, count=1)
            assert n == 1, "template has no top-level status line"
            (tmp_path / "docs" / "governance" / "work-packages" / f"{wp_id}.yaml").write_text(text, encoding="utf-8")
        (tmp_path / "work.txt").write_text(message, encoding="utf-8")
        git("add", "-A")
        git("commit", "-q", "-m", message)
        return git("rev-parse", "HEAD")
    return tmp_path, commit


def test_work_done_while_a_wp_was_in_progress_stays_admitted_after_it_is_blocked(repo) -> None:
    root, commit = repo
    earlier = commit("[WP-0900] build the leg", wp_status="IN_PROGRESS")
    commit("[WP-0901] record the stop", wp_status="IN_PROGRESS", wp_id="WP-0901")
    blocked_now = commit("[WP-0901] block WP-0900", wp_status="BLOCKED_BY_EXTERNAL_AUTHORITY")
    assert admission.check_commit(earlier, root) == []                     # judged at its own revision
    assert admission.check_commit(blocked_now, root) == []                 # booked to the executable WP-0901


def test_new_work_on_a_blocked_wp_is_refused(repo) -> None:
    root, commit = repo
    commit("[WP-0900] start", wp_status="IN_PROGRESS")
    commit("[WP-0900] stop at the circuit breaker", wp_status="BLOCKED_BY_EXTERNAL_AUTHORITY")
    later = commit("[WP-0900] sneak in more work")
    (error,) = admission.check_commit(later, root)
    assert "not executable" in error


def test_a_wp_that_does_not_exist_yet_in_the_commit_is_refused(repo) -> None:
    root, commit = repo
    early = commit("[WP-0900] work before the ticket exists")
    commit("[WP-0900] ticket added afterwards", wp_status="IN_PROGRESS")
    (error,) = admission.check_commit(early, root)
    assert "has no file" in error and "in this commit" in error


def test_a_commit_without_a_reference_is_refused(repo) -> None:
    root, commit = repo
    sha = commit("no ticket here", wp_status="IN_PROGRESS")
    assert admission.check_commit(sha, root) == [f"{sha[:7]}: no [WP-NNNN] reference in commit message"]


def test_a_wp_that_breaks_the_schema_is_refused(repo) -> None:
    root, commit = repo
    sha = commit("[WP-0900] bad ticket", wp_status="NOT_A_STATUS")
    (error,) = admission.check_commit(sha, root)
    assert "fails schema" in error
