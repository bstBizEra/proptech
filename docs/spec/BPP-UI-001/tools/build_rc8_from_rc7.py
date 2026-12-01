"""Build BPP-UI-001 v1.0.0-rc.8 from rc.7: as-built specifications for the 8 built pages rc.7 left unspecified.

Usage: python -I build_rc8_from_rc7.py <rc7_package_dir> <rc8_package_dir> <bprop_repo> <staged_docs_dir>
Deterministic. Refuses to write into an existing rc.8 folder. rc.7 is only read.
Every repository path, API operation and Lao label a new document cites is checked on origin/main first.
"""
import hashlib, json, os, re, shutil, subprocess, sys

RC7, RC8, REPO, STAGE = sys.argv[1:5]
REF = "origin/main"
V7, V8 = "v1.0.0-rc.7", "v1.0.0-rc.8"
DATE = "2026-12-01"
SELF = os.path.abspath(__file__)


def git(*a):
    return subprocess.run(["git", "-C", REPO, *a], check=True, capture_output=True, text=True, encoding="utf-8").stdout


SHA = git("rev-parse", REF).strip()
SHORT = SHA[:7]
TREE = set(git("ls-tree", "-r", "--name-only", REF).splitlines())
DIRS = {"/".join(p.split("/")[:i]) for p in TREE for i in range(1, p.count("/") + 1)}
I18N = git("show", f"{REF}:packages/i18n/src/index.ts")
contract = json.loads(git("show", f"{REF}:contracts/openapi/openapi.json"))
OPS = {(m.upper(), p) for p, pv in contract["paths"].items() for m in pv if m in ("get", "post", "put", "patch", "delete")}

# document, file, route, label key, Lao label, rc.7 relation note, desktop/mobile layout.
PAGES = [
    ("UI-21", "ACCOUNT.md", "/account", "account", "ບັນຊີຂອງຂ້ອຍ", "Account status, reference, roles and language", "Single column"),
    ("UI-22", "NOTIFICATIONS.md", "/notifications", "notificationsTitle", "ການແຈ້ງເຕືອນ", "Inbox list with mark-all", "Single column"),
    ("UI-23", "LINK_REQUESTS.md", "/assets/requests", "requestsTitle", "ຄຳຂໍເຊື່ອມໂຍງກັບໃບຕາດິນທີ່ລົງທະບຽນແລ້ວ", "New request form and my requests", "Single column"),
    ("UI-24", "INVITATION_ACCEPT.md", "/invitations/accept", "acceptTitle", "ເຂົ້າຮ່ວມບໍລິສັດດ້ວຍລະຫັດເຊີນ", "Invitation code form", "Single column"),
    ("UI-25", "ORGANIZATIONS.md", "/organizations", "navOrganizations", "ບໍລິສັດ", "Company list | Register a company", "Two columns from md, one below"),
    ("UI-26", "VALUATION_RESULT.md", "/valuations/{id}", "valuationTitle", "ການປະເມີນມູນຄ່າແບບຊີ້ບອກ", "Disclaimer, result, method, limitations, versions", "Single column"),
    ("UI-27", "VALUER_DESK.md", "/valuer", "valuerTitle", "ໂຕະປະເມີນມູນຄ່າ", "Review queue", "Single column"),
    ("UI-28", "VALUER_CASE.md", "/valuer/cases/{id}", "reviewDesk", "ການກວດໂດຍຜູ້ຊ່ຽວຊານ", "Valuation view, then review desk", "Single column"),
]
API_RE = re.compile(r"`(GET|POST|PUT|PATCH|DELETE) (/api/v1/[^`?\s]+)")
PATH_RE = re.compile(r"`((?:apps|packages|docs|contracts)/[^`*\s]+)`")

# 1. Check the staged documents. ---------------------------------------------------
cited_ops = {}
for doc, f, route, key, lao, _, _ in PAGES:
    t = open(os.path.join(STAGE, f), encoding="utf-8").read()
    assert t.startswith(f"# {doc} — "), f
    assert f"> BPP-UI-001 | {V8} |" in t, f
    page = "apps/web/app" + route.replace("{id}", "[id]") + "/page.tsx"
    assert page in TREE and f"`{route}`" in t, (f, page)
    assert re.search(rf'\b{key}: "{re.escape(lao)}"', I18N), (f, key, lao)
    for p in PATH_RE.findall(t):
        p = p.rstrip("/")
        assert p in TREE or p in DIRS, (f, p)
    for m, p in API_RE.findall(t):
        assert (m, p) in OPS, (f, m, p)
        cited_ops.setdefault((m, p), []).append(doc)

