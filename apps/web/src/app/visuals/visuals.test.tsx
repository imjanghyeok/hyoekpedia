import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
const api = vi.hoisted(() => ({
  getPublicVisual: vi.fn(),
  getPublicVisuals: vi.fn(),
}));
vi.mock("@/lib/public-server", () => api);
vi.mock("../public-shell", () => ({ PublicShell: () => null }));
vi.mock("../retry-request", () => ({
  RetryRequest: () => <button>Retry</button>,
}));
import { generateMetadata, default as Detail } from "./[slug]/page";
import Index, { generateMetadata as listMetadata } from "./page";
import { VisualScenes } from "./visual-scenes";
const scene = {
  position: 0,
  caption: "Caption <script>",
  transcript: "Text alternative & relationships",
  imageUrl:
    "/api/public/visuals/safe/snapshots/00000000-0000-0000-0000-000000000001/scenes/0/export.svg",
};
const visual = {
  slug: "safe",
  title: "Reviewed safe",
  summary: "Summary",
  visibility: "PUBLIC",
  rendererVersion: "test",
  scenes: [scene],
};
it("rejects a legacy UNLISTED visual returned by the API", async () => {
  api.getPublicVisual.mockResolvedValue({
    kind: "ok",
    data: { ...visual, visibility: "UNLISTED" },
  });
  const props = { params: Promise.resolve({ slug: "safe" }) };
  expect(await generateMetadata(props)).toMatchObject({
    robots: { index: false, follow: false },
  });
  await expect(Detail(props)).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
});
it("shows the public visual with a stable canonical and visible text alternative", async () => {
  api.getPublicVisual.mockResolvedValue({ kind: "ok", data: visual });
  const props = { params: Promise.resolve({ slug: "safe" }) };
  expect(await generateMetadata(props)).toMatchObject({
    alternates: { canonical: "/visuals/safe" },
    referrer: "no-referrer",
  });
  const html = renderToStaticMarkup(await Detail(props));
  expect(html).toContain("Text alternative &amp; relationships");
  expect(html).not.toContain("<script>");
  expect(html).toContain(scene.imageUrl);
  // The application-owned empty intrinsic sizer is safe; scene SVG remains an image.
  const sizer =
    /<svg class="[^"]*sizer[^"]*" width="1080" height="1920" viewBox="0 0 1080 1920" aria-hidden="true"><\/svg>/;
  expect(html.match(sizer)).not.toBeNull();
  expect(html.replace(sizer, "")).not.toContain("<svg");
});
it("uses an image and escaped captions rather than inline SVG and keeps no-JS SVG access", () => {
  const html = renderToStaticMarkup(<VisualScenes scenes={[scene]} />);
  expect(html).toContain('alt="Caption &lt;script&gt;"');
  expect(html).toContain("<noscript>");
  expect(html).toContain('download="visual-scene.svg"');
});
it("separates list failure, empty and stale page, and hides failure from indexing", async () => {
  api.getPublicVisuals.mockResolvedValue({ kind: "unavailable" });
  expect(await listMetadata({ searchParams: Promise.resolve({}) })).toMatchObject({
    robots: { index: false },
  });
  expect(renderToStaticMarkup(await Index({ searchParams: Promise.resolve({}) }))).toContain(
    'role="alert"'
  );
  api.getPublicVisuals.mockResolvedValue({
    kind: "ok",
    data: { items: [], page: 2, totalPages: 0 },
  });
  const html = renderToStaticMarkup(await Index({ searchParams: Promise.resolve({ page: "2" }) }));
  expect(html).toContain("첫 페이지로");
  expect(html).not.toContain("현재 공개된 시각화가 없습니다.");
});
