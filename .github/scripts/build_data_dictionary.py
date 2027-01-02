"""Build docs/database/data-dictionary.md from a migrated PostgreSQL database (WP-0082).

Usage: python .github/scripts/build_data_dictionary.py <database-url> [output-path]
With no output path the Markdown goes to stdout. The output has no timestamps and a fixed order, so
apps/api/tests/test_data_dictionary_db.py can regenerate it and fail on any drift from the committed file.
Reads information_schema and pg_catalog only; it never writes to the database.
"""

import sys
from pathlib import Path

from sqlalchemy import create_engine, text

# Tables created by an extension (PostGIS spatial_ref_sys) are not ours to document.
TABLES = text("""
    SELECT n.nspname, c.relname, obj_description(c.oid, 'pg_class'), c.oid
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relkind IN ('r', 'p')
      AND n.nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast')
      AND n.nspname NOT LIKE 'pg_temp%' AND n.nspname NOT LIKE 'pg_toast_temp%'
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_class'::regclass
                      AND d.objid = c.oid AND d.deptype = 'e')
    ORDER BY 1, 2
""")
COLUMNS = text("""
    SELECT a.attname, format_type(a.atttypid, a.atttypmod), a.attnotnull,
           pg_get_expr(ad.adbin, ad.adrelid), a.attgenerated, col_description(a.attrelid, a.attnum)
    FROM pg_attribute a LEFT JOIN pg_attrdef ad ON ad.adrelid = a.attrelid AND ad.adnum = a.attnum
    WHERE a.attrelid = :oid AND a.attnum > 0 AND NOT a.attisdropped
    ORDER BY a.attnum
""")
CONSTRAINTS = text("""
    SELECT conname, contype, pg_get_constraintdef(oid, true)
    FROM pg_constraint WHERE conrelid = :oid
    ORDER BY CASE contype WHEN 'p' THEN 0 WHEN 'f' THEN 1 WHEN 'u' THEN 2 WHEN 'x' THEN 3 ELSE 4 END, conname
""")
# Indexes that back a PK, unique or exclusion constraint are listed under constraints, not again here.
INDEXES = text("""
    SELECT i.relname, pg_get_indexdef(i.oid)
    FROM pg_index x JOIN pg_class i ON i.oid = x.indexrelid
    WHERE x.indrelid = :oid AND NOT EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conindid = i.oid)
    ORDER BY i.relname
""")

CONSTRAINT_KIND = {"p": "PK", "f": "FK", "u": "UNIQUE", "x": "EXCLUDE", "c": "CHECK", "t": "TRIGGER", "n": "NOT NULL"}

# Where each built schema sits in the SDD's target dictionary (docs/spec/BPP-SDD-001/docs/DATA_DICTIONARY.md),
# following the table-by-table comparison in section 2.11 of docs/backlog/BPP-SDD-001-gap-analysis.md.
SDD_GROUPS = {
    "analytics": "none (anonymous daily funnel counts for KPIs SI-1 and SI-3, WP-0132)",
    "asset": "`property.records`, `property.interests`, `property.buildings`, `property.geometries`",
    "audit": "`governance.audit_events`",
    "contact": "none (public enquiries are outside the SDD)",
    "customer": "`property.parties`, `iam.invitations`",
    "evidence": "`docs.documents`, `docs.versions`",
    "identity_projection": "`iam.identities`, `iam.role_grants`",
    "outbox": "`integration.outbox`",
    "posts": "none (property posts for sale, rent or investment, WP-0159)",
    "public": "none (Alembic bookkeeping)",
    "reference": "`ref.admin_units`, `property.pois`",
    "registry": "`registry.identity_links`, `property.interests`, `docs.extracted_fields`",
    "subscriptions": "none (service plans and who subscribed, WP-0163)",
    "valuation": "`property.price_observations` (phase 2 to 5 valuation model)",
    "workflow": "none (Idempotency-Key records, WP-0090, BPP-BE-001 BE-D06; background jobs, WP-0098, BE-13 and BE-D11)",
}


def cell(value) -> str:
    """One Markdown table cell: no pipes or newlines may break the row."""
    if value is None or value == "":
        return ""
    return " ".join(str(value).split()).replace("|", "\\|")


