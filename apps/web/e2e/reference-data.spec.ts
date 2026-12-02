import { expect, test, type Page } from "@playwright/test";

// WP-0033 (FR-AUD-02): reference-data administration end to end — real Keycloak, BFF, API and PostGIS.
// admin.test corrects Sangthong district's seeded Lao name (COD-AB, WP-0041) and adds two villages; admin.test cannot verify its own
// change; admin2.test verifies the district, rejects one village and retires the other; admin.test finds both
// under their tabs (WP-0035) and corrects the rejected one back into the list; customers then see the Lao name
// in the location picker. Sangthong is used by no other spec. Desktop only; run in order.
const PASSWORD = process.env.PROPTECH_DEV_USER_PASSWORD;
test.skip(!PASSWORD, "PROPTECH_DEV_USER_PASSWORD not set: no identity provider for this run");
test.describe.configure({ mode: "serial" });

const CAPITAL = "ນະຄອນຫຼວງວຽງຈັນ";
const SEEDED_NAME = "ສັງທອງ";              // Sangthong's Lao name in the seed (OCHA COD-AB, WP-0041)
const LAO_NAME = "ສັງທອງ ທົດສອບ";          // the test correction

async function signIn(page: Page, username: string, returnTo = "/") {
  await page.goto(`/auth/login?returnTo=${encodeURIComponent(returnTo)}`);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(PASSWORD!);
  await page.locator("#kc-login").click();
  await page.waitForURL(`http://localhost:3000${returnTo}`);
}

async function openSangthong(page: Page, district: string) {
  const ref = page.getByTestId("reference-data");
  await ref.getByLabel("ແຂວງ", { exact: true }).selectOption({ label: CAPITAL });
  await ref.getByLabel("ເມືອງ", { exact: true }).selectOption({ label: district });
  return ref;
}

test("an administrator corrects a district and adds villages, and cannot verify their own change", async ({ page }) => {
  await signIn(page, "admin.test", "/admin/platform");
  const ref = await openSangthong(page, `${SEEDED_NAME} · ຍັງບໍ່ໄດ້ຢືນຢັນ`);
  const unit = ref.getByTestId("ref-unit-districts");
  await expect(unit).toHaveAttribute("data-version", "1");
  await unit.getByLabel("ຊື່ພາສາລາວ").fill(LAO_NAME);
  await unit.getByLabel("ເຫດຜົນ *").fill("Lao name from the gazetteer");
  await unit.getByRole("button", { name: "ບັນທຶກການແກ້ໄຂ" }).click();
  await expect(unit).toHaveAttribute("data-version", "2");
  await expect(unit.getByTestId("ref-waiting")).toBeVisible();
  await expect(unit.getByRole("button", { name: "ຢືນຢັນ", exact: true })).toHaveCount(0);

  const add = ref.getByTestId("ref-add-village");
  for (const name of ["ບ້ານ ທົດສອບ ໜຶ່ງ", "ບ້ານ ທົດສອບ ສອງ"]) {
    await add.getByLabel("ຊື່ພາສາລາວ *").fill(name);
    await add.getByLabel("ເຫດຜົນ *").fill("village list from the district office");
    await add.getByRole("button", { name: "ເພີ່ມບ້ານ" }).click();
    await expect(ref.getByTestId("ref-villages").getByText(`${name} · ຍັງບໍ່ໄດ້ຢືນຢັນ`, { exact: true })).toBeVisible();
  }
  await add.getByLabel("ຊື່ພາສາລາວ *").fill("ບ້ານ ທົດສອບ ໜຶ່ງ");
  await add.getByLabel("ເຫດຜົນ *").fill("added twice by mistake");
  await add.getByRole("button", { name: "ເພີ່ມບ້ານ" }).click();
  await expect(page.getByTestId("admin-message")).toHaveText("ເມືອງນີ້ມີບ້ານທີ່ໃຊ້ຊື່ພາສາລາວນີ້ຢູ່ແລ້ວ.");
});

