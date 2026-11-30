"""Build BPP-UI-001 v1.0.0-rc.7 from rc.6, reconciled with bprop origin/main.

Usage: python -I build_from_rc6.py <rc6_package_dir> <rc7_package_dir> <bprop_repo> <fe_rc5_package_dir>
Deterministic: the same inputs give the same bytes. Refuses to write into an existing rc.7 folder.
rc.6 and FE-001 rc.5 are only read. Screen status is taken from FE-001 rc.5 (route-registry `main` blocks),
re-checked against the current origin/main. Operation pairing is the table OPS below, checked mechanically.
"""
import csv, hashlib, io, json, os, re, shutil, subprocess, sys

RC6, RC7, REPO, FE5 = sys.argv[1:5]
REF = "origin/main"
V6, V7 = "v1.0.0-rc.6", "v1.0.0-rc.7"
DATE = "2026-12-01"
SELF = os.path.abspath(__file__)


def git(*a):
    return subprocess.run(["git", "-C", REPO, *a], check=True, capture_output=True, text=True, encoding="utf-8").stdout


SHA = git("rev-parse", REF).strip()
SHORT = SHA[:7]
TREE = set(git("ls-tree", "-r", "--name-only", REF).splitlines())


def exists(p):
    assert p in TREE, f"not on {REF}: {p}"
    return p


def rd(rel):
    with open(os.path.join(RC7, rel), "rb") as f:
        return f.read().decode("utf-8")


def wr(rel, text):
    os.makedirs(os.path.dirname(os.path.join(RC7, rel)) or RC7, exist_ok=True)
    with open(os.path.join(RC7, rel), "wb") as f:
        f.write(text.encode("utf-8"))


def dump(obj):
    return json.dumps(obj, indent=2, ensure_ascii=False) + "\n"


# Decisions cited must exist where we say they live. -------------------------------
FE_DEC = open(os.path.join(FE5, "OPEN_DECISIONS.md"), encoding="utf-8").read()
GAPS = {f: git("show", f"{REF}:{exists(f)}") for f in
        ["docs/backlog/BPP-UX-001-gap-analysis.md", "docs/backlog/BPP-SDD-001-gap-analysis.md"]}
OWN_DEC = {"UI-D11", "UI-D16", "UI-D17", "UI-D18"}


def where(d):
    if d in OWN_DEC:
        return "OPEN_DECISIONS.md (this package)"
    if re.match(r"^(F-\d+|FE-D\d+)$", d):
        assert re.search(rf"\|\s*{d}\s*\|", FE_DEC), d
        return "BPP-FE-001 v1.0.0-rc.5 OPEN_DECISIONS.md"
    for f, t in GAPS.items():
        if re.search(rf"\|\s*{d}\s*\|", t):
            return f"{f} on bprop {SHORT}"
    raise AssertionError(f"decision not found: {d}")


# 1. Byte-exact copy. ---------------------------------------------------------------
if os.path.exists(RC7):
    sys.exit(f"refusing to overwrite {RC7}")
shutil.copytree(RC6, RC7)
changes = []

# 2. Repository contract. -----------------------------------------------------------
contract = json.loads(git("show", f"{REF}:{exists('contracts/openapi/openapi.json')}"))
REPO_OPS = {(m.upper(), p): v.get("operationId") for p, pv in contract["paths"].items()
            for m, v in pv.items() if m in ("get", "post", "put", "patch", "delete")}
CVER = contract["info"]["version"]

