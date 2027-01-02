"""Load baseline for the PropTech API (WP-0045): NFR-PRF-01/02/03 and NFR-REL-01, measured, never assumed.

What it does
  1. Setup, through the real identity provider and API (no shortcut, no rule relaxed):
     - creates fresh load-test accounts in Keycloak for this run (perf-<run>-NN, contact verified);
     - signs each in the way the mobile app does (authorization code + PKCE on the Keycloak login form);
     - each account accepts the consents, saves a profile, registers one land asset in Sanamxay (Attapeu)
       and uploads its deed; admin.test verifies the claim and the deed (identity, location, parcel) on it.
     Fresh accounts per run keep the valuation quota (10 per account per day, AB-03) intact.
  2. Load: `--vus` virtual users share the accounts (several devices per person), ramp up over `--warmup`
     seconds, then browse for `--duration` seconds with 1-3 s think time: their account, profile,
     notifications, property posts, the land price map, assets, an asset and its valuations, eligibility,
     provinces, districts, the province map layer and the point locator. Owners request a valuation now and then, within the quota.
  3. Report: per request kind count, p50 / p95 / p99 / max, errors; verdicts against the PRD thresholds;
     the environment it ran in. Samples from the warm-up are not counted.

Verdicts: PASS, FAIL, or INSUFFICIENT (fewer samples than a p95 needs). A run on a developer machine
measures that machine: the report states CPU, memory and the API's process model next to every number.

Precondition: the zone has verified market prices (the web E2E valuation spec creates them). Without them a
valuation cannot be issued, and the run stops at setup instead of reporting a figure it did not measure.

Run (stack up: API :8000, Keycloak :8080, S3, ClamAV; env PROPTECH_DEV_USER_PASSWORD, KC_BOOTSTRAP_ADMIN_*):
  uv run --with httpx==0.28.1 python -I perf/load_baseline.py --vus 100 --duration 180 --out perf/results/<name>
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import hashlib
import html
import json
import math
import os
import platform
import random
import re
import secrets
import subprocess
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlparse

import httpx

THRESHOLDS = {
    "NFR-PRF-01": {"what": "API read latency p95", "limit_ms": 500},
    "NFR-PRF-02": {"what": "valuation calculation p95", "limit_ms": 5000},
    "NFR-REL-01": {"what": "API 5xx rate", "limit_pct": 1.0},
}
MIN_SAMPLES_P95 = 20            # nearest-rank p95 needs at least 20 samples to differ from the maximum
CLIENT_ID = "proptech-mobile"
REDIRECT = "proptech://auth/callback"
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAAABJRU5ErkJggg==")
ZONE = ("Attapeu", "Sanamxay")
VALUATION = "POST /assets/{id}/valuations"
QUOTA = 10                       # EVALUATIONS_PER_DAY in valuation/router.py; the harness stays below it


# ---------------------------------------------------------------- statistics (pure; unit-tested)

def percentile(values: list[float], p: float) -> float | None:
    """Nearest-rank percentile: the smallest value with at least p% of the samples at or below it."""
    if not values:
        return None
    ordered = sorted(values)
    rank = max(1, math.ceil(p / 100 * len(ordered)))
    return ordered[rank - 1]


@dataclass
class Sample:
    kind: str
    status: int                  # 0 = no HTTP answer (timeout, refused, reset)
    ms: float
    at: float
    counted: bool                # False during the warm-up


def summarize(samples: list[Sample]) -> dict[str, dict]:
    out: dict[str, dict] = {}
    for kind in sorted({s.kind for s in samples if s.counted}):
        sub = [s for s in samples if s.counted and s.kind == kind]
        ms = [s.ms for s in sub]
        out[kind] = {"count": len(sub), "p50_ms": percentile(ms, 50), "p95_ms": percentile(ms, 95),
                     "p99_ms": percentile(ms, 99), "max_ms": max(ms),
                     "5xx": sum(1 for s in sub if s.status >= 500),
                     "no_answer": sum(1 for s in sub if s.status == 0),
                     "4xx": sum(1 for s in sub if 400 <= s.status < 500)}
    return out


def verdicts(samples: list[Sample]) -> dict[str, dict]:
    counted = [s for s in samples if s.counted]
    reads = [s.ms for s in counted if s.kind.startswith("GET ") and 200 <= s.status < 300]
    vals = [s.ms for s in counted if s.kind == VALUATION and s.status == 201]
    failed = sum(1 for s in counted if s.status >= 500 or s.status == 0)

    def p95_verdict(values: list[float], limit: float) -> dict:
        if len(values) < MIN_SAMPLES_P95:
            return {"verdict": "INSUFFICIENT", "samples": len(values), "p95_ms": percentile(values, 95)}
        p = percentile(values, 95)
        return {"verdict": "PASS" if p < limit else "FAIL", "samples": len(values), "p95_ms": p}

    rel = {"verdict": "INSUFFICIENT", "samples": len(counted)} if not counted else {
        "samples": len(counted), "failed": failed, "rate_pct": round(100 * failed / len(counted), 3)}
    if counted:
        rel["verdict"] = "PASS" if rel["rate_pct"] < THRESHOLDS["NFR-REL-01"]["limit_pct"] else "FAIL"
    return {"NFR-PRF-01": p95_verdict(reads, THRESHOLDS["NFR-PRF-01"]["limit_ms"]),
            "NFR-PRF-02": p95_verdict(vals, THRESHOLDS["NFR-PRF-02"]["limit_ms"]),
            "NFR-REL-01": rel}


def render_markdown(report: dict) -> str:
    env, run = report["environment"], report["run"]
    lines = [f"# Load baseline {run['name']}", "",
             f"- Revision `{env['git_revision']}`, {run['started_utc']}",
             f"- {run['vus']} virtual users over {run['accounts']} accounts; warm-up {run['warmup_s']} s, "
             f"measured {run['duration_s']} s; think time {run['think_s'][0]}–{run['think_s'][1]} s",
             f"- Machine: {env['cpus']} CPUs, {env['memory_gib']} GiB; API: {env['api_process_model']}",
             f"- Requests counted: {report['totals']['counted']} ({report['totals']['rps']} per second)", "",
             "## Verdicts", "", "| Requirement | Threshold | Measured | Samples | Verdict |", "| --- | --- | --- | --- | --- |"]
    for nfr, v in report["verdicts"].items():
        t = THRESHOLDS[nfr]
        limit = f"p95 < {t['limit_ms']} ms" if "limit_ms" in t else f"< {t['limit_pct']}%"
        got = (f"p95 {v['p95_ms']:.0f} ms" if v.get("p95_ms") is not None else "—") if "limit_ms" in t \
            else (f"{v['rate_pct']}% ({v['failed']} of {v['samples']})" if "rate_pct" in v else "—")
        lines.append(f"| {nfr} {t['what']} | {limit} | {got} | {v['samples']} | **{v['verdict']}** |")
    prf3 = report["verdicts"]["NFR-PRF-01"]["verdict"]
    lines += ["", f"NFR-PRF-03 (≥ 100 concurrent users within NFR-PRF-01): **{prf3 if run['vus'] >= 100 else 'NOT TESTED'}**"
              f" at {run['vus']} virtual users.", "",
              "## Per request", "", "| Request | Count | p50 ms | p95 ms | p99 ms | max ms | 4xx | 5xx | no answer |",
              "| --- | --- | --- | --- | --- | --- | --- | --- | --- |"]
    for kind, s in report["per_request"].items():
        lines.append(f"| `{kind}` | {s['count']} | {s['p50_ms']:.0f} | {s['p95_ms']:.0f} | {s['p99_ms']:.0f} | "
                     f"{s['max_ms']:.0f} | {s['4xx']} | {s['5xx']} | {s['no_answer']} |")
    lines += ["", "4xx answers are the API's rules working (for example a valuation refused by the daily quota); "
              "they are listed, not counted as failures.", ""]
    return "\n".join(lines)


# ---------------------------------------------------------------- identity provider

def _pkce() -> tuple[str, str]:
    verifier = secrets.token_urlsafe(48)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    return verifier, challenge


def login_form_action(page: str) -> str:
    """The Keycloak login form's action URL (HTML-escaped in the page)."""
    m = re.search(r'<form[^>]*id="kc-form-login"[^>]*action="([^"]+)"', page) or \
        re.search(r'<form[^>]*action="([^"]+)"[^>]*id="kc-form-login"', page)
    if not m:
        raise RuntimeError("no Keycloak login form on the page")
    return html.unescape(m.group(1))


