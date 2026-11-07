"""Build the Lao native-speaker review package (WP-0044, TCP-C3).

Every Lao text a user can see, next to its English original and where it appears, in one table:

  signin    Keycloak sign-in pages   infrastructure/keycloak/themes/proptech/login/messages/messages_lo.properties
                                     (English: themes/reference/keycloak-26.8.1-login-messages_en.properties)
  app       web and mobile screens   packages/i18n/src/index.ts (catalogs `en` and `lo`)
  api       text sent by the API     valuation disclaimer (valuation/router.py DISCLAIMER),
                                     push notification (notifications/dispatch.py TEXT)
  province  place names              database/seed/geo/lao-provinces.json
  district  place names              database/seed/geo/lao-districts-ngd-2019.geojson (COD-AB, WP-0041)

Outputs (deterministic, committed, checked for freshness by apps/api/tests/test_lao_review_package.py):
  docs/l10n/lao-review/lao-review.csv   UTF-8 with BOM, so spreadsheet programs show Lao script
  docs/l10n/lao-review/SUMMARY.md       counts per section, and rows flagged for the reviewer's attention
Optional (not committed): --xlsx PATH writes a reviewer workbook (needs openpyxl), one sheet per section,
with a verdict drop-down (OK / CHANGE / UNSURE).

The build stops (exit 1) if a source cannot be read as expected: a catalog key missing in one language, a
Lao text that is empty or has no Lao script, a sign-in message whose placeholders differ from its English
original, or duplicate ids. It never edits a source.

Run:  python3 -I .github/scripts/build_lao_review.py [--check] [--xlsx PATH]
"""

import ast
import csv
import io
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "docs" / "l10n" / "lao-review"
CATALOG = ROOT / "packages" / "i18n" / "src" / "index.ts"
SIGNIN_LO = ROOT / "infrastructure" / "keycloak" / "themes" / "proptech" / "login" / "messages" / "messages_lo.properties"
SIGNIN_EN = ROOT / "infrastructure" / "keycloak" / "themes" / "reference" / "keycloak-26.8.1-login-messages_en.properties"
VALUATION = ROOT / "apps" / "api" / "src" / "proptech_api" / "valuation" / "router.py"
DISPATCH = ROOT / "apps" / "api" / "src" / "proptech_api" / "notifications" / "dispatch.py"
PROVINCES = ROOT / "database" / "seed" / "geo" / "lao-provinces.json"
DISTRICTS = ROOT / "database" / "seed" / "geo" / "lao-districts-ngd-2019.geojson"
UI_DIRS = [ROOT / "apps" / "web" / "app", ROOT / "apps" / "web" / "components", ROOT / "apps" / "web" / "lib",
           ROOT / "apps" / "mobile" / "src", ROOT / "packages" / "api-client" / "src"]
# Shared code whose keys appear on many screens: say what the reader will see instead of a file name.
SHARED = {"packages/api-client/src/client.ts": "error message after a failed request (any screen)",
          "packages/api-client/src/notifications.ts": "notification inbox and bell (web + mobile)"}

LAO = re.compile(r"[຀-໿]")
LATIN_WORD = re.compile(r"[A-Za-z]{2,}")
PLACEHOLDER = re.compile(r"\{\d+\}")
ENTRY = re.compile(r'^  ([A-Za-z0-9_]+): "((?:[^"\\]|\\.)*)",?\s*$')
# Latin words that legitimately stay in Lao text (product name, file formats, standards).
KEEP_LATIN = {"PropTech", "PDF", "JPEG", "PNG", "PIN", "OTP", "SMS", "GPS", "ID", "BST", "NGD", "OCHA", "COD", "AB",
              "CC", "BY", "IGO", "OSM", "OpenStreetMap", "LTD", "Email", "email", "MB", "KB", "LAK", "USD", "THB",
              "TOTP", "QR", "URL", "LA", "km", "m"}
# English terms whose Lao rendering should be the same everywhere; the reviewer checks rows sharing a term together.
TERMS = ["title deed", "deed", "valuation", "evaluation", "appraisal", "asset", "land", "parcel", "owner", "spouse",
         "province", "district", "village", "company", "organization", "document", "evidence", "sign in", "sign out",
         "password", "account", "profile", "review", "claim", "notification", "officer", "admin", "mandate",
         "consent", "privacy", "terms", "verify", "verified", "location", "price", "market"]
HEADER = ["id", "section", "context", "english", "lao", "placeholders", "terms", "flags",
          "verdict", "suggested_lao", "reviewer_note"]
SECTION_TITLES = {"signin": "Sign-in pages (Keycloak)", "app": "App screens (web + mobile)",
                  "api": "Text sent by the API", "province": "Province names", "district": "District names"}


