import { expect, test, type Page } from "@playwright/test";

// WP-0160: a customer adds a price with a document, staff add two more and a second valuer checks all three; only then does
// the district get a colour and a price on the map, and a land post under that price is suggested.
const PASSWORD = process.env.PROPTECH_DEV_USER_PASSWORD;
test.skip(!PASSWORD, "PROPTECH_DEV_USER_PASSWORD not set: no identity provider for this run");
test.setTimeout(90_000);

const RUN = String(Date.now() % 1_000_000);
const PDF = "%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n";
const NOTE = `ຂາຍເອງ ປີກາຍ ${RUN}`;

async function signIn(page: Page, username: string, returnTo: string) {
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

test("prices people add count on the land price map only after a valuer checked them", async ({ browser }) => {
  const as = async (user: string, returnTo: string) => {
    const page = await (await browser.newContext({ baseURL: "http://localhost:3000" })).newPage();
    await signIn(page, user, returnTo);
    return page;
  };
  const customer = await as("noy.test", "/profile");
  for (const doc of ["TERMS", "PRIVACY"]) {
    const box = customer.getByTestId(`consent-${doc}`);
    await expect(box).toBeVisible();
    if (!(await box.isChecked())) await box.check();
    await expect(box).toBeChecked();
  }

  // The customer adds a price and proves it.
  await customer.goto("/prices");
  const form = customer.getByTestId("price-form");
  await form.getByLabel("ແຂວງ *").selectOption({ label: "ສະຫວັນນະເຂດ" });
  await form.getByLabel("ເມືອງ *").selectOption({ label: "ອາດສະພອນ" });
  const province_id = await form.getByLabel("ແຂວງ *").inputValue();
  const district = await form.getByLabel("ເມືອງ *").inputValue();
  await form.getByLabel("ລາຄາຕໍ່ ມ² *").fill("1,200,000");
  await form.getByLabel("ວັນທີຂອງລາຄາ *").fill("01/06/2026");
  await form.getByLabel("ທ່ານຮູ້ລາຄານີ້ໄດ້ແນວໃດ? *").fill(NOTE);
  await form.getByRole("button", { name: "ສົ່ງລາຄາ" }).click();
  await expect(customer.getByTestId("price-message")).toContainText("ສົ່ງແລ້ວ");
  const mine = customer.getByTestId("my-price").filter({ hasText: NOTE });
  await expect(mine.getByTestId("my-price-status")).toHaveText("ຍັງບໍ່ກວດສອບ");
  await mine.getByLabel("ໄຟລ໌ (PDF, JPEG ຫຼື PNG, ບໍ່ເກີນ 10 MB)").setInputFiles({ name: `sale-${RUN}.pdf`, mimeType: "application/pdf", buffer: Buffer.from(PDF) });
  await mine.getByRole("button", { name: "ອັບໂຫຼດ" }).click();
  await expect(mine.getByTestId(`doc-sale-${RUN}.pdf`).getByTestId("scan-status")).toHaveText("ກວດແລ້ວ — ປອດໄພ");

  // Two firms' prices from a valuer; a second valuer decides on all three.
  const maker = await as("valuer.test", "/valuer/market");
  for (const [firm, unit] of [["A", "1000000"], ["B", "1100000"]] as const) {
    const o = await api<{ id: string }>(maker, "admin/price-observations", { district_id: district, source_class: "APPRAISER_FIRM", price_basis: "APPRAISED",
      unit_price: unit, currency: "LAK", observed_on: "2026-06-01", contributor: `E2E Map Firm ${firm}`, source_reference: `PM-${RUN}-${firm}` });
    await maker.evaluate(async ({ id, pdf }) => {
      const r = await fetch(`/bff/documents?subject_type=PRICE_OBSERVATION&subject_id=${id}&document_type=MARKET_EVIDENCE&filename=report.pdf`,
        { method: "POST", headers: { "Content-Type": "application/pdf" }, body: pdf });
      if (!r.ok) throw new Error(await r.text());
    }, { id: o.id, pdf: PDF });
  }
  const checker = await as("analyst.test", "/valuer/market");
  const waiting = (await api<{ id: string; source_reference: string; from_user: boolean; verification: string }[]>(
    checker, `admin/price-observations?district_id=${district}`)).filter((o) => o.source_reference.includes(RUN));
  expect(waiting.map((o) => o.from_user).sort()).toEqual([false, false, true]);
  for (const o of waiting) {
    const [doc] = await api<{ id: string }[]>(checker, `admin/documents?subject_type=PRICE_OBSERVATION&subject_id=${o.id}`);
    await api(checker, `admin/price-observations/${o.id}/decision`, { decision: "VERIFY", reason: "contract seen", evidence_document_ids: [doc!.id] });
  }

  // A land post under the district price.
  const title = `ດິນລາຄາດີ ${RUN}`;
  const post = await api<{ id: string; version: number }>(customer, "my/posts", { purpose: "SALE", property_type: "LAND", title,
    body: "ດິນສອນປຸກສ້າງ ໃກ້ທາງໃຫຍ່ ມີໃບຕາດິນ", province_id, district_id: district, area_sqm: "1000", price: "900000000", currency: "LAK", price_per: "TOTAL",
    contact_name: "ນ້ອຍ", contact_phone: "020 5555 0160", contact_public: true });
  await api(await as("admin.test", "/"), `admin/posts/${post.id}/decision`, { version: post.version, decision: "APPROVE" });

  // The map, the table and the suggestion.
  await customer.reload();
  await expect(mine.getByTestId("my-price-status")).toHaveText("ກວດສອບແລ້ວ");
  await expect(mine.getByRole("button", { name: "ອັບໂຫຼດ" })).toHaveCount(0);
  const row = customer.getByTestId("prices-table").getByRole("row").filter({ hasText: "ອາດສະພອນ" });
  await expect(row).toContainText("1,100,000 LAK");
  await row.getByRole("button", { name: "ອາດສະພອນ" }).click();
  await expect(row).toHaveAttribute("aria-current", "true");
  await expect(customer.getByTestId("prices-legend")).toContainText("1,100,000 LAK");
  const suggested = customer.getByTestId("prices-suggestions").getByRole("listitem").filter({ hasText: title });
  await expect(suggested).toContainText("900,000 LAK / m²");
  await expect(suggested.getByRole("link", { name: title })).toHaveAttribute("href", `/posts/${post.id}`);
  await customer.getByLabel("ສະກຸນເງິນ").first().selectOption("THB");
  await expect(customer.getByTestId("prices-none")).toBeVisible();

  await api(customer, `my/posts/${post.id}`, {}, "DELETE");
});
