import { expect, test, type Page } from "@playwright/test";

// WP-0022: professional review of a valuation the system could not issue — real Keycloak, BFF, API,
// PostGIS, S3 and ClamAV. The land is in Phouvong (Attapeu), where no price evidence is ever recorded,
// so the automated request always ends in review. Maker-checker: valuer.test proposes, analyst.test
// approves; then the roles swap for a decline. admin.test (platform_admin) verifies the claim and deed only
// and has no valuation desk (WP-0028). Desktop only; run in order.
const PASSWORD = process.env.PROPTECH_DEV_USER_PASSWORD;
test.skip(!PASSWORD, "PROPTECH_DEV_USER_PASSWORD not set: no identity provider for this run");
test.describe.configure({ mode: "serial" });

const RUN = String(Date.now()).slice(-6);
const LTD = `${RUN} 17 003 0051`;
const PDF = "%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n";
const PNG_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const ANSWERS = { ROAD_ACCESS: "ຕິດຖະໜົນຫຼັກປູຢາງ", CORNER_PLOT: "ບໍ່ແມ່ນ", LAND_LEVEL: "ລະດັບດຽວກັບຖະໜົນ",
  FLOOD_EXPOSURE: "ບໍ່ເຄີຍຮູ້ວ່າມີນ້ຳຖ້ວມ", PLOT_SHAPE: "ສະໝ່ຳສະເໝີ", UTILITIES: "ມີທັງສອງ" };
let asset = { id: "", code: "" };
let firstCase = "";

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

async function requestValuation(page: Page) {
  await page.goto(`/assets/${asset.id}`);
  const panel = page.getByTestId("valuation-panel");
  for (const [code, label] of Object.entries(ANSWERS)) await panel.locator(`#crit-${code}`).selectOption({ label });
  await panel.getByTestId("request-valuation").click();
  await page.waitForURL("**/valuations/**");
  await expect(page.getByTestId("valuation-review")).toContainText("ຫຼັກຖານລາຄາທີ່ກວດສອບແລ້ວໃນເຂດນີ້ບໍ່ພຽງພໍ");
  return page.url().split("/").at(-1)!;
}

async function openCase(page: Page, user: string) {
  await signIn(page, user, "/valuer");
  await page.getByTestId("queue-valuations").getByRole("link").filter({ hasText: "EV-" }).first().waitFor();
  await page.goto(`/valuer/cases/${firstCase}`);
  return page.getByTestId("review-desk");
}

