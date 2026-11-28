"""Every database test file runs in CI (WP-0046).

The CI database job lists its test files by name. WP-0046's deadlock regression test (test_db_pool_db.py) was
not on that list, so CI skipped it in the API job (no database) and never ran it in the database job: green CI
said nothing about the fix. This check fails when a test file that needs a database is missing from the job.
"""

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
TESTS = Path(__file__).resolve().parent
READS_DB = re.compile(r"""environ(?:\.get\(|\[)\s*["']TEST_DATABASE_URL""")


def needs_database(path: Path) -> bool:
    """A test module that reads the test database's URL needs the database job."""
    return bool(READS_DB.search(path.read_text(encoding="utf-8")))


def ci_database_job_files() -> set[str]:
    ci = (ROOT / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
    step = ci[ci.index("name: Database and evidence-integration tests"):]
    step = step[:step.index("\n\n")]
    return set(re.findall(r"tests/(test_\w+\.py)", step))


def test_every_database_test_file_runs_in_the_database_job():
    needed = {p.name for p in TESTS.glob("test_*.py") if needs_database(p)}
    missing = needed - ci_database_job_files()
    assert not missing, f"add to the CI database job in .github/workflows/ci.yml: {sorted(missing)}"


def test_the_job_lists_only_files_that_exist():
    stale = {f for f in ci_database_job_files() if not (TESTS / f).exists()}
    assert not stale, f"the CI database job names missing files: {sorted(stale)}"