A = "/api/v1"
# UI operation -> (relation, repository operations, decisions, note). Relations:
#   EXACT     same method and path once the /api prefix and parameter names are removed
#   RENAMED   same intent on a differently named resource or path; fields not compared
#   PARTIAL   the repository covers part of the intent
#   CONFLICTS the repository does it under a different model or authority
#   MISSING   nothing on main
OPS = {
    "SDD_01": ("PARTIAL", [("GET", A + "/me")], ["F-1"], "Caller and roles only; no workspace list (ADR-0002)."),
    "SDD_02": ("CONFLICTS", [("POST", A + "/organizations")], ["F-1"], "Organizations are parties, not tenants."),
    "SDD_03": ("RENAMED", [("POST", A + "/organizations/{org_id}/invitations")], ["F-1", "F-2"], "Invites into an organization."),
    "SDD_04": ("RENAMED", [("GET", A + "/assets")], ["F-2", "F-11"], ""),
    "SDD_05": ("RENAMED", [("POST", A + "/assets")], ["F-2", "F-11"], ""),
    "SDD_06": ("RENAMED", [("GET", A + "/assets/{asset_id}")], ["F-2", "F-11"], ""),
    "SDD_07": ("RENAMED", [("PATCH", A + "/assets/{asset_id}")], ["F-2", "F-11"], "If-Match; stale version is 412, not 409."),
    "SDD_08": ("RENAMED", [("POST", A + "/assets/{asset_id}/archive")], ["F-2", "F-11"], "Main also has restore."),
    "SDD_09": ("RENAMED", [("POST", A + "/assets/{asset_id}/buildings")], ["F-2", "F-11"], ""),
    "GAP_18": ("RENAMED", [("GET", A + "/assets/{asset_id}/buildings")], ["F-2", "F-11"], ""),
    "SDD_10": ("MISSING", [], ["U-11"], "Point location only; no polygon geometry."),
    "GAP_21": ("MISSING", [], ["U-11"], "Point location only; no polygon geometry."),
    "SDD_11": ("RENAMED", [("GET", A + "/reference/provinces"),
                           ("GET", A + "/reference/provinces/{province_id}/districts"),
                           ("GET", A + "/reference/districts/{district_id}/villages")], ["F-2"], "One call per level."),
    "SDD_12": ("MISSING", [], ["U-11"], "No offices."),
    "SDD_13": ("PARTIAL", [("GET", A + "/reference/poi-proximity")], ["U-11"], "Proximity query only; no POI list."),
    "SDD_14": ("MISSING", [], ["U-11"], ""),
    "SDD_15": ("RENAMED", [("POST", A + "/documents")], ["F-2", "D-5"], "Single-request upload; scan state PENDING/CLEAN/INFECTED."),
    "GAP_16": ("RENAMED", [("GET", A + "/documents")], ["F-2", "D-5"], ""),
    "SDD_16": ("MISSING", [], ["F-7"], "No document versions."),
    "SDD_17": ("RENAMED", [("POST", A + "/documents/{document_id}/url")], ["F-2", "D-5"], "POST returns a short-lived URL."),
    "SDD_18": ("CONFLICTS", [("POST", A + "/admin/titles/{title_id}/verification")], ["F-6"], "Staff verify title fields; not a workspace action."),
    "SDD_19": ("MISSING", [], ["U-11"], "No tax."),
    "SDD_20": ("MISSING", [], ["U-11"], "No tax."),
    "SDD_21": ("MISSING", [], ["U-11"], "No tax."),
    "GAP_26": ("MISSING", [], ["U-11"], "No tax."),
    "SDD_22": ("MISSING", [], ["U-11"], "No tax."),
    "GAP_27": ("MISSING", [], ["U-11"], "No tax."),
    "GAP_28": ("MISSING", [], ["U-11"], "No tax."),
    "SDD_23": ("MISSING", [], ["U-11", "FE-D06"], "No sharing."),
    "GAP_30": ("MISSING", [], ["U-11", "FE-D06"], "No sharing."),
    "SDD_24": ("MISSING", [], ["U-11", "FE-D06"], "No sharing."),
    "SDD_25": ("MISSING", [], ["U-11", "FE-D06"], "No sharing."),
    "SDD_26": ("MISSING", [], ["U-11", "FE-D06"], "No public profile."),
    "SDD_27": ("MISSING", [], ["U-11", "FE-D16"], "No exports."),
    "GAP_29": ("MISSING", [], ["U-11", "FE-D06"], "No sharing."),
    "GAP_31": ("MISSING", [], ["U-11", "FE-D06"], "No sharing."),
    "SDD_28": ("MISSING", [], ["U-11", "FE-D16"], "No exports."),
    "GAP_32": ("MISSING", [], ["U-11", "FE-D16"], "No exports."),
    "GAP_33": ("MISSING", [], ["U-11", "FE-D16"], "No exports."),
    "SDD_29": ("CONFLICTS", [("POST", A + "/admin/price-observations")], ["F-18"], "Staff-recorded market evidence, not owner observations."),
    "GAP_34": ("CONFLICTS", [("GET", A + "/admin/price-observations")], ["F-18"], "Staff-recorded market evidence."),
    "GAP_35": ("CONFLICTS", [("POST", A + "/admin/price-observations/{observation_id}/decision")], ["F-18"], "Maker-checker decision, not a correction."),
    "SDD_30": ("MISSING", [], ["U-11"], "No governance policies."),
    "GAP_36": ("MISSING", [], ["U-11"], "No governance policies."),
    "SDD_31": ("MISSING", [], ["U-11"], "No governance policies."),
    "SDD_32": ("MISSING", [], ["U-11"], "No contributions."),
    "GAP_37": ("MISSING", [], ["U-11"], "No contributions."),
    "SDD_33": ("MISSING", [], ["U-11"], "No contributions."),
    "GAP_38": ("MISSING", [], ["U-11"], "No governance policies."),
    "SDD_34": ("PARTIAL", [("GET", A + "/admin/decisions")], ["U-11"], "Verification decisions for one party only; audit events are written but no API reads them."),
    "GAP_39": ("MISSING", [], ["U-11"], ""),
    "GAP_01": ("PARTIAL", [("GET", A + "/me")], ["F-6"], "Fixed roles, not capabilities."),
    "GAP_02": ("EXACT", [("POST", A + "/invitations/accept")], ["F-2"], "Fields not compared."),
    "GAP_03": ("PARTIAL", [("GET", A + "/organizations/{org_id}/representatives")], ["F-1"], "Representatives of an organization."),
    "GAP_04": ("MISSING", [], ["F-1"], "No membership revoke; invitations can be revoked."),
    "GAP_05": ("MISSING", [], ["F-6"], "Fixed roles."),
    "GAP_06": ("MISSING", [], ["F-6"], "Fixed roles."),
    "GAP_07": ("MISSING", [], ["F-6"], "Fixed roles."),
    "GAP_08": ("CONFLICTS", [("POST", A + "/admin/staff-roles")], ["F-6"], "Staff grants with maker-checker."),
    "GAP_09": ("CONFLICTS", [("POST", A + "/admin/staff-roles/{grant_id}/revoke")], ["F-6"], "Staff grants."),
    "GAP_10": ("MISSING", [], ["F-11"], "No draft state; assets are created ACTIVE."),
    "GAP_11": ("PARTIAL", [("GET", A + "/asset-claims")], ["F-2"], "Claims to link a party to an asset."),
    "GAP_12": ("PARTIAL", [("POST", A + "/asset-claims")], ["F-2"], "Claims to link a party to an asset."),
    "GAP_13": ("PARTIAL", [("POST", A + "/admin/asset-claims/{claim_id}/decision")], ["F-2"], "Staff decide claims."),
    "GAP_14": ("MISSING", [], ["U-11"], "No dashboard."),
    "GAP_15": ("MISSING", [], ["F-7"], "Upload is one request."),
    "GAP_17": ("MISSING", [], ["F-7"], "No document versions."),
    "GAP_19": ("RENAMED", [("PUT", A + "/assets/{asset_id}/buildings/{building_id}")], ["F-2"], "PUT, not PATCH."),
    "GAP_20": ("RENAMED", [("POST", A + "/assets/{asset_id}/buildings/{building_id}/remove")], ["F-2"], "Remove with a reason."),
    "GAP_22": ("MISSING", [], ["U-11"], ""),
    "GAP_23": ("MISSING", [], ["U-11"], ""),
    "GAP_24": ("PARTIAL", [("POST", A + "/admin/reference/districts/{district_id}/villages")], ["F-2"], "One village at a time; bulk import is a CLI."),
    "GAP_25": ("MISSING", [], ["F-2"], "Reference corrections are verified per unit instead."),
    "GAP_40": ("MISSING", [], ["UI-D11"], "No platform operations."),
    "GAP_41": ("MISSING", [], ["UI-D11"], "No platform operations."),
    "GAP_42": ("MISSING", [], ["UI-D11"], "No platform operations."),
    "GAP_43": ("MISSING", [], ["F-1"], "No entitlements."),
    "GAP_44": ("MISSING", [], ["UI-D11"], "No platform operations."),
}
norm = lambda m, p: (m, re.sub(r"\{[^}]+\}", "{}", re.sub(r"^/api", "", p)))
REPO_NORM = {norm(m, p): (m, p) for (m, p) in REPO_OPS}

