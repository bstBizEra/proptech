import { expect, test, type Page } from "@playwright/test";

// WP-0021 (VS-2): indicative valuation of a verified asset, end to end — real Keycloak, BFF, API,
// PostGIS, S3 and ClamAV. Market evidence lives in Sanamxay (Attapeu), which no other spec uses; the
// three firms keep fixed names and prices, so the zone price is the same on every run (one firm = one
// vote, its latest price). Desktop only; run in order.
const PASSWORD = process.env.PROPTECH_DEV_USER_PASSWORD;
test.skip(!PASSWORD, "PROPTECH_DEV_USER_PASSWORD not set: no identity provider for this run");
test.describe.configure({ mode: "serial" });

const RUN = String(Date.now()).slice(-6);
const LTD = `${RUN} 17 002 0042`;
const PDF = "%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n";
const PNG_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAAABJRU5ErkJggg==";
const FIRMS = [["E2E Valuers A", "1000000"], ["E2E Valuers B", "1100000"], ["E2E Valuers C", "1200000"]] as const;
const ANSWERS = { ROAD_ACCESS: "ຕິດຖະໜົນຫຼັກປູຢາງ", CORNER_PLOT: "ບໍ່ແມ່ນ", LAND_LEVEL: "ລະດັບດຽວກັບຖະໜົນ",
  FLOOD_EXPOSURE: "ບໍ່ເຄີຍຮູ້ວ່າມີນ້ຳຖ້ວມ", PLOT_SHAPE: "ສະໝ່ຳສະເໝີ", UTILITIES: "ມີທັງສອງ" };
let asset = { id: "", code: "" };
let zone = { province: "", district: "" };
let first = "";

async function signIn(page: Page, username: string, returnTo = "/") {
  await page.goto(`/auth/login?returnTo=${encodeURIComponent(returnTo)}`);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(PASSWORD!);
  await page.locator("#kc-login").click();
  await page.waitForURL(`http://localhost:3000${returnTo}`);
}

