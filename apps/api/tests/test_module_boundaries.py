"""WP-0101 ratchet: API module boundaries change only on purpose.

Reads every file under src/proptech_api with ast (no dependency) and compares three things with
the baseline recorded in docs/architecture/module-boundaries.md:

- runtime imports from one module to another (imports under `if TYPE_CHECKING:` do not count);
- imports of another module's private (`_name`) names;
- which module writes which table schema, from raw SQL `INSERT INTO` / `UPDATE` / `DELETE FROM`.

A new edge, private import or write fails. So does a baseline entry that no longer exists: remove
it from this file and from the document, so the baseline only shrinks. The root files (main.py,
export_openapi.py, openapi_responses.py) are the composition root and may import any module.
"""

import ast
import re
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
PKG = ROOT / "apps" / "api" / "src" / "proptech_api"
DOC = ROOT / "docs" / "architecture" / "module-boundaries.md"

# Baseline at origin/main 8f83198 (2026-12-01), plus worker -> staff (WP-0106; see the document).
# Shrink it; do not grow it without a reviewed reason.
ALLOWED_EDGES: dict[str, set[str]] = {
    "analytics": {"identity", "reference", "shared_kernel"},
    "asset": {"evidence", "identity", "notifications", "reference", "shared_kernel"},
    "company": {"evidence", "identity", "notifications", "reference", "shared_kernel"},
    "contact": {"identity", "notifications", "reference", "shared_kernel"},
    "evidence": {"asset", "identity", "reference", "shared_kernel"},
    "identity": {"reference"},
    "notifications": {"identity", "reference"},
    "ocr": {"evidence", "identity"},
    "posts": {"identity", "notifications", "reference", "shared_kernel", "subscriptions"},
    "profile": {"identity", "reference", "shared_kernel"},
    "reference": {"identity", "shared_kernel", "valuation_engine"},
    "staff": {"identity", "notifications", "reference", "shared_kernel"},
    "subscriptions": {"identity", "notifications", "reference", "shared_kernel"},
    "valuation": {"asset", "evidence", "identity", "notifications", "posts", "reference", "shared_kernel", "subscriptions", "valuation_engine"},
    "valuation_engine": {"shared_kernel"},
    "worker": {"contact", "evidence", "identity", "reference", "staff"},
}

# (importing module, defining module path, private name)
ALLOWED_PRIVATE: set[tuple[str, str, str]] = {
    ("analytics", "identity.access", "_require_admin"),
    ("asset", "identity.access", "_person_party_id"),
    ("asset", "identity.access", "_require_admin"),
    ("asset", "identity.access", "_require_consents"),
    ("company", "identity.access", "_person_party_id"),
    ("company", "identity.access", "_require_admin"),
    ("company", "identity.access", "_require_consents"),
    ("company", "shared_kernel.addresses", "_load_address"),
    ("company", "shared_kernel.addresses", "_set_address"),
    ("contact", "identity.access", "_require_admin"),
    ("evidence", "identity.access", "_person_party_id"),
    ("evidence", "identity.access", "_require_admin"),
    ("evidence", "identity.access", "_require_valuer"),
    ("posts", "identity.access", "_require_admin"),
    ("posts", "identity.access", "_require_consents"),
    ("profile", "identity.access", "_missing_consents"),
    ("profile", "identity.access", "_person_party_id"),
    ("profile", "identity.access", "_require_consents"),
    ("profile", "shared_kernel.addresses", "_load_address"),
    ("profile", "shared_kernel.addresses", "_set_address"),
    ("reference", "identity.access", "_require_admin"),
    ("staff", "identity.access", "_require_admin"),
    ("subscriptions", "identity.access", "_require_admin"),
    ("subscriptions", "identity.access", "_require_consents"),
    ("valuation", "asset.admin", "_admin_parties"),
    ("valuation", "asset.admin", "_conflicted_assets"),
    ("valuation", "identity.access", "_require_consents"),
    ("valuation", "identity.access", "_require_valuer"),
    ("worker", "evidence.storage", "_configured"),
}

ALLOWED_WRITES: dict[str, set[str]] = {
    "analytics": {"analytics"},
    "asset": {"asset"},
    "audit": {"identity"},
    "contact": {"contact"},
    "customer": {"asset", "company", "evidence", "profile", "shared_kernel"},
    "evidence": {"evidence"},
    "identity_projection": {"identity", "staff"},
    "outbox": {"notifications"},
    "posts": {"posts"},
    "reference": {"reference"},
    "registry": {"asset"},
    "subscriptions": {"subscriptions"},
    "valuation": {"valuation"},
    "workflow": {"shared_kernel", "worker"},
}

MODULES = sorted(p.name for p in PKG.iterdir() if (p / "__init__.py").is_file())
# DO UPDATE SET and FOR UPDATE are not writes. Every other match must name `schema.` or the test fails closed.
# A keyword at the end of an f-string part (f"UPDATE {schema}.t") yields no target, so it fails closed too.
WRITE = re.compile(r"(?<!DO\s)(?<!FOR\s)\b(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)(?:\s+(\S+)|\s*$)")
SCHEMA = re.compile(r"([A-Za-z_]\w*)\.")