api = json.loads(rd("assets/api-mapping.json"))
unmapped = json.loads(rd("assets/unmapped-ui-operations.json"))
assert set(OPS) == {o["operation_id"] for o in api}, set(OPS) ^ {o["operation_id"] for o in api}
assert {o["operation_id"] for o in unmapped} <= set(OPS)
decisions_used = set()
ops_out = []
for o in api:
    rel, targets, dec, note = OPS[o["operation_id"]]
    for t in targets:
        assert t in REPO_OPS, t
    mech = REPO_NORM.get(norm(o["method"], o["path"]))
    assert (rel == "EXACT") == (mech is not None), (o["operation_id"], rel, mech)
    if rel == "EXACT":
        assert targets == [mech]
    assert (rel == "MISSING") == (not targets), o["operation_id"]
    decisions_used.update(dec)
    o["main"] = {"relation": rel,
                 "operations": [{"method": m, "path": p, "operation_id": REPO_OPS[(m, p)]} for m, p in targets],
                 "decisions": dec, "note": note}
    ops_out.append({"operation_id": o["operation_id"], "method": o["method"], "path": o["path"],
                    "screen_ids": o["screen_ids"], "disposition": o["disposition"], **o["main"]})
by_id = {o["operation_id"]: o for o in api}
for o in unmapped:
    o["main"] = by_id[o["operation_id"]]["main"]
