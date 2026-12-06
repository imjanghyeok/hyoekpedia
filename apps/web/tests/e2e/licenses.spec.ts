import { expect, test } from "@playwright/test";

test("익명으로 고지 전문을 읽고 HEAD 응답을 받는다", async ({ request }) => {
  const response = await request.get("/third-party-notices.txt");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("text/plain");
  const text = await response.text();
  expect(text).toContain("Copyright (c) Meta Platforms, Inc. and affiliates.");
  expect(text).toContain("Vercel, Inc.");
  expect(text).toContain("Permission is hereby granted, free of charge");
  expect(text).toContain('THE SOFTWARE IS PROVIDED "AS IS"');
  expect(text).toContain("next/dist/compiled/react/LICENSE");
  expect(text).toContain("They do not relicense this project");
  expect(response.headers()["set-cookie"]).toBeUndefined();
  const head = await request.head("/third-party-notices.txt");
  expect(head.status()).toBe(200);
  expect(await head.body()).toHaveLength(0);
});

test("소개 페이지와 전달되는 JavaScript가 고지 파일로 연결된다", async ({ page, request }) => {
  await page.goto("/about");
  await expect(page.getByRole("link", { name: "제3자 라이선스 고지 보기" })).toHaveAttribute(
    "href",
    "/third-party-notices.txt"
  );
  const scripts = await page
    .locator('script[src^="/_next/static/"]')
    .evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("src")!).filter((src) => src.endsWith(".js"))
    );
  expect(scripts.length).toBeGreaterThan(0);
  for (const script of scripts) {
    const response = await request.get(script);
    expect(response.status()).toBe(200);
    expect(response.headers()["link"]).toContain('</third-party-notices.txt>; rel="license"');
  }
});
