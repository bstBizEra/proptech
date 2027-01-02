"""Use the production stack as a browser would (WP-0158). Run by production_smoke.sh; standard library only."""
from __future__ import annotations

import base64, hashlib, hmac, html.parser, http.cookiejar, json, os, ssl, struct, sys, time, urllib.error, urllib.parse, urllib.request

APP, AUTH, FILES = (f"https://{os.environ[k]}" for k in ("APP_HOST", "AUTH_HOST", "FILES_HOST"))
TLS = ssl.create_default_context(cafile=os.environ["CHECK_CACERT"])
PASSWORD = os.environ["STAFF_PASSWORD"]


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a):  # type: ignore[no-untyped-def]
        return None


class Forms(html.parser.HTMLParser):
    def __init__(self, page: str) -> None:
        super().__init__()
        self.action, self.fields = "", {}
        self.feed(page)

    def handle_starttag(self, tag, attrs):  # type: ignore[no-untyped-def]
        a = dict(attrs)
        if tag == "form" and not self.action:
            self.action = a.get("action") or ""
        if tag == "input" and a.get("name") and a.get("type") != "submit":
            self.fields[a["name"]] = a.get("value") or ""


class Browser:
    def __init__(self) -> None:
        self.opener = urllib.request.build_opener(
            urllib.request.ProxyHandler({}), urllib.request.HTTPSHandler(context=TLS),
            urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def open(self, url: str, data: bytes | None = None, headers: dict | None = None, method: str | None = None) -> tuple[int, str, bytes]:
        try:
            with self.opener.open(urllib.request.Request(url, data, headers or {}, method=method), timeout=60) as r:
                return r.status, r.url, r.read()
        except urllib.error.HTTPError as e:
            return e.code, e.url, e.read()

    def submit(self, page: bytes, **values: str) -> tuple[int, str, bytes]:
        form = Forms(page.decode())
        assert form.action, "no form on the page: " + page.decode()[:2000]
        return self.open(form.action, urllib.parse.urlencode({**form.fields, **values}).encode())

    def bff(self, path: str, body: object = None, raw: bytes | None = None, method: str | None = None) -> tuple[int, object]:
        data = raw if raw is not None else None if body is None else json.dumps(body).encode()
        kind = "application/octet-stream" if raw is not None else "application/json"
        status, _, out = self.open(f"{APP}/bff/{path}", data, {"Content-Type": kind, "Origin": APP}, method)
        return status, json.loads(out) if out else None

    def sign_in(self, query: str = "returnTo=/assets") -> tuple[int, str, bytes]:
        _, url, page = self.open(f"{APP}/auth/login?{query}")
        assert url.startswith(AUTH), url
        return self.submit(page, username="staff@bprop.internal", password=PASSWORD)


def code(secret: str) -> str:
    """The six digits an authenticator app would show (RFC 6238)."""
    mac = hmac.new(secret.encode(), struct.pack(">Q", int(time.time()) // 30), hashlib.sha1).digest()
    at = mac[-1] & 15
    return f"{(struct.unpack('>I', mac[at:at + 4])[0] & 0x7FFFFFFF) % 1_000_000:06d}"


def plain(url: str) -> tuple[int, dict]:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect, urllib.request.HTTPSHandler(context=TLS))
    try:
        r = opener.open(url, timeout=30)
    except urllib.error.HTTPError as e:
        r = e
    return r.status, {k.lower(): v for k, v in r.headers.items()}


def expect(what: str, got: object, want: object) -> None:
    print(("ok    " if got == want else "FAIL  ") + what + ("" if got == want else f": got {got!r}, want {want!r}"))
    if got != want:
        sys.exit(1)


status, headers = plain(APP.replace("https:", "http:") + "/")
expect("plain http goes to https", (status, headers.get("location")), (308, APP + "/"))
for name, url in (("the web app", APP + "/"), ("the API", APP + "/ready"), ("sign-in", AUTH + "/realms/proptech/.well-known/openid-configuration")):
    status, headers = plain(url)
    expect(f"{name} answers over https", status, 200)
    expect(f"{name} tells browsers to stay on https", headers.get("strict-transport-security", "")[:16], "max-age=31536000")
for path in ("/admin/", "/realms/master/", "/admin/realms/proptech/users", "/metrics"):
    expect(f"sign-in server {path} is not on the internet", plain(AUTH + path)[0], 404)
expect("the file store is closed without a signed link", plain(f"{FILES}/{os.environ['S3_BUCKET']}/")[0], 404)

b = Browser()
status, url, _ = b.sign_in()
expect("staff sign in with a password", (status, url.startswith(APP)), (200, True))
me = b.bff("me")[1]
expect("without a code their staff roles are held back", (me["second_step_needed"], me["roles"]), (True, [r for r in me["roles"] if r not in ("platform_admin", "valuation_officer")]))
expect("the staff desk is closed to them", b.bff("admin/inbox")[0], 403)

_, url, page = b.open(f"{APP}/auth/login?action=second-step&returnTo=/admin")
secret = Forms(page.decode()).fields["totpSecret"]
status, url, _ = b.submit(page, totp=code(secret), userLabel="phone")
expect("they set up an authenticator app", (status, url.startswith(APP)), (200, True))
time.sleep(31 - time.time() % 30)  # a code works once
b = Browser()
_, _, page = b.sign_in("returnTo=/admin")
status, url, _ = b.submit(page, otp=code(secret))
expect("they sign in with password and code", (status, url.startswith(APP)), (200, True))
me = b.bff("me")[1]
expect("the staff role is back", (me["second_step_needed"], "platform_admin" in me["roles"]), (False, True))
expect("the staff desk opens", b.bff("admin/inbox")[0], 200)

for c in b.bff("consents")[1]:
    if not c["accepted"]:
        b.bff("consents", {"document": c["document"], "version": c["version"]})
status, profile = b.bff("profile", {"name_lo": "ທົດສອບ"}, method="PUT")
expect("a profile can be saved", status in (200, 201), True)
province = b.bff("reference/provinces")[1]
province = (province["items"] if isinstance(province, dict) else province)[0]
district = b.bff(f"reference/provinces/{province['id']}/districts")[1]
district = (district["items"] if isinstance(district, dict) else district)[0]
status, asset = b.bff("assets", {"holder_party_id": profile["party_id"], "my_role": "OWNER", "asset_type": "LAND",
                                 "location": {"province_id": province["id"], "district_id": district["id"], "village_missing_reason": "NO_VILLAGE_DATA"}})
expect("an asset can be added" + ("" if status == 201 else f" {asset}"), status, 201)
photo = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")
query = f"documents?subject_type=ASSET&subject_id={asset['id']}&document_type=SITE_PHOTO&filename=photo.png"
status, doc = b.bff(query, raw=photo)
expect("a photo is scanned and stored" + ("" if status == 201 else f" {doc}"), (status, doc.get("scan_status", "CLEAN")), (201, "CLEAN"))
status, link = b.bff(f"documents/{doc['id']}/url", {})
expect("it has a short-lived link on the files name", link["url"].startswith(FILES), True)
expect("the link gives the same photo back", Browser().open(link["url"])[2] == photo, True)
expect("the link without its signature does not", Browser().open(link["url"].split("?")[0])[0], 404)
eicar = b"X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR" + b"-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"
status, refused = b.bff(query.replace("SITE_PHOTO", "OTHER"), raw=eicar)
expect("the standard virus test file is refused", 400 <= status < 500, True)
