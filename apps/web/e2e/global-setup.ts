import { chromium, type FullConfig, type Page } from "@playwright/test";

// WP-0031: PropTech is the record for the valuation officer role; the identity provider's claim is ignored.
// Before the suite, the dev valuers get the role the only way it exists: admin.test proposes, admin2.test
// approves, through the real API. Idempotent: a person who is already a valuation officer is left as is.
const PASSWORD = process.env.PROPTECH_DEV_USER_PASSWORD;
const VALUERS: Record<string, string> = { "valuer.test": "ທ້າວ ຜູ້ປະເມີນ ທົດສອບ", "analyst.test": "ນາງ ນັກວິເຄາະ ທົດສອບ" };

async function signedIn(baseURL: string, username: string): Promise<Page> {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const page = await (await browser.newContext({ baseURL })).newPage();
  await page.goto("/auth/login?returnTo=%2F");
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(PASSWORD!);
  await page.locator("#kc-login").click();
  await page.waitForURL(`${baseURL}/`);
  return page;
}

async function bff<T>(page: Page, path: string, body?: unknown, method = body === undefined ? "GET" : "POST"): Promise<{ status: number; data: T }> {
  return page.evaluate(async ({ path, body, method }) => {
    const r = await fetch(`/bff/${path}`, { method, headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, data: r.status === 204 ? null : await r.json().catch(() => null) };
  }, { path, body, method }) as Promise<{ status: number; data: T }>;
}

export default async function globalSetup(config: FullConfig) {
  if (!PASSWORD) return;                                             // no identity provider for this run
  const baseURL = config.projects[0].use.baseURL ?? "http://localhost:3000";
  const accounts: string[] = [];
  for (const [username, name] of Object.entries(VALUERS)) {
    const page = await signedIn(baseURL, username);
    const consents = await bff<{ document: string; version: string; accepted: boolean }[]>(page, "consents");
    for (const c of consents.data) if (!c.accepted) await bff(page, "consents", { document: c.document, version: c.version });
    const me = await bff<{ account_id: string; roles: string[] }>(page, "me");
    if ((await bff(page, "profile")).status === 404) await bff(page, "profile", { name_lo: name }, "PUT");
    if (!me.data.roles.includes("valuation_officer")) accounts.push(me.data.account_id);
    await page.context().browser()!.close();
  }
  if (accounts.length === 0) return;
  const maker = await signedIn(baseURL, "admin.test");
  for (const account_id of accounts) {
    const r = await bff(maker, "admin/staff-roles", { account_id, role: "valuation_officer", reason: "E2E staff bootstrap" });
    if (r.status !== 201 && r.status !== 409) throw new Error(`proposing ${account_id} failed: ${r.status} ${JSON.stringify(r.data)}`);
  }
  await maker.context().browser()!.close();
  const checker = await signedIn(baseURL, "admin2.test");
  const open = await bff<{ id: string; account_id: string; status: string }[]>(checker, "admin/staff-roles?status=PROPOSED");
  for (const g of open.data.filter((g) => accounts.includes(g.account_id))) {
    const r = await bff(checker, `admin/staff-roles/${g.id}/decision`, { decision: "APPROVE", reason: "E2E staff bootstrap" });
    if (r.status !== 200) throw new Error(`approving ${g.id} failed: ${r.status} ${JSON.stringify(r.data)}`);
  }
  await checker.context().browser()!.close();
}