# 2. Copy and add. ------------------------------------------------------------------
if os.path.exists(RC8):
    sys.exit(f"refusing to overwrite {RC8}")
shutil.copytree(RC7, RC8)


def rd(rel):
    return open(os.path.join(RC8, rel), "rb").read().decode("utf-8")


def wr(rel, text):
    path = os.path.join(RC8, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, "wb").write(text.encode("utf-8"))


dump = lambda o: json.dumps(o, indent=2, ensure_ascii=False) + "\n"
changes = []

old_docs = sorted(os.listdir(os.path.join(RC8, "docs")))
for d in old_docs:
    t = rd("docs/" + d)
    b7 = f"> BPP-UI-001 | {V7} |"
    assert t.count(b7) == 1, d
    wr("docs/" + d, t.replace(b7, f"> BPP-UI-001 | {V8} |"))
t = rd("README.md")
assert t.count(f"Version: {V7} (candidate)") == 1
wr("README.md", t.replace(f"Version: {V7} (candidate)", f"Version: {V8} (candidate)").rstrip("\n") + f"""

## {V8}
Adds as-built specifications for the 8 built pages rc.7 found unspecified (UI-21 to UI-28), checked against bprop `{SHORT}`; see [CHANGELOG.md](CHANGELOG.md).

""" + "".join(f"- [{f}](docs/{f}) — `{r}`\n" for _, f, r, *_ in PAGES))
changes.append(("README.md, docs/*.md (20)", f"Version banner {V7} -> {V8} (banner line only; rc.7 sections keep their heading); README gains an {V8} section."))

built = []
for doc, f, route, key, lao, regions, grid in PAGES:
    shutil.copyfile(os.path.join(STAGE, f), os.path.join(RC8, "docs", f))
    name = f[:-3]
    wr(f"wireframes/{name}.txt", f"""{doc} / {route} — as built, schematic only
DESKTOP 1440 ({grid})
+------------------- header -------------------+
| {regions} |
+---------------------------------------------+
MOBILE 390
[header]
[{regions.replace(' | ', ']' + chr(10) + '[')}]
""")
    t = open(os.path.join(STAGE, f), encoding="utf-8").read()
    built.append({"document": doc, "file": f, "screen_id": None, "route_on_main": route,
                  "page": "apps/web/app" + route.replace("{id}", "[id]") + "/page.tsx",
                  "label_key": key, "label_lo": lao, "layout": {"desktop": grid, "mobile": "Single column", "regions": regions},
                  "operations": sorted({f"{m} {p}" for m, p in API_RE.findall(t)}),
                  "status": "as_built", "runtime_enabled": "built on main; this contract changes nothing"})
wr("assets/built-screen-contracts.json", dump({"package": f"BPP-UI-001 {V8}", "repository": "bstBizEra/proptech", "commit": SHA,
                                               "note": "Built pages with no BPP-UX-001 screen ID. screen_id is null on purpose: these documents add no screen ID.",
                                               "pages": built}))
changes.append(("docs/ (8 new: " + ", ".join(f for _, f, *_ in PAGES) + ")",
                "As-built specifications UI-21 to UI-28: identity, workflow, layout, controls, API and authority, states, gaps against the shared contract, evidence, acceptance criteria."))
changes.append(("wireframes/ (8 new), assets/built-screen-contracts.json (new)", "Schematic as-built wireframes and a contract record per page."))

reg = json.loads(rd("assets/route-registry.json"))
by_route = {r: d for d, _, r, *_ in PAGES}
for u in reg["main_unregistered"]:
    u["document"] = by_route[u["route"]]
    u["status"] = "BUILT_SPECIFIED_AS_BUILT"
assert len(reg["main_unregistered"]) == len(PAGES)
wr("assets/route-registry.json", dump(reg))
recon = json.loads(rd("assets/repo-reconciliation.json"))
covered = 0
for o in recon["repository_operations_not_paired"]:
    docs = cited_ops.get((o["method"], o["path"]))
    if docs:
        o["specified_in"] = sorted(set(docs)); covered += 1