test("a second administrator verifies the district, rejects one village and retires the other", async ({ page }) => {
  await signIn(page, "admin2.test", "/admin/platform");
  const ref = await openSangthong(page, `${LAO_NAME} · ຍັງບໍ່ໄດ້ຢືນຢັນ`);
  const unit = ref.getByTestId("ref-unit-districts");
  await unit.getByLabel("ເຫດຜົນ *").fill("matches the gazetteer");
  await unit.getByRole("button", { name: "ຢືນຢັນ", exact: true }).click();
  await expect(unit).toHaveAttribute("data-status", "VERIFIED");
  await unit.getByRole("button", { name: "ປະຫວັດ" }).click();
  await expect(unit.getByTestId("ref-history").locator("li")).toHaveCount(2);
  await expect(unit.getByTestId("ref-history").locator("li").first()).toContainText("Lao name from the gazetteer");

  const villages = ref.getByTestId("ref-villages");
  const one = villages.locator("li", { hasText: "ບ້ານ ທົດສອບ ໜຶ່ງ" });
  await one.getByRole("button", { name: "ເປີດ" }).click();
  await one.getByLabel("ເຫດຜົນ *").fill("no such village");
  await one.getByRole("button", { name: "ປະຕິເສດ" }).click();
  await one.getByRole("button", { name: "ແມ່ນ, ບັນທຶກ" }).click(); // WP-0116 confirm step
  await expect(villages.getByText("ບ້ານ ທົດສອບ ໜຶ່ງ")).toHaveCount(0);       // rejected: out of every list

  const two = villages.locator("li", { hasText: "ບ້ານ ທົດສອບ ສອງ" });
  await two.getByRole("button", { name: "ເປີດ" }).click();
  await two.getByLabel("ບໍ່ນຳໃຊ້ນັບແຕ່ວັນທີ").fill("01/01/2099");
  await two.getByLabel("ເຫດຜົນ *").fill("merged with a neighbouring village");
  await two.getByRole("button", { name: "ຍົກເລີກການນຳໃຊ້ບ້ານ" }).click();
  await two.getByRole("button", { name: "ແມ່ນ, ບັນທຶກ" }).click(); // WP-0116 confirm step
  await expect(villages.getByText("ບ້ານ ທົດສອບ ສອງ")).toHaveCount(0);
  await expect(ref.getByText("ເມືອງນີ້ຍັງບໍ່ມີບ້ານທີ່ບັນທຶກໄວ້.")).toBeVisible();
});

test("administrators still find the rejected and retired villages, and can send a rejected one back", async ({ page }) => {
  await signIn(page, "admin.test", "/admin/platform");
  const ref = await openSangthong(page, `${LAO_NAME} · ຢືນຢັນແລ້ວ`);
  const villages = ref.getByTestId("ref-villages");
  await expect(ref.getByTestId("ref-tab-current")).toHaveText("ນຳໃຊ້ຢູ່ (0)");
  await expect(ref.getByTestId("ref-tab-rejected")).toHaveText("ຖືກປະຕິເສດ (1)");
  await expect(ref.getByTestId("ref-tab-retired")).toHaveText("ຍົກເລີກການນຳໃຊ້ແລ້ວ (1)");

  await ref.getByTestId("ref-tab-retired").click();
  const retired = villages.locator("li", { hasText: "ບ້ານ ທົດສອບ ສອງ" });
  await expect(retired).toContainText("ຍົກເລີກນັບແຕ່ 01/01/2099");
  await retired.getByRole("button", { name: "ເປີດ" }).click();
  await expect(retired.getByRole("button", { name: "ບັນທຶກການແກ້ໄຂ" })).toHaveCount(0);      // read-only
  await retired.getByRole("button", { name: "ປະຫວັດ" }).click();
  await expect(retired.getByTestId("ref-history").locator("li").last()).toContainText("merged with a neighbouring village");

  await ref.getByTestId("ref-tab-rejected").click();
  const rejected = villages.locator("li", { hasText: "ບ້ານ ທົດສອບ ໜຶ່ງ" });
  await expect(rejected).toHaveAttribute("data-state", "rejected");
  await rejected.getByRole("button", { name: "ເປີດ" }).click();
  await rejected.getByLabel("ຊື່ພາສາລາວ", { exact: true }).fill("ບ້ານ ທົດສອບ ໜຶ່ງ ແກ້ໄຂ");
  await rejected.getByLabel("ເຫດຜົນ *").fill("spelling from the district office");
  await rejected.getByRole("button", { name: "ບັນທຶກການແກ້ໄຂ" }).click();
  await expect(ref.getByTestId("ref-tab-rejected")).toHaveText("ຖືກປະຕິເສດ (0)");
  await expect(ref.getByTestId("ref-tab-current")).toHaveText("ນຳໃຊ້ຢູ່ (1)");
  await ref.getByTestId("ref-tab-current").click();
  await expect(villages.getByText("ບ້ານ ທົດສອບ ໜຶ່ງ ແກ້ໄຂ · ຍັງບໍ່ໄດ້ຢືນຢັນ", { exact: true })).toBeVisible();
});

