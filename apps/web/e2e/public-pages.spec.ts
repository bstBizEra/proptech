import { expect, test } from "@playwright/test";

// WP-0055: the public pages, the header tabs a signed-out visitor sees, the step journey on the home page,
// and the contact preview that must say it sent nothing (no public contact channel is decided yet).

test("signed-out header links to every public page, in Lao", async ({ page }) => {
  await page.goto("/");
  for (const [name, path, heading] of [["ໂຄງການ", "/projects", "ໂຄງການ"], ["ບໍລິການ", "/services", "ບໍລິການ"],
    ["ກ່ຽວກັບພວກເຮົາ", "/about", "ກ່ຽວກັບ BizProp+"], ["ຕິດຕໍ່ພວກເຮົາ", "/contact", "ຕິດຕໍ່ພວກເຮົາ"]] as const) {
    await page.getByRole("banner").getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    await expect(page.getByRole("banner").getByRole("link", { name, exact: true })).toHaveAttribute("aria-current", "page");
  }
});

test("projects are labelled examples, and the contact form says nothing was sent", async ({ page }) => {
  await page.goto("/projects");
  await expect(page.getByRole("note")).toContainText("ຕົວຢ່າງ");
  await page.goto("/contact");
  await expect(page.getByRole("note")).toContainText("ຍັງບໍ່ສົ່ງຫຍັງເທື່ອ");
  await page.getByLabel("ຊື່ຂອງທ່ານ").fill("Test");
  await page.getByLabel("ອີເມວ ຫຼື ເບີໂທ").fill("test@example.test");
  await page.getByLabel("ຂໍ້ຄວາມ").fill("Hello");
  await page.getByRole("button", { name: "ສົ່ງ" }).click();
  await expect(page.getByTestId("contact-not-sent")).toHaveText("ຍັງບໍ່ໄດ້ສົ່ງ: ນີ້ແມ່ນຕົວຢ່າງ. ຂໍ້ຄວາມຂອງທ່ານຍັງຢູ່ໃນໜ້ານີ້.");
});

test("the step journey links to each step and marks the one in view", async ({ page }) => {
  await page.goto("/");
  const journey = page.getByRole("navigation", { name: "ຂັ້ນຕອນຂອງບັນທຶກ" });
  await expect(journey.getByRole("link")).toHaveCount(4);
  await journey.getByRole("link", { name: /^3/ }).click();
  await expect(page).toHaveURL(/#step-3$/);
  await expect(page.locator("#step-3")).toBeInViewport();
  await expect(journey.locator('[aria-current="step"]')).toHaveCount(1);
});
