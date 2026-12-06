import { defineConfig } from "@playwright/test";
import baseline from "./playwright.config";

const servers = Array.isArray(baseline.webServer) ? baseline.webServer : [];
const settings = {
  GISCUS_REPO: "synthetic-owner/synthetic-comments",
  GISCUS_REPO_ID: "R_fixture",
  GISCUS_CATEGORY: "Announcements",
  GISCUS_CATEGORY_ID: "DIC_fixture",
  API_ORIGIN: "http://127.0.0.1:18081",
  APP_BASE_URL: "http://127.0.0.1:13000",
  GISCUS_EMBED_ORIGIN: "http://localhost:13001",
};
export default defineConfig({
  ...baseline,
  testMatch: "comments.spec.ts",
  metadata: { giscusConfigured: true },
  webServer: [
    servers[0],
    {
      command: "npm run build && npm run start -- --hostname 127.0.0.1 --port 13000",
      port: 13000,
      timeout: 120000,
      reuseExistingServer: false,
      env: { ...settings, COMMENTS_ONLY: "false" },
    },
    {
      command: "npm run start -- --hostname localhost --port 13001",
      url: "http://localhost:13001/comments/transaction-boundaries",
      reuseExistingServer: false,
      env: { ...settings, COMMENTS_ONLY: "true" },
    },
  ],
});