wr("assets/api-mapping.json", dump(api))
wr("assets/unmapped-ui-operations.json", dump(unmapped))
REL_ORDER = ["EXACT", "RENAMED", "PARTIAL", "CONFLICTS", "MISSING"]
op_counts = {r: sum(1 for o in ops_out if o["relation"] == r) for r in REL_ORDER}
used_repo = {(t["method"], t["path"]) for o in ops_out for t in o["operations"]}
repo_only = sorted(k for k in REPO_OPS if k not in used_repo)
changes.append(("assets/api-mapping.json, assets/unmapped-ui-operations.json",
                f"Added a `main` block to all 78 operations: relation, repository operations on {SHORT} (contract v{CVER}), decisions, note. "
                + ", ".join(f"{r} {n}" for r, n in op_counts.items()) + "."))

# 3. Screens: FE-001 rc.5 status, re-checked on the current main. ----------------------
fe_reg = json.load(open(os.path.join(FE5, "assets", "route-registry.json"), encoding="utf-8"))
FE_MAIN = {e["screen_id"]: e for e in fe_reg["registered"]}
W = "apps/web/"
reg = json.loads(rd("assets/route-registry.json"))
referenced = set()
SCREEN = {}
for e in reg["registered"]:
    f = FE_MAIN[e["screen_id"]]
    assert e["route"] == f.get("rc4_route", f["route"]), (e["screen_id"], e["route"])
    m = json.loads(json.dumps(f["main"]))
    for p in m["files"]:
        exists(p)
    decisions_used.update(m["decisions"])
    referenced.update(m["routes"])
    e["main"] = m
    SCREEN[e["screen_id"]] = m
for a, fa in zip(reg["auxiliary"], fe_reg["auxiliary"]):
    assert a["route"] == fa["route"]
    a["main"] = fa["main"]
    if a["main"]["file"]:
        exists(a["main"]["file"])
    if a["main"]["route"]:
        referenced.add(a["main"]["route"])
main_pages = sorted("/" + p[len(W + "app/"):-len("/page.tsx")] for p in TREE
                    if p.startswith(W + "app/") and p.endswith("/page.tsx"))
main_pages = [p.replace("[id]", "{id}") for p in main_pages]
reg["main_unregistered"] = [{"route": p, "status": "BUILT_NOT_IN_REGISTRY"} for p in main_pages if p not in referenced]
reg["main_alignment"] = {"repository": "bstBizEra/proptech", "ref": REF, "commit": SHA, "aligned": DATE,
                         "source": "Screen status from BPP-FE-001 v1.0.0-rc.5 route-registry.json, files re-checked on this commit. "
                                   "rc.6 routes are kept; no /w/{w} route exists on main (ADR-0002, decision F-1)."}
wr("assets/route-registry.json", dump(reg))
unreg = [u["route"] for u in reg["main_unregistered"]]
sm = json.loads(rd("assets/screen-mapping.json"))
for s in sm:
    s["main"] = SCREEN[s["screen_id"]]
