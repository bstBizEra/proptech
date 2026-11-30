"""Build the API error-code catalog (WP-0081, gap analysis BPP-SDD-001 section 4, candidate 3).

One row per error code the API sends in a refusal body, with its HTTP status(es), the message a user sees in
English and Lao, where it is raised, and the endpoints that can return it. Sources, all read, never edited:

  codes      apps/api/src/proptech_api/**/*.py   HTTPException(status_code=N, detail={"code": ...}) and
                                                 JSONResponse(status_code=N, content={"detail": {"code": ...}}),
                                                 with module constants (DUPLICATE = {"code": ...}) resolved and
                                                 `except Rejected as r: ... r.code` expanded to Rejected("X", ...)
  endpoints  the same files                      @router.<method>(path) functions, with the APIRouter prefix, that
                                                 reach the raise through calls or Depends() (resolved by name within
                                                 the module and through `from ... import` lines)
  message    packages/api-client/src/client.ts   errorKey(status, body): the catalog key a refusal shows
  text       packages/i18n/src/index.ts          catalogs `en` and `lo` (read with build_lao_review.catalogs)

Output (deterministic, committed, checked for freshness by apps/api/tests/test_error_catalog.py):
  docs/api/error-codes.md

Flags, reported in the catalog and never fixed here: a code whose message is the generic network error, a
code whose message comes from its status alone, a code the client maps but the API never sends, and a code
sent with more than one status. The build stops (exit 1) when it cannot read a source as expected: an
errorKey line it cannot parse, a refusal whose code it cannot resolve, or a catalog key with no text.

Run:  python3 -I .github/scripts/build_error_catalog.py [--check]
"""

import ast
import importlib.util
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PKG = ROOT / "apps" / "api" / "src" / "proptech_api"
CLIENT = ROOT / "packages" / "api-client" / "src" / "client.ts"
OUT = ROOT / "docs" / "api" / "error-codes.md"
METHODS = {"get", "post", "put", "patch", "delete"}


class BuildError(Exception):
    pass


# ---------------------------------------------------------------- API side

def _modules() -> dict[str, ast.Module]:
    return {".".join(p.relative_to(PKG.parent).with_suffix("").parts): ast.parse(p.read_text(encoding="utf-8"))
            for p in sorted(PKG.rglob("*.py"))}


def _rel(mod: str) -> str:
    return "apps/api/src/" + mod.replace(".", "/") + ".py"


def _import_target(mod: str, node: ast.ImportFrom) -> str:
    if not node.level:
        return node.module or ""
    base = mod.split(".")[: -node.level]
    return ".".join(base + ([node.module] if node.module else []))


def _str(node: ast.AST | None) -> str | None:
    return node.value if isinstance(node, ast.Constant) and isinstance(node.value, str) else None


def _kw(call: ast.Call, name: str) -> ast.AST | None:
    return next((k.value for k in call.keywords if k.arg == name), None)


def _key(d: ast.Dict, key: str) -> ast.AST | None:
    return next((v for k, v in zip(d.keys, d.values) if _str(k) == key), None)


def _callee(call: ast.Call) -> str | None:
    f = call.func
    return f.id if isinstance(f, ast.Name) else f.attr if isinstance(f, ast.Attribute) else None