test("a customer's land with no price evidence goes to professional review", async ({ page }) => {
  await signIn(page, "somchai.test");
  await page.evaluate(async () => {
    const post = (p: string, b: unknown, method = "POST") =>
      fetch(`/bff/${p}`, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
    for (const c of await (await fetch("/bff/consents")).json()) if (!c.accepted) await post("consents", { document: c.document, version: c.version });
    await post("profile", { name_lo: "ທ້າວ ສົມໃຈ ທົດສອບ" }, "PUT");
  });
  const zone = await page.evaluate(async () => {
    const prov = (await (await fetch("/api/v1/reference/provinces")).json()).find((p: { name_en: string }) => p.name_en === "Attapeu");
    const dist = (await (await fetch(`/api/v1/reference/provinces/${prov.id}/districts`)).json())
      .find((d: { name_en: string }) => d.name_en === "Phouvong");
    return { province: prov.id as string, district: dist.id as string };
  });
  const me = await api<{ party_id: string }>(page, "profile", undefined);
  const a = await api<{ id: string; asset_code: string; title: { id: string } }>(page, "assets", {
    holder_party_id: me.party_id, my_role: "OWNER", asset_type: "LAND",
    location: { province_id: zone.province, district_id: zone.district, village_missing_reason: "NO_VILLAGE_DATA" },
    title: { ltd_number: LTD, titleholder: { name_lo: "ທ້າວ ສົມໃຈ ທົດສອບ", is_registrant: true }, right_type: "SOLE", plot_no: "51", deed_area_sqm: "500" } });
  asset = { id: a.id, code: a.asset_code };
  await page.evaluate(async ({ titleId, png }) => {
    const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
    await fetch(`/bff/documents?subject_type=TITLE&subject_id=${titleId}&document_type=LAND_TITLE_DEED&filename=rv-deed.png`,
      { method: "POST", headers: { "Content-Type": "image/png" }, body: bytes });
  }, { titleId: a.title.id, png: PNG_B64 });

  const adm = await (await page.context().browser()!.newContext()).newPage();
  await signIn(adm, "admin.test");
  const claim = (await api<{ id: string; asset_code: string; title_id: string }[]>(adm, "admin/asset-claims?status=CLAIMED", undefined))
    .find((c) => c.asset_code === asset.code)!;
  const deed = (await api<{ id: string; original_filename: string }[]>(adm, `admin/documents?subject_type=ASSET_RELATIONSHIP&subject_id=${claim.id}`, undefined))
    .find((d) => d.original_filename === "rv-deed.png")!;
  await api(adm, `admin/asset-claims/${claim.id}/decision`, { decision: "VERIFY", evidence_document_ids: [deed.id], reason: "deed matches the owner" });
  const seen = (await api<{ verification: Record<string, string> }>(adm, `admin/titles/${claim.title_id}`, undefined)).verification;
  for (const domain of ["TITLE_IDENTITY", "LOCATION", "PARCEL_REGISTRY"])               // expected_status: WP-0121 stale check
    await api(adm, `admin/titles/${claim.title_id}/verification`, { domain, status: "VERIFIED", expected_status: seen[domain] ?? "UNVERIFIED",
      evidence_document_ids: [deed.id], reason: "checked on the deed image" });

  firstCase = await requestValuation(page);
  await expect(page.getByTestId("indicative-value")).toHaveCount(0);

  await adm.goto("/admin/verification");                                                          // a platform admin has no valuation desk
  await expect(adm.locator("#q-mandates")).toBeVisible();
  await expect(adm.getByTestId("queue-valuations")).toHaveCount(0);
  await expect(adm.getByTestId("valuer-link")).toHaveCount(0);
  await adm.goto(`/admin/valuations/${firstCase}`);                                     // the old URL redirects to the desk
  await adm.waitForURL(`**/valuer/cases/${firstCase}`);
  await expect(adm.getByTestId("valuation-not-found")).toBeVisible();                   // the API refuses: no case file
  await expect(adm.getByTestId("review-desk")).toHaveCount(0);
});

test("one reviewer proposes a figure on a cited worksheet and cannot approve it", async ({ page }) => {
  const desk = await openCase(page, "valuer.test");
  // WP-0137: the valuer sees the land and deed being priced, without the customer's asset page.
  const file = desk.getByTestId("case-file");
  await expect(file.getByTestId("case-ltd")).toHaveText(LTD.replaceAll(" ", ""));   // stored as digits
  await expect(file).toContainText("500");
  await expect(file.getByTestId("case-place")).not.toHaveText("ກຳລັງໂຫຼດ…");
  await expect(page.locator(`main a[href^="/assets/"]`)).toHaveCount(0);
  const files = desk.getByTestId("review-docs");
  await files.getByLabel("ໄຟລ໌ (PDF, JPEG ຫຼື PNG, ບໍ່ເກີນ 10 MB)").setInputFiles({ name: `worksheet-${RUN}.pdf`, mimeType: "application/pdf", buffer: Buffer.from(PDF) });
  await files.getByRole("button", { name: "ອັບໂຫຼດ" }).click();
  await expect(files.getByTestId(`doc-worksheet-${RUN}.pdf`).getByTestId("scan-status")).toHaveText("ກວດແລ້ວ — ປອດໄພ");

  const form = desk.getByTestId("proposal-form");
  await expect(form.getByTestId("price-reference")).toContainText("ຕອນຄິດໄລ່");              // WP-0153: what to weigh against
  await form.getByLabel("ລາຄາຕ່ຳຕໍ່ ມ² *").fill("700000");
  await form.getByLabel("ລາຄາຕໍ່ ມ² *", { exact: true }).fill("800000");
  await form.getByLabel("ລາຄາສູງຕໍ່ ມ² *").fill("900000");
  await form.getByLabel("ເຫດຜົນ *").fill("Two comparable sales on the same road, worksheet attached");
  const submit = form.getByRole("button", { name: "ສະເໜີ" });
  await expect(submit).toBeDisabled();                                                  // nothing cited yet
  await form.getByTestId(`case-doc-worksheet-${RUN}.pdf`).getByRole("checkbox").check();
  await submit.click();
  // 500 m² × 800,000 LAK × 1.10 (paved main road); range from 700,000 and 900,000 per m².
  await expect(desk.getByTestId("proposal-preview")).toContainText("440,000,000 LAK");
  await expect(desk.getByTestId("proposal-preview")).toContainText("385,000,000 LAK – 495,000,000 LAK");
  await expect(desk.getByTestId("waiting-other")).toBeVisible();
  await expect(desk.getByTestId("decide-proposal")).toHaveCount(0);
});

test("a second reviewer approves; the customer sees a reviewed figure that still is not a certified appraisal", async ({ browser }) => {
  const checker = await (await browser.newContext()).newPage();
  const desk = await openCase(checker, "analyst.test");
  // WP-0139: on the desk's list the case waits for this officer's decision.
  await checker.goto("/valuer");
  await expect(checker.getByTestId("stage-YOUR_DECISION").locator(`a[href="/valuer/cases/${firstCase}"]`)).toBeVisible();
  await checker.goto(`/valuer/cases/${firstCase}`);
  await desk.getByTestId("decide-proposal").getByLabel("ເຫດຜົນ *").fill("Comparables and worksheet checked");
  // WP-0103: issuing takes a second click; Cancel decides nothing.
  await desk.getByRole("button", { name: "ອະນຸມັດ ແລະ ອອກຜົນ" }).click();
  const confirm = desk.getByTestId("issue-confirm");
  await expect(confirm).toContainText("ການອອກຜົນຈະສົ່ງຜົນໃຫ້ລູກຄ້າເຫັນທັນທີ.");
  await expect(confirm.getByRole("button", { name: "ແມ່ນ, ອອກຜົນ" })).toBeFocused();
  await confirm.getByRole("button", { name: "ຍົກເລີກ" }).click();
  await expect(confirm).toHaveCount(0);
  await expect(desk.getByTestId("proposal-decision")).toHaveCount(0);
  await desk.getByRole("button", { name: "ອະນຸມັດ ແລະ ອອກຜົນ" }).click();
  await desk.getByRole("button", { name: "ແມ່ນ, ອອກຜົນ" }).click();
  await expect(desk.getByTestId("proposal-decision")).toContainText("ອະນຸມັດແລ້ວ");
  await expect(desk.getByTestId("case-closed")).toBeVisible();

  const owner = await (await browser.newContext()).newPage();
  await signIn(owner, "somchai.test", `/assets/${asset.id}`);
  const history = owner.getByTestId("valuation-history");
  await expect(history.locator("li").first()).toContainText("440,000,000 LAK");
  await expect(history.locator("li").first()).toContainText("ກວດໂດຍຜູ້ຊ່ຽວຊານ");
  await expect(history.locator("li").nth(1)).toContainText("ຖືກແທນທີ່ແລ້ວ");
  await history.locator("li").first().getByRole("link").click();
  await owner.waitForURL("**/valuations/**");
  await expect(owner.getByTestId("valuation-type")).toHaveText("ກວດໂດຍຜູ້ຊ່ຽວຊານ");
  await expect(owner.getByTestId("indicative-value")).toHaveText("440,000,000 LAK");
  await expect(owner.getByTestId("valuation-limitations")).toContainText("ຍັງບໍ່ແມ່ນການປະເມີນທີ່ໄດ້ຮັບການຢັ້ງຢືນ");
  await expect(owner.getByTestId("disclaimer")).toContainText("not an official government valuation");
  await expect(owner.getByTestId("reproducible")).toContainText("✓");

  // WP-0162: the owner records a loan on the property; the lender learns that one exists, not who lent.
  const valuationPage = owner.url();
  await owner.goto(`/assets/${asset.id}`);
  const loans = owner.getByTestId("pledge-panel");
  await loans.getByTestId("pledge-add").click();
  await loans.getByLabel("ຜູ້ໃຫ້ກູ້").fill("Test Bank");
  await loans.getByLabel("ວັນທີເລີ່ມ").fill("2026-01-05");
  await loans.getByTestId("pledge-save").click();
  await expect(loans.getByTestId("pledge-list")).toContainText("Test Bank");
  await owner.goto("/assets");
  await expect(owner.getByTestId("asset-list")).toContainText("ຄ້ຳປະກັນເງິນກູ້");
  await owner.goto(valuationPage);

  // WP-0130 (fix F): a read-only link for a lender, opened signed out, counted, then revoked.
  const panel = owner.getByTestId("share-panel");
  await panel.getByLabel(/ສົ່ງໃຫ້ໃຜ/).fill("Bank E2E");
  await panel.getByTestId("share-create").click();
  const link = await panel.getByTestId("share-url").inputValue();
  expect(link).toMatch(/\/shared#[A-Za-z0-9_-]{43}$/);
  const lender = await (await browser.newContext()).newPage();                 // no session
  await lender.goto(link);
  await expect(lender.getByTestId("shared-value")).toHaveText("440,000,000 LAK");
  await expect(lender.getByTestId("shared-disclaimer")).toContainText("not an official government valuation");
  await expect(lender.getByTestId("shared-loan")).toContainText("ຄ້ຳປະກັນເງິນກູ້ຢູ່ແລ້ວ");
  await expect(lender.locator("main")).not.toContainText("Test Bank");
  await expect(lender.locator("main")).not.toContainText(asset.code);
  await expect(lender.locator("main")).not.toContainText("somchai");
  await owner.reload();
  await expect(panel.getByTestId("share-views")).toHaveText("1");
  await panel.getByTestId("share-revoke").click();
  await expect(panel.getByTestId("share-revoke")).toHaveCount(0);
  await expect(lender).toHaveURL(/\/shared$/);                                 // the token left the address bar
  await lender.goto(link);
  await expect(lender.getByTestId("shared-not-found")).toBeVisible();
});

test("roles swap for a decline: the customer is told why and gets no figure", async ({ browser }) => {
  const owner = await (await browser.newContext()).newPage();
  await signIn(owner, "somchai.test");
  firstCase = await requestValuation(owner);

  const maker = await (await browser.newContext()).newPage();
  const desk = await openCase(maker, "analyst.test");
  const form = desk.getByTestId("proposal-form");
  await form.getByLabel("ຂໍ້ສະເໜີ").getByLabel("ປະຕິເສດ").check();
  await form.getByLabel("ເຫດຜົນທີ່ປະຕິເສດ").selectOption("SITE_INSPECTION_NEEDED");
  await form.getByLabel("ເຫດຜົນ *").fill("No comparables at all; a site visit is needed");
  await form.getByRole("button", { name: "ສະເໜີ" }).click();
  await expect(desk.getByTestId("waiting-other")).toBeVisible();

  const checker = await (await browser.newContext()).newPage();
  const desk2 = await openCase(checker, "valuer.test");
  await desk2.getByTestId("decide-proposal").getByLabel("ເຫດຜົນ *").fill("Agreed, inspection first");
  await desk2.getByRole("button", { name: "ອະນຸມັດ ແລະ ອອກຜົນ" }).click();
  await desk2.getByRole("button", { name: "ແມ່ນ, ອອກຜົນ" }).click();
  await desk2.getByTestId("open-result").click();
  await expect(checker.getByTestId("valuation-review")).toContainText("ຜູ້ກວດປະຕິເສດ");

  await owner.goto(`/assets/${asset.id}`);
  await owner.getByTestId("valuation-history").locator("li").first().getByRole("link").click();
  await expect(owner.getByTestId("valuation-review")).toContainText("ຕ້ອງລົງກວດສະຖານທີ່ກ່ອນຈຶ່ງຈະໃຫ້ມູນຄ່າໄດ້");
  await expect(owner.getByTestId("indicative-value")).toHaveCount(0);
  await expect(owner.getByTestId("disclaimer")).toBeVisible();
});