class Idp:
    def __init__(self, base: str):
        self.base = base.rstrip("/")
        self.realm = f"{self.base}/realms/proptech/protocol/openid-connect"

    async def sign_in(self, username: str, password: str) -> dict:
        """Authorization code + PKCE with the mobile client, through the login page, as the app does."""
        verifier, challenge = _pkce()
        async with httpx.AsyncClient(follow_redirects=False, timeout=30) as c:
            q = {"client_id": CLIENT_ID, "redirect_uri": REDIRECT, "response_type": "code", "scope": "openid",
                 "code_challenge": challenge, "code_challenge_method": "S256", "state": secrets.token_hex(8)}
            r = await c.get(f"{self.realm}/auth?{urlencode(q)}")
            r.raise_for_status()
            # Keycloak marks its session cookies Secure; browsers still send them to http://localhost (a trustworthy
            # origin), httpx does not, so they are sent explicitly, as a browser would.
            jar = "; ".join(f"{ck.name}={ck.value}" for ck in c.cookies.jar)
            r = await c.post(login_form_action(r.text), data={"username": username, "password": password},
                             headers={"Cookie": jar})
            loc = r.headers.get("location", "")
            if r.status_code != 302 or not loc.startswith(REDIRECT):
                raise RuntimeError(f"sign-in of {username} did not return to the app (HTTP {r.status_code})")
            code = parse_qs(urlparse(loc).query)["code"][0]
            t = await c.post(f"{self.realm}/token", data={"grant_type": "authorization_code", "client_id": CLIENT_ID,
                                                          "code": code, "redirect_uri": REDIRECT, "code_verifier": verifier})
            t.raise_for_status()
            return t.json()

    async def refresh(self, refresh_token: str) -> dict:
        async with httpx.AsyncClient(timeout=30) as c:
            t = await c.post(f"{self.realm}/token", data={"grant_type": "refresh_token", "client_id": CLIENT_ID,
                                                          "refresh_token": refresh_token})
            t.raise_for_status()
            return t.json()

    async def create_users(self, admin_user: str, admin_password: str, names: list[str], password: str) -> None:
        """Local and CI stacks only: the bootstrap admin creates this run's load-test accounts."""
        async with httpx.AsyncClient(timeout=30) as c:
            t = await c.post(f"{self.base}/realms/master/protocol/openid-connect/token",
                             data={"grant_type": "password", "client_id": "admin-cli", "username": admin_user,
                                   "password": admin_password})
            t.raise_for_status()
            h = {"Authorization": f"Bearer {t.json()['access_token']}"}
            for n in names:
                r = await c.post(f"{self.base}/admin/realms/proptech/users", headers=h, json={
                    "username": n, "email": f"{n}@example.test", "emailVerified": True, "enabled": True,
                    "firstName": "Load", "lastName": n.split("-")[-1],
                    "credentials": [{"type": "password", "value": password, "temporary": False}]})
                if r.status_code not in (201, 409):
                    raise RuntimeError(f"creating {n}: HTTP {r.status_code}")