class BuildError(Exception):
    pass


def _ts_string(raw: str) -> str:
    return json.loads(f'"{raw}"')     # the catalog uses JSON-compatible double-quoted strings only


def catalogs() -> tuple[dict[str, str], dict[str, str]]:
    text = CATALOG.read_text(encoding="utf-8")
    blocks = {"en": text[text.index("const en = {"):text.index("export type MessageKey")],
              "lo": text[text.index("const lo: Record"):text.index("const catalogs")]}
    out: dict[str, dict[str, str]] = {}
    for lang, block in blocks.items():
        entries: dict[str, str] = {}
        for line in block.splitlines()[1:]:
            if not line.strip() or line.strip() in ("};", "} as const;"):
                continue
            m = ENTRY.match(line)
            if not m:
                raise BuildError(f"catalog {lang}: cannot read line {line.strip()[:80]!r}")
            if m.group(1) in entries:
                raise BuildError(f"catalog {lang}: duplicate key {m.group(1)}")
            entries[m.group(1)] = _ts_string(m.group(2))
        out[lang] = entries
    if list(out["en"]) != list(out["lo"]):
        missing = sorted(set(out["en"]) ^ set(out["lo"]))
        raise BuildError(f"catalog keys differ between en and lo (or their order): {missing[:10]}")
    return out["en"], out["lo"]


def properties(path: Path) -> dict[str, str]:
    out: dict[str, str] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        key, sep, value = line.partition("=")
        if not sep or key.strip() in out:
            raise BuildError(f"{path.name}: bad or duplicate line {line[:60]!r}")
        out[key.strip()] = value.strip()
    return out


def _assigned(path: Path, name: str):
    for node in ast.parse(path.read_text(encoding="utf-8")).body:
        if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id == name for t in node.targets):
            return ast.literal_eval(node.value)
    raise BuildError(f"{path.name}: {name} not found")


def _ui_sources() -> list[tuple[str, str]]:
    files = []
    for d in UI_DIRS:
        for p in sorted(d.rglob("*")):
            if p.suffix in (".ts", ".tsx") and ".test." not in p.name and "node_modules" not in p.parts:
                files.append((p.relative_to(ROOT).as_posix(), p.read_text(encoding="utf-8")))
    return files


def _screen(path: str) -> str:
    """apps/web/app/assets/[id]/page.tsx -> web /assets/[id]; apps/mobile/src/AssetScreen.tsx -> mobile AssetScreen."""
    if path in SHARED:
        return SHARED[path]
    if path.startswith("packages/"):
        return "shared " + Path(path).stem
    if path.startswith("apps/web/app/"):
        route = "/" + "/".join(path[len("apps/web/app/"):].split("/")[:-1])
        return f"web {route.rstrip('/') or '/'}"
    if path.startswith("apps/web/"):
        return "web " + Path(path).stem
    return "mobile " + Path(path).stem


def usage(key: str, sources: list[tuple[str, str]]) -> str:
    exact = re.compile(rf"""["'`]{re.escape(key)}["'`]""")
    hits = sorted({_screen(p) for p, s in sources if exact.search(s)})
    if not hits:
        # Keys built at run time from a code, e.g. `doc_${kind}` or `status${s}`: match the template prefix.
        for cut in (m.end() for m in re.finditer(r"_|(?<=[a-z])(?=[A-Z])", key)):
            prefix = key[:cut]
            tmpl = re.compile(rf"`{re.escape(prefix)}\$\{{")
            hits = sorted({_screen(p) for p, s in sources if tmpl.search(s)})
            if hits:
                hits = [f"{h} (as {prefix}…)" for h in hits]
                break
    if not hits:
        return "UNUSED: no screen uses this key today (review not needed)"
    return "; ".join(hits[:4]) + (f"; +{len(hits) - 4} more" if len(hits) > 4 else "")


def terms(english: str) -> str:
    low = english.lower()
    found = [t for t in TERMS if re.search(rf"\b{re.escape(t)}s?\b", low)]
    return "; ".join(t for t in found if not any(t != o and t in o for o in found))   # "deed" only if not "title deed"


def flags(english: str, lao: str, place: bool) -> str:
    out = []
    if lao.strip() == english.strip():
        out.append("same as English")
    if not place:
        latin = sorted({w for w in LATIN_WORD.findall(lao) if w not in KEEP_LATIN})
        if latin:
            out.append("Latin text: " + ", ".join(latin[:5]))
    return "; ".join(out)