def api_refusals() -> tuple[dict[str, dict], list[str]]:
    """code -> {statuses, sources, endpoints}; plus "file:line status" for refusals that carry no code."""
    mods = _modules()
    consts: dict[str, dict[str, ast.AST]] = {}
    funcs: dict[tuple[str, str], ast.FunctionDef] = {}
    imports: dict[str, dict[str, tuple[str, str]]] = {}    # module -> local name -> (module, name)
    prefixes: dict[str, dict[str, str]] = {}
    for mod, tree in mods.items():
        consts[mod], imports[mod], prefixes[mod] = {}, {}, {}
        for node in tree.body:
            if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
                name = node.targets[0].id
                consts[mod][name] = node.value
                if isinstance(node.value, ast.Call) and _callee(node.value) == "APIRouter":
                    prefixes[mod][name] = _str(_kw(node.value, "prefix")) or ""
            elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                funcs[(mod, node.name)] = node
        for node in ast.walk(tree):     # includes late imports inside functions
            if isinstance(node, ast.ImportFrom):
                target = _import_target(mod, node)
                for a in node.names:
                    imports[mod][a.asname or a.name] = (target, a.name)
    # codes of exception classes raised as Cls("CODE", ...), for `except Cls as r: ... r.code`
    raised_codes: dict[str, set[str]] = {}
    for tree in mods.values():
        for n in ast.walk(tree):
            if isinstance(n, ast.Call) and n.args and _str(n.args[0]) and isinstance(n.func, ast.Name):
                raised_codes.setdefault(n.func.id, set()).add(_str(n.args[0]))

    def resolve(mod: str, node: ast.AST | None, handler: str | None, where: str) -> list[str] | None:
        """Codes a detail value carries; None when the detail has no code (a plain string)."""
        if isinstance(node, ast.IfExp):     # detail=A if cond else B
            both = [resolve(mod, b, handler, where) for b in (node.body, node.orelse)]
            return None if both == [None, None] else sorted(set().union(*(b or [] for b in both)))
        if isinstance(node, ast.Name):
            if node.id in consts[mod]:
                return resolve(mod, consts[mod][node.id], handler, where)
            if node.id in imports[mod]:
                src, name = imports[mod][node.id]
                if src in consts and name in consts[src]:
                    return resolve(src, consts[src][name], handler, where)
            raise BuildError(f"{where}: cannot resolve {node.id}")
        if isinstance(node, ast.Dict):
            value = _key(node, "code")
            if value is None:
                return None
            if _str(value):
                return [_str(value)]
            if isinstance(value, ast.Name):
                const = consts[mod].get(value.id)
                if _str(const):                 # "code": NOT_ELIGIBLE with NOT_ELIGIBLE = "NOT_ELIGIBLE"
                    return [_str(const)]
                raise BuildError(f"{where}: cannot resolve code {value.id}")
            if isinstance(value, ast.Attribute) and value.attr == "code" and handler in raised_codes:
                return sorted(raised_codes[handler])
            raise BuildError(f"{where}: cannot resolve code {ast.unparse(value)}")
        return None

    direct: dict[tuple[str, str], list[tuple[str, int, str]]] = {}   # function -> (code, status, file:line)
    uncoded: list[str] = []
    for (mod, fname), fn in funcs.items():
        handlers: dict[int, str] = {}
        for n in ast.walk(fn):
            if isinstance(n, ast.ExceptHandler) and isinstance(n.type, ast.Name):
                for inner in ast.walk(n):
                    handlers[id(inner)] = n.type.id
        for n in ast.walk(fn):
            if not isinstance(n, ast.Call) or _callee(n) not in ("HTTPException", "JSONResponse"):
                continue
            status = _kw(n, "status_code")
            if not (isinstance(status, ast.Constant) and isinstance(status.value, int)) or status.value < 400:
                continue
            where = f"{_rel(mod)}:{n.lineno}"
            handler = handlers.get(id(n))
            if _callee(n) == "JSONResponse":    # the body is `content`: code at its top level or under "detail"
                content = _kw(n, "content")
                if isinstance(content, ast.Name) and isinstance(consts[mod].get(content.id), ast.Dict):
                    content = consts[mod][content.id]
                codes = resolve(mod, content, handler, where)
                if codes is None and isinstance(content, ast.Dict):
                    codes = resolve(mod, _key(content, "detail"), handler, where)
            else:
                codes = resolve(mod, _kw(n, "detail"), handler, where)
            if codes is None:
                uncoded.append(f"{where} ({status.value})")
            for c in codes or []:
                direct.setdefault((mod, fname), []).append((c, status.value, where))

    def calls(mod: str, fn: ast.FunctionDef) -> set[tuple[str, str]]:
        """Functions this one refers to: called, given to Depends(), or passed on (run_in_threadpool(f, ...))."""
        out = set()
        for f in ast.walk(fn):
            if isinstance(f, ast.Name):
                if (mod, f.id) in funcs:
                    out.add((mod, f.id))
                elif f.id in imports[mod] and imports[mod][f.id] in funcs:
                    out.add(imports[mod][f.id])
            elif isinstance(f, ast.Attribute) and isinstance(f.value, ast.Name) and f.value.id in imports[mod]:
                src, name = imports[mod][f.value.id]
                target = f"{src}.{name}"                # `from . import maps_link` then maps_link.resolve(...)
                if (target, f.attr) in funcs:
                    out.add((target, f.attr))
        return out

    graph = {k: calls(k[0], fn) for k, fn in funcs.items()}

    def reach(start: tuple[str, str]) -> set[tuple[str, str]]:
        seen, todo = {start}, [start]
        while todo:
            for nxt in graph[todo.pop()] - seen:
                seen.add(nxt)
                todo.append(nxt)
        return seen

    catalog: dict[str, dict] = {}
    for (mod, fname), raises in direct.items():
        for code, status, where in raises:
            row = catalog.setdefault(code, {"statuses": set(), "sources": set(), "endpoints": set()})
            row["statuses"].add(status)
            row["sources"].add(where)
    for (mod, fname), fn in funcs.items():
        for dec in fn.decorator_list:
            if not (isinstance(dec, ast.Call) and isinstance(dec.func, ast.Attribute) and dec.func.attr in METHODS
                    and isinstance(dec.func.value, ast.Name) and dec.func.value.id in prefixes[mod]):
                continue
            route = f"{dec.func.attr.upper()} {prefixes[mod][dec.func.value.id]}{_str(dec.args[0]) if dec.args else ''}"
            for k in reach((mod, fname)):
                for code, _, _ in direct.get(k, []):
                    catalog[code]["endpoints"].add(route)
    return catalog, sorted(uncoded)