test("a second administrator finds villages from any district by search and verifies one there", async ({ page }) => {
  await signIn(page, "admin2.test", "/admin/platform");
  const search = page.getByTestId("ref-search");
  await search.getByLabel("ຊອກຫາບ້ານໃນທຸກເມືອງ").fill("  ທົດສອບ  ");
  await search.getByRole("button", { name: "ຄົ້ນຫາ" }).click();
  const hits = search.getByTestId("ref-search-hits").locator("> li");
  await expect(hits).toHaveCount(3);                                             // two in Sangthong, one imported in Xaysetha
  await expect(hits.filter({ hasText: "ບ້ານທົດສອບ ໜຶ່ງ" })).toContainText(`ໄຊເສດຖາ · ${CAPITAL}`);
  const fixed = hits.filter({ hasText: "ບ້ານ ທົດສອບ ໜຶ່ງ ແກ້ໄຂ" });
  await expect(fixed).toContainText(`${LAO_NAME} · ${CAPITAL} · ຍັງບໍ່ໄດ້ຢືນຢັນ`);    // where it is filed
  await expect(hits.filter({ hasText: "ບ້ານ ທົດສອບ ສອງ" })).toHaveAttribute("data-state", "retired");

  await fixed.getByRole("button", { name: "ເປີດ" }).click();
  await fixed.getByLabel("ເຫດຜົນ *").fill("matches the district office list");
  await fixed.getByRole("button", { name: "ຢືນຢັນ", exact: true }).click();
  await expect(hits.filter({ hasText: "ບ້ານ ທົດສອບ ໜຶ່ງ ແກ້ໄຂ" })).toContainText("ຢືນຢັນແລ້ວ");

  await search.getByLabel("ຊອກຫາບ້ານໃນທຸກເມືອງ").fill("100%");
  await search.getByRole("button", { name: "ຄົ້ນຫາ" }).click();
  await expect(search.getByTestId("ref-search-none")).toHaveText("ບໍ່ພົບບ້ານທີ່ກົງກັນ.");
});

test("customers see the verified Lao name in the location picker", async ({ page }) => {
  await page.goto("/locate");
  await page.getByLabel("ແຂວງ").selectOption({ label: CAPITAL });
  await expect(page.getByLabel("ເມືອງ").locator("option", { hasText: LAO_NAME })).toHaveCount(1);
});

test("a customer has no reference-data administration", async ({ page }) => {
  await signIn(page, "noy.test", "/admin/register");
  await expect(page.getByTestId("admin-only")).toBeVisible();
  await expect(page.getByTestId("reference-data")).toHaveCount(0);
  expect(await page.evaluate(async () => (await fetch("/bff/admin/reference/provinces/00000000-0000-0000-0000-000000000000")).status))
    .toBe(403);
});