wr("assets/screen-mapping.json", dump(sm))
sc_counts = {}
for m in SCREEN.values():
    sc_counts[m["status"]] = sc_counts.get(m["status"], 0) + 1
changes.append(("assets/route-registry.json, assets/screen-mapping.json",
                f"Added a `main` block to all 17 screens and 5 auxiliary routes (status, routes, files on {SHORT}, decisions); "
                f"added main_unregistered ({len(unreg)} built pages no screen names: {', '.join(unreg)}) and main_alignment. Routes unchanged."))

# 4. Screen-view contracts. -----------------------------------------------------------
contracts = json.loads(rd("assets/ui-screen-contracts.json"))
for c in contracts:
    rels = {op: by_id[op]["main"]["relation"] for op in c["operations"]}
    c["main"] = {"screen_status": SCREEN[c["screen_id"]]["status"], "routes": SCREEN[c["screen_id"]]["routes"],
                 "operations": rels,
                 "backed_operations": sum(1 for r in rels.values() if r in ("EXACT", "RENAMED", "PARTIAL"))}
wr("assets/ui-screen-contracts.json", dump(contracts))
changes.append(("assets/ui-screen-contracts.json",
                "Added a `main` block to all 19 screen-view contracts: screen status, routes on main, relation of each operation, "
                "count of operations with any repository backing. runtime_enabled unchanged."))

# 5. Reconciliation assets. ------------------------------------------------------------
dec_index = {d: where(d) for d in sorted(decisions_used)}
recon = {
    "package": f"BPP-UI-001 {V7}", "repository": "bstBizEra/proptech", "ref": REF, "commit": SHA,
    "contract": f"contracts/openapi/openapi.json v{CVER}", "aligned": DATE,
    "relations": {"EXACT": "Same method and path once the /api prefix and parameter names are removed.",
                  "RENAMED": "Same intent on a differently named resource or path. Fields were not compared.",
                  "PARTIAL": "The repository covers part of the intent.",
                  "CONFLICTS": "The repository does it under a different model or authority.",
                  "MISSING": "Nothing on main."},
    "summary": {"screens": sc_counts, "operations": op_counts, "repository_operations": len(REPO_OPS),
                "repository_operations_not_paired": len(repo_only)},
    "screens": [{"screen_id": k, **v} for k, v in sorted(SCREEN.items())],
    "operations": ops_out,
    "repository_operations_not_paired": [{"method": m, "path": p, "operation_id": REPO_OPS[(m, p)]} for m, p in repo_only],
    "decisions": dec_index,
    "limits": "Pairing is a judgement recorded in tools/build_from_rc6.py and checked only for existence and the EXACT rule. "
              "Request and response fields were not compared. Nothing was run against the API.",
}
wr("assets/repo-reconciliation.json", dump(recon))
buf = io.StringIO()
w = csv.writer(buf, lineterminator="\n")
w.writerow(["operation_id", "method", "path", "screens", "relation", "main_method", "main_path", "decisions", "note"])
for o in ops_out:
    w.writerow([o["operation_id"], o["method"], o["path"], ",".join(o["screen_ids"]), o["relation"],
                " | ".join(t["method"] for t in o["operations"]), " | ".join(t["path"] for t in o["operations"]),
                ",".join(o["decisions"]), o["note"]])
wr("assets/operation-reconciliation.csv", buf.getvalue())
changes.append(("assets/repo-reconciliation.json, assets/operation-reconciliation.csv (new)",
                f"Screen and operation pairing with bprop {SHORT}, the {len(repo_only)} repository operations no UI operation pairs with, "
                "and where each cited decision lives."))

# 6. Documents: version banner, then an appended section per screen document. ---------------
docs = sorted(os.listdir(os.path.join(RC7, "docs")))
for rel in ["README.md"] + ["docs/" + d for d in docs]:
    t = rd(rel)
    assert t.count(V6) == 1, (rel, t.count(V6))
    wr(rel, t.replace(V6, V7))