recon["summary"]["repository_operations_specified_in_rc8"] = covered
wr("assets/repo-reconciliation.json", dump(recon))
changes.append(("assets/route-registry.json, assets/repo-reconciliation.json",
                f"Each of the 8 main_unregistered pages now names its document; {covered} of the "
                f"{len(recon['repository_operations_not_paired'])} unpaired repository operations carry `specified_in`."))

wr("REPOSITORY_RECONCILIATION.md", rd("REPOSITORY_RECONCILIATION.md").rstrip("\n") + f"""

## {V8} — built pages specified
The 8 built pages listed above now have as-built documents: """ + ", ".join(f"`{r}` ({d})" for d, _, r, *_ in PAGES) + f""". They describe what bprop `{SHORT}` does, including its gaps, and add no screen ID. {covered} repository operations that no rc.3 operation pairs with are now specified (`specified_in` in `assets/repo-reconciliation.json`).
""")
wr("OPEN_DECISIONS.md", rd("OPEN_DECISIONS.md").rstrip("\n") + f"""

## Added in {V8} — all pending
| ID | Decision | Interim restriction | Owner |
|---|---|---|---|
| UI-D19 | Adopt UI-21 to UI-28 as the design baseline for the built pages, or redesign them | Documents describe the build; no change implied | Product |
| UI-D20 | Fix the gaps they record: silent failures (UI-21 language save, UI-22 mark read), missing load-failure state (UI-25), undeclared 404s (UI-24, UI-26), no confirmation before issuing (UI-28) | Recorded only | Architecture |
""")
wr("STATIC_VALIDATION.md", rd("STATIC_VALIDATION.md").rstrip("\n") + f"""

## {V8} checks (tools/build_rc8_from_rc7.py)
Passed on bprop `{SHORT}`: each of the 8 new documents names an existing page file; every repository path it cites exists; every `METHOD /api/v1/...` it cites is an operation in `contracts/openapi/openapi.json`; every Lao label matches its key in `packages/i18n/src/index.ts`; every file not listed in CHANGELOG.md is byte-identical to rc.7.

Not executed: browser rendering, screenshots, accessibility audit. Layout widths beyond what the code states were not measured.
""")
changes.append(("REPOSITORY_RECONCILIATION.md, OPEN_DECISIONS.md, STATIC_VALIDATION.md", f"Appended {V8} sections (UI-D19, UI-D20)."))
shutil.copyfile(SELF, os.path.join(RC8, "tools", "build_rc8_from_rc7.py"))
changes.append(("tools/build_rc8_from_rc7.py (new)", "This build script."))
crow = "".join(f"| {f} | {c} |\n" for f, c in changes)
wr("CHANGELOG.md", rd("CHANGELOG.md").rstrip("\n") + f"""

## {V8} — {DATE}
As-built specifications for the 8 built pages rc.7 left unspecified, checked against bprop `{SHA}`. Built by `tools/build_rc8_from_rc7.py` from rc.7; rc.7 is unchanged.

| File | Change |
| --- | --- |
{crow}""")

# 3. Manifest. ---------------------------------------------------------------------
old = json.load(open(os.path.join(RC7, "MANIFEST.json"), encoding="utf-8"))
man = {}
for root, _, files in os.walk(RC8):
    for f in files:
        rel = os.path.relpath(os.path.join(root, f), RC8).replace(os.sep, "/")
        if rel != "MANIFEST.json":
            man[rel] = hashlib.sha256(open(os.path.join(root, f), "rb").read()).hexdigest()
man = dict(sorted(man.items()))
listed = " ".join(f for f, _ in changes)
touched = sorted(k for k in man if old.get(k) != man[k])
for k in touched:
    assert k.startswith(("docs/", "wireframes/")) or k == "CHANGELOG.md" or k.split("/")[-1] in listed, k
wr("MANIFEST.json", dump(man))
print(json.dumps({"commit": SHA, "docs": len(PAGES), "ops_cited": len(cited_ops), "unpaired_now_specified": covered,
                  "changed_or_added": len(touched), "files": len(man)}, indent=1))