def build(url: str) -> str:
    engine = create_engine(url)
    out: list[str] = []
    uncommented: list[str] = []
    try:
        with engine.connect() as conn:
            head = conn.execute(text("SELECT version_num FROM public.alembic_version")).scalar_one()
            tables = conn.execute(TABLES).all()
            schemas = sorted({t[0] for t in tables})
            counts = {s: sum(1 for t in tables if t[0] == s) for s in schemas}
            sections: list[str] = []
            for schema, name, comment, oid in tables:
                cols = conn.execute(COLUMNS, {"oid": oid}).all()
                cons = conn.execute(CONSTRAINTS, {"oid": oid}).all()
                idx = conn.execute(INDEXES, {"oid": oid}).all()
                bare = [c[0] for c in cols if not c[5]]
                if not comment or bare:
                    uncommented.append(f"| `{schema}.{name}` | {'no' if not comment else 'yes'} | "
                                       f"{len(bare)} of {len(cols)} |")
                sections += [f"### `{schema}.{name}`", "", cell(comment) or "_No table comment._", "",
                             "| Column | Type | Null | Default | Comment |", "|---|---|---|---|---|"]
                for col, typ, notnull, default, generated, ccomment in cols:
                    shown = f"generated: {default}" if generated == "s" else default
                    sections.append(f"| `{col}` | {cell(typ)} | {'NOT NULL' if notnull else 'null'} | "
                                    f"{cell(shown)} | {cell(ccomment)} |")
                sections.append("")
                if cons:
                    sections += ["| Constraint | Kind | Definition |", "|---|---|---|"]
                    sections += [f"| `{c[0]}` | {CONSTRAINT_KIND.get(c[1], c[1])} | {cell(c[2])} |" for c in cons]
                    sections.append("")
                if idx:
                    sections += ["| Index | Definition |", "|---|---|"]
                    sections += [f"| `{i[0]}` | {cell(i[1])} |" for i in idx]
                    sections.append("")
    finally:
        engine.dispose()

    out += [
        "# Data dictionary (generated)",
        "",
        "<!-- Generated by .github/scripts/build_data_dictionary.py from a database at migration head. -->",
        "<!-- Do not edit by hand: apps/api/tests/test_data_dictionary_db.py fails when this file drifts. -->",
        "",
        f"What the database holds at Alembic head `{head}`: {len(tables)} tables in {len(schemas)} schemas, "
        "read from the `pg_catalog` system tables (WP-0082). Tables created by extensions (PostGIS) are left out.",
        "",
        "Regenerate after a migration (from the repository root, with a database migrated to head):",
        "",
        "```",
        "apps/api/.venv/Scripts/python.exe .github/scripts/build_data_dictionary.py \"$TEST_DATABASE_URL\" "
        "docs/database/data-dictionary.md",
        "```",
        "",
        "## Built schemas and the SDD target",
        "",
        "The SDD dictionary (`docs/spec/BPP-SDD-001/docs/DATA_DICTIONARY.md`) is the proposed target; this file is what "
        "exists. Section 2.11 of `docs/backlog/BPP-SDD-001-gap-analysis.md` compares them table by table.",
        "",
        "| Schema | Tables | Matching SDD table group |",
        "|---|---|---|",
    ]
    out += [f"| `{s}` | {counts[s]} | {SDD_GROUPS.get(s, 'not yet mapped: add it to SDD_GROUPS')} |" for s in schemas]
    out += ["", "## Tables", ""] + sections
    out += [
        "## Missing comments (follow-up candidate)",
        "",
        f"{len(uncommented)} of {len(tables)} tables lack a table comment or at least one column comment. "
        "Adding them needs a migration, which is out of scope for WP-0082.",
        "",
        "| Table | Table comment | Columns without a comment |",
        "|---|---|---|",
        *uncommented,
        "",
    ]
    return "\n".join(out)


if __name__ == "__main__":
    if len(sys.argv) not in (2, 3):
        sys.exit(__doc__)
    markdown = build(sys.argv[1])
    if len(sys.argv) == 3:
        Path(sys.argv[2]).write_text(markdown, encoding="utf-8", newline="\n")
    else:
        sys.stdout.write(markdown)