by_file = {c["file"]: c for c in contracts}
fmt_ops = lambda o: "; ".join(f"`{t['method']} {t['path']}`" for t in o["main"]["operations"]) or "—"
for d in docs:
    if d not in by_file:
        continue
    c = by_file[d]
    m = SCREEN[c["screen_id"]]
    rows = "".join(f"| `{op}` | {by_id[op]['main']['relation']} | {fmt_ops(by_id[op])} | {', '.join(by_id[op]['main']['decisions'])} |\n"
                   for op in c["operations"])
    files = ", ".join(f"`{p}`" for p in m["files"]) or "—"
    extra = f"""
## On main ({V7})
Checked against bprop `{SHORT}`. Screen `{c['screen_id']}` is **{m['status']}** there. Routes on main: {', '.join('`' + r + '`' for r in m['routes']) or '—'}. Files: {files}. Screen decisions: {', '.join(m['decisions']) or '—'}.
""" + ("""
| Operation | Relation | Repository operation | Decisions |
| --- | --- | --- | --- |
""" + rows if rows else "\nThis view calls no API operation.\n") + """
The design above is unchanged. Relations and decisions are defined in `REPOSITORY_RECONCILIATION.md`.
"""
    wr("docs/" + d, rd("docs/" + d).rstrip("\n") + "\n" + extra)
changes.append(("README.md, docs/*.md (21)", f"Version banner {V6} -> {V7}."))
changes.append(("docs/*.md (19 screen documents)", "Appended an `On main` section: screen status, routes and files on main, "
                "and the relation of each operation the view calls. rc.6 text kept. VISUAL_DESIGN_SYSTEM.md has no screen and gets none."))

# 7. Reconciliation document. ---------------------------------------------------------
srows = "".join(f"| {k} | {v['status']} | {', '.join('`' + r + '`' for r in v['routes']) or '—'} | {', '.join(v['decisions']) or '—'} |\n"
                for k, v in sorted(SCREEN.items()))
fam = {}
for o in ops_out:
    fam.setdefault(o["relation"], []).append(o["operation_id"])
frows = "".join(f"| {r} | {op_counts[r]} | {', '.join(fam.get(r, []))} |\n" for r in REL_ORDER)
drows = "".join(f"| {d} | {w_} |\n" for d, w_ in dec_index.items())
wr("REPOSITORY_RECONCILIATION.md", f"""# Repository reconciliation

> BPP-UI-001 | {V7} | Proposed, not approved. Compared with `bstBizEra/proptech` at `{SHORT}` ({DATE}). Nothing was run.

## Why
rc.6 designs 17 screens on `/w/{{w}}/...` routes and maps 78 operations from BPP-CONTRACT-001 rc.3 (`/v1/properties...`). The repository is a single-tenant pilot (ADR-0002) with flat routes and its own contract, `contracts/openapi/openapi.json` v{CVER} ({len(REPO_OPS)} operations under `/api/v1`). This release records, for every screen and operation, what main already has. It changes no layout, control or wireframe.

## Screens
Status comes from BPP-FE-001 rc.5 and was re-checked on `{SHORT}`: BUILT (own page), PARTLY (page covers part), PANEL (a component inside another page), CONFLICTS (main does it differently), MISSING.

| Screen | Status | Routes on main | Decisions |
| --- | --- | --- | --- |
{srows}
Built pages no screen names: {', '.join('`' + u + '`' for u in unreg)}.

## Operations
| Relation | Count | Operations |
| --- | --- | --- |
{frows}
EXACT: same method and path once `/api` and parameter names are removed (checked mechanically). RENAMED: same intent, different resource or path, fields not compared. PARTIAL: main covers part. CONFLICTS: main does it under another model or authority. MISSING: nothing on main.

{len(repo_only)} repository operations pair with no UI operation (valuations, notifications, profile, consents, OCR, contact, admin review queues and more); they are listed in `assets/repo-reconciliation.json` and are the built behaviour a future UI release would have to design for.

## Decisions cited
| Decision | Where it lives |
| --- | --- |
{drows}
## Limits
Pairing is a judgement made in `tools/build_from_rc6.py`; the script checks that every cited repository operation, file and decision exists and that EXACT holds mechanically. Fields, permissions and error codes were not compared. No application, browser, accessibility or API run.
""")
changes.append(("REPOSITORY_RECONCILIATION.md (new)", "Human summary of the screen and operation reconciliation."))