def rows() -> list[dict[str, str]]:
    out: list[dict[str, str]] = []

    def add(rid, section, context, english, lao, placeholders="", place=False):
        if LAO.search(english):                            # a language switcher names the *other* language
            context = "language switcher: shows the other language's name; " + context
        elif not lao or not LAO.search(lao):
            raise BuildError(f"{rid}: Lao text is empty or has no Lao script: {lao!r}")
        out.append({"id": rid, "section": section, "context": context, "english": english, "lao": lao,
                    "placeholders": placeholders, "terms": "" if place else terms(english),
                    "flags": flags(english, lao, place), "verdict": "", "suggested_lao": "", "reviewer_note": ""})

    lo, en = properties(SIGNIN_LO), properties(SIGNIN_EN)
    for key, text in lo.items():
        if key.startswith("locale_") or not PLACEHOLDER.sub("", text).strip():
            continue                                       # language names below; "{0}" alone has nothing to read
        if key not in en:
            raise BuildError(f"sign-in {key}: no English original in {SIGNIN_EN.name}")
        ph_en, ph_lo = sorted(PLACEHOLDER.findall(en[key])), sorted(PLACEHOLDER.findall(text))
        if ph_en != ph_lo:
            raise BuildError(f"sign-in {key}: placeholders {ph_lo} differ from English {ph_en}")
        add(f"signin:{key}", "signin", "Keycloak sign-in pages; '' is shown as one apostrophe", en[key], text,
            " ".join(ph_en))
    add("signin:locale_lo", "signin", "language switcher on the sign-in pages", "Lao (name of the language)",
        lo["locale_lo"])

    en_cat, lo_cat = catalogs()
    sources = _ui_sources()
    for key, english in en_cat.items():
        add(f"app:{key}", "app", usage(key, sources), english, lo_cat[key])

    disclaimer = _assigned(VALUATION, "DISCLAIMER")
    add("api:valuation.disclaimer", "api",
        "every valuation result, web and mobile (binding product copy, Mandate §4.2; legal review also needed)",
        disclaimer["en"], disclaimer["lo"])
    push = _assigned(DISPATCH, "TEXT")
    add("api:push.body", "api", "phone push notification body (title stays 'PropTech')", push["en"][1], push["lo"][1])

    provinces = json.loads(PROVINCES.read_text(encoding="utf-8"))["provinces"]
    pname = {p["iso_3166_2"]: p["name_en"] for p in provinces}
    for p in provinces:
        add(f"province:{p['iso_3166_2']}", "province", f"province code {p['province_code']}", p["name_en"],
            p["name_lo"], place=True)
    districts = json.loads(DISTRICTS.read_text(encoding="utf-8"))["features"]
    for f in sorted(districts, key=lambda f: (f["properties"]["province_iso"], f["properties"]["codab_pcode"])):
        props = f["properties"]
        add(f"district:{props['codab_pcode']}", "district",
            f"in {pname[props['province_iso']]}; source OCHA COD-AB (NGD), loaded UNVERIFIED",
            props["name_en"], props["name_lo"], place=True)

    ids = [r["id"] for r in out]
    if len(ids) != len(set(ids)):
        raise BuildError("duplicate row ids")
    # Place names must be unique within their parent (the picker could not tell two apart otherwise).
    seen: dict[tuple[str, str], str] = {}
    for f in districts:
        k = (f["properties"]["province_iso"], f["properties"]["name_lo"])
        if k in seen:
            raise BuildError(f"two districts named {k[1]} in {k[0]}")
        seen[k] = f["properties"]["codab_pcode"]
    return out


def render_csv(table: list[dict[str, str]]) -> str:
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=HEADER, lineterminator="\n")
    w.writeheader()
    w.writerows(table)
    return "\ufeff" + buf.getvalue()


def render_summary(table: list[dict[str, str]]) -> str:
    lines = ["# Lao review package: summary", "",
             "Generated by `.github/scripts/build_lao_review.py` (WP-0044). Do not edit by hand.", "",
             "| Section | Rows | Flagged |", "| --- | --- | --- |"]
    for sec, title in SECTION_TITLES.items():
        sub = [r for r in table if r["section"] == sec]
        lines.append(f"| {title} | {len(sub)} | {sum(1 for r in sub if r['flags'])} |")
    lines.append(f"| **Total** | **{len(table)}** | **{sum(1 for r in table if r['flags'])}** |")
    flagged = [r for r in table if r["flags"]]
    lines += ["", "## Rows flagged for attention", "",
              "A flag is a prompt to look, not a finding: a Latin word may be correct.", ""]
    if flagged:
        lines += ["| id | Flag |", "| --- | --- |"] + [f"| `{r['id']}` | {r['flags']} |" for r in flagged]
    else:
        lines.append("None.")
    counts: dict[str, int] = {}
    for r in table:
        for t in filter(None, r["terms"].split("; ")):
            counts[t] = counts.get(t, 0) + 1
    lines += ["", "## Terms to keep consistent", "",
              "Number of rows whose English contains the term. Filter the `terms` column to review them together.",
              "", "| Term | Rows |", "| --- | --- |"] + [f"| {t} | {n} |" for t, n in sorted(counts.items(),
                                                                                       key=lambda x: (-x[1], x[0]))]
    return "\n".join(lines) + "\n"


