import { defineConfig, devices } from "@playwright/test";

if (!process.env.REAL_E2E_WEB_URL)
  throw new Error("Use scripts/run-real-e2e.py to create isolated services");
export default defineConfig({
  testDir: "./tests/real-e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.REAL_E2E_WEB_URL,
    actionTimeout: 20_000,
    trace: "off", // Owner/session payloads are never exported as trace artifacts.
    ...devices["Desktop Chrome"],
  },
});
