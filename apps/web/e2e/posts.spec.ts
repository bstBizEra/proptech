import { expect, test, type Page } from "@playwright/test";

// WP-0159: a user writes a property post with a TikTok video, an administrator approves it, anyone reads it, the author
// changes it (offline again), and the administrator refuses it with a reason. Real Keycloak, BFF and API; the video
// itself is never loaded from TikTok here.
const PASSWORD = process.env.PROPTECH_DEV_USER_PASSWORD;
test.skip(!PASSWORD, "PROPTECH_DEV_USER_PASSWORD not set: no identity provider for this run");

const TITLE = `ຂາຍດິນທົດສອບ ${Date.now() % 1_000_000}`;

async function signIn(page: Page, username: string, returnTo: string) {
  await page.goto(`/auth/login?returnTo=${encodeURIComponent(returnTo)}`);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(PASSWORD!);
  await page.locator("#kc-login").click();
  await page.waitForURL(`http://localhost:3000${returnTo}`);
}

async function acceptDocuments(page: Page) {
  await page.goto("/profile");
  for (const doc of ["TERMS", "PRIVACY"]) {
    const box = page.getByTestId(`consent-${doc}`);
    await expect(box).toBeVisible();
    if (!(await box.isChecked())) await box.check();
    await expect(box).toBeChecked();
  }
}

