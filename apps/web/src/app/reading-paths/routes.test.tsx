import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
const api = vi.hoisted(() => ({ readingPaths: vi.fn(), readingPath: vi.fn() }));
vi.mock("./server", () => api);
vi.mock("../retry-request", () => ({ RetryRequest: () => <button>Retry</button> }));
vi.mock("../public-shell", () => ({ PublicShell: () => null }));
import Page, { generateMetadata } from "./page";
import Detail, { generateMetadata as detailMetadata } from "./[slug]/page";
import { readingPage } from "./navigation";
it("normalizes malformed, duplicate and out-of-range pages without carrying arbitrary query to canonical", async () => {
  for (const raw of [undefined, ["1", "2"], "-1", "2147483648", "1.5", "x"])
    expect(readingPage(raw)).toBe(0);
  expect(readingPage("2147483647")).toBe(2147483647);
  api.readingPaths.mockResolvedValue({ kind: "ok", data: { items: [], page: 1, totalPages: 0 } });
  expect(await generateMetadata({ searchParams: Promise.resolve({ page: "1" }) })).toMatchObject({
    alternates: { canonical: "/reading-paths?page=1" },
    robots: { index: false },
  });
  const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({ page: "1" }) }));
  expect(html).toContain("이 페이지에는 시리즈가 없습니다.");
  expect(html).toContain("첫 페이지로");
});
it("distinguishes API failure from empty paths and suppresses indexing", async () => {
  api.readingPaths.mockResolvedValue({ kind: "unavailable" });
  expect(await generateMetadata({ searchParams: Promise.resolve({}) })).toMatchObject({
    robots: { index: false, follow: false },
  });
  const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({}) }));
  expect(html).toContain('role="alert"');
  expect(html).not.toContain("콘텐츠 준비 중");
  api.readingPaths.mockResolvedValue({
    kind: "ok",
    data: { items: [], page: 0, totalElements: 0, totalPages: 0 },
  });
  const empty = renderToStaticMarkup(await Page({ searchParams: Promise.resolve({}) }));
  expect(empty).toContain("콘텐츠 준비 중");
  expect(empty).not.toContain('role="alert"');
});
it("uses approved detail metadata and keeps raw input escaped", async () => {
  api.readingPath.mockResolvedValue({
    kind: "ok",
    data: {
      slug: "approved-path",
      title: "Path <script>",
      introduction: "Intro",
      audience: "Readers",
      steps: [{ slug: "first", title: "First", summary: null }],
    },
  });
  const props = { params: Promise.resolve({ slug: "approved-path" }) };
  expect(await detailMetadata(props)).toMatchObject({
    alternates: { canonical: "/reading-paths/approved-path" },
    referrer: "no-referrer",
  });
  const html = renderToStaticMarkup(await Detail(props));
  expect(html).toContain("Path &lt;script&gt;");
  expect(html).toContain("/knowledge/first?readingPath=approved-path");
  api.readingPath.mockResolvedValue({ kind: "unavailable" });
  expect(await detailMetadata(props)).toMatchObject({ robots: { index: false, follow: false } });
});
