import { defineConfig, devices } from "@playwright/test";
import { API_PORT, BASE_URL, serverEnv, WEB_PORT } from "./env";
import { prepareDatabase } from "./global-setup";

// The servers need the schema + seed before they boot (the API seeds an empty
// table on startup), so prepare the database here, once, in the main process.
if (!process.env.QUBOOR_E2E_DB_READY && !process.env.TEST_WORKER_INDEX) {
  prepareDatabase();
  process.env.QUBOOR_E2E_DB_READY = "1";
}

export default defineConfig({
  testDir: "./tests",
  // Tests share one seeded database; run them one at a time so they stay predictable.
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    // Mobile-first: the main suite runs as an Android phone (Chromium).
    { name: "android", use: { ...devices["Pixel 7"] }, grepInvert: /@ios/ },
    // iPhone (WebKit) runs only the tests tagged @ios (things that differ on iOS).
    { name: "iphone", use: { ...devices["iPhone 15"] }, grep: /@ios/ },
  ],
  webServer: [
    {
      name: "api",
      command: "pnpm --filter @workspace/api-server run dev",
      env: { ...serverEnv, PORT: String(API_PORT) },
      url: `http://localhost:${API_PORT}/api/healthz`,
      timeout: 120_000,
      reuseExistingServer: false,
      stdout: "ignore",
      stderr: "pipe",
    },
    {
      name: "web",
      command: "pnpm --filter @workspace/quboor run dev",
      env: { ...serverEnv, PORT: String(WEB_PORT), BASE_PATH: "/", API_PORT: String(API_PORT) },
      url: BASE_URL,
      timeout: 120_000,
      reuseExistingServer: false,
      stdout: "ignore",
      stderr: "pipe",
    },
  ],
});
