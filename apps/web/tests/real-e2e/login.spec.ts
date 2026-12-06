import { expect, test } from "@playwright/test";
import { syntheticPassword } from "./owner-login";

test("real owner login UI uses local password, clears failures and signs out", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("main").getByRole("link", { name: /GitHub/ })).toHaveCount(0);
  const password = page.getByLabel("Owner password");
  await expect(password).toBeEnabled();
  await password.fill("WrongSyntheticPassword-OnlyForTests!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Sign-in failed");
  await expect(password).toHaveValue("");
  await password.fill(syntheticPassword);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/workspace$/);
  expect((await (await page.request.get("/api/workspace/owner")).json()).provider).toBe("local");
  await page.getByRole("button", { name: /^(?:Sign out|로그아웃)$/, exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect((await page.request.get("/api/workspace/owner")).status()).toBe(401);
});
