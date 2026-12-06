import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const id = "00000000-0000-0000-0000-000000000001";
const targets = ["00000000-0000-0000-0000-000000000003", "00000000-0000-0000-0000-000000000004"];

test.beforeEach(async ({ request }) => {
  const headers = { Cookie: "KNOWLEDGE_OS_SESSION=e2e" };
  await request.post("http://127.0.0.1:18081/api/e2e/reset");
  await request.put(`http://127.0.0.1:18081/api/workspace/documents/${id}/related`, {
    headers,
    data: { expectedRevisionNumber: 2, targetDocumentIds: targets },
  });
  await request.post(`http://127.0.0.1:18081/api/workspace/documents/${id}/review`, {
    headers,
    data: { expectedRevisionNumber: 3 },
  });
  await request.post(`http://127.0.0.1:18081/api/workspace/documents/${id}/publish`, {
    headers,
    data: { expectedRevisionNumber: 4, slug: "connection-layout", visibility: "PUBLIC" },
  });
});

for (const width of [375, 1280]) {
  for (const theme of ["light", "dark"] as const) {
    test(`reading choices retain spacing, focus and navigation at ${width}px in ${theme}`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme });
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/knowledge/connection-layout");
      const links = page.getByRole("navigation", { name: "함께 읽을 저널" }).getByRole("link");
      await expect(links).toHaveCount(2);
      await expect(links.first()).toContainText("How a use-case boundary keeps state consistent.");
      const boxes = await links.evaluateAll((elements) =>
        elements.map((element) => {
          const rect = element.getBoundingClientRect();
          return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
        })
      );
      expect(boxes[1].top - boxes[0].bottom).toBeGreaterThanOrEqual(10);
      for (const box of boxes) {
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(width);
      }
      await links.first().focus();
      expect(await links.first().evaluate((el) => getComputedStyle(el).outlineStyle)).toBe("solid");
      expect(
        (await new AxeBuilder({ page }).include('nav[aria-label="함께 읽을 저널"]').analyze())
          .violations
      ).toEqual([]);
      await links.first().press("Enter");
      await expect(page).toHaveURL(/\/knowledge\/transaction-boundaries$/);
    });
  }
}