# 8. README, open decisions, static validation. ---------------------------------------
wr("README.md", rd("README.md").rstrip("\n") + f"""

## {V7}
Reconciled with bprop `{SHORT}`: see [REPOSITORY_RECONCILIATION.md](REPOSITORY_RECONCILIATION.md), [CHANGELOG.md](CHANGELOG.md) and `assets/repo-reconciliation.json`. Layouts, controls and wireframes are unchanged from rc.6.
""")
wr("OPEN_DECISIONS.md", rd("OPEN_DECISIONS.md").rstrip("\n") + f"""

## Added in {V7} — all pending
| ID | Decision | Interim restriction | Owner |
|---|---|---|---|
| UI-D16 | Re-key screen contracts to the repository contract (follows F-2, F-11) | Operation IDs stay rc.3; `main` blocks are advisory | Architecture |
| UI-D17 | Workspace routes `/w/{{w}}` (follows F-1, ADR-0002) | Routes kept as designed; main routes recorded beside them | Architecture |
| UI-D18 | Screens with no backing on main: UX02, UX08, UX09, UX10, UX12, UX16 (follows U-11) | Designs kept; no build implied | Product |
""")
v = rd("STATIC_VALIDATION.md").rstrip("\n")
wr("STATIC_VALIDATION.md", v + f"""

## {V7} checks (tools/build_from_rc6.py)
Passed: all 78 operations carry a `main` block; every cited repository operation exists in `contracts/openapi/openapi.json` v{CVER} on `{SHORT}`; EXACT holds for exactly {op_counts['EXACT']} operation and for no other; MISSING has no repository operation and every other relation has at least one; all 17 screens and 5 auxiliary routes carry a `main` block whose files exist on `{SHORT}`; all {len(dec_index)} cited decisions were found where `REPOSITORY_RECONCILIATION.md` says; every file not listed in CHANGELOG.md is byte-identical to rc.6.

Not executed: field-level contract comparison, application build, browser rendering, accessibility audit, API calls.
""")
changes.append(("OPEN_DECISIONS.md", "Appended UI-D16 (re-key), UI-D17 (workspace routes), UI-D18 (screens with no backing). Original table kept."))
changes.append(("STATIC_VALIDATION.md", f"Appended the {V7} checks."))

# 9. Changelog and the script itself. -------------------------------------------------
os.makedirs(os.path.join(RC7, "tools"), exist_ok=True)
shutil.copyfile(SELF, os.path.join(RC7, "tools", "build_from_rc6.py"))
changes.append(("tools/build_from_rc6.py (new)", "This build script."))
crow = "".join(f"| {f} | {c} |\n" for f, c in changes)
wr("CHANGELOG.md", f"""# Changelog

## {V7} — {DATE}
Repository reconciliation of rc.6 against bprop `{SHA}` (`{REF}`). Built by `tools/build_from_rc6.py` from rc.6; rc.6 is unchanged.

| File | Change |
| --- | --- |
{crow}
Not changed: layouts, controls, states, wireframes, tokens, task registry, permissions, `assets/openapi.json`, baselines. Baselines still bundle FE-001 rc.4, BE-001 rc.5 and CONTRACT-001 rc.3; their newer siblings (FE-001 rc.5, BE-001 rc.5.1, CONTRACT-001 rc.3.1) sit beside this package and are cited, not bundled.
""")

# 10. Manifest. -------------------------------------------------------------------------
old = json.load(open(os.path.join(RC6, "MANIFEST.json"), encoding="utf-8"))
man = {}
for root, _, files in os.walk(RC7):
    for f in files:
        rel = os.path.relpath(os.path.join(root, f), RC7).replace(os.sep, "/")
        if rel != "MANIFEST.json":
            man[rel] = hashlib.sha256(open(os.path.join(root, f), "rb").read()).hexdigest()
man = dict(sorted(man.items()))
listed = " ".join(f for f, _ in changes)
touched = sorted(k for k in man if old.get(k) != man[k])
for k in touched:
    base = k.split("/")[-1]
    assert k.startswith("docs/") or k == "CHANGELOG.md" or base in listed, f"changed but not in CHANGELOG: {k}"
wr("MANIFEST.json", dump(man))
print(json.dumps({"commit": SHA, "screens": sc_counts, "operations": op_counts, "repo_ops": len(REPO_OPS),
                  "repo_only": len(repo_only), "unregistered": unreg, "changed_files": len(touched),
                  "decisions": dec_index}, indent=1))
