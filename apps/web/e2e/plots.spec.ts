import { expect, test, type Page } from "@playwright/test";

// WP-0161: a project owner adds plots to a post for sale, a customer asks for one, the owner reserves it for them, and the
// customer takes it back. Real Keycloak, BFF and API.
const PASSWORD = process.env.PROPTECH_DEV_USER_PASSWORD;
test.skip(!PASSWORD, "PROPTECH_DEV_USER_PASSWORD not set: no identity provider for this run");
test.setTimeout(90_000);

const TITLE = `ໂຄງການດິນຈັດສັນ ${Date.now() % 1_000_000}`;
const PHONE = "020 5555 0161";

async function signIn(page: Page, username: string) {
  await page.goto("/auth/login?returnTo=%2Fprofile");
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(PASSWORD!);
  await page.locator("#kc-login").click();
  await page.waitForURL("http://localhost:3000/profile");
}

async function acceptDocuments(page: Page) {
  for (const doc of ["TERMS", "PRIVACY"]) {
    const box = page.getByTestId(`consent-${doc}`);
    await expect(box).toBeVisible();
    if (!(await box.isChecked())) await box.check();
    await expect(box).toBeChecked();
  }
}

test("a customer asks for a plot and the project's owner reserves it", async ({ browser }) => {
  const open = async (user?: string) => {
    const page = await (await browser.newContext({ baseURL: "http://localhost:3000" })).newPage();
    if (user) await signIn(page, user);
    return page;
  };
  const owner = await open("noy.test"), customer = await open("somchai.test"), admin = await open("admin.test"), visitor = await open();
  await acceptDocuments(owner);
  await acceptDocuments(customer);

  // The owner posts the project and pastes its plots.
  await owner.goto("/my-posts");
  const form = owner.getByTestId("post-form");
  await form.getByLabel("ຫົວຂໍ້ *").fill(TITLE);
  await form.getByLabel("ລາຍລະອຽດ *").fill("ດິນຈັດສັນ ມີທາງເຂົ້າ, ນ້ຳ ແລະ ໄຟຟ້າ ທຸກຕອນ");
  await form.getByLabel("ແຂວງ *").selectOption({ label: "ຈຳປາສັກ" });
  await form.getByLabel("ເມືອງ *").selectOption({ label: "ໂຂງ" });
  await form.getByLabel("ຊື່ຜູ້ຕິດຕໍ່ *").fill("ນາງ ນ້ອຍ");
  await form.getByLabel("ເບີໂທຕິດຕໍ່ *").fill("020 5555 0159");
  await form.getByRole("checkbox").check();
  await form.getByRole("button", { name: "ສົ່ງເພື່ອຂໍອະນຸມັດ" }).click();
  await owner.getByTestId("my-post").filter({ hasText: TITLE }).getByRole("link", { name: "ເພີ່ມຕອນດິນ" }).click();
  const plots = owner.getByTestId("plots-form"), add = plots.getByRole("button", { name: "ເພີ່ມຕອນດິນເຫຼົ່ານີ້" });
  const lines = plots.getByLabel("ແຖວລະໜຶ່ງຕອນ: ເລກທີ, ເນື້ອທີ່ (ມ²), ລາຄາ");
  await lines.fill("A-1 400 200,000,000\nA-2 about 400");
  await expect(owner.getByTestId("plots-unread")).toContainText("2");                 // the line that could not be read is named
  await expect(add).toBeDisabled();
  await lines.fill("A-1 400 200,000,000\nA-2\t412.5\t210.000.000\nA-10, 380");
  await expect(owner.getByTestId("plots-preview")).toContainText("A-2: 412.5 m² · 210,000,000 LAK");
  await add.click();
  await expect(owner.getByTestId("my-plot")).toHaveCount(3);
  const manage = owner.url();

  await admin.goto("/admin/posts");
  await admin.getByTestId("admin-post").filter({ hasText: TITLE }).getByRole("button", { name: "ອະນຸມັດ 90 ມື້" }).click();
  await expect(admin.getByTestId("admin-post").filter({ hasText: TITLE })).toHaveCount(0);

  // A visitor sees the plots and is asked to sign in.
  await visitor.goto("/projects");
  await visitor.getByRole("link", { name: TITLE }).click();
  await visitor.getByTestId("plots").getByRole("button", { name: /^A-1 / }).click();
  await expect(visitor.getByTestId("plot")).toContainText("200,000,000");
  await expect(visitor.getByTestId("plot").getByTestId("sign-in-link")).toBeVisible();
  const project = visitor.url();

  // The customer asks for A-1; only the owner sees who.
  await customer.goto(project);
  await customer.getByTestId("plots").getByRole("button", { name: /^A-1 / }).click();
  const ask = customer.getByTestId("plot-ask");
  await ask.getByLabel("ຊື່ຜູ້ຕິດຕໍ່ *").fill("ທ້າວ ສົມໄຊ");
  await ask.getByLabel("ເບີໂທຕິດຕໍ່ *").fill(PHONE);
  await ask.getByRole("checkbox").check();
  await ask.getByRole("button", { name: "ຂໍຈອງຕອນນີ້" }).click();
  await expect(customer.getByTestId("plot-result")).toContainText("ສົ່ງແລ້ວ");
  await visitor.reload();
  await expect(visitor.getByTestId("plots")).toBeVisible();
  await expect(visitor.getByText(PHONE)).toHaveCount(0);

  // The owner reserves it: everyone sees the state, the customer sees it is theirs.
  await owner.goto("/notifications");
  await expect(owner.getByText("ລູກຄ້າຂໍຈອງຕອນດິນໃນໂຄງການຂອງທ່ານ").first()).toBeVisible();
  await owner.goto(manage);
  const request = owner.getByTestId("plot-request");
  await expect(request.getByRole("link", { name: PHONE })).toHaveAttribute("href", "tel:02055550161");
  await request.getByRole("button", { name: "ຈອງໃຫ້ຜູ້ນີ້" }).click();
  await expect(owner.getByTestId("my-plot").filter({ hasText: "A-1" }).getByTestId("my-plot-state").first()).toHaveText("ຈອງແລ້ວ");
  await visitor.reload();
  await expect(visitor.getByTestId("plots").getByRole("button", { name: /^A-1 / })).toHaveAttribute("data-state", "RESERVED");
  await customer.goto("/my-plots");
  const mine = customer.getByTestId("my-plot-requests").getByRole("listitem").filter({ hasText: TITLE });
  await expect(mine.getByTestId("my-plot-status")).toHaveText("ຈອງໃຫ້ທ່ານແລ້ວ");

  // The customer takes it back: the plot is free again and the owner no longer has the phone number.
  await mine.getByTestId("plot-cancel").click();
  await mine.getByRole("button", { name: "ແມ່ນ, ຖອນຄືນ" }).click();
  await expect(mine.getByTestId("my-plot-status")).toHaveText("ທ່ານຖອນຄືນແລ້ວ");
  await owner.reload();
  await expect(owner.getByTestId("my-plot")).toHaveCount(3);
  await expect(owner.getByText(PHONE)).toHaveCount(0);

  // The owner marks a plot sold.
  const second = owner.getByTestId("my-plot").filter({ hasText: "A-2" });
  await second.getByRole("button", { name: "ແກ້ໄຂ" }).click();
  await second.getByLabel("ສະຖານະ").selectOption("SOLD");
  await second.getByRole("button", { name: "ບັນທຶກ" }).click();
  await expect(second.getByTestId("my-plot-state")).toHaveText("ຂາຍແລ້ວ");

  // Cleared away again, so the run leaves nothing public behind.
  await owner.goto("/my-posts");
  const post = owner.getByTestId("my-post").filter({ hasText: TITLE });
  await post.getByTestId("post-delete").click();
  await post.getByRole("button", { name: "ແມ່ນ, ລຶບ" }).click();
  await expect(owner.getByText(TITLE)).toHaveCount(0);
});