# ---------------------------------------------------------------- API setup

@dataclass
class Account:
    username: str
    tokens: dict
    asset_id: str = ""
    party_id: str = ""
    criteria: dict = field(default_factory=dict)
    valuations: int = 0
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)

    @property
    def auth(self) -> dict:
        return {"Authorization": f"Bearer {self.tokens['access_token']}"}


async def _ok(r: httpx.Response, what: str) -> httpx.Response:
    if r.status_code >= 300:
        raise RuntimeError(f"setup: {what}: HTTP {r.status_code} {r.text[:200]}")
    return r


async def onboard(api: httpx.AsyncClient, a: Account, zone: tuple[str, str], ltd: str) -> str:
    h = a.auth
    await _ok(await api.get("/api/v1/me", headers=h), "me")
    for cst in (await _ok(await api.get("/api/v1/consents", headers=h), "consents")).json():
        if not cst["accepted"]:
            await _ok(await api.post("/api/v1/consents", headers=h, json={"document": cst["document"],
                                                                         "version": cst["version"]}), "consent")
    await _ok(await api.put("/api/v1/profile", headers=h, json={"name_lo": f"ທົດສອບ ໂຫຼດ {a.username[-2:]}"}),
              "profile")
    me = (await _ok(await api.get("/api/v1/profile", headers=h), "profile")).json()
    a.party_id = me["party_id"]
    asset = (await _ok(await api.post("/api/v1/assets", headers=h, json={
        "holder_party_id": a.party_id, "my_role": "OWNER", "asset_type": "LAND",
        "location": {"province_id": zone[0], "district_id": zone[1], "village_missing_reason": "NO_VILLAGE_DATA"},
        "title": {"ltd_number": ltd, "titleholder": {"name_lo": f"ທົດສອບ ໂຫຼດ {a.username[-2:]}", "is_registrant": True},
                  "right_type": "SOLE", "plot_no": "7", "deed_area_sqm": "900"}}), "asset")).json()
    a.asset_id = asset["id"]
    await _ok(await api.post("/api/v1/documents", headers={**h, "Content-Type": "image/png"}, content=PNG,
                             params={"subject_type": "TITLE", "subject_id": asset["title"]["id"],
                                     "document_type": "LAND_TITLE_DEED", "filename": f"{a.username}.png"}), "deed upload")
    return asset["asset_code"]


