import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3100);
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${port}`;

/**
 * Smoke tests against a production build. Build first (`pnpm build` with
 * the NEXT_PUBLIC_* variables), then `pnpm test:e2e` starts `next start`.
 * Set E2E_BASE_URL to test an already running site instead.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [["github"], ["list"], ["html", { open: "never" }]]
    : "list",
  workers: process.env.CI ? 2 : undefined,
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  // Run the same suite on every engine; failures remain visible in CI.
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    {
      name: "firefox",
      use: {
        ...devices["Desktop Firefox"],
        // CI verifies saved files, not the browser's optional internal WebP viewer.
        // Keep the native download event and on-disk byte checks; no mocked downloads.
        launchOptions: {
          firefoxUserPrefs: {
            "browser.download.viewableInternally.enabledTypes": "xml,svg,avif,jxl",
            "browser.helperApps.neverAsk.saveToDisk": "image/webp",
          },
        },
      },
    },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `pnpm start -p ${port}`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
      },
});
