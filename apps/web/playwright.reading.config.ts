import { defineConfig } from "@playwright/test";
import baseline from "./playwright.config";

const servers = Array.isArray(baseline.webServer) ? baseline.webServer : [];
/** Production Web/CSP against isolated synthetic data; no owner database is used. */
export default defineConfig({
  ...baseline,
  testMatch: "reading-context.spec.ts",
  webServer: [
    servers[0],
    {
      ...servers[1],
      command:
        "npm run build && cp -R .next/static .next/standalone/.next/ && node .next/standalone/server.js",
      env: { ...servers[1]?.env, HOSTNAME: "127.0.0.1", PORT: "13000" },
      timeout: 120000,
    },
  ],
});