async def verify(api: httpx.AsyncClient, admin: Account, asset_code: str) -> None:
    h = admin.auth
    claims = (await _ok(await api.get("/api/v1/admin/asset-claims", headers=h, params={"status": "CLAIMED"}),
                        "claims")).json()
    claim = next(c for c in claims if c["asset_code"] == asset_code)
    for _ in range(60):                                   # the deed must be scanned clean before it can be cited
        docs = (await _ok(await api.get("/api/v1/admin/documents", headers=h, params={
            "subject_type": "ASSET_RELATIONSHIP", "subject_id": claim["id"]}), "documents")).json()
        if docs and all(d.get("scan_status") == "CLEAN" for d in docs):
            break
        await asyncio.sleep(1)
    else:
        raise RuntimeError(f"setup: deed of {asset_code} not scanned clean within 60 s")
    cite = [docs[0]["id"]]
    await _ok(await api.post(f"/api/v1/admin/asset-claims/{claim['id']}/decision", headers=h, json={
        "decision": "VERIFY", "evidence_document_ids": cite, "reason": "load-test fixture (WP-0045)"}), "verify claim")
    for domain in ("TITLE_IDENTITY", "LOCATION", "PARCEL_REGISTRY"):
        await _ok(await api.post(f"/api/v1/admin/titles/{claim['title_id']}/verification", headers=h, json={
            "domain": domain, "status": "VERIFIED", "expected_status": "UNVERIFIED", "evidence_document_ids": cite,
            "reason": "load-test fixture (WP-0045)"}), f"verify {domain}")


async def zone_ids(api: httpx.AsyncClient, h: dict) -> tuple[str, str]:
    prov = next(p for p in (await api.get("/api/v1/reference/provinces", headers=h)).json() if p["name_en"] == ZONE[0])
    dist = next(d for d in (await api.get(f"/api/v1/reference/provinces/{prov['id']}/districts", headers=h)).json()
                if d["name_en"] == ZONE[1])
    return prov["id"], dist["id"]


# ---------------------------------------------------------------- load

