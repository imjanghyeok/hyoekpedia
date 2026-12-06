import { expect, type Page } from "@playwright/test";

function requiredSyntheticPassword(): string {
  const password = process.env.REAL_E2E_OWNER_PASSWORD;
  if (!password) throw new Error("Run through scripts/run-real-e2e.py");
  return password;
}
export const syntheticPassword = requiredSyntheticPassword();

export async function login(page: Page, password = syntheticPassword) {
  const bootstrap = await page.request.get("/api/owner/login");
  expect(bootstrap.status()).toBe(200);
  expect(bootstrap.headers()["cache-control"]).toContain("no-store");
  const { csrfHeaderName, csrfToken } = (await bootstrap.json()) as {
    csrfHeaderName: string;
    csrfToken: string;
  };
  const response = await page.request.post("/api/owner/session", {
    headers: { [csrfHeaderName]: csrfToken },
    form: { username: "owner", password },
  });
  if (password !== syntheticPassword) return response;
  expect(response.status()).toBe(204);
  expect(response.headers()["cache-control"]).toContain("no-store");
  await page.goto("/workspace");
  await expect(page).toHaveURL(/\/workspace$/);
  return response;
}

export { expandWritingSettings } from "../writing-settings";
