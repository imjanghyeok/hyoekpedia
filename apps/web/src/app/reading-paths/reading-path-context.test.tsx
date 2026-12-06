import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
const fetchPaths = vi.hoisted(() => vi.fn());
vi.mock("./server", () => ({ documentPaths: fetchPaths }));
vi.mock("../public-link", () => ({
  PublicLink: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
import { ReadingPathContext } from "./reading-path-context";
const path = {
  slug: "start-here",
  title: "시작 경로",
  steps: [
    { slug: "first", title: "첫 글" },
    { slug: "second", title: "다음 글" },
  ],
};
describe("explicit reading context", () => {
  it("does not infer a path on direct entry", async () => {
    fetchPaths.mockResolvedValue({ kind: "ok", data: [path] });
    const html = renderToStaticMarkup(await ReadingPathContext({ articleSlug: "first" }));
    expect(html).toContain("이 글을 읽을 경로를 선택하세요.");
    expect(html).not.toContain("다음:");
  });
  it("retains selected path for next and points to full list", async () => {
    fetchPaths.mockResolvedValue({ kind: "ok", data: [path] });
    const html = renderToStaticMarkup(
      await ReadingPathContext({ articleSlug: "first", selectedPath: "start-here" })
    );
    expect(html).toContain('href="/knowledge/second?readingPath=start-here"');
    expect(html).toContain("1 / 2 단계");
  });
  it("does not expose missing or withdrawn memberships", async () => {
    fetchPaths.mockResolvedValue({ kind: "ok", data: [] });
    const html = renderToStaticMarkup(
      await ReadingPathContext({ articleSlug: "first", selectedPath: "start-here" })
    );
    expect(html).toBe("");
  });
});