INSTRUCTIONS = [
    "PropTech Lao wording review (TCP-C3)",
    "",
    "Each row is one text a user sees, in English and in the Lao we show today. Please check that the Lao is",
    "correct, natural and consistent, and that it means the same as the English.",
    "",
    "For each row, choose a verdict:",
    "  OK      the Lao is right as it is",
    "  CHANGE  write the Lao you recommend in suggested_lao (and why in reviewer_note, if useful)",
    "  UNSURE  you are not sure; say what is unclear in reviewer_note",
    "",
    "Notes:",
    "  - context says where the text appears. Rows marked UNUSED are not shown anywhere today: skip them.",
    "  - placeholders such as {0} are replaced by a value (a name, an email); keep them in suggested_lao.",
    "  - terms lists key words in the English; filter on it to check one term is translated the same way everywhere.",
    "  - flags points at Latin letters inside the Lao; they may be correct (for example a format like PP-DDD).",
    "  - Place names come from the National Geographic Department via OCHA COD-AB; correct spelling, not romanisation.",
    "  - Text sent by the API includes the valuation disclaimer; its meaning is fixed and needs legal review as well.",
    "",
    "Return the file as it is (do not reorder or delete rows; the id column links each answer to its source).",
]


def write_xlsx(table: list[dict[str, str]], path: Path) -> None:
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.worksheet.datavalidation import DataValidation

    wb = Workbook()
    intro = wb.active
    intro.title = "How to review"
    for line in INSTRUCTIONS:
        intro.append([line])
    intro["A1"].font = Font(bold=True, size=14)
    intro.column_dimensions["A"].width = 120
    total = ["", f"{len(table)} rows: " + ", ".join(
        f"{t} {sum(1 for r in table if r['section'] == s)}" for s, t in SECTION_TITLES.items())]
    for line in total:
        intro.append([line])
    widths = {"id": 28, "context": 34, "english": 48, "lao": 48, "placeholders": 12, "terms": 18, "flags": 18,
              "verdict": 11, "suggested_lao": 48, "reviewer_note": 36}
    cols = [h for h in HEADER if h != "section"]
    lao_font = Font(name="Noto Sans Lao", size=12)
    for sec, title in SECTION_TITLES.items():
        ws = wb.create_sheet(title[:31])
        ws.append(cols)
        for c in ws[1]:
            c.font = Font(bold=True, color="FFFFFF")
            c.fill = PatternFill("solid", fgColor="1F3A5F")
        for r in (r for r in table if r["section"] == sec):
            ws.append([r[c] for c in cols])
        for i, c in enumerate(cols, 1):
            letter = ws.cell(1, i).column_letter
            ws.column_dimensions[letter].width = widths[c]
            for cell in ws[letter][1:]:
                cell.alignment = Alignment(wrap_text=True, vertical="top")
                if c in ("lao", "suggested_lao"):
                    cell.font = lao_font
        ws.freeze_panes = "B2"
        ws.auto_filter.ref = ws.dimensions
        dv = DataValidation(type="list", formula1='"OK,CHANGE,UNSURE"', allow_blank=True)
        ws.add_data_validation(dv)
        v = ws.cell(1, cols.index("verdict") + 1).column_letter
        dv.add(f"{v}2:{v}{ws.max_row}")
    wb.save(path)


def main(argv: list[str]) -> int:
    try:
        table = rows()
    except BuildError as e:
        print(f"lao review: {e}", file=sys.stderr)
        return 1
    files = {OUT / "lao-review.csv": render_csv(table), OUT / "SUMMARY.md": render_summary(table)}
    if "--check" in argv:
        stale = [p.as_posix() for p, text in files.items()
                 if not p.exists() or p.read_text(encoding="utf-8") != text]
        if stale:
            print(f"lao review: stale {stale}; run .github/scripts/build_lao_review.py", file=sys.stderr)
            return 1
        print(f"lao review: {len(table)} rows, up to date")
        return 0
    OUT.mkdir(parents=True, exist_ok=True)
    for p, text in files.items():
        p.write_text(text, encoding="utf-8", newline="")
    if "--xlsx" in argv:
        write_xlsx(table, Path(argv[argv.index("--xlsx") + 1]))
    print(f"lao review: {len(table)} rows written")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