@dataclass
class Run:
    api: httpx.AsyncClient
    accounts: list[Account]
    provinces: list[str]
    t_measure: float
    t_end: float
    think: tuple[float, float]
    samples: list[Sample] = field(default_factory=list)

    async def call(self, kind: str, method: str, path: str, a: Account, **kw) -> httpx.Response | None:
        t0 = time.perf_counter()
        try:
            r = await self.api.request(method, path, headers=a.auth, **kw)
            status = r.status_code
        except httpx.HTTPError:
            r, status = None, 0
        now = time.perf_counter()
        self.samples.append(Sample(kind, status, (now - t0) * 1000, now, now >= self.t_measure))
        return r

    async def valuation(self, a: Account, rnd: random.Random) -> None:
        async with a.lock:
            if a.valuations >= QUOTA - 1:
                return
            a.valuations += 1
        crit = {k: rnd.choice(levels) for k, levels in a.criteria.items()}
        await self.call(VALUATION, "POST", f"/api/v1/assets/{a.asset_id}/valuations", a,
                        json={"party_id": a.party_id, "criteria": crit})

    async def vu(self, n: int, start_at: float, seed: int) -> None:
        rnd = random.Random(seed * 1000 + n)
        a = self.accounts[n % len(self.accounts)]
        await asyncio.sleep(max(0.0, start_at - time.perf_counter()))
        while time.perf_counter() < self.t_end:
            pick = rnd.random()
            if pick < 0.10:
                await self.call("GET /me", "GET", "/api/v1/me", a)
            elif pick < 0.18:
                await self.call("GET /profile", "GET", "/api/v1/profile", a)
            elif pick < 0.30:
                await self.call("GET /notifications", "GET", "/api/v1/notifications", a)
            elif pick < 0.36:
                await self.call("GET /posts", "GET", "/api/v1/posts", a)                       # WP-0164
            elif pick < 0.42:
                await self.call("GET /market/price-map", "GET", "/api/v1/market/price-map", a)
            elif pick < 0.48:
                await self.call("GET /assets", "GET", "/api/v1/assets", a)
            elif pick < 0.54:
                await self.call("GET /assets/{id}", "GET", f"/api/v1/assets/{a.asset_id}", a)
            elif pick < 0.59:
                await self.call("GET /assets/{id}/valuations", "GET", f"/api/v1/assets/{a.asset_id}/valuations", a)
            elif pick < 0.64:
                await self.call("GET /assets/{id}/valuation-eligibility", "GET",
                                f"/api/v1/assets/{a.asset_id}/valuation-eligibility", a)
            elif pick < 0.72:
                await self.call("GET /reference/provinces", "GET", "/api/v1/reference/provinces", a)
            elif pick < 0.80:
                await self.call("GET /reference/provinces/{id}/districts", "GET",
                                f"/api/v1/reference/provinces/{rnd.choice(self.provinces)}/districts", a)
            elif pick < 0.85:
                await self.call("GET /reference/boundaries?level=provinces", "GET", "/api/v1/reference/boundaries", a,
                                params={"level": "provinces"})
            elif pick < 0.95:
                lat, lon = rnd.uniform(14.0, 22.4), rnd.uniform(100.1, 107.6)        # Laos' bounding box
                await self.call("GET /reference/locate", "GET", "/api/v1/reference/locate", a,
                                params={"lat": f"{lat:.5f}", "lon": f"{lon:.5f}"})
            else:
                await self.valuation(a, rnd)
            await asyncio.sleep(rnd.uniform(*self.think))

    async def keep_tokens_fresh(self, idp: Idp) -> None:
        while time.perf_counter() < self.t_end:
            await asyncio.sleep(30)                          # access tokens live 60 s (WP-0113)
            for a in self.accounts:
                a.tokens = await idp.refresh(a.tokens["refresh_token"])


def environment(api_process_model: str) -> dict:
    mem = None
    try:
        mem = round(int(next(l for l in open("/proc/meminfo") if l.startswith("MemTotal")).split()[1]) / 1048576, 1)
    except (OSError, StopIteration):
        pass
    rev = subprocess.run(["git", "rev-parse", "--short", "HEAD"], capture_output=True, text=True).stdout.strip()
    dirty = subprocess.run(["git", "status", "--porcelain", "--untracked-files=no"], capture_output=True,
                           text=True).stdout.strip()
    if rev and dirty:
        rev += "+uncommitted"            # the measured code is not exactly the named revision
    return {"git_revision": rev or "unknown", "cpus": os.cpu_count(), "memory_gib": mem,
            "python": platform.python_version(), "api_process_model": api_process_model}


