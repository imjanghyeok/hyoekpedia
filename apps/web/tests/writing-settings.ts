import { expect, type Page } from "@playwright/test";

export async function expandWritingSettings(page: Page) {
  if (!/\/workspace\/(?:documents|write)(?:\/|$)/.test(new URL(page.url()).pathname)) return;
  const heading = page.locator("#document-heading");
  await heading.waitFor({ state: "visible" });
  const button = page.getByRole("button", { name: "모든 설정 펼치기", exact: true });
  // SSR can paint the button before hydration attaches its handler. Confirm the result,
  // and only repeat the reversible expand action while it is still collapsed.
  await expect(async () => {
    if (await button.count()) await button.click();
    await expect(page.getByRole("button", { name: "설정 접기", exact: true })).toBeVisible();
  }).toPass({ timeout: 10000 });
}