# ---------------------------------------------------------------- client side

RULE = re.compile(r'^\s*if \((?P<cond>.+)\) return "(?P<key>\w+)";')
FALLBACK = re.compile(r'^\s*return "(?P<key>\w+)";')


def client_rules() -> tuple[list[tuple[int | None, set[str] | None, bool, str]], str]:
    """errorKey as an ordered list of (status, codes, needs_text, key), plus the fallback key."""
    text = CLIENT.read_text(encoding="utf-8")
    body = text[text.index("export function errorKey("):]
    body = body[: body.index("\n}\n")]
    rules, fallback = [], None
    for line in body.splitlines()[1:]:
        line = line.split("//")[0].rstrip()
        if not line.strip() or line.strip().startswith("const "):
            continue
        if m := FALLBACK.match(line):
            fallback = m["key"]
            continue
        m = RULE.match(line)
        if not m:
            raise BuildError(f"errorKey: cannot read line {line.strip()[:80]!r}")
        status, codes, needs_text = None, None, False
        for part in m["cond"].split("&&"):
            part = part.strip()
            if s := re.fullmatch(r"status === (\d+)", part):
                status = int(s[1])
            elif re.fullmatch(r'code === "\w+"( \|\| code === "\w+")*', part):
                codes = set(re.findall(r'"(\w+)"', part))
            elif part.startswith("text."):
                needs_text = True
            else:
                raise BuildError(f"errorKey: cannot read condition {part!r}")
        rules.append((status, codes, needs_text, m["key"]))
    if fallback is None:
        raise BuildError("errorKey: no fallback return")
    return rules, fallback


def message_key(rules, fallback: str, status: int, code: str) -> tuple[str, bool]:
    """Key a coded refusal shows, and whether the code (not only the status) chose it.

    A coded refusal's `detail` is an object, so errorKey's `text` is "" and text rules never match.
    """
    for r_status, r_codes, needs_text, key in rules:
        if needs_text or (r_status is not None and r_status != status) or (r_codes is not None and code not in r_codes):
            continue
        return key, r_codes is not None
    return fallback, False


