import { expect, test, type Page } from "@playwright/test";
import { traceBrowser } from "./trace";

// WP-0018: admin review of asset claims (FR-AST-03, FR-TTL-06/07) end to end — real Keycloak, BFF, API,
// PostGIS, S3 and ClamAV. Fixtures are created through the BFF from inside the page (same-origin, real
// auth); every reviewer action goes through the UI. Desktop only; run in order.
const PASSWORD = process.env.PROPTECH_DEV_USER_PASSWORD;
test.skip(!PASSWORD, "PROPTECH_DEV_USER_PASSWORD not set: no identity provider for this run");
test.describe.configure({ mode: "serial" });

const RUN = String(Date.now()).slice(-6);
const BARCODE = `LA-REV-${RUN}`;
const PNG_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const assets: Record<string, { id: string; code: string }> = {};

async function signIn(page: Page, username: string, returnTo = "/") {
  await page.goto(`/auth/login?returnTo=${encodeURIComponent(returnTo)}`);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(PASSWORD!);
  await page.locator("#kc-login").click();
  await page.waitForURL(`http://localhost:3000${returnTo}`);
}

/** Consents + profile + an asset with a deed in Champasak / Khong, optionally with a deed image. */
async function registerViaBff(page: Page, opts: { name: string; ltd: string; withImage: boolean }) {
  return page.evaluate(async ({ name, ltd, withImage, barcode, png }) => {
    const json = async (r: Response) => { if (!r.ok) throw new Error(`${r.status} ${await r.text()}`); return r.status === 204 ? null : r.json(); };
    const post = (path: string, body: unknown, method = "POST") =>
      fetch(`/bff/${path}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(json);
    for (const c of await json(await fetch("/bff/consents"))) if (!c.accepted) await post("consents", { document: c.document, version: c.version });
    const me = await post("profile", { name_lo: name }, "PUT");
    const provinces = await json(await fetch("/api/v1/reference/provinces"));
    const champasak = provinces.find((p: { name_en: string }) => p.name_en === "Champasak");
    const districts = await json(await fetch(`/api/v1/reference/provinces/${champasak.id}/districts`));
    const khong = districts.find((d: { name_en: string }) => d.name_en === "Khong");
    const asset = await post("assets", {
      holder_party_id: me.party_id, my_role: "OWNER", asset_type: "LAND",
      location: { province_id: champasak.id, district_id: khong.id, village_missing_reason: "NO_VILLAGE_DATA" },
      title: { ltd_number: ltd, barcode, titleholder: { name_lo: name, is_registrant: true }, right_type: "SOLE",
        plot_no: "77", deed_area_sqm: "450" },
    });
    if (withImage) {
      const bytes = Uint8Array.from(atob(png), (ch) => ch.charCodeAt(0));
      await json(await fetch(`/bff/documents?subject_type=TITLE&subject_id=${asset.title.id}&document_type=LAND_TITLE_DEED&filename=deed-front.png`,
        { method: "POST", headers: { "Content-Type": "image/png" }, body: bytes }));
    }
    return { id: asset.id as string, code: asset.asset_code as string };
  }, { ...opts, barcode: BARCODE, png: PNG_B64 });
}

test("two customers register deeds that share a barcode", async ({ browser }) => {
  for (const [user, name, ltd, image] of [["noy.test", "ນາງ ນ້ອຍ ທົດສອບ", `${RUN} 16 001 0011`, true],
    ["somchai.test", "ທ້າວ ສົມໃຈ ທົດສອບ", `${RUN} 16 001 0012`, false]] as const) {
    const page = await (await browser.newContext()).newPage();
    await signIn(page, user);
    assets[user] = await registerViaBff(page, { name, ltd, withImage: image });
    await page.context().close();
  }
  expect(assets["noy.test"]!.code).toMatch(/^PT-/);
});

test("the reviewer sees the duplicate, verifies a deed section on the deed image, and verifies ownership", async ({ page, context }) => {
  // Runs 42103714853 and 42153813362: every request answered in ~1 s, yet the item was missing for 5 s.
  const traced = traceBrowser(page, { watch: ["claim-PT-", "queue-asset-claims", "deed-review-", "case-", "load-error"] });
  await signIn(page, "admin.test", "/admin/assets");
  // Seen once in CI: the queue rendered empty. Separate an API miss from a rendering miss.
  const queue = await page.evaluate(async () => {
    const r = await fetch("/bff/admin/asset-claims?status=CLAIMED", { cache: "no-store" });
    return { status: r.status, codes: r.ok ? (await r.json() as { asset_code: string; status: string }[]).map((c) => c.asset_code) : await r.text() };
  });
  expect(queue.codes, `claims queue from the API: ${JSON.stringify(queue)}`).toContain(assets["noy.test"]!.code);
  const item = page.getByTestId(`claim-${assets["noy.test"]!.code}`);
  await traced(() => expect(item).toContainText("ນາງ ນ້ອຍ ທົດສອບ — ເຈົ້າຂອງ"));
  await expect(item.getByTestId("claim-duplicate")).toHaveText("⚠ ກົງກັນທຸກຢ່າງ");          // EXACT_MATCH on barcode
  await item.getByRole("button", { name: "ກວດສອບ" }).click();

  // Run 42177518968: after this click the deed review and case file stayed on "Loading…" for 5 s (WP-0043).
  const deed = item.locator('[data-testid^="deed-review-"]');
  await traced(() => expect(deed).toContainText(`${RUN} 16 001 0011`));
  await expect(deed.getByTestId("review-duplicates")).toContainText(assets["somchai.test"]!.code);
  await expect(deed.getByTestId("review-duplicates")).toContainText("ບາໂຄດ");                     // matched on barcode

  // Open the deed image from the case file, then verify the titleholder section on it.
  const image = deed.getByTestId("case-doc-deed-front.png");
  const [tab] = await Promise.all([context.waitForEvent("page"), image.getByRole("button", { name: "ເປີດ" }).click()]);
  await tab.waitForURL(/X-Amz-Expires=60/);
  await tab.close();
  await deed.getByLabel("ພາກຂອງໃບຕາດິນ").selectOption({ label: "ຜູ້ຖືໃບຕາດິນ" });
  await deed.getByLabel("ສະຖານະໃໝ່").selectOption({ label: "ກວດສອບແລ້ວ" });
  await image.getByRole("checkbox").check();
  await deed.getByLabel("ເຫດຜົນ *").fill("Name on the deed image matches the claimant's ID");
  await deed.getByRole("button", { name: "ບັນທຶກ" }).click();
  await expect(page.getByTestId("admin-message")).toHaveText("ບັນທຶກການຕັດສິນແລ້ວ.");
  await expect(deed.getByTestId("rv-TITLEHOLDER")).toContainText("ກວດສອບແລ້ວ");
  await expect(deed.locator('[data-testid^="history-"]')).toContainText("TITLEHOLDER:UNVERIFIED → TITLEHOLDER:VERIFIED");

  // Ownership: a typed reference is not enough; citing the stored deed image is.
  const decision = item.getByTestId(`claim-decision-${assets["noy.test"]!.code}`);
  const verify = decision.getByRole("button", { name: "ຢືນຢັນ" });
  await decision.getByLabel("ເອກະສານອ້າງອີງຫຼັກຖານ *").fill("Saw the original deed at the counter");
  await decision.getByLabel("ເຫດຜົນ *").fill("Titleholder verified on the deed image");
  await expect(verify).toBeDisabled();
  await decision.getByTestId("case-doc-deed-front.png").getByRole("checkbox").check();
  await expect(verify).toBeEnabled();
  await verify.click();
  await expect(page.getByTestId("admin-message")).toHaveText("ບັນທຶກການຕັດສິນແລ້ວ.");
  await expect(page.getByTestId(`claim-${assets["noy.test"]!.code}`)).toHaveCount(0);       // left the queue
});

test("the reviewer rejects the other claim on a written reason", async ({ page }) => {
  await signIn(page, "admin.test", "/admin/assets");
  const item = page.getByTestId(`claim-${assets["somchai.test"]!.code}`);
  await item.getByRole("button", { name: "ກວດສອບ" }).click();
  const decision = item.getByTestId(`claim-decision-${assets["somchai.test"]!.code}`);
  await decision.getByLabel("ເອກະສານອ້າງອີງຫຼັກຖານ *").fill(`Barcode ${BARCODE} belongs to ${assets["noy.test"]!.code}`);
  await decision.getByLabel("ເຫດຜົນ *").fill("Same deed already verified for another owner");
  await decision.getByRole("button", { name: "ປະຕິເສດ" }).click();
  await decision.getByRole("button", { name: "ແມ່ນ, ບັນທຶກ" }).click(); // WP-0116 confirm step
  await expect(page.getByTestId("admin-message")).toHaveText("ບັນທຶກການຕັດສິນແລ້ວ.");
  await expect(item).toHaveCount(0);
});

test("the owner sees the verified claim and a deed locked for review; the rejected claimant loses access", async ({ browser }) => {
  const owner = await (await browser.newContext()).newPage();
  await signIn(owner, "noy.test", `/assets/${assets["noy.test"]!.id}`);
  await expect(owner.getByTestId("relationships")).toContainText("ເຈົ້າຂອງ, ກວດສອບແລ້ວ");
  await expect(owner.getByTestId("vs-TITLEHOLDER")).toContainText("ກວດສອບແລ້ວ");
  await expect(owner.getByRole("button", { name: "ແກ້ໄຂໃບຕາດິນ" })).toHaveCount(0);           // locked once a section is verified

  const rejected = await (await browser.newContext()).newPage();
  await signIn(rejected, "somchai.test", `/assets/${assets["somchai.test"]!.id}`);
  await expect(rejected.getByTestId("asset-not-found")).toBeVisible();
});

test("a non-admin cannot reach the claims queue or its API", async ({ page }) => {
  // Run 47054256769: the page stayed on "Loading…" (no /bff/me answer seen) for 5 s (WP-0134).
  const traced = traceBrowser(page, { watch: ["admin-only"] });
  await signIn(page, "noy.test", "/admin/register");
  await traced(() => expect(page.getByTestId("admin-only")).toBeVisible());
  expect((await page.request.get("/bff/admin/asset-claims")).status()).toBe(403);
});