test("a property post goes public only after an administrator approves it", async ({ browser }) => {
  const author = await (await browser.newContext({ baseURL: "http://localhost:3000" })).newPage();
  const admin = await (await browser.newContext({ baseURL: "http://localhost:3000" })).newPage();
  const visitor = await (await browser.newContext({ baseURL: "http://localhost:3000" })).newPage();

  // The author writes it.
  await signIn(author, "noy.test", "/profile");
  await acceptDocuments(author);
  await author.goto("/my-posts");
  const form = author.getByTestId("post-form");
  await form.getByLabel("ຫົວຂໍ້ *").fill(TITLE);
  await form.getByLabel("ລາຍລະອຽດ *").fill("ດິນສອນປຸກສ້າງ ໃກ້ທາງໃຫຍ່ ມີໃບຕາດິນ\n<b>ຕິດຕໍ່ໄດ້ທຸກເວລາ</b>");
  await form.getByLabel("ແຂວງ *").selectOption({ label: "ຈຳປາສັກ" });
  await form.getByLabel("ເມືອງ *").selectOption({ label: "ໂຂງ" });
  await form.getByLabel("ເນື້ອທີ່ (ມ²)").fill("1,200");
  await form.getByLabel("ລາຄາ", { exact: true }).fill("350,000,000");
  await form.getByLabel("ລິ້ງ TikTok ຫຼື Facebook").fill("https://www.youtube.com/watch?v=abc");
  await form.getByLabel("ຊື່ຜູ້ຕິດຕໍ່ *").fill("ນາງ ນ້ອຍ");
  await form.getByLabel("ເບີໂທຕິດຕໍ່ *").fill("020 5555 0159");
  await form.getByRole("checkbox").check();
  const submit = form.getByRole("button", { name: "ສົ່ງເພື່ອຂໍອະນຸມັດ" });
  await submit.click();
  await expect(author.getByTestId("post-message")).toContainText("TikTok ຫຼື Facebook");     // not one of the two platforms
  await form.getByLabel("ລິ້ງ TikTok ຫຼື Facebook").fill("https://www.tiktok.com/@bizprop.test/video/7300000000000000001");
  await submit.click();
  await expect(author.getByTestId("post-message")).toContainText("ສົ່ງແລ້ວ");
  const mine = author.getByTestId("my-post").filter({ hasText: TITLE });
  await expect(mine.getByTestId("my-post-status")).toHaveText("ລໍຖ້າອະນຸມັດ");

  await visitor.goto("/posts");
  await expect(visitor.getByTestId("posts-none").or(visitor.getByTestId("posts").locator("li")).first()).toBeVisible();
  await expect(visitor.getByText(TITLE)).toHaveCount(0);

  // The administrator approves it.
  await signIn(admin, "admin.test", "/admin/posts");
  await admin.getByTestId("admin-post").filter({ hasText: TITLE }).getByRole("button", { name: "ອະນຸມັດ 90 ມື້" }).click();
  await expect(admin.getByTestId("admin-post").filter({ hasText: TITLE })).toHaveCount(0);

  // Anyone reads it. The video platform hears nothing until the button is pressed.
  const asked: string[] = [];
  await visitor.route(/tiktok\.com/, (route) => { asked.push(route.request().url()); return route.fulfill({ body: "player" }); });
  await visitor.goto("/posts");
  await visitor.getByLabel("ເພື່ອຫຍັງ?").selectOption("RENT");
  await expect(visitor.getByText(TITLE)).toHaveCount(0);
  await visitor.getByLabel("ເພື່ອຫຍັງ?").selectOption("SALE");
  await visitor.getByRole("link", { name: TITLE }).click();
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(TITLE);
  const post = visitor.getByTestId("post");
  await expect(post).toContainText("350,000,000");
  await expect(post).toContainText("<b>ຕິດຕໍ່ໄດ້ທຸກເວລາ</b>");                                  // typed markup stays text
  await expect(post.getByRole("link", { name: "020 5555 0159" })).toHaveAttribute("href", "tel:02055550159");
  await expect(post.locator("iframe")).toHaveCount(0);
  expect(asked).toEqual([]);
  await post.getByRole("button", { name: "ເປີດວິດີໂອຢູ່ນີ້" }).click();
  await expect(post.locator("iframe")).toHaveAttribute("src", /^https:\/\/www\.tiktok\.com\/player\/v1\/7300000000000000001/);
  await expect.poll(() => asked.length).toBeGreaterThan(0);
  const url = visitor.url();

  // Reporting it opens the contact form with the post named.
  await post.getByRole("link", { name: "ລາຍງານປະກາດນີ້" }).click();
  await expect(visitor.locator("textarea")).toHaveValue(new RegExp(TITLE));

  // A change takes it offline; the administrator refuses it and the author reads why.
  await author.reload();
  await mine.getByRole("button", { name: "ແກ້ໄຂ" }).click();
  await form.getByLabel("ຫົວຂໍ້ *").fill(`${TITLE} ລາຄາພິເສດ`);
  await form.getByRole("checkbox").check();
  await submit.click();
  await expect(mine.getByTestId("my-post-status")).toHaveText("ລໍຖ້າອະນຸມັດ");
  await visitor.goto(url);
  await expect(visitor.getByTestId("post-gone")).toBeVisible();
  await admin.reload();
  const queued = admin.getByTestId("admin-post").filter({ hasText: TITLE });
  await queued.getByLabel("ເຫດຜົນ (ຜູ້ລົງປະກາດຈະເຫັນ)").fill("ລາຄາບໍ່ຊັດເຈນ");
  await queued.getByRole("button", { name: "ບໍ່ອະນຸມັດ" }).click();
  await expect(queued).toHaveCount(0);
  await author.reload();
  await expect(mine).toContainText("ລາຄາບໍ່ຊັດເຈນ");

  // Home says so too, and its button opens this post to correct (WP-0167).
  await author.goto("/home");
  await author.getByTestId("home-post").filter({ hasText: TITLE }).getByRole("link", { name: "ແກ້ໄຂ ແລະ ສົ່ງໃໝ່" }).click();
  await expect(form.getByLabel("ຫົວຂໍ້ *")).toHaveValue(new RegExp(TITLE));
  await author.goto("/my-posts");

  // And it can be deleted for good.
  await mine.getByTestId("post-delete").click();
  await mine.getByRole("button", { name: "ແມ່ນ, ລຶບ" }).click();
  await expect(author.getByText(TITLE)).toHaveCount(0);
});
