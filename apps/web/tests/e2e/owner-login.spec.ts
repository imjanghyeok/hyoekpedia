import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const secret = "FixtureOwnerPassword!";

test("owner password signs in through CSRF and signs out without GitHub", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("link", { name: /GitHub/ })).toHaveCount(0);
  await expect(page.getByLabel("Username", { exact: true })).toHaveValue("owner");
  await expect(page.getByLabel("Owner password")).toBeEnabled();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByLabel("Owner password").fill(secret);
  const login = page.waitForRequest((request) => request.url().endsWith("/api/owner/session"));
  await page.getByLabel("Owner password").press("Enter");
  const request = await login;
  expect(request.headers()["x-csrf-token"]).toBe("fixture-login-csrf");
  expect(request.headers()["content-type"]).toContain("application/x-www-form-urlencoded");
  expect(new URLSearchParams(request.postData()!).get("username")).toBe("owner");
  await expect(page).toHaveURL(/\/workspace$/);
  expect((await (await page.request.get("/api/workspace/owner")).json()).provider).toBe("local");
  expect(
    await page.evaluate(() =>
      JSON.stringify({ local: { ...localStorage }, tab: { ...sessionStorage } })
    )
  ).not.toContain(secret);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect((await page.request.get("/api/workspace/owner")).status()).toBe(401);
});

test("wrong password and rate limits clear credentials and stay generic", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Owner password").fill("WrongFixturePassword");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Sign-in failed. Check your credentials and try again."
  );
  await expect(page.getByLabel("Owner password")).toHaveValue("");
  await page.route("**/api/owner/session", (route) =>
    route.fulfill({
      status: 429,
      headers: { "Retry-After": "300" },
      json: { code: "OWNER_LOGIN_RATE_LIMITED" },
    })
  );
  await page.getByLabel("Owner password").fill(secret);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Try again in 300 seconds");
  await expect(page.getByLabel("Owner password")).toHaveValue("");
  await expect(page).toHaveURL(/\/login$/);
});

test("login bootstrap failure is retriable and does not submit credentials", async ({ page }) => {
  await page.route("**/api/owner/login", (route) =>
    route.fulfill({ status: 503, body: "unavailable" })
  );
  await page.goto("/login");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Could not prepare sign-in"
  );
  await expect(page.getByLabel("Owner password")).toBeDisabled();
  await page.unroute("**/api/owner/login");
  await page.getByRole("button", { name: "Retry sign-in setup" }).click();
  await expect(page.getByLabel("Owner password")).toBeEnabled();
});

test("rejected CSRF refreshes setup without replaying the password", async ({ page }) => {
  await page.goto("/login?error=session-expired");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("session expired");
  let attempts = 0;
  await page.route("**/api/owner/session", (route) => {
    attempts += 1;
    return route.fulfill({ status: 403, json: { code: "CSRF_INVALID" } });
  });
  await page.getByLabel("Owner password").fill(secret);
  const refreshed = page.waitForResponse((response) => response.url().endsWith("/api/owner/login"));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  expect((await refreshed).status()).toBe(200);
  await expect(page.getByLabel("Owner password")).toBeEnabled();
  await expect(page.getByLabel("Owner password")).toHaveValue("");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Sign-in was rejected");
  expect(attempts).toBe(1);
});

test("network failure clears the password and offers a manual retry", async ({ page }) => {
  await page.goto("/login");
  await page.route("**/api/owner/session", (route) => route.abort());
  await page.getByLabel("Owner password").fill(secret);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Could not reach sign-in");
  await expect(page.getByLabel("Owner password")).toHaveValue("");
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeEnabled();
});