async def main(args: argparse.Namespace) -> int:
    password = os.environ.get("PROPTECH_DEV_USER_PASSWORD")
    kc_admin, kc_pw = os.environ.get("KC_BOOTSTRAP_ADMIN_USERNAME"), os.environ.get("KC_BOOTSTRAP_ADMIN_PASSWORD")
    if not (password and kc_admin and kc_pw):
        print("load: PROPTECH_DEV_USER_PASSWORD and KC_BOOTSTRAP_ADMIN_USERNAME/PASSWORD are required", file=sys.stderr)
        return 2
    run_id = args.name or time.strftime("%Y%m%d-%H%M%S")
    tag = secrets.token_hex(2)
    names = [f"perf-{tag}-{i:02d}" for i in range(args.accounts)]
    idp = Idp(args.kc)
    limits = httpx.Limits(max_connections=args.vus + 10, max_keepalive_connections=args.vus + 10)
    async with httpx.AsyncClient(base_url=args.api, timeout=args.timeout, limits=limits) as api:
        print(f"setup: {len(names)} accounts ({tag})", flush=True)
        await idp.create_users(kc_admin, kc_pw, names, password)
        accounts = [Account(n, await idp.sign_in(n, password)) for n in names]
        admin = Account("admin.test", await idp.sign_in("admin.test", password))
        zone = await zone_ids(api, admin.auth)
        record = int(tag, 16) % 9000 + 1000
        for i, a in enumerate(accounts):
            code = await onboard(api, a, zone, f"{record:04d}{i:02d} 17 002 {7000 + i:04d}")
            await verify(api, admin, code)
            elig = (await _ok(await api.get(f"/api/v1/assets/{a.asset_id}/valuation-eligibility", headers=a.auth),
                              "eligibility")).json()
            a.criteria = elig["criteria"]
        probe = accounts[0]
        r = await api.post(f"/api/v1/assets/{probe.asset_id}/valuations", headers=probe.auth, json={
            "party_id": probe.party_id, "criteria": {k: v[0] for k, v in probe.criteria.items()}})
        probe.valuations += 1
        if r.status_code != 201:
            print(f"setup: a valuation cannot be issued in {ZONE[1]} (HTTP {r.status_code} {r.text[:200]}); "
                  "run the web E2E valuation spec on this database first", file=sys.stderr)
            return 3
        provinces = [p["id"] for p in (await api.get("/api/v1/reference/provinces", headers=admin.auth)).json()]

        print(f"load: {args.vus} VUs, warm-up {args.warmup} s, measured {args.duration} s", flush=True)
        t0 = time.perf_counter()
        run = Run(api, accounts, provinces, t0 + args.warmup, t0 + args.warmup + args.duration,
                  (args.think_min, args.think_max))
        refresher = asyncio.create_task(run.keep_tokens_fresh(idp))
        await asyncio.gather(*(run.vu(n, t0 + args.warmup * n / args.vus, args.seed) for n in range(args.vus)))
        refresher.cancel()

    counted = [s for s in run.samples if s.counted]
    report = {
        "run": {"name": run_id, "started_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "vus": args.vus,
                "accounts": len(accounts), "warmup_s": args.warmup, "duration_s": args.duration,
                "think_s": [args.think_min, args.think_max], "seed": args.seed, "target": args.api},
        "environment": environment(args.api_process_model),
        "totals": {"counted": len(counted), "rps": round(len(counted) / args.duration, 1)},
        "verdicts": verdicts(run.samples),
        "per_request": summarize(run.samples),
    }
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    (out / "report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    (out / "report.md").write_text(render_markdown(report), encoding="utf-8")
    print(render_markdown(report))
    return 0


def parse(argv: list[str]) -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--api", default="http://localhost:8000")
    p.add_argument("--kc", default="http://localhost:8080")
    p.add_argument("--vus", type=int, default=100)
    p.add_argument("--accounts", type=int, default=20)
    p.add_argument("--warmup", type=int, default=30)
    p.add_argument("--duration", type=int, default=180)
    p.add_argument("--think-min", type=float, default=1.0)
    p.add_argument("--think-max", type=float, default=3.0)
    p.add_argument("--timeout", type=float, default=30.0)
    p.add_argument("--seed", type=int, default=1)
    p.add_argument("--name", default="")
    p.add_argument("--api-process-model", default="uvicorn, 1 process (dev default)")
    p.add_argument("--out", default="perf/results/latest")
    return p.parse_args(argv)


if __name__ == "__main__":
    sys.exit(asyncio.run(main(parse(sys.argv[1:]))))
