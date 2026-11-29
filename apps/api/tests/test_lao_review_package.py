"""Lao wording review package (WP-0044, TCP-C3): complete, current, and fail-closed on bad sources.

The package (docs/l10n/lao-review) is what a native-speaker reviewer receives. These checks keep it honest:
it lists every Lao text from every source, it matches its sources byte for byte (a stale package would send
the reviewer outdated wording), and the builder stops rather than guess when a source is malformed.
"""

import csv
import importlib.util
import io
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[3]
SCRIPT = ROOT / ".github" / "scripts" / "build_lao_review.py"


@pytest.fixture()
def build(monkeypatch):
    spec = importlib.util.spec_from_file_location("build_lao_review", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def committed_rows() -> list[dict[str, str]]:
    text = (ROOT / "docs" / "l10n" / "lao-review" / "lao-review.csv").read_text(encoding="utf-8")
    assert text.startswith("﻿"), "BOM missing: spreadsheet programs would garble the Lao script"
    return list(csv.DictReader(io.StringIO(text[1:])))


def test_committed_package_matches_its_sources(build):
    assert build.main(["--check"]) == 0, "run .github/scripts/build_lao_review.py and commit the result"


def test_every_source_is_covered(build):
    rows = committed_rows()
    by = {s: [r for r in rows if r["section"] == s] for s in build.SECTION_TITLES}
    en, lo = build.catalogs()
    assert [r["id"] for r in by["app"]] == [f"app:{k}" for k in en]
    signin = build.properties(build.SIGNIN_LO)
    assert {r["id"] for r in by["signin"]} == {f"signin:{k}" for k, v in signin.items()
                                              if k == "locale_lo" or (not k.startswith("locale_")
                                                                      and build.PLACEHOLDER.sub("", v).strip())}
    assert len(by["province"]) == 18 and len(by["district"]) == 148
    assert {r["id"] for r in by["api"]} == {"api:valuation.disclaimer", "api:push.body"}
    assert all(r["verdict"] == r["suggested_lao"] == r["reviewer_note"] == "" for r in rows)


def test_rows_show_the_text_users_see(build):
    rows = {r["id"]: r for r in committed_rows()}
    assert rows["district:LA0103"]["lao"] == "ໄຊເສດຖາ" and rows["district:LA0103"]["english"] == "Xaysetha"
    assert rows["app:retry"]["english"] == "Try again"
    assert "web " in rows["app:retry"]["context"] or "mobile " in rows["app:retry"]["context"]
    assert rows["signin:differentUserAuthenticated"]["placeholders"] == "{0}"
    assert "official government valuation" in rows["api:valuation.disclaimer"]["english"]


def test_a_catalog_key_missing_in_lao_stops_the_build(build, tmp_path, monkeypatch):
    src = build.CATALOG.read_text(encoding="utf-8")
    lo_start = src.index("const lo: Record")
    retry = src.index('\n  retry: "', lo_start)
    broken = src[:retry] + src[src.index("\n", retry + 1):]
    (tmp_path / "index.ts").write_text(broken, encoding="utf-8")
    monkeypatch.setattr(build, "CATALOG", tmp_path / "index.ts")
    with pytest.raises(build.BuildError, match="keys differ"):
        build.rows()


def test_a_lost_placeholder_stops_the_build(build, tmp_path, monkeypatch):
    src = build.SIGNIN_LO.read_text(encoding="utf-8")
    line = next(l for l in src.splitlines() if l.startswith("differentUserAuthenticated="))
    (tmp_path / "lo.properties").write_text(src.replace(line, line.replace("{0}", "")), encoding="utf-8")
    monkeypatch.setattr(build, "SIGNIN_LO", tmp_path / "lo.properties")
    with pytest.raises(build.BuildError, match="placeholders"):
        build.rows()


def test_lao_text_without_lao_script_stops_the_build(build, tmp_path, monkeypatch):
    src = build.CATALOG.read_text(encoding="utf-8")
    lo_start = src.index("const lo: Record")
    start = src.index('\n  retry: "', lo_start) + len('\n  retry: "')
    broken = src[:start] + "Try again" + src[src.index('"', start):]
    (tmp_path / "index.ts").write_text(broken, encoding="utf-8")
    monkeypatch.setattr(build, "CATALOG", tmp_path / "index.ts")
    with pytest.raises(build.BuildError, match="no Lao script"):
        build.rows()


def test_a_stale_package_is_reported(build, tmp_path, monkeypatch):
    out = tmp_path / "lao-review"
    out.mkdir()
    for name in ("lao-review.csv", "SUMMARY.md"):
        (out / name).write_text((build.OUT / name).read_text(encoding="utf-8"), encoding="utf-8", newline="")
    monkeypatch.setattr(build, "OUT", out)
    assert build.main(["--check"]) == 0
    csv_path = out / "lao-review.csv"
    csv_path.write_text(csv_path.read_text(encoding="utf-8").replace("ໄຊເສດຖາ", "ໄຊເສດຖາ ", 1), encoding="utf-8",
                        newline="")
    assert build.main(["--check"]) == 1