async function api<T>(page: Page, path: string, body?: unknown, method = "POST"): Promise<T> {
  return page.evaluate(async ({ path, body, method }) => {
    const r = await fetch(`/bff/${path}`, body === undefined ? undefined : {
      method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
    return r.status === 204 ? null : r.json();
  }, { path, body, method }) as Promise<T>;
}

async function uploadVia(page: Page, query: string, data: Buffer, type: string) {
  return page.evaluate(async ({ query, bytes, type }) => {
    const r = await fetch(`/bff/documents?${query}`, { method: "POST", headers: { "Content-Type": type }, body: new Uint8Array(bytes) });
    if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
    return (await r.json()) as { id: string };
  }, { query, bytes: [...data], type });
}

test("an owner registers land; the valuation panel needs no review (WP-0125)", async ({ page }) => {
  await signIn(page, "noy.test");
  await page.evaluate(async () => {
    const post = (p: string, b: unknown, method = "POST") =>
      fetch(`/bff/${p}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
    for (const c of await (await fetch("/bff/consents")).json()) if (!c.accepted) await post("consents", { document: c.document, version: c.version });
    await post("profile", { name_lo: "ນາງ ນ້ອຍ ທົດສອບ" }, "PUT");
  });
  zone = await page.evaluate(async () => {
    const prov = (await (await fetch("/api/v1/reference/provinces")).json()).find((p: { name_en: string }) => p.name_en === "Attapeu");
    const dist = (await (await fetch(`/api/v1/reference/provinces/${prov.id}/districts`)).json())
      .find((d: { name_en: string }) => d.name_en === "Sanamxay");
    return { province: prov.id as string, district: dist.id as string };
  });
  const me = await api<{ party_id: string }>(page, "profile", undefined);
  const a = await api<{ id: string; asset_code: string; title: { id: string } }>(page, "assets", {
    holder_party_id: me.party_id, my_role: "OWNER", asset_type: "LAND",
    location: { province_id: zone.province, district_id: zone.district, village_missing_reason: "NO_VILLAGE_DATA" },
    title: { ltd_number: LTD, titleholder: { name_lo: "ນາງ ນ້ອຍ ທົດສອບ", is_registrant: true }, right_type: "SOLE", plot_no: "42", deed_area_sqm: "900" } });
  asset = { id: a.id, code: a.asset_code };
  await uploadVia(page, `subject_type=TITLE&subject_id=${a.title.id}&document_type=LAND_TITLE_DEED&filename=val-deed.png`, Buffer.from(PNG_B64, "base64"), "image/png");

  await page.goto(`/assets/${asset.id}`);
  const panel = page.getByTestId("valuation-panel");
  await expect(panel.getByTestId("valuation-disclaimer")).toContainText("ການປະເມີນມູນຄ່າຊັບສິນແບບຊີ້ບອກ");
  await expect(panel.getByTestId("request-valuation")).toBeVisible();
  await expect(panel.locator("[data-testid^=missing-]")).toHaveCount(0);
});

test("a reviewer verifies the claim and the deed's identity, location and area", async ({ page }) => {
  await signIn(page, "admin.test");
  const claim = (await api<{ id: string; asset_code: string; title_id: string }[]>(page, "admin/asset-claims?status=CLAIMED", undefined))
    .find((c) => c.asset_code === asset.code)!;
  const docs = await api<{ id: string; original_filename: string }[]>(page,
    `admin/documents?subject_type=ASSET_RELATIONSHIP&subject_id=${claim.id}`, undefined);
  const deed = docs.find((d) => d.original_filename === "val-deed.png")!;
  await api(page, `admin/asset-claims/${claim.id}/decision`, { decision: "VERIFY", evidence_document_ids: [deed.id], reason: "deed matches the owner" });
  const seen = (await api<{ verification: Record<string, string> }>(page, `admin/titles/${claim.title_id}`, undefined)).verification;
  for (const domain of ["TITLE_IDENTITY", "LOCATION", "PARCEL_REGISTRY"])               // expected_status: WP-0121 stale check
    await api(page, `admin/titles/${claim.title_id}/verification`, { domain, status: "VERIFIED", expected_status: seen[domain] ?? "UNVERIFIED",
      evidence_document_ids: [deed.id], reason: "checked on the deed image" });
});

test("one analyst records market prices; a second analyst verifies them on the evidence", async ({ browser }) => {
  const maker = await (await browser.newContext()).newPage();
  await signIn(maker, "valuer.test", "/valuer/market");
  await maker.getByLabel("ແຂວງ").selectOption(zone.province);
  await maker.getByLabel("ເມືອງ").selectOption(zone.district);
  const form = maker.getByTestId("record-price");
  await form.getByLabel("ລາຄາຕໍ່ ມ² *").fill(FIRMS[0][1]);
  await form.getByLabel("ວັນທີຂອງລາຄາ *").fill("01/06/2026");
  await form.getByLabel("ຈາກ (ບໍລິສັດ, ບຸກຄົນ ຫຼື ບັນຊີ) *").fill(FIRMS[0][0]);
  await form.getByLabel("ເລກທີບົດລາຍງານ, ເລກທີສັນຍາ ຫຼື URL ຂອງໂພສ *").fill(`VR-${RUN}-A`);
  await form.getByRole("button", { name: "ບັນທຶກລາຄາ" }).click();
  await expect(maker.getByTestId("market-message")).toHaveText("ບັນທຶກແລ້ວ");
  const mine = maker.getByTestId(`price-${FIRMS[0][0]}`).first();
  await expect(mine.getByTestId("maker-note")).toBeVisible();                            // the maker cannot decide it
  await expect(mine.getByRole("button", { name: "ກວດສອບ" })).toHaveCount(0);
  const docs = mine.getByTestId(`price-docs-${FIRMS[0][0]}`);
  await docs.getByLabel("ໄຟລ໌ (PDF, JPEG ຫຼື PNG, ບໍ່ເກີນ 10 MB)").setInputFiles({ name: `report-${RUN}-a.pdf`, mimeType: "application/pdf", buffer: Buffer.from(PDF) });
  await docs.getByRole("button", { name: "ອັບໂຫຼດ" }).click();
  await expect(docs.getByTestId(`doc-report-${RUN}-a.pdf`).getByTestId("scan-status")).toHaveText("ກວດແລ້ວ — ປອດໄພ");
  const ids: Record<string, string> = {};
  for (const [firm, unit] of FIRMS.slice(1)) {
    const o = await api<{ id: string }>(maker, "admin/price-observations", { district_id: zone.district, source_class: "APPRAISER_FIRM",
      price_basis: "APPRAISED", unit_price: unit, currency: "LAK", observed_on: "2026-06-01", contributor: firm, source_reference: `VR-${RUN}-${firm.at(-1)}` });
    ids[firm] = o.id;
    await uploadVia(maker, `subject_type=PRICE_OBSERVATION&subject_id=${o.id}&document_type=MARKET_EVIDENCE&filename=report-${RUN}-${firm.at(-1)}.pdf`, Buffer.from(PDF), "application/pdf");
  }

  const checker = await (await browser.newContext()).newPage();
  await signIn(checker, "analyst.test", "/valuer/market");
  // WP-0153: before any area is chosen, the checker already sees that prices wait for a decision.
  await expect(checker.getByTestId("all-areas")).toContainText("ລໍຖ້າການຕັດສິນ");
  await expect(checker.getByTestId(`price-${FIRMS[0][0]}`).filter({ hasText: `VR-${RUN}-A` })).toBeVisible();
  await checker.getByLabel("ແຂວງ").selectOption(zone.province);
  await checker.getByLabel("ເມືອງ").selectOption(zone.district);
  const item = checker.getByTestId(`price-${FIRMS[0][0]}`).filter({ hasText: `VR-${RUN}-A` });
  await item.getByRole("button", { name: "ກວດສອບ" }).click();
  const decide = item.getByTestId(`decide-${FIRMS[0][0]}`);
  await decide.getByLabel("ເຫດຜົນ *").fill("Report seen, figures match");
  await expect(decide.getByRole("button", { name: "ຢືນຢັນ" })).toBeDisabled();           // nothing cited yet
  await decide.getByTestId(`case-doc-report-${RUN}-a.pdf`).getByRole("checkbox").check();
  await decide.getByRole("button", { name: "ຢືນຢັນ" }).click();
  await expect(checker.getByTestId("market-message")).toHaveText("ບັນທຶກການຕັດສິນແລ້ວ.");
  await expect(item.getByTestId("price-status")).toHaveText("ກວດສອບແລ້ວ");
  for (const firm of [FIRMS[1][0], FIRMS[2][0]]) {
    const doc = (await api<{ id: string }[]>(checker, `admin/documents?subject_type=PRICE_OBSERVATION&subject_id=${ids[firm]}`, undefined))[0]!;
    await api(checker, `admin/price-observations/${ids[firm]}/decision`, { decision: "VERIFY", reason: "report seen", evidence_document_ids: [doc.id] });
  }
  await checker.reload();
  await checker.getByLabel("ແຂວງ").selectOption(zone.province);
  await checker.getByLabel("ເມືອງ").selectOption(zone.district);
  await expect(checker.getByTestId("zone-now")).toContainText("1,100,000 LAK");
  await expect(checker.getByTestId("zone-now")).toContainText("1,000,000 LAK – 1,200,000 LAK");
});

test("an analyst records a price from a social-media post: link checked, price per m² worked out (WP-0138)", async ({ page }) => {
  await signIn(page, "valuer.test", "/valuer/market");
  await page.getByLabel("ແຂວງ").selectOption(zone.province);
  await page.getByLabel("ເມືອງ").selectOption(zone.district);
  const form = page.getByTestId("record-price");
  await form.locator("#mk-source").selectOption("SOCIAL_LISTING");
  await expect(form.locator("#mk-basis")).toHaveValue("ASKING");                       // a post is an asking price
  await form.locator("#mk-total").fill("300000000");
  await form.locator("#mk-area").fill("500");
  await expect(form.locator("#mk-price")).toHaveValue("600000");                       // 300,000,000 ÷ 500 m²
  await form.getByLabel("ວັນທີຂອງລາຄາ *").fill("01/06/2026");
  const who = `FB group ${RUN}`;
  await form.getByLabel("ຈາກ (ບໍລິສັດ, ບຸກຄົນ ຫຼື ບັນຊີ) *").fill(who);
  await form.locator("#mk-ref").fill("post in the land group");
  await expect(form.getByTestId("post-link-error")).toBeVisible();
  await expect(form.getByRole("button", { name: "ບັນທຶກລາຄາ" })).toBeDisabled();
  const url = `https://www.facebook.com/groups/laoland/posts/${RUN}`;
  await form.locator("#mk-ref").fill(url);
  await form.getByRole("button", { name: "ບັນທຶກລາຄາ" }).click();
  await expect(page.getByTestId("market-message")).toContainText("ຮູບໜ້າຈໍ");          // asks for the screenshot next
  const card = page.getByTestId(`price-${who}`);
  await expect(card).toContainText("600,000 LAK");
  await expect(card.getByTestId("price-source-link")).toHaveAttribute("href", url);
  await expect(card.getByTestId(`price-docs-${who}`)).toBeVisible();
});

test("the owner answers six questions and gets an indicative value with its range, limits and proof", async ({ page }) => {
  await signIn(page, "noy.test", `/assets/${asset.id}`);
  const panel = page.getByTestId("valuation-panel");
  const go = panel.getByTestId("request-valuation");
  await expect(go).toBeDisabled();
  for (const [code, label] of Object.entries(ANSWERS)) await panel.locator(`#crit-${code}`).selectOption({ label });
  await go.click();
  await page.waitForURL("**/valuations/**");
  first = page.url().split("/").at(-1)!;
  await expect(page.getByTestId("disclaimer")).toContainText("ບໍ່ແມ່ນການປະເມີນລາຄາທາງການ");
  await expect(page.getByTestId("disclaimer")).toContainText("not an official government valuation");
  // 900 m² × 1,100,000 LAK × 1.10 (paved main road); range from the zone's P25 / P75.
  await expect(page.getByTestId("indicative-value")).toHaveText("1,089,000,000 LAK");
  await expect(page.getByTestId("value-range")).toHaveText("990,000,000 LAK – 1,188,000,000 LAK");
  await expect(page.getByTestId("confidence")).toHaveText("ປານກາງ");
  await expect(page.getByTestId("zone")).toContainText("3 ຂໍ້ມູນລາຄາ");
  await expect(page.getByTestId("valuation-adjustments")).toContainText("ທາງເຂົ້າ-ອອກ: ຕິດຖະໜົນຫຼັກປູຢາງ +10%");
  await expect(page.getByTestId("valuation-limitations")).toContainText("ບໍ່ມີຈຸດໃນແຜນທີ່");
  await expect(page.getByTestId("valuation-limitations")).toContainText("ບໍ່ໄດ້ບັນທຶກບ້ານ: ໃຊ້ລາຄາທົ່ວເມືອງ.");
  await expect(page.getByTestId("reproducible")).toContainText("✓");
  await expect(page.getByTestId("valuation-versions")).toContainText("R1-DETERMINISTIC-1.0");
});

test("a new valuation supersedes the first; one that needs a professional publishes no figure", async ({ page }) => {
  await signIn(page, "noy.test", `/assets/${asset.id}`);
  const panel = page.getByTestId("valuation-panel");
  const poor = { ...ANSWERS, ROAD_ACCESS: "ບໍ່ມີທາງເຂົ້າ-ອອກຕາມກົດໝາຍ", LAND_LEVEL: "ຕ່ຳກວ່າຖະໜົນເກີນ 1 ແມັດ",
    FLOOD_EXPOSURE: "ຖ້ວມເລື້ອຍໆ", PLOT_SHAPE: "ບໍ່ສະໝ່ຳສະເໝີ", UTILITIES: "ບໍ່ມີທັງສອງ" };
  for (const [code, label] of Object.entries(poor)) await panel.locator(`#crit-${code}`).selectOption({ label });
  await panel.getByTestId("request-valuation").click();
  await page.waitForURL("**/valuations/**");
  await expect(page.getByTestId("valuation-review")).toContainText("ສະພາບສະຖານທີ່ເຮັດໃຫ້ມູນຄ່າປ່ຽນແປງຫຼາຍເກີນໄປ");
  await expect(page.getByTestId("indicative-value")).toHaveCount(0);
  await expect(page.getByTestId("disclaimer")).toBeVisible();

  await page.goto(`/assets/${asset.id}`);
  const history = page.getByTestId("valuation-history");
  await expect(history.locator("li")).toHaveCount(2);
  await expect(history.locator("li").nth(1)).toContainText("1,089,000,000 LAK");
  await expect(history.locator("li").nth(1)).toContainText("ຖືກແທນທີ່ແລ້ວ");
  await page.goto(`/valuations/${first}`);
  await expect(page.getByTestId("indicative-value")).toHaveText("1,089,000,000 LAK");     // never overwritten
});

test("a stranger cannot open the valuation; reviewers see the case that needs a professional", async ({ browser }) => {
  const som = await (await browser.newContext()).newPage();
  await signIn(som, "somchai.test", `/valuations/${first}`);
  await expect(som.getByTestId("valuation-not-found")).toBeVisible();
  const adm = await (await browser.newContext()).newPage();
  await signIn(adm, "valuer.test", "/valuer");
  await expect(adm.getByTestId("queue-valuations")).toContainText("ນາງ ນ້ອຍ ທົດສອບ");
  await expect(adm.getByTestId("queue-valuations")).toContainText("ສະພາບສະຖານທີ່ເຮັດໃຫ້ມູນຄ່າປ່ຽນແປງຫຼາຍເກີນໄປ");
  await expect(adm.getByTestId("valuer-link")).toBeVisible();                             // the header leads each role to its own desk
  await expect(adm.getByTestId("admin-link")).toHaveCount(0);
  await adm.goto("/admin");                                                                // a valuer has no administration desk
  await adm.waitForURL("**/valuer");
  await adm.goto("/admin/market");                                                         // old links still land on the desk
  await adm.waitForURL("**/valuer/market");
  const platform = await (await browser.newContext()).newPage();
  await signIn(platform, "admin.test", "/valuer/market");
  await expect(platform.getByTestId("admin-only")).toHaveText("ໜ້ານີ້ສຳລັບເຈົ້າໜ້າທີ່ປະເມີນມູນຄ່າເທົ່ານັ້ນ.");
  await platform.goto("/valuer");
  await expect(platform.getByTestId("valuer-only")).toBeVisible();
  await expect(platform.getByTestId("valuer-link")).toHaveCount(0);
});
