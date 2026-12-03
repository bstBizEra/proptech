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
    // E2E_SCREENSHOT=on keeps the final screen of every test as proof (verify-bizprop skill); CI keeps failures only.
    screenshot: process.env.E2E_SCREENSHOT === "on" ? "on" : "only-on-failure",
    // WP-0063: ask for reduced motion, as a motion-sensitive person would. The sign-in story then shows its final
    // frame instead of animating, which software rendering (swiftshader) cannot afford alongside the form.
    reducedMotion: "reduce",
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH || undefined,
      args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    // Journeys that share IdP/database state (lockout, unique registration numbers) run once, on desktop.
    { name: "mobile-web", use: { ...devices["Pixel 7"] }, testIgnore: /(auth|onboarding|load-errors|organizations|admin-invitations|documents|assets|admin-assets|asset-requests|valuation|valuation-review|staff-roles|reference-data)\.spec\.ts/ },
  ],
});
