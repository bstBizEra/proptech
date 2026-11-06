import { defineConfig, devices } from "@playwright/test";

// E2E runs against a production build plus the real API and PostGIS (no mocks).
// CHROMIUM_PATH lets sandboxes reuse a preinstalled browser; CI installs its own.
export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",          // grants the dev valuers their role in PropTech (WP-0031)
  timeout: 60_000,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.WEB_URL ?? "http://localhost:3000",
    screenshot: "only-on-failure",
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH || undefined,
      args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    // Journeys that share IdP/database state (lockout, unique registration numbers) run once, on desktop.
    { name: "mobile-web", use: { ...devices["Pixel 7"] }, testIgnore: /(auth|load-errors|organizations|admin-invitations|documents|assets|admin-assets|asset-requests|valuation|valuation-review|staff-roles|reference-data)\.spec\.ts/ },
  ],
});