def _module_of(path: Path) -> str | None:
    parts = path.relative_to(PKG).parts
    return parts[0] if len(parts) > 1 else None  # None: a root file


def _type_only(tree: ast.AST) -> set[int]:
    nodes: set[int] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.If) and "TYPE_CHECKING" in ast.unparse(node.test):
            nodes.update(id(n) for stmt in node.body for n in ast.walk(stmt))
    return nodes


def _scan() -> tuple[dict, dict, set, dict, list]:
    edges, type_edges, private, writes, unparsable = defaultdict(set), defaultdict(set), set(), defaultdict(set), []
    for path in sorted(PKG.rglob("*.py")):
        src = _module_of(path)
        package = list(path.relative_to(PKG).parts[:-1])
        tree = ast.parse(path.read_text(encoding="utf-8"))
        type_only = _type_only(tree)
        for node in ast.walk(tree):
            imported: list[tuple[list[str], list[str]]] = []
            if isinstance(node, ast.ImportFrom):
                if node.level:
                    parts = package[: len(package) - node.level + 1] + (node.module.split(".") if node.module else [])
                    parts = parts or [node.names[0].name]
                elif node.module and node.module.split(".")[0] == "proptech_api":
                    parts = node.module.split(".")[1:]
                else:
                    continue
                imported.append((parts, [a.name for a in node.names]))
            elif isinstance(node, ast.Import):
                imported += [(a.name.split(".")[1:], []) for a in node.names if a.name.split(".")[0] == "proptech_api"]
            for parts, names in imported:
                target = parts[0] if parts and parts[0] in MODULES else None
                if src is None or target is None or target == src:
                    continue
                (type_edges if id(node) in type_only else edges)[src].add(target)
                private.update((src, ".".join(parts), n) for n in names if n.startswith("_"))
        for node in ast.walk(tree):
            if isinstance(node, ast.Constant) and isinstance(node.value, str):
                for match in WRITE.finditer(node.value):
                    schema = SCHEMA.match(match.group(1) or "")
                    if schema:
                        writes[schema.group(1)].add(src or path.name)
                    else:
                        unparsable.append(f"{path.relative_to(PKG)}: {match.group(0)!r}")
    return edges, type_edges, private, writes, unparsable


EDGES, TYPE_EDGES, PRIVATE, WRITES, UNPARSABLE = _scan()


def _pairs(mapping: dict[str, set[str]]) -> set[tuple[str, str]]:
    return {(a, b) for a, bs in mapping.items() for b in bs}


def test_no_new_or_stale_module_import() -> None:
    found, allowed = _pairs(EDGES), _pairs(ALLOWED_EDGES)
    assert sorted(found - allowed) == [], "new import between API modules; see docs/architecture/module-boundaries.md"
    assert sorted(allowed - found) == [], "baseline edge no longer exists; remove it here and in the document"


def test_no_new_or_stale_private_import() -> None:
    assert sorted(PRIVATE - ALLOWED_PRIVATE) == [], "import of another module's private name"
    assert sorted(ALLOWED_PRIVATE - PRIVATE) == [], "baseline private import no longer exists; remove it"


def test_no_new_or_stale_table_write() -> None:
    assert UNPARSABLE == [], "write statement without a literal schema; name the schema so ownership can be checked"
    found, allowed = _pairs(WRITES), _pairs(ALLOWED_WRITES)
    assert sorted(found - allowed) == [], "module writes a schema it is not recorded as writing"
    assert sorted(allowed - found) == [], "baseline write no longer exists; remove it"


def test_type_only_imports_are_reported_apart() -> None:
    assert _pairs(TYPE_EDGES) - _pairs(EDGES) == {("shared_kernel", "identity")}


def _doc_table(heading: str) -> dict[str, set[str]]:
    section = DOC.read_text(encoding="utf-8").split(f"## {heading}\n", 1)[1].split("\n## ", 1)[0]
    rows = re.findall(r"^\| `(\w+)` \| ((?:`\w+`(?:, )?)+) \|", section, re.M)
    return {key: set(re.findall(r"`(\w+)`", values)) for key, values in rows}


def test_document_matches_baseline() -> None:
    assert _doc_table("Allowed module imports") == ALLOWED_EDGES
    assert _doc_table("Table-schema writes") == ALLOWED_WRITES
    text = DOC.read_text(encoding="utf-8")
    missing = sorted(f"{m}.{n}" for _, m, n in ALLOWED_PRIVATE if f"`{m}.{n}`" not in text)
    assert missing == []


def test_scanner_catches_each_kind() -> None:
    """Fail-closed self-check: the patterns used above recognise what they must."""
    assert SCHEMA.match(WRITE.search("INSERT INTO registry.{table} (a) VALUES (1)").group(1)).group(1) == "registry"
    assert WRITE.search("SELECT 1 FOR UPDATE SKIP LOCKED") is None
    assert WRITE.search("ON CONFLICT (id) DO UPDATE SET a = 1") is None
    assert SCHEMA.match(WRITE.search("DELETE FROM land_title WHERE 1").group(1)) is None
    assert WRITE.search("UPDATE ").group(1) is None  # f"UPDATE {schema}.t": no literal schema
