import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:13000",
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
  },
  webServer: [
    {
      command: "node tests/e2e/fixture-api.mjs",
      port: 18081,
      reuseExistingServer: false,
    },
    {
      command: "npm run dev -- --hostname 127.0.0.1 --port 13000",
      port: 13000,
      reuseExistingServer: false,
      env: {
        COMMENTS_ONLY: "false",
        GISCUS_EMBED_ORIGIN: "",
        GISCUS_REPO: "",
        GISCUS_REPO_ID: "",
        GISCUS_CATEGORY: "",
        GISCUS_CATEGORY_ID: "",
        API_ORIGIN: "http://127.0.0.1:18081",
        APP_BASE_URL: "http://127.0.0.1:13000",
      },
    },
  ],
});