def catalogs() -> tuple[dict[str, str], dict[str, str]]:
    spec = importlib.util.spec_from_file_location("build_lao_review", Path(__file__).with_name("build_lao_review.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod.catalogs()


# ---------------------------------------------------------------- render

def _cell(s: str) -> str:
    return s.replace("|", "\\|").replace("\n", " ")


SDD = """## Differences from the SDD proposal

`docs/spec/BPP-SDD-001/docs/API_CONTRACTS.md` is a proposal (WP-0077). It does not override ADR-0001, ADR-0002,
the technology freeze or the PRD. The built API differs from it in two ways; gap analysis decision D-8 is open.

| Topic | SDD proposal | Built API (this catalog) |
| --- | --- | --- |
| Stale version on an edit | `If-Match` missing: 428; stale: **409** | missing version: 428 `ASSET_VERSION_REQUIRED`; stale: **412** `ASSET_VERSION_CONFLICT` (WP-0062) |
| Error body | `{"error": {"code", "message", "request_id", "fields"}}` | FastAPI `{"detail": {"code": ..., "detail": ...}}`; some refusals carry only a `detail` string and no code (see the last section) |

Changing either breaks the generated client types (`packages/api-client/src/schema.d.ts`) and `errorKey`, so
this catalog records the difference and changes nothing.
"""


def render(catalog: dict[str, dict], uncoded: list[str], rules, fallback: str,
           en: dict[str, str], lo: dict[str, str]) -> str:
    client_codes = set().union(*(c for _, c, _, _ in rules if c))
    rows, flags = [], {"no own message": [], "message from status only": [], "more than one status": [],
                       "client maps a code the API never sends": sorted(client_codes - set(catalog))}
    for code in sorted(catalog):
        row = catalog[code]
        keys = []
        for status in sorted(row["statuses"]):
            key, by_code = message_key(rules, fallback, status, code)
            if key not in en or key not in lo:
                raise BuildError(f"{code}: catalog key {key} has no English or Lao text")
            keys.append((status, key))
            if key == fallback:
                flags["no own message"].append(f"{code} ({status})")
            elif not by_code:
                flags["message from status only"].append(f"{code} ({status} -> {key})")
        if len(row["statuses"]) > 1:
            flags["more than one status"].append(f"{code} ({', '.join(map(str, sorted(row['statuses'])))})")
        for status, key in keys:
            rows.append(f"| `{code}` | {status} | `{key}` | {_cell(en[key])} | {_cell(lo[key])} | "
                        f"{len(row['endpoints'])} |")
    lines = [
        "# API error codes",
        "",
        "Generated by `.github/scripts/build_error_catalog.py` (WP-0081). Do not edit: run the script and commit the",
        "result. `apps/api/tests/test_error_catalog.py` fails when this file is stale.",
        "",
        "Each refusal the API sends with a `code` in its body. *Message* is the `@proptech/i18n` key that",
        "`errorKey` in `packages/api-client/src/client.ts` shows for that code and status; the English and Lao",
        "texts are that key's catalog entries. A code sent with two statuses has one row per status.",
        "",
        f"{len(catalog)} codes, {len(rows)} rows, {len(uncoded)} refusals without a code.",
        "",
        "| Code | Status | Message | English | Lao | Endpoints |",
        "| --- | --- | --- | --- | --- | --- |",
        *rows,
        "",
        "## Flags",
        "",
        "Recorded for follow-up, not fixed here.",
        "",
    ]
    for title, items in flags.items():
        lines.append(f"- **{title}** ({len(items)}): " + (", ".join(f"`{i}`" for i in items) or "none"))
    lines += ["", "## Where each code is raised and which endpoints return it", ""]
    for code in sorted(catalog):
        row = catalog[code]
        lines.append(f"### `{code}`")
        lines.append("")
        lines.append("- Raised at: " + ", ".join(f"`{s}`" for s in sorted(row["sources"], key=_loc)))
        lines.append("- Endpoints: " + (", ".join(f"`{e}`" for e in sorted(row["endpoints"])) or
                                         "none found (raised outside a route's call graph)"))
        lines.append("")
    lines += [SDD, "## Refusals without a code", "",
              "These send a `detail` string, so `errorKey` falls back to the status or to text matching.", ""]
    lines += [f"- `{u}`" for u in uncoded]
    return "\n".join(lines) + "\n"


def _loc(s: str) -> tuple[str, int]:
    path, line = s.rsplit(":", 1)
    return path, int(line)


def build() -> str:
    catalog, uncoded = api_refusals()
    rules, fallback = client_rules()
    en, lo = catalogs()
    return render(catalog, uncoded, rules, fallback, en, lo)


def main(argv: list[str]) -> int:
    try:
        text = build()
    except BuildError as e:
        print(f"error catalog: {e}", file=sys.stderr)
        return 1
    if "--check" in argv:
        if not OUT.exists() or OUT.read_text(encoding="utf-8") != text:
            print(f"error catalog: stale {OUT.relative_to(ROOT).as_posix()}; run .github/scripts/build_error_catalog.py",
                  file=sys.stderr)
            return 1
        print("error catalog: up to date")
        return 0
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text, encoding="utf-8", newline="")
    print(f"error catalog: written {OUT.relative_to(ROOT).as_posix()}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
